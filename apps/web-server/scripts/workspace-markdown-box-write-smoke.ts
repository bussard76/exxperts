import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const home = fs.mkdtempSync(path.join(os.tmpdir(), "markdown-box-write-"));
process.env.HOME = home;
process.env.USERPROFILE = home;
const folder = path.join(home, "workspace");
fs.mkdirSync(folder);
const { BoxFiles } = await import("../src/room-box/box-files.js");
const { createPersistentRoomCapabilityPolicy } = await import("../src/persistent-room-workspace-policy.js");
const { fencePath, roomFence } = await import("../src/room-files.js");
const file = path.join(folder, "notes.md");
fs.writeFileSync(file, "original\n");
const policy = createPersistentRoomCapabilityPolicy({ agentId: "invented", conversationId: "invented-thread", repoRoot: process.cwd(), root: folder, workspaceAccessMode: "localFiles", source: "manual" });
const fence = roomFence(policy, () => []);
let calls = 0;
const box = {
	spills: () => [], ownTemp: () => undefined,
	runFileProgram: async (call: { request: string }) => {
		calls++;
		const worker = fileURLToPath(new URL("../src/room-box/file-worker.mjs", import.meta.url));
		const result = spawnSync(process.execPath, [worker], { input: call.request });
		assert.equal(result.status, 0, String(result.stderr));
		return { output: result.stdout, ended: "exit code 0", errorOutput: result.stderr };
	},
} as any;
try {
	const files = new BoxFiles(box, fence);
	const target = { ...fencePath(fence, "notes.md", "write"), stat: fs.statSync(file) };
	const staleRevision = `sha256:${createHash("sha256").update("older\n").digest("hex")}`;
	const result = await (files.write as any)(target, "notes.md", "new\n", true, undefined, { revision: staleRevision }).then(() => "success", (error: any) => error.code);
	assert.equal(result, "revision_conflict");
	assert.equal(fs.readFileSync(file, "utf8"), "original\n");
	assert.equal(calls, 1);
	const revision = `sha256:${createHash("sha256").update("original\n").digest("hex")}`;
	const before = fs.statSync(file);
	const saved = await (files.write as any)(target, "notes.md", "saved\n", true, undefined, { revision });
	assert.equal(saved.revision, `sha256:${createHash("sha256").update("saved\n").digest("hex")}`);
	assert.equal(fs.readFileSync(file, "utf8"), "saved\n");
	assert.equal(fs.statSync(file).ino, before.ino);
	assert.equal(fs.statSync(file).mode, before.mode);
	const invalid = await (files.write as any)(target, "notes.md", "\ud800", true, undefined, { revision: saved.revision }).then(() => "success", (error: any) => error.code);
	assert.notEqual(invalid, "success");
	assert.equal(fs.readFileSync(file, "utf8"), "saved\n");
	const replacement = path.join(folder, "replacement.md");
	fs.writeFileSync(replacement, "saved\n");
	const captured = { ...fencePath(fence, "notes.md", "write"), stat: fs.statSync(file) };
	fs.renameSync(replacement, file);
	const changed = await (files.write as any)(captured, "notes.md", "wrong\n", true, undefined, { revision: saved.revision }).then(() => "success", (error: any) => error.code);
	assert.notEqual(changed, "success", "replacement since fencing must not be modified");
	assert.equal(fs.readFileSync(file, "utf8"), "saved\n");
	const fresh = { ...fencePath(fence, "notes.md", "write"), stat: fs.statSync(file) };
	fs.chmodSync(file, 0o444);
	const denied = await (files.write as any)(fresh, "notes.md", "denied\n", true, undefined, { revision: saved.revision }).then(() => "success", (error: any) => error.code);
	assert.notEqual(denied, "success", "original must be opened for writing before truncation");
	assert.equal(fs.readFileSync(file, "utf8"), "saved\n");
	fs.chmodSync(file, 0o644);
	fs.unlinkSync(file);
	const missing = await (files.write as any)(fresh, "notes.md", "created\n", true, undefined, { revision: saved.revision }).then(() => "success", (error: any) => error.code);
	assert.notEqual(missing, "success");
	assert.equal(fs.existsSync(file), false);
	fs.symlinkSync(replacement, file);
	const linked = await (files.write as any)(fresh, "notes.md", "linked\n", true, undefined, { revision: saved.revision }).then(() => "success", (error: any) => error.code);
	assert.notEqual(linked, "success");
	fs.unlinkSync(file);
	await files.write(fencePath(fence, "notes.md", "write"), "notes.md", "legacy\n", true);
	assert.equal(fs.readFileSync(file, "utf8"), "legacy\n");
} finally {
	fs.rmSync(home, { recursive: true, force: true });
}
