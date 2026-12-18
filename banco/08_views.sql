-- Previsão: data = DDA (se conciliou) -> duplicata -> Dt Vencto; sempre no próximo dia útil.
-- Em inspeção (parcela 1 com Valor Título 0) entra com o Valor Nota e estimado = true.
create or replace view previsao with (security_invoker = true) as
select
  n.id,
  e.nome                    as empresa,
  f.codigo_erp,
  f.nome                    as fornecedor,
  n.numero_nota,
  n.prefixo_original        as prefixo,
  coalesce(tl.grupo, 'Prefixo desconhecido') as grupo,
  case
    when tl.tratamento in ('guia', 'deposito') then tl.tratamento
    else coalesce(f.forma_pagamento, 'a classificar')
  end                       as forma,
  coalesce(n.data_dda, n.venc_duplicata, n.vencimento_nota) as vencimento,
  proximo_dia_util(coalesce(n.data_dda, n.venc_duplicata, n.vencimento_nota)) as data_pagamento,
  case
    when n.valor_dda is not null                    then n.valor_dda
    when n.valor_titulo = 0 and n.parcela = 1       then n.valor_nota
    else n.valor_duplicata
  end                       as valor,
  case
    when n.data_dda is not null                     then 'conciliado com DDA'
    when n.valor_titulo = 0 and n.parcela = 1       then 'aguardando inspeção'
    else 'previsto (data do ERP)'
  end                       as situacao,
  (n.data_dda is null and n.valor_titulo = 0 and n.parcela = 1) as estimado
from notas_entrada n
join importacoes      i  on i.id  = n.importacao_id
join empresas         e  on e.id  = i.empresa_id
join fornecedores     f  on f.id  = n.fornecedor_id
left join tipos_lancamento tl on tl.id = n.tipo_id;

-- Notas aguardando inspeção, com os avisos de vencimento.
create or replace view aguardando_inspecao with (security_invoker = true) as
select
  e.nome                              as empresa,
  f.codigo_erp,
  f.nome                              as fornecedor,
  n.numero_nota,
  n.prefixo_original                  as prefixo,
  n.emissao,
  n.digitacao,
  current_date - n.digitacao          as dias_em_inspecao,
  n.vencimento_nota                   as vencimento,
  n.vencimento_nota - current_date    as dias_para_vencer,
  n.valor_nota,
  case
    when n.vencimento_nota < current_date      then 'vencida e em inspeção'
    when n.vencimento_nota <= current_date + 7 then 'vence em até 7 dias'
    else 'aguardando'
  end                                 as alerta
from notas_entrada n
join importacoes  i on i.id = n.importacao_id
join empresas     e on e.id = i.empresa_id
join fornecedores f on f.id = n.fornecedor_id
where n.valor_titulo = 0 and n.parcela = 1;

-- Prazo real de inspeção por fornecedor, aprendido com o histórico.
create or replace view prazo_inspecao with (security_invoker = true) as
select
  f.nome                                    as fornecedor,
  count(*)                                  as notas_inspecionadas,
  round(avg(h.titulo_em - h.digitacao), 1)  as dias_medio,
  max(h.titulo_em - h.digitacao)            as dias_maximo
from inspecao_historico h
join fornecedores f on f.id = h.fornecedor_id
where h.titulo_em is not null
group by f.nome
order by dias_medio desc;
