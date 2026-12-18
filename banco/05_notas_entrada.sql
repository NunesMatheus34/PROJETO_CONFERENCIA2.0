-- Uma linha por duplicata do RCO0408R. parcela 1 = linha principal da nota; 2, 3... = linhas de continuação.
-- Valor Título 0 na parcela 1 = nota aguardando inspeção na chegada.
create table if not exists notas_entrada (
  id               bigint generated always as identity primary key,
  importacao_id    bigint not null references importacoes(id) on delete cascade,
  fornecedor_id    bigint not null references fornecedores(id),
  tipo_id          bigint references tipos_lancamento(id),
  prefixo_original text   not null,
  numero_nota      text   not null,
  emissao          date,
  digitacao        date   not null,
  vencimento_nota  date,
  venc_duplicata   date,
  valor_duplicata  numeric(14,2) not null default 0,
  valor_nota       numeric(14,2) not null default 0,
  valor_titulo     numeric(14,2) not null default 0,
  ipi    numeric(14,2) not null default 0,
  pis    numeric(14,2) not null default 0,
  inss   numeric(14,2) not null default 0,
  irrf   numeric(14,2) not null default 0,
  csll   numeric(14,2) not null default 0,
  cofins numeric(14,2) not null default 0,
  iss    numeric(14,2) not null default 0,
  parcela          smallint not null default 1,
  -- preenchidos pela conciliação com o DDA (etapa futura)
  data_dda       date,
  valor_dda      numeric(14,2),
  conciliado_em  timestamptz,
  constraint notas_entrada_titulo_unico
    unique (importacao_id, fornecedor_id, numero_nota, venc_duplicata, valor_duplicata, parcela)
);
