-- Importa UM dia de digitação de UMA empresa, tudo ou nada (uma transação só).
-- O site chama: supabase.rpc('importar_dia', { p_empresa_id, p_dia, p_arquivo, p_linhas })
create or replace function importar_dia(
  p_empresa_id bigint,
  p_dia        date,
  p_arquivo    text,
  p_linhas     jsonb
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_imp   bigint;
  v_notas int;
  v_novos int;
  v_desc  int;
begin
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'Nenhuma linha para importar';
  end if;
  if exists (select 1 from jsonb_array_elements(p_linhas) l where (l->>'digitacao')::date <> p_dia) then
    raise exception 'Há linhas de outro dia de digitação neste pacote';
  end if;

  -- 1) fornecedores novos (pelo código do ERP)
  with novos as (
    insert into fornecedores (empresa_id, codigo_erp, nome)
    select distinct on ((l->>'codigo')::int) p_empresa_id, (l->>'codigo')::int, trim(l->>'nome')
    from jsonb_array_elements(p_linhas) l
    on conflict (empresa_id, codigo_erp) do nothing
    returning 1
  ) select count(*) into v_novos from novos;

  -- 2) substitui o pacote do dia (o cascade apaga as notas antigas)
  delete from importacoes where empresa_id = p_empresa_id and data_digitacao = p_dia;

  insert into importacoes (empresa_id, data_digitacao, arquivo, qtd_titulos, total_titulo, importado_por)
  select p_empresa_id, p_dia, p_arquivo, count(*), coalesce(sum((l->>'valor_titulo')::numeric), 0),
         coalesce(auth.jwt() ->> 'email', auth.jwt() ->> 'sub', 'desconhecido')
  from jsonb_array_elements(p_linhas) l
  returning id into v_imp;

  -- 3) as notas, já ligadas ao fornecedor e ao tipo (pelo número do Mod)
  insert into notas_entrada (importacao_id, fornecedor_id, tipo_id, prefixo_original, numero_nota,
    emissao, digitacao, vencimento_nota, venc_duplicata, valor_duplicata, valor_nota, valor_titulo,
    ipi, pis, inss, irrf, csll, cofins, iss, parcela)
  select v_imp, f.id, t.id, l->>'mod', l->>'nota',
         (l->>'emissao')::date, p_dia, (l->>'dt_vencto')::date, (l->>'venc_dupl')::date,
         coalesce((l->>'vlr_dupl')::numeric, 0), coalesce((l->>'valor_nota')::numeric, 0),
         coalesce((l->>'valor_titulo')::numeric, 0),
         coalesce((l->>'ipi')::numeric, 0),  coalesce((l->>'pis')::numeric, 0),
         coalesce((l->>'inss')::numeric, 0), coalesce((l->>'irrf')::numeric, 0),
         coalesce((l->>'csll')::numeric, 0), coalesce((l->>'cofins')::numeric, 0),
         coalesce((l->>'iss')::numeric, 0),
         coalesce((l->>'parcela')::smallint, 1)
  from jsonb_array_elements(p_linhas) l
  join fornecedores f on f.empresa_id = p_empresa_id and f.codigo_erp = (l->>'codigo')::int
  left join tipos_lancamento t on t.empresa_id = p_empresa_id and t.codigo_mod = l->>'mod';
  get diagnostics v_notas = row_count;

  select count(*) into v_desc
  from jsonb_array_elements(p_linhas) l
  where not exists (select 1 from tipos_lancamento t
                    where t.empresa_id = p_empresa_id and t.codigo_mod = l->>'mod');

  return jsonb_build_object('importacao_id', v_imp, 'notas', v_notas,
                            'fornecedores_novos', v_novos, 'prefixos_desconhecidos', v_desc);
end $$;

revoke all on function importar_dia(bigint, date, text, jsonb) from public, anon;
grant execute on function importar_dia(bigint, date, text, jsonb) to authenticated;
