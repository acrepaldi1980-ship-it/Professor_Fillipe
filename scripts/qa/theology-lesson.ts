// Runs the first turns of a Systematic Theology lesson against the real engine (search + free models) and prints the answers.
// Usage: NODE_OPTIONS=--use-env-proxy tsx --env-file=.env.local scripts/qa/theology-lesson.ts <topicId> [lens] [--turns "msg1|msg2"]
import { createTurnDeps } from "../../lib/teacher/deps";
import { runTurn } from "../../lib/teacher/pipeline";
import { DEFAULT_BIBLE, DEFAULT_STUDENT } from "../../lib/teacher/prompts";
import { TOPIC_BY_ID } from "../../lib/knowledge/taxonomy";

(async () => {
  const [topicId, lens] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const turnsAt = process.argv.indexOf("--turns");
  const follow = turnsAt >= 0 ? process.argv[turnsAt + 1].split("|") : [];
  const topic = TOPIC_BY_ID.get(topicId);
  if (!topic) throw new Error(`unknown topic ${topicId}`);
  const deps = createTurnDeps();
  const sessionId = `qa-theo-${Date.now()}`;
  const history: { role: "user" | "assistant"; content: string }[] = [];
  const messages = [`Dê a aula sobre o tema: ${topic.name["pt-BR"]}.`, ...follow];
  for (const text of messages) {
    const t0 = Date.now();
    const r = await runTurn({ sessionId, text, student: { ...DEFAULT_STUDENT, preferred_name: "Ana", level: "intermediário" }, bible: { ...DEFAULT_BIBLE, lenses: lens ? [lens] : [] }, history, mode: "free", modeContext: { theology: { topic_id: topicId, level: "intermediate" } } }, deps);
    const words = r.response.speech.split(/\s+/).filter(Boolean).length;
    console.log(`\n=== ${text}\n(${words} palavras, ${Date.now() - t0} ms, trechos ${r.meta.retrievedChunks}, citações ${r.response.citations.length}${r.meta.degraded ? ", DEGRADADO" : ""})\n${r.response.speech}`);
    if (r.response.display_markdown && r.response.display_markdown !== r.response.speech) console.log(`--- display:\n${r.response.display_markdown.slice(0, 900)}`);
    console.log("citações:", r.response.citations.map((c) => (c.type === "bible" ? c.ref : c.work_id)).join(", "));
    history.push({ role: "user", content: text }, { role: "assistant", content: r.response.speech });
    await new Promise((x) => setTimeout(x, 5000));
  }
})().catch((e) => { console.error(e); process.exit(1); });
