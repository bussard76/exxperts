import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { authedFetch, SMOKE_AUTH_TOKEN, SMOKE_SERVER_AUTH_ENV, SMOKE_SERVER_SPAWN_TREE_OPTIONS, smokeHomeEnv, stopSmokeServer, freePort, withoutSignInTokens } from "./smoke-server-process.js";
import { waitEvery } from "./smoke-wait.js";

const waitUntil = waitEvery(150);

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

assert(fs.existsSync(chromium.executablePath()), "Chromium is required for this regression");

function observeReady() {
	const property = Object.getOwnPropertyDescriptor(WebSocket.prototype, "onmessage")!;
	Object.defineProperty(WebSocket.prototype, "onmessage", { ...property, set(handler) {
		if (typeof handler !== "function") return property.set!.call(this, handler);
		property.set!.call(this, function(this: WebSocket, event: MessageEvent) {
			handler.call(this, event);
			const frame = JSON.parse(String(event.data));
			if (frame.type === "ready") (window as any).lastReadyRoom = frame.persistentAgentId;
		});
	} });
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const webServerDir = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(webServerDir, "..", "..");
const port = await freePort();
const baseUrl = `http://127.0.0.1:${port}`;
const shared = process.argv.includes("--shared");

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "exxperts-workspace-ready-"));
const tempHome = path.join(tempRoot, "home");
const agentsRoot = path.join(tempHome, ".exxperts", "app", "personalized-agents");
const agentDir = path.join(tempHome, ".exxperts", "agent");
const appDir = path.join(tempHome, ".exxperts", "app");
for (const dir of [agentsRoot, agentDir]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

const folder = fs.mkdtempSync(path.join(os.homedir(), "exxperts-workspace-ready-"));
let server: ChildProcessWithoutNullStreams | undefined;
const serverOutput: string[] = [];

try {
	// One signed-in synthetic provider; nothing here sends a message to it.
	fs.writeFileSync(path.join(agentDir, "models.json"), JSON.stringify({
		providers: {
			"fake-claude": { name: "Fake Claude", baseUrl: "http://127.0.0.1:9", api: "anthropic-messages", models: [{ id: "claude-fake", name: "Claude Fake", input: ["text"], contextWindow: 200000, maxTokens: 32000 }] },
		},
	}, null, 2), { mode: 0o600 });
	fs.writeFileSync(path.join(agentDir, "auth.json"), JSON.stringify({ "fake-claude": { type: "api_key", key: "synthetic-claude" } }, null, 2), { mode: 0o600 });
	fs.writeFileSync(path.join(appDir, "custom-ai-profiles.json"), JSON.stringify({ version: 1, profiles: [
		{ id: "custom-fake-claude", providerId: "fake-claude", label: "Fake Claude", roomModels: ["claude-fake"], learnModel: "claude-fake", reviewMemoryModel: "claude-fake" },
	] }, null, 2), { mode: 0o600 });
	fs.writeFileSync(path.join(appDir, "persistent-agent-ai-profile.json"), JSON.stringify({ profileId: "custom-fake-claude" }, null, 2), { mode: 0o600 });

	const sharedEntry = `const hooks = await import(${JSON.stringify(pathToFileURL(path.join(webServerDir, "src", "server-hooks.js")).href)}); hooks.registerServerHooks({}); await import(${JSON.stringify(pathToFileURL(path.join(webServerDir, "src", "index.js")).href)});`;
	server = spawn(shared ? process.execPath : "npx", shared ? ["--import", pathToFileURL(path.join(repoRoot, "node_modules", "tsx", "dist", "loader.mjs")).href, "--input-type=module", "-e", sharedEntry] : ["tsx", "src/index.ts"], {
		shell: process.platform === "win32",
		...SMOKE_SERVER_SPAWN_TREE_OPTIONS,
		cwd: webServerDir,
		env: smokeHomeEnv(tempHome, { PORT: String(port), ...SMOKE_SERVER_AUTH_ENV, EXXETA_HOME: repoRoot, EXXPERTS_CODING_AGENT_DIR: agentDir, EXXETA_PERSISTENT_AGENTS_ROOT: agentsRoot }) as NodeJS.ProcessEnv,
	});
	server.stdout.on("data", (chunk) => serverOutput.push(String(chunk)));
	server.stderr.on("data", (chunk) => serverOutput.push(String(chunk)));
	await waitUntil(() => fetch(`${baseUrl}/healthz`).then((r) => r.ok).catch(() => false), "server ready");

	// The create answer: the status carries the model rows, conversation set.
	const createdRes = await authedFetch(`${baseUrl}/api/persistent-agents`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ displayName: "Api Room", userName: "Synthetic User" }) });
	assert(createdRes.status === 201, `create answers 201, got ${createdRes.status}`);
	const created = await createdRes.json() as { agent?: { agentId?: string }; status?: { models?: { conversation?: { effective?: { provider?: string; model?: string } }; memory?: unknown } } };
	const effective = created.status?.models?.conversation?.effective;
	assert(effective?.provider === "fake-claude" && effective.model === "claude-fake", `the create answer carries the conversation model, got ${JSON.stringify(created.status?.models)}`);
	assert(created.status?.models?.memory, "the create answer carries the memory row too");

	const room = created.agent?.agentId;
	assert(room, "created room has an ID");
	const configured = await authedFetch(`${baseUrl}/api/persistent-agents/${room}/workspace-default`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ root: folder, displayLabel: "Invented folder", mode: "read-only" }) });
	assert(configured.ok, `configure invented folder: ${configured.status} ${await configured.text()}`);
	const browser = await chromium.launch();
	try {
		for (const scenario of ["failure-first", "ready-first", "reconnect"] as const) {
		const readyFirst = scenario === "ready-first";
		const page = await browser.newPage();
		await page.addInitScript(observeReady);
		let releaseFailure: (() => void) | undefined;
		let failureRequested!: () => void;
		const failureHeld = new Promise<void>((resolve) => { failureRequested = resolve; });
		let releaseReady: (() => void) | undefined, releaseReplacement: (() => void) | undefined, closeFirst: (() => void) | undefined;
		let readyReceived!: () => void, replacementReceived!: () => void;
		const readyHeld = new Promise<void>((resolve) => { readyReceived = resolve; });
		const replacementHeld = new Promise<void>((resolve) => { replacementReceived = resolve; });
		await page.routeWebSocket(/\/ws\?/, (socket) => {
			const upstream = socket.connectToServer();
			socket.onMessage((message) => upstream.send(message));
			upstream.onMessage((message) => {
				const frame = JSON.parse(String(message));
				if (frame.type === "ready" && frame.persistentAgentId === room) {
					if (shared) assert(Array.isArray(frame.items) && Array.isArray(frame.pendingTransfers), "shared ready carries its conversation payload");
					if (!releaseReady) {
						releaseReady = () => socket.send(message);
						closeFirst = () => { void socket.close(); };
						readyReceived();
					} else {
						releaseReplacement = () => socket.send(message);
						replacementReceived();
					}
				} else socket.send(message);
			});
		});
		let requests = 0;
		await page.route("**/api/persistent-agents/**/workspace-files?**", async (route) => {
			requests++;
			if (requests === 1) {
				failureRequested();
				if (readyFirst) await new Promise<void>((resolve) => { releaseFailure = resolve; });
				return void await route.fulfill({ status: 503, json: { code: "box_failed", error: "Invented box failure" } });
			}
			const url = new URL(route.request().url());
			await route.fulfill({ status: 200, json: { agentId: room, conversationId: url.searchParams.get("conversationId"), root: { displayLabel: "Invented folder", basename: "invented" }, path: "", entries: [{ name: "invented.txt", relativePath: "invented.txt", kind: "file", bytes: 1, modifiedAt: "2026-01-01T00:00:00.000Z", extension: ".txt" }] } });
		});
		await page.goto(`${baseUrl}/auth/session?token=${SMOKE_AUTH_TOKEN}`);
		await page.waitForLoadState("networkidle");
		if (await page.locator(".whats-new-close").count()) await page.locator(".whats-new-close").click();
		await page.locator(".persistent-agent-card").filter({ hasText: "Api Room" }).getByRole("button", { name: /^(Enter|Resume)$/ }).click();
		await failureHeld;
		if (!readyFirst) await page.getByText("Invented box failure").waitFor({ timeout: 15000 });
		await Promise.race([readyHeld, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("room ready was not received")), 15000))]);
		if (scenario === "reconnect") {
			closeFirst!();
			await Promise.race([replacementHeld, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("replacement ready was not received")), 30000))]);
			try { releaseReady!(); } catch { /* The replaced socket may already be closed. */ }
			assert(requests === 1, "replacement socket has not authorized recovery before its ready");
			releaseReplacement!();
		} else releaseReady!();
		if (readyFirst) {
			await page.waitForFunction((id) => (window as any).lastReadyRoom === id, room);
			releaseFailure!();
		}
		await page.getByRole("button", { name: "invented.txt" }).waitFor({ timeout: 10000 });
		assert(requests === 2, `one recovery expected, got ${requests} requests`);
		await page.close();
		}
		const secondResponse = await authedFetch(`${baseUrl}/api/persistent-agents`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ displayName: "Second Room", userName: "Synthetic User" }) });
		const second = await secondResponse.json() as { agent?: { agentId?: string } };
		assert(secondResponse.ok && second.agent?.agentId, "create second invented room");
		const secondRoom = second.agent.agentId;
		const secondFolder = await authedFetch(`${baseUrl}/api/persistent-agents/${secondRoom}/workspace-default`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ root: folder, mode: "read-only" }) });
		assert(secondFolder.ok, "configure second invented room");
		const oldWindow = await browser.newPage();
		const currentWindow = await browser.newPage();
		await currentWindow.addInitScript(observeReady);
		let oldFrame: string | Buffer | undefined, currentFrame: string | Buffer | undefined;
		let currentSocket: { send(message: string | Buffer): void } | undefined;
		let gotOld!: () => void, gotCurrent!: () => void;
		const oldHeld = new Promise<void>((resolve) => { gotOld = resolve; });
		const currentHeld = new Promise<void>((resolve) => { gotCurrent = resolve; });
		await oldWindow.routeWebSocket(/\/ws\?/, (socket) => {
			const upstream = socket.connectToServer();
			socket.onMessage((message) => upstream.send(message));
			upstream.onMessage((message) => {
				const frame = JSON.parse(String(message));
				if (frame.type === "ready" && frame.persistentAgentId === room) { oldFrame = message; gotOld(); }
				else socket.send(message);
			});
		});
		await currentWindow.routeWebSocket(/\/ws\?/, (socket) => {
			const upstream = socket.connectToServer();
			socket.onMessage((message) => upstream.send(message));
			upstream.onMessage((message) => {
				const frame = JSON.parse(String(message));
				if (frame.type === "ready" && frame.persistentAgentId === secondRoom) { currentFrame = message; currentSocket = socket; gotCurrent(); }
				else socket.send(message);
			});
		});
		let currentRequests = 0;
		for (const page of [oldWindow, currentWindow]) {
			await page.route("**/api/persistent-agents/**/workspace-files?**", async (route) => {
				const url = new URL(route.request().url());
				const agentId = decodeURIComponent(url.pathname.split("/")[3]);
				if (agentId === secondRoom && ++currentRequests === 1) return void await route.fulfill({ status: 503, json: { code: "box_failed", error: "Invented box failure" } });
				await route.fulfill({ status: 200, json: { agentId, conversationId: url.searchParams.get("conversationId"), root: { displayLabel: "Invented folder", basename: "invented" }, path: "", entries: [{ name: "invented.txt", relativePath: "invented.txt", kind: "file", bytes: 1, modifiedAt: "2026-01-01T00:00:00.000Z", extension: ".txt" }] } });
			});
			await page.goto(`${baseUrl}/auth/session?token=${SMOKE_AUTH_TOKEN}`);
			await page.waitForLoadState("networkidle");
			if (await page.locator(".whats-new-close").count()) await page.locator(".whats-new-close").click();
		}
		await oldWindow.locator(".persistent-agent-card").filter({ hasText: "Api Room" }).getByRole("button", { name: /^(Enter|Resume)$/ }).click();
		await currentWindow.locator(".persistent-agent-card").filter({ hasText: "Second Room" }).getByRole("button", { name: /^(Enter|Resume)$/ }).click();
		await currentWindow.getByText("Invented box failure").waitFor({ timeout: 15000 });
		await Promise.race([Promise.all([oldHeld, currentHeld]), new Promise<never>((_, reject) => setTimeout(() => reject(new Error("both room ready frames were not received")), 15000))]);
		currentSocket!.send(oldFrame!);
		await currentWindow.waitForFunction((id) => (window as any).lastReadyRoom === id, room);
		assert(currentRequests === 1, "another window's ready cannot recover the current room");
		currentSocket!.send(currentFrame!);
		await currentWindow.getByRole("button", { name: "invented.txt" }).waitFor({ timeout: 10000 });
		assert(Number(currentRequests) === 2, "current room ready recovers once");
		await oldWindow.close();
		await currentWindow.close();
		console.log("workspace readiness recovery smoke passed");
	} finally { await browser.close(); }
} catch (error) {
	console.error(withoutSignInTokens(serverOutput.join("").slice(-6000)));
	throw error;
} finally {
	await stopSmokeServer(server);
	fs.rmSync(tempRoot, { recursive: true, force: true });
	fs.rmSync(folder, { recursive: true, force: true });
}
