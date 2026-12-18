-- Duas portas: GRANT (pode tocar na tabela) + RLS (quais linhas).
-- Os claims vêm do login do Firebase (ferramentas/acesso-supabase/marcar-usuarios.mjs): role, provisao, adm.
alter table empresas           enable row level security;
alter table tipos_lancamento   enable row level security;
alter table fornecedores       enable row level security;
alter table importacoes        enable row level security;
alter table notas_entrada      enable row level security;
alter table feriados           enable row level security;
alter table inspecao_historico enable row level security;

grant select, insert, update, delete
  on empresas, tipos_lancamento, feriados,
     fornecedores, importacoes, notas_entrada, inspecao_historico
  to authenticated;
grant select on previsao, aguardando_inspecao, prazo_inspecao to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on function proximo_dia_util(date) to authenticated;
revoke all on all tables in schema public from anon;

-- cadastros: quem tem Provisão lê; só o adm grava
drop policy if exists "provisao le" on empresas;
create policy "provisao le" on empresas         for select to authenticated using ((auth.jwt() ->> 'provisao') = 'true');
drop policy if exists "adm grava" on empresas;
create policy "adm grava"   on empresas         for all    to authenticated using ((auth.jwt() ->> 'adm') = 'true') with check ((auth.jwt() ->> 'adm') = 'true');
drop policy if exists "provisao le" on tipos_lancamento;
create policy "provisao le" on tipos_lancamento for select to authenticated using ((auth.jwt() ->> 'provisao') = 'true');
drop policy if exists "adm grava" on tipos_lancamento;
create policy "adm grava"   on tipos_lancamento for all    to authenticated using ((auth.jwt() ->> 'adm') = 'true') with check ((auth.jwt() ->> 'adm') = 'true');
drop policy if exists "provisao le" on feriados;
create policy "provisao le" on feriados         for select to authenticated using ((auth.jwt() ->> 'provisao') = 'true');
drop policy if exists "adm grava" on feriados;
create policy "adm grava"   on feriados         for all    to authenticated using ((auth.jwt() ->> 'adm') = 'true') with check ((auth.jwt() ->> 'adm') = 'true');

-- importação do dia: quem tem Provisão lê e grava
drop policy if exists "provisao usa" on fornecedores;
create policy "provisao usa" on fornecedores       for all to authenticated using ((auth.jwt() ->> 'provisao') = 'true') with check ((auth.jwt() ->> 'provisao') = 'true');
drop policy if exists "provisao usa" on importacoes;
create policy "provisao usa" on importacoes        for all to authenticated using ((auth.jwt() ->> 'provisao') = 'true') with check ((auth.jwt() ->> 'provisao') = 'true');
drop policy if exists "provisao usa" on notas_entrada;
create policy "provisao usa" on notas_entrada      for all to authenticated using ((auth.jwt() ->> 'provisao') = 'true') with check ((auth.jwt() ->> 'provisao') = 'true');
drop policy if exists "provisao usa" on inspecao_historico;
create policy "provisao usa" on inspecao_historico for all to authenticated using ((auth.jwt() ->> 'provisao') = 'true') with check ((auth.jwt() ->> 'provisao') = 'true');
