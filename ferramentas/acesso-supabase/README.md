# Acesso Supabase (ferramenta local)

Grava no Firebase Auth as marcações (custom claims) que o Supabase usa:
`{ role: "authenticated", provisao, adm }`. **Não faz parte do site** e não vai para o Firebase Hosting.

- Liberado: `adm` = papel "adm"; `provisao` = adm **ou** a tela `provisao` marcada em `permissoes.telas`.
- Aguardando, bloqueado ou parado há 60 dias: as marcações são removidas.

## Como rodar

```
cd ferramentas/acesso-supabase
npm install            (só na primeira vez)
node marcar-usuarios.mjs C:\chaves\central-financeira.json
```

A chave de serviço fica **fora** do projeto (o script recusa uma chave dentro da pasta). Nunca coloque no git.
O script mostra a tabela (nome, status, provisao, adm) e só grava depois de você responder `s`.

## Quando rodar

- **Rode de novo sempre** que liberar, bloquear alguém ou mudar papel/permissão.
- O usuário precisa **sair e entrar de novo no site** para o login pegar a marcação nova.
