-- Feriados (cadastrar os do ano seguinte todo dezembro) e a função do próximo dia útil.
create table if not exists feriados (
  data date primary key,
  nome text not null
);

insert into feriados (data, nome) values
  ('2026-12-25', 'Natal'),
  ('2027-01-01', 'Confraternização Universal'),
  ('2027-02-08', 'Carnaval (segunda)'),
  ('2027-02-09', 'Carnaval (terça)'),
  ('2027-03-26', 'Sexta-feira Santa'),
  ('2027-04-21', 'Tiradentes'),
  ('2027-05-01', 'Dia do Trabalho'),
  ('2027-05-27', 'Corpus Christi'),
  ('2027-09-07', 'Independência'),
  ('2027-10-12', 'Nossa Senhora Aparecida'),
  ('2027-11-02', 'Finados'),
  ('2027-11-15', 'Proclamação da República'),
  ('2027-11-20', 'Consciência Negra'),
  ('2027-12-25', 'Natal')
on conflict (data) do nothing;

create or replace function proximo_dia_util(d date)
returns date language sql stable as $$
  select min(x)::date
  from generate_series(d, d + 15, interval '1 day') as g(x)
  where extract(isodow from x) < 6
    and x::date not in (select data from feriados)
$$;
