-- Plano Família: preço definido pelo dono em 2026-11-29 (R$ 49,90 por mês) e plano ativado após a revisão jurídica do Kids.
-- Sem preço anual por enquanto (price_year nulo = cobrança anual calculada pelo código como 12 x mensal; o dono pode definir um valor em /admin).
update plans set price_month = 49.90, active = true where id = 'family';
