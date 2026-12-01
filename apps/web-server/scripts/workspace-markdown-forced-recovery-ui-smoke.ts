// RAW mode of the Markdown editor is editable: what is typed there is what is
// saved, byte for byte, through the same save path as the rich editor.
// Offline: the room's model is never asked. Throwaway HOME, invented files only.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { authedFetch, SMOKE_AUTH_TOKEN, SMOKE_SERVER_AUTH_ENV, SMOKE_SERVER_SPAWN_TREE_OPTIONS, smokeHomeEnv, stopSmokeServer, freePort, type AuthedFetchInit } from "./smoke-server-process.js";
import { waitEvery } from "./smoke-wait.js";

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

{
	const p = typeof chromium?.executablePath === "function" ? chromium.executablePath() : "";
	if (!p || !fs.existsSync(p)) {
		console.log("workspace markdown raw ui smoke skipped (Chromium not installed)");
		process.exit(0);
	}
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..", "..", "..");
const port = await freePort();
const baseUrl = `http://127.0.0.1:${port}`;

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "exxperts-markdown-raw-"));
const tempHome = path.join(tempRoot, "home");
const agentsRoot = path.join(tempHome, ".exxperts", "app", "personalized-agents");
const agentDir = path.join(tempHome, ".exxperts", "agent");
const appDir = path.join(tempHome, ".exxperts", "app");
for (const dir of [agentsRoot, agentDir]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

const folder = path.join(tempHome, "Projects", "handbook");
fs.mkdirSync(folder, { recursive: true });
// Written with `*` bullets and a double blank line on purpose: the rich editor would normalise both.
const notes = path.join(folder, "notes.md");
const NOTES = "# Notes\n\n* first\n* second\n\n\nTail line\n";
const format = path.join(folder, "format.md");
const FORMAT = "# Format\n\n* a\n* b\n\n\nEnd\n";
fs.writeFileSync(format, FORMAT);
const todo = path.join(folder, "todo.md");
fs.writeFileSync(todo, "# Todo\n\n- [ ] first\n- [x] second\n");
fs.writeFileSync(notes, NOTES);

fs.writeFileSync(path.join(agentDir, "models.json"), JSON.stringify({
	providers: { "fake-claude": { name: "Fake Claude", baseUrl: "http://127.0.0.1:9", api: "anthropic-messages", models: [{ id: "claude-fake", name: "Claude Fake", input: ["text"], contextWindow: 200000, maxTokens: 32000 }] } },
}, null, 2), { mode: 0o600 });
fs.writeFileSync(path.join(agentDir, "auth.json"), JSON.stringify({ "fake-claude": { type: "api_key", key: "synthetic-claude" } }, null, 2), { mode: 0o600 });
fs.writeFileSync(path.join(appDir, "custom-ai-profiles.json"), JSON.stringify({ version: 1, profiles: [
	{ id: "custom-fake-claude", providerId: "fake-claude", label: "Fake Claude", roomModels: ["claude-fake"], learnModel: "claude-fake", reviewMemoryModel: "claude-fake" },
] }, null, 2), { mode: 0o600 });
fs.writeFileSync(path.join(appDir, "persistent-agent-ai-profile.json"), JSON.stringify({ profileId: "custom-fake-claude" }, null, 2), { mode: 0o600 });

const waitUntil = waitEvery(150, 15_000);

async function api(pathname: string, init: AuthedFetchInit = {}): Promise<{ status: number; body: any }> {
	const response = await authedFetch(`${baseUrl}${pathname}`, { ...init, headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers } });
	const text = await response.text();
	return { status: response.status, body: text ? JSON.parse(text) : null };
}

let server: ChildProcessWithoutNullStreams | undefined;
const serverOutput: string[] = [];
try {
	server = spawn(process.execPath, ["bin/exxperts-web.cjs", "--port", String(port), "--no-open"], {
		shell: process.platform === "win32",
		...SMOKE_SERVER_SPAWN_TREE_OPTIONS,
		cwd: repoRoot,
		env: smokeHomeEnv(tempHome, { PORT: String(port), ...SMOKE_SERVER_AUTH_ENV, EXXETA_HOME: repoRoot, EXXPERTS_CODING_AGENT_DIR: agentDir, EXXETA_PERSISTENT_AGENTS_ROOT: agentsRoot }) as NodeJS.ProcessEnv,
	});
	server.stdout.on("data", (chunk) => serverOutput.push(String(chunk)));
	server.stderr.on("data", (chunk) => serverOutput.push(String(chunk)));
	await waitUntil(() => fetch(`${baseUrl}/healthz`).then((r) => r.ok).catch(() => false), "server ready", 60_000);

	const created = await api("/api/persistent-agents", { method: "POST", body: JSON.stringify({ displayName: "Handbook", userName: "Synthetic User", preferredUserAddress: "Synthetic User" }) });
	assert(created.status === 201, `the room is created, got ${created.status}`);
	const agentId = String(created.body?.agent?.id ?? "");
	const saved = await api(`/api/persistent-agents/${encodeURIComponent(agentId)}/workspace-default`, { method: "PUT", body: JSON.stringify({ root: folder, workspaceAccessMode: "localFiles" }) });
	assert(saved.status === 200, `the folder is saved, got ${saved.status}`);

	const second = await api("/api/persistent-agents", { method: "POST", body: JSON.stringify({ displayName: "Another Room", userName: "Synthetic User", preferredUserAddress: "Synthetic User" }) });
	assert(second.status === 201, "second invented room is created");
	const secondId = String(second.body?.agent?.id ?? "");
	const secondFolder = await api(`/api/persistent-agents/${encodeURIComponent(secondId)}/workspace-default`, { method: "PUT", body: JSON.stringify({ root: folder, workspaceAccessMode: "localFiles" }) });
	assert(secondFolder.status === 200, "second invented room has the same folder");
	const browser = await chromium.launch();
	try {
		const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
		let browserSocket: { send(message: string): void } | undefined;
		let readyCount = 0;
		await page.routeWebSocket(/\/ws\?/, (socket) => {
			const upstream = socket.connectToServer();
			socket.onMessage((message) => upstream.send(message));
			upstream.onMessage((message) => {
				const frame = JSON.parse(String(message));
				if (frame.type === "ready" && frame.persistentAgentId === agentId) { browserSocket = socket; readyCount++; }
				socket.send(message);
			});
		});
		await page.goto(`${baseUrl}/auth/session?token=${SMOKE_AUTH_TOKEN}`);
		await page.waitForLoadState("networkidle");
		const dismiss = page.locator(".whats-new-close");
		if (await dismiss.count()) await dismiss.click();
		const card = page.locator(".persistent-agent-card").filter({ hasText: "Handbook" });
		await card.waitFor({ timeout: 10_000 });
		await card.getByRole("button", { name: /^(Enter|Resume)$/ }).click();

		const tree = page.locator(".sidebar-workspace-files");
		const openNotes = async () => { await tree.locator(".workspace-file-browser-file", { hasText: "notes.md" }).click({ timeout: 15_000 }); };
		const raw = page.getByRole("textbox", { name: "Raw Markdown source" });
		const pane = page.locator(".workspace-preview-content:not([hidden])");
		const initialRead = page.waitForResponse((response) => response.url().includes("/workspace-markdown?") && response.request().method() === "GET");
		await openNotes();
		await initialRead;
		await pane.locator(".markdown-editor-tiptap .ProseMirror").waitFor();
		await waitUntil(() => Boolean(browserSocket), "the original room socket is ready");
		await page.getByRole("button", { name: "RAW", exact: true }).click();
		let puts = 0;
		let allPuts = 0;
		page.on("request", (request) => { if (request.method() === "PUT" && request.url().includes("/workspace-markdown?")) allPuts++; });
		let release!: () => void;
		let began!: () => void;
		const held = new Promise<void>((resolve) => { release = resolve; });
		const started = new Promise<void>((resolve) => { began = resolve; });
		await page.route("**/workspace-markdown?**", async (route) => {
			if (route.request().method() !== "PUT") return route.continue();
			puts++;
			began();
			await held;
			await route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: "grant_changed", error: "Access changed." }) });
		});
		const original = fs.readFileSync(notes, "utf8");
		const draft = "# Invented forced-unmount draft\n";
		await raw.fill(draft);
		await started;
		try {
			browserSocket!.send(JSON.stringify({ type: "room_gone", how: "archived" }));
			await card.waitFor({ timeout: 15000 });
			const recovery = page.getByRole("region", { name: "Recovered Markdown drafts" });
			await recovery.waitFor({ timeout: 10000 });
			assert((await recovery.textContent())?.includes("Handbook") && (await recovery.textContent())?.includes("notes.md"), "recovery names the original room and file");
			await page.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: value => { window.__copiedDraft = value; return Promise.resolve(); } } })`);
			await recovery.getByRole("button", { name: "Copy draft" }).click();
			assert(await page.evaluate("window.__copiedDraft") === draft, "recovery copies the original scoped draft");
			const otherCard = page.locator(".persistent-agent-card").filter({ hasText: "Another Room" });
			await otherCard.getByRole("button", { name: /^(Enter|Resume)$/ }).click();
			await openNotes();
			await page.getByRole("button", { name: "RAW", exact: true }).click();
			assert(await raw.inputValue() === original, "the draft never moves into the other room");
			release();
			await page.waitForTimeout(1500);
			assert(puts === 1 && fs.readFileSync(notes, "utf8") === original, "late refusal neither retries nor writes");
			assert(await raw.inputValue() === original, "late refusal cannot alter the other room's draft");
			await page.unroute("**/workspace-markdown?**");
			await page.getByRole("button", { name: "Rooms", exact: true }).click();
			await recovery.waitFor({ timeout: 10000 });
			await recovery.getByRole("button", { name: "Copy draft" }).click();
			assert(await page.evaluate("window.__copiedDraft") === draft, "recovery retains its original scope after the late result");

			let previousReady = readyCount;
			await card.getByRole("button", { name: /^(Enter|Resume)$/ }).click();
			await waitUntil(() => readyCount > previousReady, "original room reconnects");
			previousReady = readyCount;
			await page.getByRole("button", { name: "Forget", exact: true }).first().click();
			await page.getByRole("alertdialog", { name: "Forget this conversation and start fresh?" }).getByRole("button", { name: "Forget", exact: true }).click();
			await waitUntil(() => readyCount > previousReady, "a new conversation connects");
			await openNotes();
			await page.getByRole("button", { name: "RAW", exact: true }).click();
			const secondDraft = "# Invented second conversation draft\n";
			await raw.fill(secondDraft);
			browserSocket!.send(JSON.stringify({ type: "room_gone", how: "archived" }));
			await recovery.waitFor({ timeout: 10000 });
			const entries = recovery.locator(":scope > div");
			assert(await entries.count() === 2, "the same file in separate conversations has two recovery entries");
			await entries.nth(0).getByRole("button", { name: "Copy draft" }).click();
			assert(await page.evaluate("window.__copiedDraft") === draft, "the first conversation retains its own draft");
			await entries.nth(1).getByRole("button", { name: "Copy draft" }).click();
			assert(await page.evaluate("window.__copiedDraft") === secondDraft, "the second conversation retains its own draft");
			for (let index = 0; index < 2; index++) {
				let warning = "";
				page.once("dialog", (dialog) => { warning = dialog.message(); void dialog.accept(); });
				await recovery.getByRole("button", { name: "Discard local draft" }).first().click();
				assert(warning.includes("may already have changed"), "forced recovery warns before local discard");
			}
			assert(await recovery.count() === 0 && allPuts === 1, "local discard removes only the recoveries and performs no write");
		} finally { release(); }
	} finally { await browser.close(); }
	console.log("workspace markdown forced recovery ui smoke passed");
} catch (error) {
	console.error(serverOutput.join("").slice(-2000));
	throw error;
} finally {
	await stopSmokeServer(server);
	fs.rmSync(tempRoot, { recursive: true, force: true });
}
