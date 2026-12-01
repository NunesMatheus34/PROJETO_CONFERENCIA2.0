/* =====================================================================
   TELA EMPRESAS (Administração › Empresas) — só desenho
   Uma linha por empresa (os 4 ids fixos), com nome, número no A1, nome na
   1ª linha, CNPJ e bancos para o adm editar, e "Gravar" em cada linha.
   Mostra de onde veio a tabela em uso (Firebase ou tabela fixa, e por quê).
   A conferência dos dados está no js/empresas.js e a gravação no
   js/empresas-cadastro.js; quem trava de verdade são as regras.
   O que é digitado vai para os campos por .value e o resto por textContent.
   ===================================================================== */

// Diz de onde veio a tabela em uso.
function mostraOrigemEmpresas(){
  const s = situacaoEmpresas;
  document.getElementById('empresasOrigem').textContent = s.origem === 'firestore'
    ? 'Tabela em uso: a do Firebase.'
    : 'Tabela em uso: a fixa do site' + (s.erro ? ` (${s.erro}).` : ' (ainda nada gravado no Firebase).');
}

// Mensagem da tela (ok ou alerta); texto vazio esconde.
function mensagemEmpresas(texto, tipo){
  const msg = document.getElementById('empresasMensagem');
  msg.className = 'mensagem mensagem-' + (tipo || 'ok');
  msg.textContent = texto || '';
  msg.hidden = !texto;
}

// Campo de texto de uma célula, já com o valor.
function campoEmpresa(valor, largura, classe){
  const i = document.createElement('input');
  i.type = 'text';
  i.className = 'campo-busca ' + (classe || '');
  i.value = valor;
  i.size = largura;
  i.autocomplete = 'off';
  i.spellcheck = false;
  return i;
}

// Desenha a tabela com as empresas em uso.
function desenhaEmpresas(){
  const corpo = document.getElementById('empresasCorpo');
  corpo.replaceChildren();
  EMPRESAS.forEach(e => {
    const tr = elUsuarios('tr');
    const nome = campoEmpresa(e.nome, 14), numero = campoEmpresa(e.numero, 3, 'mono');
    const linha = campoEmpresa(e.nomeNaLinha, 26), cnpj = campoEmpresa(e.cnpj, 18, 'mono');
    nome.maxLength = 40; numero.maxLength = 3; linha.maxLength = 60; cnpj.maxLength = 18;
    const tdNome = elUsuarios('td'); tdNome.append(nome, elUsuarios('span', 'sub', e.grupo));
    const td = el => { const c = elUsuarios('td'); c.append(el); return c; };
    const tdBancos = elUsuarios('td');
    const marcas = BANCOS_EMPRESA.map(b => {
      const rot = elUsuarios('label', 'permissao-item'), cx = document.createElement('input');
      cx.type = 'checkbox'; cx.value = b; cx.checked = e.bancos.includes(b);
      rot.append(cx, document.createTextNode(' ' + b));
      tdBancos.append(rot);
      return cx;
    });
    const gravar = elUsuarios('button', 'botao botao-principal', 'Gravar');
    gravar.type = 'button';
    gravar.addEventListener('click', async () => {
      const quem = quemNoSite();
      if(!quem){ mensagemEmpresas('Você não está conectado: entre de novo.', 'alerta'); return; }
      gravar.disabled = true;
      const r = await gravaEmpresa(e.id, { nome: nome.value, numero: numero.value, nomeNaLinha: linha.value, cnpj: cnpj.value,
                                           bancos: marcas.filter(m => m.checked).map(m => m.value) }, quem);
      gravar.disabled = false;
      if(r.erro) mensagemEmpresas(`${e.nome}: ${r.erro}`, 'alerta');
      else mensagemEmpresas(`${e.nome} gravada. Recarregue a página (F5) para o site usar a tabela nova; para os outros, vale na próxima vez que abrirem o site.`, 'ok');
    });
    tr.append(tdNome, td(numero), td(linha), td(cnpj), tdBancos, td(gravar));
    corpo.appendChild(tr);
  });
}

// Mostra a tela só para o adm (chamada pela sessão a cada mudança do cadastro).
function ajustaTelaEmpresas(cadastro){
  const ehAdmAqui = ehAdmCadastro(cadastro);
  document.getElementById('empresasSemAcesso').hidden = ehAdmAqui;
  document.getElementById('empresasArea').hidden = !ehAdmAqui;
  // desenha uma vez só: uma mudança no cadastro não apaga o que o adm está digitando
  if(ehAdmAqui && !document.getElementById('empresasCorpo').children.length){ mostraOrigemEmpresas(); desenhaEmpresas(); }
}
