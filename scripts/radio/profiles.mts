// Three test profiles (different language, length, path and due cards) → three different episodes, each coherent with its path. Script only (no voice).
import { composeEpisode } from "../../lib/radio/compose";
import { getPath, nextDayOf } from "../../lib/paths/data";

const path = (id: string, done: number) => { const p = getPath(id)!; const d = nextDayOf(p, done)!; return { ref: d.ref, title: d.title, goal: d.goal }; };
const profiles = [
  { name: "Ana", lang: "pt-BR" as const, versionId: "por_blivre_2018", minutes: 5 as const, kind: "weekday" as const, reading: path("at30", 2), dueCards: [{ question: "O que Deus prometeu a Abraão?", answer: "Fazer dele uma grande nação e abençoar todas as famílias da terra." }] },
  { name: "John", lang: "en" as const, versionId: "eng_web", minutes: 10 as const, kind: "weekday" as const, reading: path("paulo14", 3), dueCards: [] },
  { name: "Marco", lang: "it" as const, versionId: "ita_riveduta_1927", minutes: 5 as const, kind: "sunday" as const, reading: { ref: "PSA.122.1-PSA.122.9", title: "Andiamo alla casa del Signore" }, dueCards: [] },
];
for (const p of profiles) {
  try {
    const c = await composeEpisode({ ...p, weekTitles: [] });
    const words = c.segments.reduce((n, s) => n + s.text.split(/\s+/).length, 0);
    console.log(`\n=== ${p.name} ${p.lang} ${p.minutes}min ${p.kind} :: ${p.reading.title} (${p.reading.ref}) → ${words} words, ${c.segments.length} pieces, verification ${JSON.stringify(c.verification)}`);
    for (const s of c.segments.filter((x, i) => i < 3 || x.kind === "question")) console.log(`  [${s.kind}] ${s.text.slice(0, 150)}`);
  } catch (e) { console.log(`\n=== ${p.name}: FAILED ${(e as Error).message}`); }
}
