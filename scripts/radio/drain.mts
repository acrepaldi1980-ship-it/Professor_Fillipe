// Works through the radio queue from this machine (the same code the nightly job runs): useful to repair an episode that got stuck.
import { step } from "../../lib/radio/pipeline";
for (let i = 0; i < 60; i++) {
  const r = await step(new Date());
  console.log(i, JSON.stringify(r));
  if (!r.worked || r.status === "ready" || r.status === "failed") { if (!r.worked) break; }
  if (r.error && i > 3) break;
}
