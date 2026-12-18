-- Um cadastro por código do ERP em cada empresa. forma_pagamento vazio = "a classificar".
create table if not exists fornecedores (
  id              bigint generated always as identity primary key,
  empresa_id      bigint not null references empresas(id),
  codigo_erp      int    not null,
  nome            text   not null,
  cnpj            text,
  forma_pagamento text   check (forma_pagamento in ('boleto', 'deposito', 'guia')),
  criado_em       timestamptz not null default now(),
  unique (empresa_id, codigo_erp)
);
