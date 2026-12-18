-- Histórico da inspeção: sobrevive à reimportação (que apaga as notas do dia).
create table if not exists inspecao_historico (
  fornecedor_id        bigint not null references fornecedores(id) on delete cascade,
  numero_nota          text   not null,
  digitacao            date   not null,
  visto_sem_titulo_em  date   not null default current_date,
  titulo_em            date,
  primary key (fornecedor_id, numero_nota)
);

-- Gatilho: a cada nota gravada (só a parcela 1), registra a chegada sem título ou o dia em que o título nasceu.
create or replace function registra_inspecao()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.parcela <> 1 then
    return new;
  end if;
  if new.valor_titulo = 0 then
    insert into inspecao_historico (fornecedor_id, numero_nota, digitacao)
    values (new.fornecedor_id, new.numero_nota, new.digitacao)
    on conflict (fornecedor_id, numero_nota) do nothing;
  else
    update inspecao_historico
       set titulo_em = current_date
     where fornecedor_id = new.fornecedor_id
       and numero_nota   = new.numero_nota
       and titulo_em is null;
  end if;
  return new;
end $$;

drop trigger if exists notas_entrada_inspecao on notas_entrada;
create trigger notas_entrada_inspecao
after insert on notas_entrada
for each row execute function registra_inspecao();
