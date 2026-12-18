# Banco da Provisão (Supabase / PostgreSQL)

Estrutura do banco que roda no Supabase. Estes arquivos são a cópia de segurança e o "manual" do banco:
se o projeto precisar ser recriado, rode-os **na ordem**, no SQL Editor.

| Arquivo | O que cria |
|---|---|
| 01_empresas.sql | empresas do grupo (A1 do relatório) |
| 02_tipos_lancamento.sql | prefixos (CM55, CM01...) e como entram na previsão; `codigo_mod` = número da coluna Mod |
| 03_fornecedores.sql | fornecedores por código do ERP, com a forma de pagamento |
| 04_importacoes.sql | o pacote de cada dia de digitação |
| 05_notas_entrada.sql | uma linha por duplicata (parcela 1 = linha principal) |
| 06_feriados.sql | feriados + função `proximo_dia_util` |
| 07_inspecao.sql | histórico da inspeção + gatilho |
| 08_views.sql | `previsao`, `aguardando_inspecao`, `prazo_inspecao` |
| 09_importar_dia.sql | função que o site chama para gravar um dia (tudo ou nada) |
| 10_seguranca.sql | RLS, grants e as regras de acesso (claims provisao / adm do login Firebase) |
| 11_configuracao.sql | fuso horário de Brasília |
| dados_iniciais.local.sql | empresas (com CNPJ) e prefixos da CRV Minas — **fica fora do git** |

Regras:
- Os arquivos 01 a 11 podem ser rodados de novo sem estragar nada (usam `if not exists` / `or replace`).
- Toda mudança feita no SQL Editor deve virar mudança aqui também, no arquivo certo.
- Dados (notas, valores, fornecedores) **nunca** vão para o git. Backup dos dados: painel do Supabase.
- Todo dezembro: cadastrar os feriados do ano seguinte (06_feriados.sql).
