/* =====================================================================
   TELA AVISO GERAL — só desenho
   1. A faixa do topo (#avisoGeral, em cima de todas as telas): mostra o
      aviso do adm para todos que entraram, por textContent.
   2. Administração › Aviso geral: o adm escreve (até 300 caracteres),
      grava ou apaga. A regra de verdade está no firestore.rules.
   A lógica (conferir o texto, ler e gravar) fica em js/login/aviso-geral.js.
   ===================================================================== */

let pararDeAcompanharAviso = null;
let avisoNoAr = null;   // { texto, nome, quando } ou null

// Desenha a faixa do topo e, para o adm, o que está no ar na tela de edição.
function desenhaAvisoGeral(aviso){
  avisoNoAr = aviso;
  const faixa = document.getElementById('avisoGeral');
  document.getElementById('avisoGeralTexto').textContent = aviso ? aviso.texto : '';
  faixa.hidden = !aviso;
  const noAr = document.getElementById('avisoAdmNoAr');
  noAr.textContent = aviso ? `No ar desde ${dataHoraTela(aviso.quando)} (${aviso.nome}): "${aviso.texto}"` : 'Nenhum aviso no ar.';
  document.getElementById('avisoAdmApagar').disabled = !aviso;
}

// Começa a acompanhar o aviso (chamada pela sessão quando o site abre para quem está liberado).
function iniciaAvisoGeralSessao(){
  if(pararDeAcompanharAviso) return;
  pararDeAcompanharAviso = acompanhaAvisoGeral(desenhaAvisoGeral, () => desenhaAvisoGeral(null));
}

// Mostra a área de edição só para o adm (chamada pela sessão a cada mudança do cadastro).
function ajustaTelaAvisoGeral(cadastro){
  const ehAdmAqui = ehAdmCadastro(cadastro);
  document.getElementById('avisoAdmSemAcesso').hidden = ehAdmAqui;
  document.getElementById('avisoAdmArea').hidden = !ehAdmAqui;
}

// Mensagem da tela de edição (ok ou alerta); texto vazio esconde.
function mensagemAvisoAdm(texto, tipo){
  const msg = document.getElementById('avisoAdmMensagem');
  msg.className = 'mensagem mensagem-' + (tipo || 'ok');
  msg.textContent = texto || '';
  msg.hidden = !texto;
}

// Conta os caracteres enquanto o adm digita.
function contaAvisoAdm(){
  const n = document.getElementById('avisoAdmTexto').value.length;
  document.getElementById('avisoAdmContador').textContent = `${n} de ${AVISO_MAXIMO} caracteres`;
}

// Grava o aviso digitado (conferido antes) em nome do adm que está no site.
async function gravaAvisoAdm(){
  const r = confereAvisoGeral(document.getElementById('avisoAdmTexto').value);
  if(r.erro){ mensagemAvisoAdm(r.erro, 'alerta'); return; }
  const quem = quemNoSite();
  if(!quem){ mensagemAvisoAdm('Você não está conectado: entre de novo.', 'alerta'); return; }
  const botao = document.getElementById('avisoAdmGravar');
  botao.disabled = true;
  try{
    await gravaAvisoGeral(r.texto, quem);
    document.getElementById('avisoAdmTexto').value = '';
    contaAvisoAdm();
    mensagemAvisoAdm('Aviso gravado: já aparece no topo de todas as telas.', 'ok');
  }catch(err){ mensagemAvisoAdm(mensagemErroConta(err), 'alerta'); }
  botao.disabled = false;
}

// Apaga o aviso no ar, depois de confirmar.
async function apagaAvisoAdm(){
  if(!avisoNoAr) return;
  if(!await pedeConfirmacao('Tirar o aviso do topo de todas as telas?', 'Apagar aviso')) return;
  try{ await apagaAvisoGeral(); mensagemAvisoAdm('Aviso apagado.', 'ok'); }
  catch(err){ mensagemAvisoAdm(mensagemErroConta(err), 'alerta'); }
}

// Liga os botões e o contador (chamada uma vez pela sessão).
function iniciaTelaAvisoGeral(){
  const campo = document.getElementById('avisoAdmTexto');
  campo.maxLength = AVISO_MAXIMO;
  campo.addEventListener('input', contaAvisoAdm);
  document.getElementById('avisoAdmGravar').addEventListener('click', gravaAvisoAdm);
  document.getElementById('avisoAdmApagar').addEventListener('click', apagaAvisoAdm);
  contaAvisoAdm();
  desenhaAvisoGeral(null);
}
