import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { freePort, stopSmokeServer } from "./smoke-server-process.js";

const ui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web-ui");
const html = path.join(ui, "__t87_tree_test.html"), entry = path.join(ui, "__t87_tree_test.tsx");
if (fs.existsSync(html) || fs.existsSync(entry)) throw new Error("temporary tree harness already exists");
fs.writeFileSync(html, '<!doctype html><html><body><div id="root"></div><script type="module" src="/__t87_tree_test.tsx"></script></body></html>');
fs.writeFileSync(entry, 'import React,{useState} from "react"; import { createRoot } from "react-dom/client"; import { WorkspaceFileBrowser } from "./src/components/WorkspaceFileBrowser"; function Test({agentId,conversationId}:{agentId:string,conversationId:string}){const [selected,setSelected]=useState(""); const [ready,setReady]=useState(false); (window as any).setWorkspaceReady=setReady; return <><WorkspaceFileBrowser agentId={agentId} conversationId={conversationId} ready={ready} onFileSelect={item=>setSelected(item.relativePath)}/><output>{selected}</output></>};const root=createRoot(document.getElementById("root")!);(window as any).showRoom=(agentId: string)=>root.render(<Test agentId={agentId} conversationId="invented-thread"/>);(window as any).showThread=(conversationId: string)=>root.render(<Test agentId="invented-room" conversationId={conversationId}/>);(window as any).showRoom("invented-room");');
const port = await freePort(), base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [path.resolve(ui, "../../node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: ui, stdio: ["ignore", "pipe", "pipe"] });
const output: string[] = [];
const ready = new Promise<void>((resolve, reject) => {
	const timer = setTimeout(() => reject(new Error("Vite did not start")), 15000);
	server.stdout.on("data", (chunk) => { output.push(String(chunk)); if (output.join("").includes("ready in")) { clearTimeout(timer); resolve(); } });
	server.once("exit", () => { clearTimeout(timer); reject(new Error("Vite exited before startup")); });
});
server.stderr.on("data", (chunk) => output.push(String(chunk)));
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
	await ready;
	browser = await chromium.launch({ headless: true });
	const page = await browser.newPage();
	let wrongIdentity = false, invalidEntry = false, slow = false, noRoot = false, empty = false, failNext = false, refreshed = false;
	let refusal: { status: number; code: string } | null = null, requests = 0, refusalRequests = 0;
	let secondRefusal: (() => void) | undefined;
	let markRequested: (() => void) | undefined, releaseResponse: (() => void) | undefined;
	const arm = () => new Promise<void>((resolve) => { markRequested = resolve; });
	await page.route("**/api/persistent-agents/**/workspace-files?**", async (route) => {
		requests++;
		if (refusal) {
			await route.fulfill({ status: refusal.status, json: { code: refusal.code, error: "Invented refusal" } });
			if (++refusalRequests === 2) secondRefusal?.();
			return;
		}
		if (failNext) { failNext = false; return void await route.fulfill({ status: 503, json: { code: "box_failed", error: "Invented box failure" } }); }
		const url = new URL(route.request().url()), selected = url.searchParams.get("path") ?? "", room = url.pathname.split("/")[3], thread = url.searchParams.get("conversationId")!;
		if (slow) { markRequested?.(); await new Promise<void>((resolve) => { releaseResponse = resolve; }); }
		if (thread === "old-thread") return void await route.fulfill({ status: 503, json: { code: "box_failed", error: "Old thread failed" } });
		const item = (name: string, kind: "file" | "directory", relativePath: string) => ({ name, relativePath, kind, bytes: kind === "file" ? 8 : null, modifiedAt: "2026-01-01T00:00:00.000Z", extension: kind === "file" ? ".txt" : "" });
		const entries = noRoot || empty ? [] : thread === "old-thread" || thread === "new-thread" ? [item(`${thread}.txt`, "file", `${thread}.txt`)] : selected ? [item("entry.txt", "file", invalidEntry ? "../entry.txt" : "notes/entry.txt")] : [item("notes", "directory", "notes"), item("invented.txt", "file", "invented.txt"), item("lesson 1: draft.txt", "file", "lesson 1: draft.txt"), ...(refreshed ? [item("fresh.txt", "file", "fresh.txt")] : [])];
		await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ agentId: wrongIdentity ? "wrong-room" : room, conversationId: thread, root: noRoot ? null : { displayLabel: "Invented folder", basename: "invented" }, path: selected, entries }) });
	});
	await page.goto(`${base}/__t87_tree_test.html`);
	await page.getByRole("button", { name: "lesson 1: draft.txt" }).click({ timeout: 10000 });
	assert.equal(await page.locator("output").textContent(), "lesson 1: draft.txt");
	await page.getByRole("button", { name: "Expand notes" }).click({ timeout: 10000 });
	await page.getByRole("button", { name: "entry.txt" }).click({ timeout: 10000 });
	assert.equal(await page.locator("output").textContent(), "notes/entry.txt");
	refreshed = true;
	const refreshedRoot = page.waitForResponse((response) => response.url().includes("workspace-files?") && !new URL(response.url()).searchParams.has("path"));
	const refreshedChild = page.waitForResponse((response) => new URL(response.url()).searchParams.get("path") === "notes");
	await page.evaluate(() => window.dispatchEvent(new Event("focus")));
	await Promise.all([refreshedRoot, refreshedChild]);
	await page.getByRole("button", { name: "fresh.txt" }).waitFor({ timeout: 10000 });
	refreshed = false;
	slow = true;
	const requested = arm();
	await page.evaluate(() => (window as any).showRoom("another-room"));
	await requested;
	assert.equal(await page.getByRole("button", { name: "invented.txt" }).count(), 0, "old room entries are hidden while the next room loads");
	releaseResponse?.();
	await page.getByRole("button", { name: "invented.txt" }).waitFor({ timeout: 10000 });
	slow = false;
	wrongIdentity = true;
	await page.reload();
	await page.getByText("Invalid workspace listing.").waitFor({ timeout: 10000 });
	wrongIdentity = false;
	invalidEntry = true;
	await page.reload();
	await page.getByRole("button", { name: "Expand notes" }).click({ timeout: 10000 });
	await page.getByText("Invalid workspace listing.").waitFor({ timeout: 10000 });
	assert.equal(await page.getByRole("button", { name: "entry.txt" }).count(), 0);
	invalidEntry = false;
	noRoot = true;
	await page.reload();
	await page.getByText("No workspace folder connected.").waitFor({ timeout: 10000 });
	noRoot = false;
	empty = true;
	await page.reload();
	await page.getByText("The workspace is empty.").waitFor({ timeout: 10000 });
	empty = false;
	slow = true;
	const otherRequested = arm();
	await page.evaluate(() => (window as any).showRoom("another-room"));
	await otherRequested;
	slow = false;
	failNext = true;
	await page.evaluate(() => (window as any).showRoom("invented-room"));
	await page.getByText("Invented box failure").waitFor({ timeout: 10000 });
	releaseResponse?.();
	await page.evaluate(() => (window as any).setWorkspaceReady(true));
	await page.getByRole("button", { name: "invented.txt" }).waitFor({ timeout: 10000 });
	await page.evaluate(() => (window as any).setWorkspaceReady(false));
	slow = true;
	const oldThreadRequested = arm();
	await page.evaluate(() => (window as any).showThread("old-thread"));
	await oldThreadRequested;
	const oldThreadResponse = page.waitForResponse((response) => response.url().includes("conversationId=old-thread"));
	slow = false;
	await page.evaluate(() => (window as any).showThread("new-thread"));
	await page.getByRole("button", { name: "new-thread.txt" }).waitFor({ timeout: 10000 });
	releaseResponse?.();
	await oldThreadResponse;
	await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
	assert.equal(await page.getByText("Old thread failed").count(), 0, "old thread failure cannot replace current entries");
	await page.getByRole("button", { name: "new-thread.txt" }).waitFor({ timeout: 10000 });
	for (const item of [{ status: 403, code: "workspace_read_forbidden" }, { status: 503, code: "box_failed" }]) {
		await page.evaluate(() => (window as any).setWorkspaceReady(false));
		refusal = item;
		refusalRequests = 0;
		const recovered = new Promise<void>((resolve) => { secondRefusal = resolve; });
		const before = requests;
		await page.evaluate((room) => (window as any).showRoom(room), `refusal-${item.status}`);
		await page.getByText("Invented refusal").waitFor({ timeout: 10000 });
		if (item.status === 503) {
			await page.evaluate(() => (window as any).setWorkspaceReady(true));
			await recovered;
		} else await page.evaluate(() => (window as any).setWorkspaceReady(true));
		await page.evaluate(() => (window as any).setWorkspaceReady(false));
		await page.evaluate(() => (window as any).setWorkspaceReady(true));
		await page.evaluate(() => window.dispatchEvent(new Event("focus")));
		await page.getByText("Invented refusal").waitFor({ timeout: 10000 });
		assert.equal(requests - before, item.status === 503 ? 2 : 1, `bounded ${item.status} requests`);
	}
	console.log("workspace file browser UI smoke passed");
} catch (error) {
	console.error(output.join(""));
	throw error;
} finally {
	await browser?.close();
	await stopSmokeServer(server as any);
	fs.rmSync(html, { force: true });
	fs.rmSync(entry, { force: true });
}
