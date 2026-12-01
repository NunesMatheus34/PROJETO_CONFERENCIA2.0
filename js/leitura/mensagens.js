/* =====================================================================
   MENSAGENS NA TELA (ok, aviso, alerta)
   Mostra e esconde a caixa de mensagem de uma tela, por exemplo quando o
   arquivo não pôde ser lido ou é de outra empresa.
   O texto vai sempre com textContent: ele pode conter nome de arquivo ou
   dado de planilha, que nunca deve virar HTML.
   ===================================================================== */

// Ícone de cada tipo de mensagem, para não depender só da cor.
const ICONE_MENSAGEM = { ok:'✓', aviso:'!', alerta:'⚠' };

// Mostra a mensagem no elemento (caixa .mensagem) com o tipo 'ok', 'aviso' ou 'alerta'.
function mostraMensagem(elemento, tipo, texto){
  elemento.className = 'mensagem mensagem-' + tipo;
  elemento.textContent = ICONE_MENSAGEM[tipo] + ' ' + texto;
  elemento.hidden = false;
}

// Mostra um erro (mensagem do tipo alerta), como o mostraErro do projeto antigo.
function mostraErro(elemento, texto){
  mostraMensagem(elemento, 'alerta', texto);
}

// Mostra várias mensagens do mesmo tipo numa caixa só, cada uma num parágrafo.
// itens = lista de textos ou de { texto, lista } (lista = linhas mostradas embaixo, em tópicos).
// Itens vazios são pulados; sem nenhum, a caixa some. Tudo com textContent.
function mostraMensagens(elemento, tipo, itens){
  const validos = (itens || []).filter(Boolean);
  if(!validos.length) return limpaMensagem(elemento);
  elemento.className = 'mensagem mensagem-' + tipo;
  elemento.replaceChildren(...validos.map(item => {
    const bloco = document.createElement('div');
    const p = document.createElement('p');
    p.textContent = ICONE_MENSAGEM[tipo] + ' ' + (typeof item === 'string' ? item : item.texto);
    bloco.append(p);
    if(typeof item !== 'string' && item.lista && item.lista.length){
      const ul = document.createElement('ul');
      item.lista.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.append(li); });
      bloco.append(ul);
    }
    return bloco;
  }));
  elemento.hidden = false;
}

// Esconde a mensagem e apaga o texto.
function limpaMensagem(elemento){
  elemento.hidden = true;
  elemento.textContent = '';
}
