import fs from "node:fs";
import { ModelRegistry } from "@exxeta/exxperts-runtime";

const originalFind = ModelRegistry.prototype.find;
ModelRegistry.prototype.find = function(provider, modelId) {
 const marker = process.env.T24_MISSING_MODEL_MARKER;
 if (marker && fs.existsSync(marker)) {
  const missing = JSON.parse(fs.readFileSync(marker, "utf8"));
  if (provider === missing.provider && modelId === missing.model) return undefined;
 }
 return originalFind.call(this, provider, modelId);
};

// Inject only an unreachable malformed profile at the producer's existing input seam.
import * as nodeModule from "node:module";
import assert from "node:assert/strict";
const target = new URL("../src/room-socket.ts", import.meta.url).href;
(globalThis as any).__t24Profile = (profile: any) => {
 const marker = process.env.T24_MISSING_MODEL_MARKER;
 if (!marker || !fs.existsSync(marker)) return profile;
 const fixture = JSON.parse(fs.readFileSync(marker, "utf8"));
 if (fixture.mismatch && profile?.providerId === fixture.provider) return { ...profile, processes: { ...profile.processes, absorb: { provider: fixture.mismatch, model: "synthetic-wrong-provider-model" } } };
 return profile;
};
let targetLoads = 0;
(nodeModule as any).registerHooks({ load(url: string, context: unknown, next: (url: string, context: unknown) => any) {
 const result = next(url, context);
 if (url !== target) return result;
 assert.equal(++targetLoads, 1);
 assert.equal(result.format, "module");
 assert.equal(typeof result.source, "string");
 const source = result.source as string;
 const anchor = "const profile=getAvailablePersistentAgentAiProfiles().find(entry=>entry.providerId===provider);";
 assert.equal(source.split(anchor).length, 2);
 const replacement = "const profile=globalThis.__t24Profile(getAvailablePersistentAgentAiProfiles().find(entry=>entry.providerId===provider));";
 const modified = source.replace(anchor, replacement);
 assert.equal(modified.replace(replacement, anchor), source);
 return { ...result, source: modified };
}});
