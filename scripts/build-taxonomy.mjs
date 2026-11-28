// Builds seed/taxonomia/*.json from the compact sources in seed/taxonomia/src/*.txt.
// Source format (fields separated by " | "):
//   @group  <id> | pt | en | es | it
//   #       <subject-id> | pt | en | es | it | sumPt | sumEn | sumEs | sumIt | level | prereqs(space-sep)
//   -       <topic-id>   | pt | en | es | it | level | verses(;) | keywords(,)
//   --      <subtopic-id>| pt | en | es | it | level | verses(;) | keywords(,)   (belongs to the last topic)
import fs from "node:fs";
import path from "node:path";

const dir = path.resolve("seed/taxonomia");
const split = (s) => s.split(" | ").map((x) => x.trim());
const list = (s, sep) => (s ?? "").split(sep).map((x) => x.trim()).filter(Boolean);
const names = (a) => ({ "pt-BR": a[0], en: a[1], es: a[2], it: a[3] });
const out = [];
const VERSION = "2026-11-28";

for (const letter of "ABCDEFGH") {
  const lines = fs.readFileSync(path.join(dir, "src", `${letter}.txt`), "utf8").split("\n").filter((l) => l.trim());
  let group = null, subject = null, topic = null, order = 0;
  for (const raw of lines) {
    if (raw.startsWith("@group ")) {
      const [h, ...r] = split(raw.slice(7).replace(/^([A-H]) \|/, "$1 |"));
      group = { id: h, name: names(r), subjects: [] };
    } else if (raw.startsWith("# ")) {
      const f = split(raw.slice(2));
      subject = {
        id: f[0], name: names(f.slice(1, 5)), summary: names(f.slice(5, 9)),
        order: ++order, minLevel: Number(f[9]) || 1, prerequisites: list(f[10], " "), topics: [],
      };
      group.subjects.push(subject);
    } else if (raw.startsWith("-- ")) {
      const f = split(raw.slice(3));
      topic.subtopics.push({ id: f[0], name: names(f.slice(1, 5)), minLevel: Number(f[5]) || 1, verses: list(f[6], ";"), keywords: list(f[7], ",") });
    } else if (raw.startsWith("- ")) {
      const f = split(raw.slice(2));
      topic = { id: f[0], name: names(f.slice(1, 5)), minLevel: Number(f[5]) || 1, verses: list(f[6], ";"), keywords: list(f[7], ","), subtopics: [] };
      subject.topics.push(topic);
    }
  }
  const file = { version: VERSION, group };
  fs.writeFileSync(path.join(dir, `${letter}.json`), JSON.stringify(file, null, 1) + "\n");
  out.push(letter);
}
console.log("built", out.join(","));
