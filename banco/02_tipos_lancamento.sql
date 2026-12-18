-- O que cada prefixo significa e como entra na previsão.
-- codigo_mod = o número que vem na coluna "Mod" do RCO0408R (ex.: CM55 -> '55').
create table if not exists tipos_lancamento (
  id             bigint generated always as identity primary key,
  empresa_id     bigint not null references empresas(id),
  prefixo        text   not null,
  codigo_mod     text,
  descricao      text   not null,
  grupo          text   not null,
  tratamento     text   not null check (tratamento in ('fornecedor', 'guia', 'deposito')),
  entra_previsao boolean not null default true,
  unique (empresa_id, prefixo)
);

create unique index if not exists tipos_lancamento_empresa_mod
  on tipos_lancamento (empresa_id, codigo_mod) where codigo_mod is not null;
