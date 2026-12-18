-- O "pacote" de cada dia de digitação: um por empresa por dia. Reimportar o dia substitui o pacote.
create table if not exists importacoes (
  id             bigint generated always as identity primary key,
  empresa_id     bigint not null references empresas(id),
  data_digitacao date   not null,
  arquivo        text   not null,
  qtd_titulos    int    not null check (qtd_titulos >= 0),
  total_titulo   numeric(14,2) not null,
  importado_em   timestamptz not null default now(),
  importado_por  text   not null,
  unique (empresa_id, data_digitacao)
);
