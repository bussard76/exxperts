// RAW mode of the Markdown editor is editable: what is typed there is what is
// saved, byte for byte, through the same save path as the rich editor.
// Offline: the room's model is never asked. Throwaway HOME, invented files only.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createHash } from "node:crypto";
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

	const browser = await chromium.launch();
	try {
		const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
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
		const status = pane.locator(".markdown-editor-status");
		const initialRead = page.waitForResponse((response) => response.url().includes("/workspace-markdown?") && response.request().method() === "GET");
		await openNotes();
		await initialRead;
		await pane.locator(".markdown-editor-tiptap .ProseMirror").waitFor();
		await page.getByRole("button", { name: "RAW", exact: true }).click();
		let puts = 0;
		let deniedReads = 0;
		let denyReads = false;
		await page.route("**/workspace-markdown?**", async (route) => {
			if (route.request().method() === "PUT") {
				puts++;
				if (puts === 1) {
					const response = await route.fetch();
					assert(response.ok(), "the invented write completed before its result was lost");
					denyReads = true;
				}
				await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "write_outcome_unknown", error: "Unknown write outcome." }) });
			} else if (denyReads) {
				deniedReads++;
				await route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: "grant_changed", error: "Access changed." }) });
			} else await route.continue();
		});
		const draft = "# Invented local draft\n";
		await raw.fill(draft);
		await pane.locator(".markdown-editor-error").waitFor({ state: "visible" });
		await page.waitForTimeout(2500);
		assert(puts === 1, `unknown result must not trigger another PUT, got ${puts}`);
		assert(deniedReads >= 1, "unknown result must attempt an authorized reread");
		assert(await raw.inputValue() === draft, `denied reread preserves the draft, got ${JSON.stringify(await raw.inputValue())}`);
		assert(fs.readFileSync(notes, "utf8") === draft, "the deliberately completed write is visible on disk");
		assert(await page.getByRole("button", { name: "Copy draft" }).isVisible(), "the draft remains copyable");
		assert(await page.getByRole("button", { name: "Discard local draft" }).isVisible(), "local draft can be discarded explicitly");
		await page.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: value => { window.__copiedDraft = value; return Promise.resolve(); } } })`);
		await page.getByRole("button", { name: "Copy draft" }).click();
		assert(await page.evaluate("window.__copiedDraft") === draft, "Copy draft copies the exact local draft");
		let warning = "";
		page.once("dialog", (dialog) => { warning = dialog.message(); void dialog.accept(); });
		await page.getByRole("button", { name: "Discard local draft" }).click();
		assert(warning.includes("may already have changed"), "discard warns that the file may already have changed");
		await page.waitForTimeout(1500);
		assert(puts === 1, "discarding local recovery never sends a PUT");
		assert(fs.readFileSync(notes, "utf8") === draft, "local discard leaves the observed disk bytes alone");
		await page.unroute("**/workspace-markdown?**");

		for (const mode of ["match", "different", "bad-revision"] as const) {
			console.log(`  reconcile ${mode}`);
			await openNotes();
			await page.getByRole("button", { name: "RAW", exact: true }).click();
			let attempts = 0;
			let afterWrite = false;
			const submitted = `# ${mode} snapshot\n`;
			await page.route("**/workspace-markdown?**", async (route) => {
				if (route.request().method() === "PUT") {
					attempts++;
					const response = await route.fetch();
					assert(response.ok(), `${mode} write completed`);
					if (mode === "different") fs.writeFileSync(notes, "# Independent update\n");
					afterWrite = true;
					await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "write_outcome_unknown", error: "Unknown write outcome." }) });
				} else if (afterWrite && mode === "bad-revision") {
					const response = await route.fetch();
					const data = await response.json();
					data.revision = `sha256:${"0".repeat(64)}`;
					await route.fulfill({ response, json: data });
				} else await route.continue();
			});
			await raw.fill(submitted);
			if (mode === "match") {
				await waitUntil(async () => (await status.textContent())?.trim() === "Saved" && fs.readFileSync(notes, "utf8") === submitted, "matching authorized reread establishes the visible baseline");
			} else {
				await pane.locator(".markdown-editor-conflict").waitFor({ state: "visible" });
				assert(await raw.inputValue() === submitted, `${mode} retains the draft`);
			}
			await page.waitForTimeout(1500);
			assert(attempts === 1, `${mode} reconciliation performs no automatic retry`);
			console.log(`  reconciled ${mode}, puts=${attempts}`);
			await page.unroute("**/workspace-markdown?**");
			if (mode !== "match") {
				await page.getByRole("button", { name: "Reload" }).click();
				await waitUntil(async () => (await status.textContent())?.trim() === "Saved", `${mode} reload settles`);
			}
			await page.getByRole("button", { name: "Close Markdown editor" }).click();
		}

		await openNotes();
		await page.getByRole("button", { name: "RAW", exact: true }).click();
		let release!: () => void;
		let started!: () => void;
		const held = new Promise<void>((resolve) => { release = resolve; });
		const firstWritten = new Promise<void>((resolve) => { started = resolve; });
		const events: string[] = [];
		const first = "# Sent snapshot\n";
		const newer = "# Newer draft\n";
		const expectedRevision = `sha256:${createHash("sha256").update(first).digest("hex")}`;
		let attempts = 0;
		await page.route("**/workspace-markdown?**", async (route) => {
			if (route.request().method() === "PUT") {
				attempts++;
				const request = route.request().postDataJSON();
				if (attempts === 1) {
					const response = await route.fetch();
					assert(response.ok(), "first snapshot was written before its result was lost");
					started();
					await held;
					await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "write_outcome_unknown", error: "Unknown write outcome." }) });
				} else {
					events.push("retry");
					assert(request.revision === expectedRevision, "later draft uses the reread snapshot revision");
					assert(request.content === newer, "retry sends the later draft");
					await route.continue();
				}
			} else { if (attempts > 0) events.push("read"); await route.continue(); }
		});
		await raw.fill(first);
		await firstWritten;
		await raw.fill(newer);
		release();
		await waitUntil(() => fs.readFileSync(notes, "utf8") === newer, "newer draft saves after reconciliation");
		await waitUntil(async () => (await status.textContent())?.trim() === "Saved", "newer draft is clean only after its save");
		assert(attempts === 2, `one checked retry is expected, got ${attempts}`);
		assert(events.indexOf("read") >= 0 && events.indexOf("read") < events.indexOf("retry"), "an authorized reread precedes retry");
		assert(await raw.inputValue() === newer, "newer draft survives reconciliation");
		await page.unroute("**/workspace-markdown?**");

		let releaseGuard!: () => void;
		let beganGuard!: () => void;
		const heldGuard = new Promise<void>((resolve) => { releaseGuard = resolve; });
		const guardWrite = new Promise<void>((resolve) => { beganGuard = resolve; });
		let guardedPuts = 0;
		const committed = "# Already dispatched\n";
		await page.route("**/workspace-markdown?**", async (route) => {
			if (route.request().method() !== "PUT") return route.continue();
			guardedPuts++;
			if (guardedPuts === 1) {
				const response = await route.fetch();
				assert(response.ok(), "the first guarded write completed");
				beganGuard();
				await heldGuard;
				return route.fulfill({ response });
			}
			await route.continue();
		});
		await raw.fill(committed);
		await guardWrite;
		await raw.fill("# Newer draft to discard\n");
		await tree.locator(".workspace-file-browser-file", { hasText: "todo.md" }).click();
		const guard = page.getByRole("dialog", { name: "Unsaved Markdown changes" });
		await guard.getByRole("button", { name: "Discard changes" }).click();
		releaseGuard();
		await guard.waitFor({ state: "hidden" });
		await page.waitForTimeout(1500);
		assert(guardedPuts === 1, `Discard cannot send a later draft, got ${guardedPuts} PUTs`);
		assert(fs.readFileSync(notes, "utf8") === committed, "Discard retains only the already-dispatched snapshot");
		await page.unroute("**/workspace-markdown?**");

		await openNotes();
		await page.getByRole("button", { name: "RAW", exact: true }).click();
		let releaseSave!: () => void;
		let beganSave!: () => void;
		const heldSave = new Promise<void>((resolve) => { releaseSave = resolve; });
		const firstSave = new Promise<void>((resolve) => { beganSave = resolve; });
		let savePuts = 0;
		const sent = "# First guarded save\n";
		const pending = "# Newer guarded save\n";
		const sentRevision = `sha256:${createHash("sha256").update(sent).digest("hex")}`;
		await page.route("**/workspace-markdown?**", async (route) => {
			if (route.request().method() !== "PUT") return route.continue();
			savePuts++;
			if (savePuts === 1) {
				const response = await route.fetch();
				assert(response.ok(), "first guarded snapshot was written");
				beganSave();
				await heldSave;
				return route.fulfill({ response });
			}
			const request = route.request().postDataJSON();
			assert(request.revision === sentRevision && request.content === pending, "guard Save checks and sends the newer draft");
			await route.continue();
		});
		await raw.fill(sent);
		await firstSave;
		await raw.fill(pending);
		await tree.locator(".workspace-file-browser-file", { hasText: "todo.md" }).click();
		await guard.getByRole("button", { name: "Save and continue" }).click();
		releaseSave();
		await guard.waitFor({ state: "hidden" });
		await waitUntil(() => fs.readFileSync(notes, "utf8") === pending, "guard Save commits the newer draft");
		assert(savePuts === 2, `guard Save sends the two snapshots, got ${savePuts} PUTs`);
		await page.unroute("**/workspace-markdown?**");

		const composer = page.locator(".composer-box textarea").first();
		await composer.focus();
		for (const key of ["s", "f"]) {
			await page.evaluate(`window.__shortcutResult = null; window.__shortcutListener = event => { if (event.ctrlKey && event.key.toLowerCase() === ${JSON.stringify(key)}) { window.__shortcutResult = event.defaultPrevented; event.preventDefault(); window.removeEventListener("keydown", window.__shortcutListener); } }; window.addEventListener("keydown", window.__shortcutListener);`);
			await page.keyboard.press(`Control+${key}`);
			assert(await page.evaluate("window.__shortcutResult") === false, `editor must not capture Control+${key} in the composer`);
		}
	} finally {
		await browser.close();
	}
	console.log("workspace markdown unknown outcome ui smoke passed");
} catch (error) {
	console.error(serverOutput.join("").slice(-2000));
	throw error;
} finally {
	await stopSmokeServer(server);
	fs.rmSync(tempRoot, { recursive: true, force: true });
}
