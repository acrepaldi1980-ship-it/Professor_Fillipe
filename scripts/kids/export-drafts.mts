// Exports every Filipe Kids draft as one reading document for the reviewers (educator and theological council). Reading here is not an approval: approvals are given in /admin/kids.
import { writeFileSync } from "node:fs";
import { adminList } from "../../lib/kids/store";
import { safetyIssues } from "../../lib/kids/schema";

const items = await adminList();
const out: string[] = ["# Filipe Kids: rascunhos para revisão\n", `Gerado em ${new Date().toISOString().slice(0, 10)}. **${items.length} textos**, todos em rascunho. Para cada um: leia, anote ajustes e devolva; a aprovação oficial é dada em /admin/kids por duas pessoas diferentes (educador e conselho teológico).\n`, "**Checklist de revisão:** (1) adequado à faixa etária; (2) nada assustador nem violento nos 3-5 anos; (3) fiel ao texto bíblico; (4) sem rosto de Jesus nem representação de Deus Pai; (5) sem doutrina de uma só tradição apresentada como única; (6) linguagem simples; (7) a pergunta do jantar convida à conversa.\n"];
for (const band of ["3-5", "6-8", "9-11"]) {
  out.push(`\n---\n\n# Faixa ${band} anos\n`);
  for (const kind of ["story", "lesson"] as const) {
    out.push(`\n## ${kind === "story" ? "Histórias" : "Lições"}\n`);
    for (const c of items.filter((i) => i.band === band && i.kind === kind)) {
      const issues = safetyIssues(c.band, c.title, c.body);
      out.push(`\n### ${c.title}${c.bedtime ? " (hora de dormir)" : ""}\n`, `*Passagem:* ${c.body.source_ref} · *Status:* ${c.status}${issues.length ? ` · **ALERTAS: ${issues.join(", ")}**` : ""}\n`);
      c.body.paragraphs.forEach((p, i) => out.push(`${i + 1}. ${p}`));
      out.push(`\n**Verdade central:** ${c.body.central_truth}`, `**Versículo:** ${c.body.verse_ref} · *rima:* ${c.body.verse_rhyme}`);
      for (const ch of c.body.choices) out.push(`**Escolha:** ${ch.question} ${ch.options.map((o) => `(${o.text} → ${o.reply})`).join(" ")}`);
      out.push(`**Atividade (${c.body.activity.kind}):** ${c.body.activity.title}: ${c.body.activity.steps.join(" ")} *Materiais:* ${c.body.activity.materials.join(", ")}`);
      if (c.body.prayer) out.push(`**Oração:** ${c.body.prayer}`);
      out.push(`**Pergunta para o jantar:** ${c.body.dinner_question}`);
      if ((c.body as { adaptation_note?: string }).adaptation_note) out.push(`*Adaptação feita:* ${(c.body as { adaptation_note?: string }).adaptation_note}`);
      out.push("\n**Parecer do revisor:** ☐ aprovado  ☐ ajustar  ☐ recusar   Observações: ____________\n");
    }
  }
}
writeFileSync(process.argv[2] ?? "/tmp/kids-rascunhos.md", out.join("\n\n"));
console.log(items.length, "drafts exported");
