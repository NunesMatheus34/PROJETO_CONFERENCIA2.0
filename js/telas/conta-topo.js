/* =====================================================================
   CONTA NO TOPO (canto superior direito de todas as telas)
   Uma bolinha com as iniciais de quem entrou. Ao clicar, abre um menu
   pequeno com o nome completo, o papel (Administrador/Usuário), Perfil e
   Sair. Fecha ao clicar fora, ao apertar Esc ou ao trocar de tela.
   Só desenho: o Sair é ligado pela sessão (js/login/sessao.js) e o nome
   vem do cadastro, sempre por textContent.
   ===================================================================== */

// Iniciais para a bolinha: primeira letra do primeiro e do último nome ("Maria Souza" → "MS").
// Nome de uma palavra só dá uma letra; sem nome, fica "?".
function iniciaisDoNome(nome){
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if(!partes.length) return '?';
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : '';
  return (primeira + ultima).toUpperCase();
}

// Escreve na conta do topo o nome, as iniciais e o papel (chamada pela sessão a cada mudança do cadastro).
function mostraContaTopo(cadastro){
  const nome = cadastro.nome || '';
  document.getElementById('contaIniciais').textContent = iniciaisDoNome(nome);
  document.getElementById('contaBotao').setAttribute('aria-label', 'Conta de ' + nome);
  document.getElementById('contaNome').textContent = nome;
  document.getElementById('contaPapel').textContent = PAPEIS[cadastro.papel] || String(cadastro.papel || '');
}

// Abre ou fecha o menu da conta e avisa os leitores de tela pelo aria-expanded.
function abreMenuConta(abrir){
  document.getElementById('contaMenu').hidden = !abrir;
  document.getElementById('contaBotao').setAttribute('aria-expanded', String(abrir));
}

// Liga a bolinha: clique abre/fecha; clique fora, Esc, escolher uma opção ou trocar de tela fecha.
// No Esc o foco volta para a bolinha, para quem usa o teclado não se perder.
function iniciaContaTopo(){
  const botao = document.getElementById('contaBotao');
  const menu = document.getElementById('contaMenu');
  botao.addEventListener('click', () => abreMenuConta(menu.hidden));
  menu.addEventListener('click', e => { if(e.target.closest('.conta-opcao')) abreMenuConta(false); });
  document.addEventListener('click', e => {
    if(!menu.hidden && !e.target.closest('#conta')) abreMenuConta(false);
  });
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape' && !menu.hidden){ abreMenuConta(false); botao.focus(); }
  });
  window.addEventListener('hashchange', () => abreMenuConta(false));
}

iniciaContaTopo();
