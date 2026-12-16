# Central Financeira

Site de conferências financeiras: compara o DDA dos bancos com o relatório de títulos a pagar do sistema,
confere códigos de barras e monta o arquivo .RET do DDA. Os resultados são usados para **pagar fornecedores**:
um erro aqui manda dinheiro para o lugar errado, por isso o site confere tudo e bloqueia o que não fecha.

Feito em HTML, CSS e JavaScript puro (sem build e sem framework).

**Endereço:** <https://central-financeira-crv.web.app> (Firebase Hosting, projeto `central-financeira-70660`,
site `central-financeira-crv`).

## Como publicar

1. Grave as mudanças no GitHub: `git add`, `git commit` e `git push`.
2. Publique no Firebase Hosting (na pasta do projeto):
   ```
   npm install -g firebase-tools   (só na primeira vez)
   firebase login                  (só na primeira vez)
   firebase deploy --only hosting
   ```
   O `firebase.json` publica só no site `central-financeira-crv` e o `ignore` dele deixa de fora
   EXEMPLOS/, _referencia/, testes/, .claude/, arquivos .md, planilhas, PDFs, .RET e arquivos que começam com ponto.

## Como usar

1. Abra o site e clique em **Criar conta** (nome e senha). A conta nasce "Aguardando liberação".
2. O administrador libera a conta e marca as telas e as empresas que a pessoa pode usar
   (Administração › Usuários).
3. Entre, escolha a tela no menu, o banco e a empresa, e envie os arquivos.
4. Veja as abas do resultado e, se quiser, baixe o Excel.

Cada tela tem a sua explicação completa na **Ajuda** do próprio site (menu, embaixo), com a legenda das cores.

> Na hora de pagar, confira no banco se o beneficiário e o valor batem com a planilha.

### Telas

| Grupo | Tela | O que faz |
| --- | --- | --- |
| Conferências | Conferência DDA | DDA do banco (Santander, Itaú ou PDFs do Bradesco) × relatório do sistema |
| Conferências | Código de barras | Valor do código × saldo, códigos repetidos e o mesmo título em duas empresas |
| Conferências | Conferência de boletos | Pareia título × boleto do DDA do Itaú e libera só a linha digitável conferida |
| Arquivos bancários | DDA → .RET | Monta o .RET (CNAB 240) do DDA do Itaú, com releitura, SHA-256 e Excel de conferência |
| Administração | Usuários, Histórico, Controle do .RET, Aviso geral, Empresas | Só para o administrador |
| — | Ajuda e Perfil | Para todos |

## Regras de segurança

- **Arquivos só no navegador.** Planilhas, PDFs, boletos e .RET são lidos na própria página; nenhum dado de
  arquivo vai para servidor.
- **O único serviço externo é o Firebase**, e só para: login, permissões, histórico resumido (quem, quando,
  tela, empresa e **quantidades** por aba), controle do .RET (NSA e SHA-256, sem valores), memória de
  fornecedores (nome e bancos de cada CPF/CNPJ confirmado) e o aviso do administrador.
  Nunca vai para o Firebase código de barras, valor de boleto ou nome de fornecedor de uma conferência.
- **O site nunca cria, digita, corrige ou completa** código de barras, valor, vencimento ou beneficiário.
  Só copia o que veio do banco, confere e bloqueia o que não fechar.
- **Código de barras é sempre texto** (nunca vira número), na leitura, na tela e no Excel.
- **Dado de arquivo vai para a tela por `textContent`**, nunca por `innerHTML`.
- **Content-Security-Policy** no `index.html`: scripts só do próprio site, do cdnjs e do SDK do Firebase;
  conexões só com os endereços do Firebase; nada de script ou estilo dentro do HTML.
- **Bibliotecas de CDN com versão fixa e `integrity` (SRI)**: SheetJS, ExcelJS, pdf.js e o SDK do Firebase.
- **Quem protege os dados são as regras do Firestore** (`firestore.rules`), não o JavaScript da página:
  ninguém se libera nem vira administrador sozinho, e o histórico recusa qualquer campo que não seja quantidade.
- **Repositório público:** nunca suba planilha, PDF, .RET ou qualquer dado real. Os testes usam só dados fictícios.

## Estrutura de pastas

```
index.html              página única: login, menu e todas as telas (<section>)
firestore.rules         regras de segurança do Firestore (copiar para o console do Firebase)
css/base.css            cores, fontes, menu, topo, botões e mensagens
css/telas.css           tabelas, abas, caixas de envio e o resto das telas
js/app.js               lista MENU, menu lateral, caminho do topo e troca de telas pelo #endereço
js/empresas.js          as 4 empresas e como reconhecer cada uma no relatório
js/leitura/             leitura de Excel, PDF e .RET, caixas de envio, formatos e SHA-256
js/bancos/              um arquivo por banco (Santander, Itaú, Bradesco) e a detecção do banco
js/boleto.js            código de barras e linha digitável (validação, sem nunca corrigir)
js/conferencias/        as regras de cada conferência (sem desenho de tela)
js/telas/               só o desenho de cada tela (inclusive a Ajuda)
js/excel.js             monta o Excel de resultado e lê de volta antes do download
js/login/               Firebase: login, cadastro, permissões, usuários, histórico e aviso geral
testes/testes.html      testes automáticos com dados fictícios
```

Regras de conferência ficam em `js/conferencias/`; `js/telas/` só desenha.

### Acrescentar uma tela

1. Em `js/app.js`, acrescente uma linha no grupo certo da lista `MENU`:
   `{ tela: 'nome-da-tela', titulo: 'Nome da tela' },`
2. No `index.html`, crie a `<section class="tela" id="tela-nome-da-tela" hidden>`.
3. Se a tela deve depender de permissão, acrescente-a em `TELAS_COM_PERMISSAO` (`js/login/permissoes.js`).
4. Escreva a seção dela na Ajuda (`index.html`). Se tiver status, ponha a lista em `js/telas/ajuda.js`.

O menu, o caminho do topo e a tela Início saem sozinhos da lista.

## Testes

Abra `testes/testes.html` pelo endereço do site (por exemplo `https://<usuario>.github.io/<repositorio>/testes/testes.html`)
ou por um servidor local (`python -m http.server` na pasta do projeto e depois `http://localhost:8000/testes/testes.html`).
A página roda sozinha e mostra o placar: verde passou, vermelho falhou.
Aberto direto do disco (`file://`), alguns navegadores não deixam o teste ler os arquivos do site: use um dos dois endereços acima.

## Configurar o Firebase

1. Em <https://console.firebase.google.com>, crie um projeto e, nele, um **app da Web**.
   Copie o objeto de configuração para `CONFIG_FIREBASE` em `js/login/firebase.js`
   (essa configuração não é senha: ela vai para qualquer navegador que abre o site).
2. **Authentication › Método de login:** ative **E-mail/senha**. O site transforma o nome em um e-mail interno
   (`nome.sobrenome@conferencia.local`); ninguém precisa ter e-mail de verdade.
3. **Firestore Database:** crie o banco e, em **Regras**, cole todo o conteúdo de `firestore.rules` e publique.
4. **Authentication › Configurações › Domínios autorizados:** acrescente o domínio do site
   (`central-financeira-crv.web.app`; e `<usuario>.github.io`, se ainda usar o GitHub Pages).
5. **Primeiro administrador:** crie a conta pelo próprio site e, no console (Firestore › `usuarios` › o documento
   da conta), troque `papel` para `adm` e `status` para `liberado`. Os próximos usuários são liberados pela tela
   Administração › Usuários.
6. Se mudar a versão do SDK do Firebase no `index.html`, atualize também o `integrity` de cada script.
