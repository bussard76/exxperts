import fs from "node:fs";
import { installObservationLoader } from "./suggestions-observation-loader.js";
import { observations, observationFailed } from "./suggestions-observation-recorder.js";

const loader = installObservationLoader();
const target = process.env.LONG_ANSWER_OBSERVATIONS!;
const timer = setInterval(() => {
 if (observations.some((entry) => entry.phase === "complete")) loader.verify();
 fs.writeFileSync(target, JSON.stringify({ origin: performance.timeOrigin, observations, failed: observationFailed() }));
}, 10);
timer.unref();
