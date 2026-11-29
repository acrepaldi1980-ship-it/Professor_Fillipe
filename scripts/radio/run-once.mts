import * as store from "../../lib/radio/store";
import { step } from "../../lib/radio/pipeline";
const uid = process.argv[2] ?? "test-radio-1";
await store.savePrefs({ user_id: uid, minutes: Number(process.argv[4] ?? 5), name: "Carlos", lang: "pt-BR", version_id: "por_blivre_2018" } as never);
import { localDay } from "../../lib/radio/script";
const DAY = process.argv[3] ?? localDay(new Date(), "America/Sao_Paulo");
await store.enqueue(uid, DAY, Number(process.argv[4] ?? 5));
let i = 0;
for (;;) {
  const r = await step(new Date());
  console.log(i++, JSON.stringify(r));
  if (r.status === "ready" || r.status === "failed" || (r.error && i > 6)) break;
  if (!r.worked) break;
}
const ep = await store.episodeForDay(uid, DAY);
if (ep?.script) for (const x of ep.script) console.log(`[${x.kind}] ${x.text.split(/\s+/).length}w: ${x.text.slice(0, 110)}`);
console.log(JSON.stringify({ status: ep?.status, dur: ep?.duration_s, bytes: ep?.bytes, chapters: ep?.chapters, cost: ep?.cost }, null, 1));
