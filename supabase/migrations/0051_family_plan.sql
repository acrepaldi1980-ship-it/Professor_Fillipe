-- Plano Família (Prompt 4.6): um adulto + até 4 perfis infantis no Filipe Kids. Mesmos recursos do Premium para o adulto.
-- O PREÇO É DECISÃO DO DONO: a linha nasce INATIVA e com preço 0. Defina o preço e ative em /admin (planos) depois da revisão jurídica (docs/KIDS_COMPLIANCE.md).
insert into plans (id, name, price_month, price_year, limits, features, active) values
  ('family', 'Família', 0, null,
   '{"voice_minutes_day":240,"text_messages_day":null,"illustrations_day":30,"lessons_month":null,"deepen_month":null,"kid_profiles":4}',
   '{"sermon":true,"pdf_export":true,"deepen":"full","trial_days":0,"kids":true}', false)
on conflict (id) do nothing;
