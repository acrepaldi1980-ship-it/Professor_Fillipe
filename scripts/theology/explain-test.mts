import { writeExplain, cachedExplain } from "../../lib/theology/explain";
const [topic = "resurrection-of-christ", lang = "pt-BR"] = process.argv.slice(2);
const t0 = Date.now();
const ex = await writeExplain(topic, lang as "pt-BR");
console.log(topic, lang, ex ? "OK" : "FALHOU", Date.now() - t0, "ms");
if (ex) { console.log(ex.intro, "\n"); for (const s of ex.sections) console.log("##", s.heading, s.refs.join(","), "\n" + s.body.slice(0, 260) + "…\n"); console.log("VIEWS", ex.views.map((v) => v.label).join(" | ")); console.log("KEY", ex.key_points.join(" | ")); }
console.log("cache:", !!(await cachedExplain(topic, lang as "pt-BR")));
