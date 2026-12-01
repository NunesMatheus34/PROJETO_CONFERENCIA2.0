/* =====================================================================
   CADASTRO DO USUÁRIO NO FIRESTORE — coleção usuarios/{uid}
   Campos: nome, login (o e-mail interno, ex.: fulano.de.tal@conferencia.local),
   papel ("usuario" ou "adm"), status ("aguardando", "liberado", "bloqueado"),
   criadoEm e ultimoAcesso.
   O "nome" é o que a pessoa digitou; o "login" é a prova de quem ela é:
   as regras exigem que ele seja o e-mail da conta do Firebase, então
   ninguém cria cadastro com nome de outra pessoa sem o adm perceber.
   A tela de adm (próxima etapa) deve mostrar o login ao lado do nome.
   Conta nova nasce papel "usuario" e status "aguardando"; só o adm muda
   papel e status. As regras do firestore.rules garantem isso no servidor:
   o que este arquivo faz é só o caminho certo, não a trava.
   Nada de planilha, boleto, fornecedor ou valor é gravado aqui.
   ===================================================================== */

const COLECAO_USUARIOS = 'usuarios';

// Nomes, cores e explicação dos status do cadastro: os mesmos na tela de entrada, no Perfil,
// em Administração › Usuários e na legenda da Ajuda.
const STATUS_CADASTRO = {
  aguardando: { nome: 'Aguardando liberação', classe: 'aviso',
                ajuda: 'Conta criada, esperando o administrador liberar. Até lá a pessoa não vê nenhuma tela.' },
  liberado:   { nome: 'Liberado',             classe: 'ok',
                ajuda: 'Entra no site e usa as telas e empresas marcadas nas permissões.' },
  bloqueado:  { nome: 'Bloqueado',            classe: 'alerta',
                ajuda: 'Não entra mais. Só o administrador libera de novo.' },
};

// Quem não é adm e está liberado, mas não entra há DIAS_SEM_ENTRAR dias ou mais, fica
// bloqueado. A trava de verdade é das regras do firestore.rules (mesmo número de dias):
// aqui é só para a tela explicar o porquê. O adm nunca é bloqueado por isso.
const DIAS_SEM_ENTRAR = 60;
const STATUS_PARADO = { nome: `Bloqueado: ${DIAS_SEM_ENTRAR} dias sem entrar`, classe: 'alerta',
                        ajuda: `Ficou ${DIAS_SEM_ENTRAR} dias ou mais sem entrar (não vale para o adm). O administrador clica em Liberar para voltar.` };

// Data do Firestore (Timestamp), Date ou número em milissegundos; null se não há (ex.: a hora
// do servidor ainda não voltou logo depois de gravar).
function msDaData(v){
  if(v && typeof v.toMillis === 'function') return v.toMillis();
  if(v instanceof Date) return v.getTime();
  return typeof v === 'number' ? v : null;
}

// true = liberado, não adm, e o último acesso tem DIAS_SEM_ENTRAR dias ou mais (agora em ms).
// Sem data de último acesso: não conta como parado (o servidor decide de qualquer jeito).
function paradoSemEntrar(cadastro, agora){
  if(!cadastro || cadastro.papel === 'adm' || cadastro.status !== 'liberado') return false;
  const ms = msDaData(cadastro.ultimoAcesso);
  return ms !== null && (agora === undefined ? Date.now() : agora) - ms >= DIAS_SEM_ENTRAR * 24 * 60 * 60 * 1000;
}

// Nome e cor do status para mostrar (o parado aparece como "Bloqueado: 60 dias sem entrar").
function statusNaTela(cadastro, agora){
  if(paradoSemEntrar(cadastro, agora)) return STATUS_PARADO;
  return STATUS_CADASTRO[cadastro && cadastro.status] || null;
}

// Endereço do cadastro de um usuário no Firestore.
function refCadastro(uid){
  return firebaseConectado().db.collection(COLECAO_USUARIOS).doc(uid);
}

// Monta os dados de um cadastro novo: sempre "usuario" e "aguardando", com o login
// (e-mail interno da conta) e as duas datas iguais a "agora". Separada do Firebase
// para os testes conferirem exatamente o que vai ser gravado.
function dadosCadastroNovo(nome, login, agora){
  return { nome, login, papel: 'usuario', status: 'aguardando', criadoEm: agora, ultimoAcesso: agora };
}

// Cria o cadastro de quem acabou de criar a conta, com o login = e-mail da conta no
// Firebase e as datas do relógio do servidor (as regras recusam qualquer outra coisa).
function criaCadastro(uid, nome, login){
  return refCadastro(uid).set(dadosCadastroNovo(nome, login, firebase.firestore.FieldValue.serverTimestamp()));
}

// Grava a hora desta entrada (ultimoAcesso: é o que a pessoa pode mudar sozinha).
// Cadastro antigo, de antes do campo "login": grava o login junto, uma vez só
// (as regras só aceitam se for o e-mail da própria conta).
function marcaUltimoAcesso(uid, cadastro, login){
  const dados = { ultimoAcesso: firebase.firestore.FieldValue.serverTimestamp() };
  if(!cadastro.login) dados.login = login;
  return refCadastro(uid).update(dados);
}

// Lê o cadastro uma vez; devolve os dados ou null se ainda não existe.
async function leCadastro(uid){
  const doc = await refCadastro(uid).get();
  return doc.exists ? doc.data() : null;
}

// Acompanha o cadastro ao vivo: se o adm liberar ou bloquear, a tela muda na hora.
// Devolve a função que para de acompanhar.
function acompanhaCadastro(uid, aoMudar, aoFalhar){
  return refCadastro(uid).onSnapshot(doc => aoMudar(doc.exists ? doc.data() : null), aoFalhar);
}
