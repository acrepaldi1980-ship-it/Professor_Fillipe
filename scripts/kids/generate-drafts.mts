// Generates DRAFTS of Filipe Kids content: 10 stories and 10 lessons for each age band (60 drafts). They stay in status "draft": a child never sees them until an educator and the
// theological council (two different people) approve them in /admin/kids. Idempotent: a draft that already exists (same slug, band, language) is skipped.
import { generateDraft } from "../../lib/kids/generate";
import { insertDraft } from "../../lib/kids/store";
import type { Band } from "../../lib/kids/schema";

const STORIES: { topic: string; ref: string; bedtime?: boolean }[] = [
  { topic: "Deus faz o mundo", ref: "GEN.1.1-GEN.1.31" },
  { topic: "Noé e o arco-íris", ref: "GEN.6.9-GEN.9.17" },
  { topic: "Moisés no cesto", ref: "EXO.2.1-EXO.2.10" },
  { topic: "Davi e o gigante", ref: "1SA.17.32-1SA.17.50" },
  { topic: "Daniel e os leões", ref: "DAN.6.10-DAN.6.28" },
  { topic: "Jonas e o grande peixe", ref: "JON.1.1-JON.2.10" },
  { topic: "Jesus acalma a tempestade", ref: "MRK.4.35-MRK.4.41" },
  { topic: "Zaqueu e a árvore", ref: "LUK.19.1-LUK.19.10" },
  { topic: "O ovelhinha e o bom pastor", ref: "PSA.23.1-PSA.23.6", bedtime: true },
  { topic: "Jesus abraça as crianças", ref: "MRK.10.13-MRK.10.16", bedtime: true },
];
const LESSONS: { topic: string; ref: string }[] = [
  { topic: "Deus me ama", ref: "JHN.3.16-JHN.3.16" },
  { topic: "Deus cuida de mim", ref: "PSA.23.1-PSA.23.6" },
  { topic: "Amar o próximo", ref: "MAT.22.37-MAT.22.39" },
  { topic: "Ser gentil", ref: "EPH.4.32-EPH.4.32" },
  { topic: "Conversar com Deus", ref: "PHP.4.6-PHP.4.7" },
  { topic: "Honrar pai e mãe", ref: "EPH.6.1-EPH.6.3" },
  { topic: "Compartilhar", ref: "JHN.6.1-JHN.6.13" },
  { topic: "Perdoar", ref: "COL.3.13-COL.3.13" },
  { topic: "Ter coragem", ref: "JOS.1.9-JOS.1.9" },
  { topic: "Dizer obrigado", ref: "PSA.136.1-PSA.136.3" },
];
const only = process.argv[2] as Band | undefined;
let made = 0, skipped = 0, failed = 0, flagged = 0;
for (const band of (only ? [only] : (["3-5", "6-8", "9-11"] as Band[]))) {
  for (const [kind, list] of [["story", STORIES], ["lesson", LESSONS]] as const) {
    for (const it of list) {
      try {
        const d = await generateDraft({ band, kind, topic: it.topic, ref: it.ref, bedtime: "bedtime" in it ? it.bedtime : false });
        const id = await insertDraft({ kind, band, lang: "pt-BR", slug: d.slug, title: d.title, body: d.body, bedtime: "bedtime" in it ? !!it.bedtime : false });
        if (id) { made++; if (d.issues.length) flagged++; console.log(`OK ${band} ${kind} ${it.topic} :: ${d.title}${d.issues.length ? "  FLAGS " + d.issues.join(",") : ""}`); } else { skipped++; console.log(`SKIP ${band} ${kind} ${it.topic}`); }
      } catch (e) { failed++; console.log(`FAIL ${band} ${kind} ${it.topic}: ${(e as Error).message}`); }
    }
  }
}
console.log(`done: ${made} drafts made (${flagged} with safety flags), ${skipped} already there, ${failed} failed`);
