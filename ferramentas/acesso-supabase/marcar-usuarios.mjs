/* =====================================================================
   MARCAR USUÁRIOS (ferramenta local, NÃO faz parte do site)
   Lê a coleção "usuarios" do Firestore e grava no Firebase Auth os
   custom claims que o Supabase usa para saber quem pode ver o quê:
     { role: 'authenticated', provisao: true/false, adm: true/false }
   Quem não está liberado (aguardando, bloqueado ou parado há 60 dias)
   fica SEM claims (setCustomUserClaims(uid, null)).
   A chave de serviço vem de fora do repositório, pelo caminho passado:
     node marcar-usuarios.mjs C:\chaves\central-financeira.json
   Não imprime e-mail nem a chave. Pede confirmação (s/n) antes de gravar.
   ===================================================================== */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

// Pasta raiz do projeto (duas acima desta): a chave NÃO pode estar dentro dela.
const PASTA_PROJETO = resolve(fileURLToPath(new URL('../../', import.meta.url)));

// Id da tela Provisão em permissoes.telas (mesma lista de js/login/permissoes.js;
// a tela será criada na próxima etapa, então hoje ninguém além do adm tem).
const TELA_PROVISAO = 'provisao';

// Mesmo prazo de js/login/cadastro.js: liberado sem entrar há 60 dias conta como bloqueado.
const DIAS_SEM_ENTRAR = 60;

// Para com uma mensagem clara (sem mostrar o conteúdo da chave).
function para(mensagem){
  console.error('ERRO: ' + mensagem);
  process.exit(1);
}

// Confere o caminho da chave: existe, é .json e fica FORA da pasta do projeto (que vai para o git).
function caminhoDaChave(arg){
  if(!arg) para('informe o caminho da chave de serviço. Ex.: node marcar-usuarios.mjs C:\\chaves\\central-financeira.json');
  const caminho = resolve(arg);
  if(!existsSync(caminho)) para('arquivo da chave não encontrado.');
  if(!caminho.toLowerCase().endsWith('.json')) para('a chave de serviço deve ser um arquivo .json.');
  const rel = relative(PASTA_PROJETO, caminho);
  if(!rel.startsWith('..') && !isAbsolute(rel)) para('a chave está dentro da pasta do projeto. Mova para fora (ex.: C:\\chaves\\).');
  return caminho;
}

// Data do Firestore (Timestamp) em milissegundos; outro valor = null.
function msDaData(v){
  if(v && typeof v.toMillis === 'function') return v.toMillis();
  if(v instanceof Date) return v.getTime();
  return typeof v === 'number' ? v : null;
}

// Liberado, não adm, e sem entrar há 60 dias ou mais (igual a paradoSemEntrar do site).
function paradoSemEntrar(cadastro){
  if(cadastro.papel === 'adm' || cadastro.status !== 'liberado') return false;
  const ms = msDaData(cadastro.ultimoAcesso);
  return ms !== null && Date.now() - ms >= DIAS_SEM_ENTRAR * 24 * 60 * 60 * 1000;
}

// Tem a tela Provisão marcada em permissoes.telas? (mesma leitura de listaPermitida do site)
function temTelaProvisao(cadastro){
  const telas = cadastro.permissoes && cadastro.permissoes.telas;
  return Array.isArray(telas) && telas.includes(TELA_PROVISAO);
}

// Decide os claims de um cadastro: objeto para gravar, ou null para remover.
function claimsDoCadastro(cadastro){
  if(cadastro.status !== 'liberado' || paradoSemEntrar(cadastro)) return null;
  const adm = cadastro.papel === 'adm';
  return { role: 'authenticated', provisao: adm || temTelaProvisao(cadastro), adm };
}

// Texto do status para a tabela (o parado aparece como no site).
function statusNaTabela(cadastro){
  return paradoSemEntrar(cadastro) ? 'bloqueado (60 dias)' : String(cadastro.status || '?');
}

// Lê a coleção e monta a lista do que vai ser gravado.
async function montaLista(db){
  const snap = await db.collection('usuarios').get();
  return snap.docs.map(doc => {
    const c = doc.data() || {};
    const claims = claimsDoCadastro(c);
    return {
      uid: doc.id,
      nome: String(c.nome || '(sem nome)'),
      status: statusNaTabela(c),
      provisao: claims ? (claims.provisao ? 'sim' : 'não') : '-',
      adm: claims ? (claims.adm ? 'sim' : 'não') : '-',
      claims,
    };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Pergunta s/n no terminal; só "s" segue.
async function confirma(pergunta){
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const resposta = (await rl.question(pergunta)).trim().toLowerCase();
  rl.close();
  return resposta === 's';
}

// Grava (ou remove) os claims de cada usuário e conta o resultado.
async function grava(auth, lista){
  let ok = 0, falhas = 0;
  for(const u of lista){
    try{
      await auth.setCustomUserClaims(u.uid, u.claims);
      ok++;
    }catch(e){
      falhas++;
      console.error(`Falhou: ${u.nome} (${e.code || 'erro'})`);
    }
  }
  console.log(`\nGravados: ${ok}. Falhas: ${falhas}.`);
  if(falhas) process.exitCode = 1;
}

// Programa principal.
async function principal(){
  const chave = JSON.parse(readFileSync(caminhoDaChave(process.argv[2]), 'utf8'));
  initializeApp({ credential: cert(chave) });
  const lista = await montaLista(getFirestore());
  if(!lista.length) para('nenhum cadastro em "usuarios".');

  console.table(lista.map(({ nome, status, provisao, adm }) => ({ nome, status, provisao, adm })));
  console.log('"-" = sem marcação (os claims serão removidos).');
  if(!(await confirma('Gravar estas marcações? (s/n) '))){ console.log('Nada foi gravado.'); return; }
  await grava(getAuth(), lista);
}

principal().catch(e => para(e.code || e.message || 'falha inesperada'));
