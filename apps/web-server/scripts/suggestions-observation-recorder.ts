export type Observation = Readonly<{ kind: "turn" | "steer-taken" | "emission" | "write"; roomId: string; threadId: string; turnId?: string; steerId?: string; answerId?: string; type?: "answer_lifecycle" | "suggestions"; phase?: string; observedAt: number }>;
const LIMIT = 4096;
const data: Observation[] = [];
let failed = false;
export const observations: readonly Observation[] = data;
export function record(value: Omit<Observation, "observedAt">): void {
 try {
  const { kind, roomId, threadId, turnId, steerId, answerId, type, phase } = value;
  if (!["turn", "steer-taken", "emission", "write"].includes(kind) || !roomId || !threadId || typeof roomId !== "string" || typeof threadId !== "string" || data.length >= LIMIT) throw Error("invalid observation");
  if ((kind === "turn" || kind === "steer-taken") && (!turnId || !answerId || (kind === "steer-taken" && !steerId))) throw Error("invalid identity");
  if ((kind === "emission" || kind === "write") && (type !== "answer_lifecycle" && type !== "suggestions")) throw Error("invalid frame");
  if ([roomId, threadId, turnId, steerId, answerId, phase].some((v) => v !== undefined && (typeof v !== "string" || v.length > 256))) throw Error("invalid scalar");
  if ((kind === "emission" || kind === "write") && ((type === "suggestions" && !answerId) || (type === "answer_lifecycle" && (phase !== "invalidate" && phase !== "complete" || (phase === "complete" && !answerId))))) throw Error("invalid frame identity");
  data.push(Object.freeze({ observedAt: performance.now(), kind, roomId, threadId, ...(turnId === undefined ? {} : { turnId }), ...(steerId === undefined ? {} : { steerId }), ...(answerId === undefined ? {} : { answerId }), ...(type === undefined ? {} : { type }), ...(phase === undefined ? {} : { phase }) }));
 } catch { failed = true; }
}
export function observationFailed(): boolean { return failed; }
export function clearObservations(): void { data.length = 0; failed = false; }
