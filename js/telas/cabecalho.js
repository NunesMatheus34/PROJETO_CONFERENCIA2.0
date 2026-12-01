/* =====================================================================
   ETIQUETAS DO CABEÇALHO DAS TELAS (banco e empresa escolhidos)
   Ao lado do título de cada tela de conferência aparecem, em etiquetas
   arredondadas, o banco e a empresa escolhidos nos seletores da tela.
   O index.html diz quais seletores cada cabeçalho acompanha
   (data-seletores="ddaBanco ddaEmpresa") e, quando a tela é de um banco
   só, qual é (data-banco-fixo="Itaú").
   Só desenho: lê o texto da opção escolhida e não muda nada da conferência.
   ===================================================================== */

// Redesenha as etiquetas de um cabeçalho: banco fixo (se houver) e o texto de cada seletor
// com valor escolhido. Seletor vazio ("Escolha…") não vira etiqueta.
function desenhaEtiquetasTela(caixa){
  const textos = [];
  if(caixa.dataset.bancoFixo) textos.push(caixa.dataset.bancoFixo);
  caixa.dataset.seletores.split(/\s+/).forEach(id => {
    const sel = document.getElementById(id);
    const opcao = sel && sel.value ? sel.options[sel.selectedIndex] : null;
    if(opcao) textos.push(opcao.textContent.trim());
  });
  caixa.replaceChildren(...textos.map(t => {
    const etiqueta = document.createElement('span');
    etiqueta.className = 'etiqueta-tela';
    etiqueta.textContent = t;
    return etiqueta;
  }));
}

// Redesenha todas as etiquetas de cabeçalho da página.
function atualizaEtiquetasTela(){
  document.querySelectorAll('.etiquetas-tela[data-seletores]').forEach(desenhaEtiquetasTela);
}

// Liga as etiquetas: redesenha quando um seletor muda (change), depois de cada clique
// (os botões "Nova conferência"/"Recomeçar" limpam o seletor sem disparar change) e quando
// as opções de um seletor são montadas de novo (depois do login, ao trocar o banco).
function iniciaEtiquetasTela(){
  document.addEventListener('change', atualizaEtiquetasTela);
  document.addEventListener('click', atualizaEtiquetasTela);
  const observador = new MutationObserver(atualizaEtiquetasTela);
  document.querySelectorAll('.etiquetas-tela[data-seletores]').forEach(caixa =>
    caixa.dataset.seletores.split(/\s+/).forEach(id => {
      const sel = document.getElementById(id);
      if(sel) observador.observe(sel, { childList: true });
    }));
  atualizaEtiquetasTela();
}

iniciaEtiquetasTela();
