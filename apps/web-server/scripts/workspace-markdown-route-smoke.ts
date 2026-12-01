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
let roomUsesShelf = true;
registerServerHooks({ roomFilesAreTheFolder: () => roomUsesShelf });
const { app } = await import("../src/server-app.js");
await import("../src/room-settings-routes.js");
const { createPersistentAgentFromScaffoldInput, writePersistentAgentThread } = await import("../src/persistent-agents.js");
const { persistentRoomShelfDirPath } = await import("../src/persistent-room-shelf.js");
const { createPersistentRoomDefaultCapabilityPolicy, writePersistentRoomDefaultCapabilityPolicy } = await import("../src/persistent-room-workspace-policy.js");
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
	const malformed = Buffer.concat([Buffer.from('{"content":"'), Buffer.from([0xff]), Buffer.from(`","revision":"${save.json().revision}"}`)]);
	const invalid = await app.inject({ method: "PUT", url, headers: { ...SMOKE_AUTH_HEADERS, "content-type": "application/json" }, payload: malformed });
	assert.equal(invalid.statusCode, 415, invalid.body);
	assert.equal(fs.readFileSync(file, "utf8"), "# Saved\n");
	for (const [content, status, code] of [["a\0b", 415, "binary_content"], ["x".repeat(131073), 413, "file_too_large"], ["\ud800", 415, "invalid_encoding"]] as const) {
		const rejected = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content, revision: save.json().revision } });
		assert.equal(rejected.statusCode, status, rejected.body);
		assert.equal(rejected.json().code, code);
		assert.equal(fs.readFileSync(file, "utf8"), "# Saved\n");
	}
	for (const invalidPath of ["../notes.md", "/notes.md", "folder/../notes.md"]) {
		const rejected = await app.inject({ method: "GET", url: `/api/persistent-agents/${room}/workspace-markdown?conversationId=invented-thread&path=${encodeURIComponent(invalidPath)}`, headers: SMOKE_AUTH_HEADERS });
		assert.equal(rejected.statusCode, 400, rejected.body);
	}
	fs.symlinkSync(file, path.join(shelf, "linked.md"));
	const linked = await app.inject({ method: "GET", url: url.replace("notes.md", "linked.md"), headers: SMOKE_AUTH_HEADERS });
	assert.equal(linked.statusCode, 403, linked.body);
	fs.writeFileSync(path.join(shelf, "invalid.md"), Buffer.from([0xff]));
	const invalidFile = await app.inject({ method: "GET", url: url.replace("notes.md", "invalid.md"), headers: SMOKE_AUTH_HEADERS });
	assert.equal(invalidFile.statusCode, 415, invalidFile.body);
	fs.writeFileSync(path.join(shelf, "invalid.md"), Buffer.from([0x61, 0x00, 0x62]));
	const binaryFile = await app.inject({ method: "GET", url: url.replace("notes.md", "invalid.md"), headers: SMOKE_AUTH_HEADERS });
	assert.equal(binaryFile.statusCode, 415, binaryFile.body);
	const max = "\u0001".repeat(131072);
	const maxWrite = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: max, revision: save.json().revision } });
	assert.equal(maxWrite.statusCode, 200, maxWrite.body);
	assert.equal(fs.readFileSync(file, "utf8"), max);
	const beforeRace = fs.statSync(file);
	const originalOpenForRace = fs.promises.open;
	let raced = false;
	(fs.promises as any).open = async (...args: Parameters<typeof fs.promises.open>) => {
		const handle = await originalOpenForRace(...args);
		if (String(args[0]).includes("/.edit") && args[1] === "wx") {
			const sync = handle.sync.bind(handle);
			handle.sync = async () => {
				await sync();
				fs.writeFileSync(file, "outside edit\n");
				raced = true;
			};
		}
		return handle;
	};
	let race: Awaited<ReturnType<typeof app.inject>>;
	try {
		race = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "must not overwrite", revision: maxWrite.json().revision } });
	} finally { (fs.promises as any).open = originalOpenForRace; }
	assert.ok(raced, "an outside edit occurs after the temporary file is ready");
	assert.equal(race.statusCode, 409, race.body);
	assert.equal(race.json().code, "revision_conflict");
	const afterRace = await app.inject({ method: "GET", url, headers: SMOKE_AUTH_HEADERS });
	assert.equal(race.json().currentRevision, afterRace.json().revision);
	assert.equal(fs.readFileSync(file, "utf8"), "outside edit\n");
	assert.equal(fs.statSync(file).ino, beforeRace.ino);
	const restored = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: max, revision: afterRace.json().revision } });
	assert.equal(restored.statusCode, 200, restored.body);
	assert.notEqual(fs.statSync(file).ino, beforeRace.ino, "a successful shelf save atomically replaces the inode");
	assert.equal(fs.statSync(file).mode & 0o777, beforeRace.mode & 0o777);
	const originalOpen = fs.promises.open;
	let collision = "";
	(fs.promises as any).open = async (...args: Parameters<typeof fs.promises.open>) => {
		if (String(args[0]).includes("/.edit") && args[1] === "wx") {
			collision = String(args[0]);
			fs.writeFileSync(collision, "invented pre-existing file", { flag: "wx" });
			throw Object.assign(new Error("collision"), { code: "EEXIST" });
		}
		return originalOpen(...args);
	};
	try {
		const blocked = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "must not save", revision: restored.json().revision } });
		assert.ok(blocked.statusCode >= 400, blocked.body);
	} finally { (fs.promises as any).open = originalOpen; }
	assert.ok(collision, "the temporary-name collision was exercised");
	assert.equal(fs.readFileSync(collision, "utf8"), "invented pre-existing file", "cleanup must not delete another attempt's file");
	assert.equal(fs.readFileSync(file, "utf8"), max);
	const hostFolder = path.join(home, "host-workspace");
	fs.mkdirSync(hostFolder);
	const hostFile = path.join(hostFolder, "notes.md");
	fs.writeFileSync(hostFile, "host original\n", { mode: 0o640 });
	roomUsesShelf = false;
	writePersistentRoomDefaultCapabilityPolicy(createPersistentRoomDefaultCapabilityPolicy({ agentId: room, root: hostFolder, repoRoot: process.cwd(), displayLabel: "Invented host folder" }));
	const hostRead = await app.inject({ method: "GET", url, headers: SMOKE_AUTH_HEADERS });
	assert.equal(hostRead.statusCode, 200, hostRead.body);
	const hostBefore = fs.statSync(hostFile);
	const hostSaved = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "host saved\n", revision: hostRead.json().revision } });
	assert.equal(hostSaved.statusCode, 200, hostSaved.body);
	assert.equal(fs.readFileSync(hostFile, "utf8"), "host saved\n");
	assert.notEqual(fs.statSync(hostFile).ino, hostBefore.ino);
	assert.equal(fs.statSync(hostFile).mode & 0o777, hostBefore.mode & 0o777);
	const hostStale = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "stale host write", revision: hostRead.json().revision } });
	assert.equal(hostStale.statusCode, 409, hostStale.body);
	assert.equal(hostStale.json().currentRevision, hostSaved.json().revision);
	assert.equal(fs.readFileSync(hostFile, "utf8"), "host saved\n");
	fs.chmodSync(hostFile, 0o440);
	const hostDenied = await app.inject({ method: "PUT", url, headers: SMOKE_AUTH_HEADERS, payload: { content: "denied host write", revision: hostSaved.json().revision } });
	assert.ok(hostDenied.statusCode >= 400, hostDenied.body);
	assert.equal(fs.readFileSync(hostFile, "utf8"), "host saved\n");
	assert.equal(fs.statSync(hostFile).mode & 0o777, 0o440);
} finally {
	await app.close();
	fs.rmSync(home, { recursive: true, force: true });
}
