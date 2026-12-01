import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SMOKE_AUTH_HEADERS, SMOKE_SERVER_AUTH_ENV } from "./smoke-server-process.js";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "workspace-markdown-route-"));
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.EXXETA_PERSISTENT_AGENTS_ROOT = path.join(home, "agents");
Object.assign(process.env, SMOKE_SERVER_AUTH_ENV);
const appDir = path.join(home, ".exxperts", "app");
fs.mkdirSync(appDir, { recursive: true });
fs.writeFileSync(path.join(appDir, "openai-compatible-ai-profile.json"), JSON.stringify({ profileId: "openai-compatible", providerId: "openai-compatible", label: "Synthetic Gateway", roomModels: [{ modelId: "invented" }], maintenanceModel: "invented" }));
fs.writeFileSync(path.join(appDir, "persistent-agent-ai-profile.json"), JSON.stringify({ profileId: "openai-compatible" }));
const { registerServerHooks } = await import("../src/server-hooks.js");
registerServerHooks({ roomFilesAreTheFolder: () => true });
const { app } = await import("../src/server-app.js");
await import("../src/room-settings-routes.js");
const { createPersistentAgentFromScaffoldInput, writePersistentAgentThread } = await import("../src/persistent-agents.js");
const { persistentRoomShelfDirPath } = await import("../src/persistent-room-shelf.js");
try {
	const room = createPersistentAgentFromScaffoldInput({ displayName: "Invented Room", userName: "Example", preferredUserAddress: "Example" }).agent.id;
	writePersistentAgentThread(room, "invented-thread", { state: "standby", origin: "home", model: { provider: "openai-compatible", model: "invented", label: "Invented" }, items: [] });
	const shelf = persistentRoomShelfDirPath(room);
	fs.mkdirSync(shelf, { recursive: true });
	const file = path.join(shelf, "notes.md");
	fs.writeFileSync(file, "# Invented\r\n");
	const url = `/api/persistent-agents/${room}/workspace-markdown?conversationId=invented-thread&path=notes.md`;
	const read = await app.inject({ method: "GET", url, headers: SMOKE_AUTH_HEADERS });
	assert.equal(read.statusCode, 200, read.body);
	assert.equal(read.json().content, "# Invented\r\n");
	assert.match(read.json().revision, /^sha256:[0-9a-f]{64}$/);
	const revision = read.json().revision;
	const save = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "# Saved\n", revision } });
	assert.equal(save.statusCode, 200, save.body);
	assert.equal(fs.readFileSync(file, "utf8"), "# Saved\n");
	const stale = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "# Stale\n", revision } });
	assert.equal(stale.statusCode, 409, stale.body);
	assert.equal(stale.json().code, "revision_conflict");
	assert.equal(stale.json().currentRevision, save.json().revision);
	assert.equal(fs.readFileSync(file, "utf8"), "# Saved\n");
} finally {
	await app.close();
	fs.rmSync(home, { recursive: true, force: true });
}
