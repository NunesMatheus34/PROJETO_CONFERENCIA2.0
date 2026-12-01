/* =====================================================================
   TELA AJUDA — só as legendas de cores
   O texto da Ajuda está escrito no index.html. Aqui só se montam as
   legendas (etiqueta colorida + explicação) a partir das MESMAS listas
   de status que a tela e o Excel usam: se um status mudar de nome, de
   cor ou de explicação no código, a Ajuda muda junto, sem ninguém
   precisar lembrar de editar o texto.
   Tudo vai para a tela por textContent (cria, de js/telas/resultado.js).
   Carregado depois do js/login/cadastro.js (STATUS_CADASTRO).
   ===================================================================== */

// Cada legenda da Ajuda: o id da <ul> no index.html e a lista de status que ela mostra,
// sempre no formato { nome, cor, ajuda }.
function legendasDaAjuda(){
  const doCadastro = st => ({ nome: st.nome, cor: st.classe, ajuda: st.ajuda });
  return [
    { id: 'ajudaStatusDda',      status: STATUS_DDA },
    { id: 'ajudaStatusCb',       status: STATUS_CB },
    { id: 'ajudaStatusRr',       status: STATUS_RR },
    { id: 'ajudaStatusBol',      status: Object.values(STATUS_BOL) },
    { id: 'ajudaStatusRet',      status: STATUS_RET },
    { id: 'ajudaStatusCadastro', status: [...Object.values(STATUS_CADASTRO), STATUS_PARADO].map(doCadastro) },
  ];
}

// Monta uma legenda: um item por status, com a etiqueta na cor do status e a explicação ao lado.
function montaLegendaAjuda(lista, status){
  lista.replaceChildren(...status.map(st =>
    criaCom('li', '', [cria('span', 'etiqueta st-' + st.cor, st.nome), cria('span', '', ' ' + st.ajuda)])));
}

// Monta todas as legendas da Ajuda (uma vez, quando a página carrega).
function iniciaAjuda(){
  legendasDaAjuda().forEach(({ id, status }) => {
    const lista = document.getElementById(id);
    if(lista) montaLegendaAjuda(lista, status);
  });
}

iniciaAjuda();
