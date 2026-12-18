-- Empresas do grupo. A1 do relatório = codigo_a1 (CRV Matriz e Rubi Matriz são as duas "1": o nome desempata).
create table if not exists empresas (
  id         bigint generated always as identity primary key,
  codigo_a1  int  not null,
  nome       text not null unique,
  cnpj       text not null unique
);
