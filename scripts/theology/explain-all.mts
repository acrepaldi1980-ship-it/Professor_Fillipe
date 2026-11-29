// Writes (and keeps in the shared cache) the explanation of every Systematic Theology topic, in the languages given. Idempotent: topics that already have one are skipped.
// Usage: npx tsx --env-file=.env.local scripts/theology/explain-all.mts pt-BR en es it
import { cachedExplain, writeExplain } from "../../lib/theology/explain";
import { TOPICS } from "../../lib/knowledge/taxonomy";
import type { Lang } from "../../lib/i18n/languages";

const langs = (process.argv.slice(2).length ? process.argv.slice(2) : ["pt-BR"]) as Lang[];
const order = [...TOPICS].sort((a, b) => Number(!!a.parentId) - Number(!!b.parentId)); // main topics first
let ok = 0, skip = 0, fail = 0;
for (const lang of langs) {
  for (const t of order) {
    if (await cachedExplain(t.id, lang)) { skip++; continue; }
    const t0 = Date.now();
    let ex = await writeExplain(t.id, lang).catch(() => null);
    if (!ex) { await new Promise((r) => setTimeout(r, 30000)); ex = await writeExplain(t.id, lang).catch(() => null); if (!ex) await new Promise((r) => setTimeout(r, 60000)); }
    if (ex) { ok++; console.log(`OK   ${lang} ${t.id} (${Date.now() - t0} ms)`); } else { fail++; console.log(`FAIL ${lang} ${t.id}`); }
    await new Promise((r) => setTimeout(r, 1500));
  }
  console.log(`== ${lang}: ${ok} written, ${skip} already there, ${fail} failed so far`);
}
console.log(`done: ${ok} written, ${skip} skipped, ${fail} failed`);
