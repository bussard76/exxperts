import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SMOKE_AUTH_HEADERS, SMOKE_SERVER_AUTH_ENV } from "./smoke-server-process.js";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "workspace-markdown-box-"));
const folder = path.join(home, "workspace");
fs.mkdirSync(folder);
const file = path.join(folder, "notes.md");
fs.writeFileSync(file, "original\n");
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.EXXETA_PERSISTENT_AGENTS_ROOT = path.join(home, "agents");
Object.assign(process.env, SMOKE_SERVER_AUTH_ENV);
const appDir = path.join(home, ".exxperts", "app");
fs.mkdirSync(appDir, { recursive: true });
fs.writeFileSync(path.join(appDir, "openai-compatible-ai-profile.json"), JSON.stringify({ profileId: "openai-compatible", providerId: "openai-compatible", label: "Synthetic Gateway", roomModels: [{ modelId: "invented" }], maintenanceModel: "invented" }));
fs.writeFileSync(path.join(appDir, "persistent-agent-ai-profile.json"), JSON.stringify({ profileId: "openai-compatible" }));
const { app } = await import("../src/server-app.js");
await import("../src/server-hooks.js");
await import("../src/room-settings-routes.js");
const { createPersistentAgentFromScaffoldInput, writePersistentAgentThread } = await import("../src/persistent-agents.js");
const { createPersistentRoomDefaultCapabilityPolicy, writePersistentRoomDefaultCapabilityPolicy } = await import("../src/persistent-room-workspace-policy.js");
const { setRoomBoxForTests } = await import("../src/room-box/box-available.js");
const { ProgramEnded } = await import("../src/room-box/box-files.js");
const { persistentRoomLiveSessions, registerWorkspaceBox } = await import("../src/room-live-sessions.js");
try {
	const id = createPersistentAgentFromScaffoldInput({ displayName: "Invented Room", userName: "Example", preferredUserAddress: "Example" }).agent.id;
	writePersistentAgentThread(id, "invented-thread", { state: "standby", origin: "home", model: { provider: "openai-compatible", model: "invented", label: "Invented" }, items: [] });
	writePersistentRoomDefaultCapabilityPolicy(createPersistentRoomDefaultCapabilityPolicy({ agentId: id, root: folder, repoRoot: process.cwd(), displayLabel: "Invented" }));
	setRoomBoxForTests({ platform: "darwin", windows: null });
	const owner = { connectionId: "owner", conversationId: "invented-thread" } as any;
	persistentRoomLiveSessions.set(id, owner);
	let unknown = false, writes = 0;
	const box = { spills: () => [], ownTemp: () => undefined, runFileProgram: async (call: { request: string }) => {
		const request = JSON.parse(call.request);
		const worker = fileURLToPath(new URL("../src/room-box/file-worker.mjs", import.meta.url));
		const result = spawnSync(process.execPath, [worker], { input: call.request });
		assert.equal(result.status, 0);
		if (request.op === "write") { writes++; if (unknown) throw new ProgramEnded("time"); }
		return { output: result.stdout, ended: "exit code 0", errorOutput: result.stderr };
	} } as any;
	const remove = registerWorkspaceBox(id, "invented-thread", box, owner);
	try {
		const url = `/api/persistent-agents/${id}/workspace-markdown?conversationId=invented-thread&path=notes.md`;
		const read = await app.inject({ method: "GET", url, headers: SMOKE_AUTH_HEADERS });
		assert.equal(read.statusCode, 200, read.body);
		unknown = true;
		const put = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "saved\n", revision: read.json().revision } });
		assert.equal(put.statusCode, 503, put.body);
		assert.equal(put.json().code, "write_outcome_unknown");
		assert.equal(writes, 1);
		assert.equal(fs.readFileSync(file, "utf8"), "saved\n");
		assert.equal("revision" in put.json(), false);
	} finally { remove(); persistentRoomLiveSessions.delete(id); }
} finally { setRoomBoxForTests(null); await app.close(); fs.rmSync(home, { recursive: true, force: true }); }
