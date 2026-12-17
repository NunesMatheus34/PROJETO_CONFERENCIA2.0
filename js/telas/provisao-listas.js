/* =====================================================================
   TELA PROVISÃO — ABAS PREVISÃO, EM INSPEÇÃO E FORNECEDORES (só desenho)
     - Previsão: próximos 30 (ou 60) dias úteis, uma linha por data de
       pagamento (firme por forma e estimado à parte); clicar no dia abre
       os títulos; Exportar Excel baixa os títulos do período.
     - Em inspeção: notas da view aguardando_inspecao na ordem do alerta
       e o prazo médio por fornecedor (prazo_inspecao).
     - Fornecedores: forma de pagamento de cada um (grava na hora).
   As regras estão em js/conferencias/provisao-*.js; a leitura e a
   gravação em js/provisao-dados.js. Tudo do banco entra com textContent.
   ===================================================================== */

// Última previsão desenhada (para o Excel): { titulos, de, ate, empresa }.
const previsaoProv = { ultima: null };

/* ---------- Previsão ---------- */

// Lê e desenha a previsão dos próximos 30 ou 60 dias úteis a partir de hoje (empresa do filtro).
async function atualizaPrevisaoProv(){
  const g = telaProv.geracao;
  limpaMensagem(elProv('provPrevAlerta')); limpaMensagem(elProv('provPrevAviso'));
  elProv('provPrevExcel').disabled = true;
  const quantos = Number(elProv('provPrevDias').value) || 30;
  const emp = empresaFiltroProv();
  try{
    const dias = proximosDiasUteis(hojeIsoProvisao(), quantos, await feriadosProv());
    const de = dias[0], ate = dias[dias.length - 1];
    const soma = somaPrevisaoDiaria(await lePrevisaoProvisao({ de, ate, empresa: emp ? emp.nome : '' }));
    if(g !== telaProv.geracao || quantos !== (Number(elProv('provPrevDias').value) || 30)) return;
    previsaoProv.ultima = { titulos: soma.titulos, de, ate, empresa: emp ? emp.nome : '' };
    desenhaPrevisaoProv(soma, de, ate, quantos);
    elProv('provPrevExcel').disabled = !soma.titulos.length;
  }catch(err){
    if(g !== telaProv.geracao) return;
    telaProv.prontas.previsao = false;
    elProv('provPrevResultado').hidden = true;
    mostraErro(elProv('provPrevAlerta'), err.message);
  }
}

// Desenha o total do período e a tabela por dia (cada dia abre e fecha os seus títulos).
function desenhaPrevisaoProv(soma, de, ate, quantos){
  elProv('provPrevTotal').textContent = brl(soma.total);
  elProv('provPrevFirme').textContent = brl(soma.firme);
  elProv('provPrevEstimado').textContent = brl(soma.estimado);
  elProv('provPrevPeriodo').textContent = `${quantos} dias úteis: ${dataProv(de)} a ${dataProv(ate)}`;
  const valores = d => ['boleto', 'deposito', 'guia', 'classificar', 'firme', 'estimado', 'total'].map(c => celProv(brl(d[c]), 'num'));
  const linhas = [];
  soma.dias.forEach(d => {
    const botao = criaCom('button', 'prov-abre-dia', [cria('span', 'prov-seta', '▸'), cria('span', 'mono', `${diaSemanaProvisao(d.data)} ${dataProv(d.data)}`)]);
    botao.type = 'button';
    botao.setAttribute('aria-expanded', 'false');
    const linha = criaCom('tr', '', [criaCom('td', '', [botao]), ...valores(d)]);
    const detalhe = criaCom('tr', 'prov-detalhe', [Object.assign(criaCom('td', '', [tabelaTitulosProv(d.titulos)]), { colSpan: 8 })]);
    detalhe.hidden = true;
    botao.addEventListener('click', () => {
      detalhe.hidden = !detalhe.hidden;
      botao.setAttribute('aria-expanded', String(!detalhe.hidden));
      botao.firstChild.textContent = detalhe.hidden ? '▸' : '▾';
    });
    linhas.push(linha, detalhe);
  });
  elProv('provPrevCorpo').replaceChildren(...(linhas.length ? linhas : [linhaVaziaProv('Nenhum pagamento previsto no período.', 8)]));
  elProv('provPrevRodape').replaceChildren(celProv('Total'), ...valores(soma));
  if(soma.ignoradas) mostraMensagem(elProv('provPrevAviso'), 'aviso',
    `${soma.ignoradas} linha(s) da previsão sem data, sem valor ou sem a marca de estimado ficaram fora da soma.`);
  elProv('provPrevResultado').hidden = false;
}

// Tabela com os títulos de um dia: empresa, fornecedor, nota, prefixo, vencimento (com "vence sáb →
// paga seg" quando o dia é outro), data de pagamento, valor e situação (estimado ganha etiqueta).
function tabelaTitulosProv(titulos){
  const cab = ['Empresa', 'Fornecedor', 'Nota', 'Prefixo', 'Vencimento', 'Data de pagamento', 'Valor', 'Situação'];
  const num = new Set(['Vencimento', 'Data de pagamento', 'Valor']);
  const corpo = titulos.map(t => {
    const mudou = rotuloVenceProvisao(t.vencimento, t.data);
    return criaCom('tr', '', [
      celProv(t.empresa), celProv(t.fornecedor), celProv(t.nota, 'mono'), celProv(t.prefixo, 'mono'),
      criaCom('td', 'num', [cria('span', '', t.vencimento ? dataProv(t.vencimento) : '—'), mudou ? cria('span', 'sub', mudou) : null]),
      celProv(dataProv(t.data), 'num'), celProv(brl(t.centavos / 100), 'num'),
      criaCom('td', '', [t.estimado ? cria('span', 'etiqueta st-neutro', 'Estimado') : null, t.situacao ? cria('span', 'sub', t.situacao) : null]),
    ]);
  });
  return criaCom('table', 'tabela prov-titulos', [
    criaCom('thead', '', [criaCom('tr', '', cab.map(c => cria('th', num.has(c) ? 'num' : '', c)))]),
    criaCom('tbody', '', corpo),
  ]);
}

// Baixa o Excel com os títulos da última previsão desenhada (o período e o filtro da tela).
async function exportaPrevisaoProv(){
  const u = previsaoProv.ultima;
  if(!u || !u.titulos.length) return;
  const botao = elProv('provPrevExcel');
  botao.disabled = true;
  try{
    const conteudo = await montaExcel([abaExcelPrevisao(u.titulos, u.de, u.ate, u.empresa)]);
    const empresa = u.empresa ? normaliza(u.empresa).replace(/[^A-Z0-9]+/g, '-').toLowerCase() : 'todas';
    baixaArquivo(conteudo, `previsao-${empresa}-${u.de}-a-${u.ate}.xlsx`);
  }catch(err){
    mostraErro(elProv('provPrevAlerta'), 'Não consegui montar o Excel: ' + (err.message || err));
  }
  botao.disabled = false;
}

/* ---------- Em inspeção ---------- */

// Lê e desenha as notas em inspeção (na ordem do alerta) e o prazo médio por fornecedor.
async function atualizaInspecaoProv(){
  const g = telaProv.geracao;
  limpaMensagem(elProv('provInspAlerta'));
  try{
    const [notas, prazos] = await Promise.all([inspecaoProv(), dadoProv('prazos', lePrazoInspecaoProvisao)]);
    if(g !== telaProv.geracao) return;
    const ordem = ordenaInspecao(notas);
    const c = contaAlertasInspecao(notas);
    elProv('provInspInfo').textContent = `${ordem.length} nota(s) em inspeção · ${c.vencida} vencida(s) · ${c.vence7} vence(m) em até 7 dias · ${c.aguardando} aguardando`;
    const numero = v => (v === null || v === undefined || v === '') ? '—' : String(v);
    elProv('provInspCorpo').replaceChildren(...(ordem.length ? ordem.map(r => {
      const alerta = alertaInspecao(r.alerta);
      return criaCom('tr', alerta.id === 'vencida' ? 'linha-alerta' : (alerta.id === 'vence7' ? 'linha-aviso' : ''), [
        celProv(String(r.empresa ?? '')), celProv(String(r.fornecedor ?? '')), celProv(String(r.numero_nota ?? ''), 'mono'),
        celProv(r.digitacao ? dataProv(r.digitacao) : '—', 'num'), celProv(numero(r.dias_em_inspecao), 'num'),
        celProv(r.vencimento ? dataProv(r.vencimento) : '—', 'num'), celProv(numero(r.dias_para_vencer), 'num'),
        celProv(brl(numeroOuNulo(r.valor_nota)), 'num'),
        criaCom('td', '', [cria('span', 'etiqueta st-' + alerta.cor, r.alerta ? String(r.alerta) : alerta.nome)]),
      ]);
    }) : [linhaVaziaProv('Nenhuma nota em inspeção.', 9)]));
    const prazoOrdem = ordenaPrazoInspecao(prazos);
    const dias = v => { const n = numeroOuNulo(v); return n === null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }); };
    elProv('provPrazoCorpo').replaceChildren(...(prazoOrdem.length ? prazoOrdem.map(r => criaCom('tr', '', [
      celProv(String(r.fornecedor ?? '')), celProv(dias(r.dias_medio), 'num'), celProv(dias(r.dias_maximo), 'num'),
    ])) : [linhaVaziaProv('Ainda sem notas que passaram pela inspeção.', 3)]));
    elProv('provInspResultado').hidden = false;
  }catch(err){
    if(g !== telaProv.geracao) return;
    telaProv.prontas.inspecao = false;
    elProv('provInspResultado').hidden = true;
    mostraErro(elProv('provInspAlerta'), err.message);
  }
}

/* ---------- Fornecedores ---------- */

// Lê e desenha os fornecedores (a classificar primeiro), com as notas e o total em aberto da previsão.
async function atualizaFornecedoresProv(){
  const g = telaProv.geracao;
  limpaMensagem(elProv('provFornAlerta'));
  const emp = empresaFiltroProv();
  try{
    const [lista, previsao] = await Promise.all([fornecedoresProv(),
      dadoProv('previsaoAberta', () => lePrevisaoProvisao({ empresa: emp ? emp.nome : '' }))]);
    if(g !== telaProv.geracao) return;
    const aberto = abertoPorFornecedorProvisao(linhasPrevisaoProvisao(previsao).linhas);
    const nomeEmpresa = id => (telaProv.empresas.find(e => e.id === id) || {}).nome || '';
    const ordem = ordenaFornecedoresProvisao(lista);
    elProv('provFornInfo').textContent = contadorFornecedoresProv(ordem);
    elProv('provFornCorpo').replaceChildren(...(ordem.length ? ordem.map(f => {
      const empresa = nomeEmpresa(f.empresa_id);
      const a = aberto[chaveFornecedorProvisao(empresa, f.nome)] || { notas: 0, total: 0 };
      return criaCom('tr', fornecedorAClassificar(f) ? 'linha-aviso' : '', [
        celProv(empresa), celProv(String(f.codigo_erp ?? ''), 'mono'), celProv(String(f.nome ?? '')),
        criaCom('td', '', seletorFormaProv(f)), celProv(String(a.notas), 'num'), celProv(brl(a.total), 'num'),
      ]);
    }) : [linhaVaziaProv('Nenhum fornecedor gravado ainda.', 6)]));
    elProv('provFornResultado').hidden = false;
  }catch(err){
    if(g !== telaProv.geracao) return;
    telaProv.prontas.fornecedores = false;
    elProv('provFornResultado').hidden = true;
    mostraErro(elProv('provFornAlerta'), err.message);
  }
}

// "N fornecedor(es) · M a classificar" (o contador do topo da aba).
function contadorFornecedoresProv(lista){
  return `${lista.length} fornecedor(es) · ${lista.filter(fornecedorAClassificar).length} a classificar`;
}

// Seletor Boleto / Depósito / Guia de um fornecedor e o recado "salvo" ao lado. Ao trocar, grava
// no banco; se o banco recusar, volta a forma anterior e mostra o porquê.
function seletorFormaProv(f){
  const atual = formaDaLinhaProvisao(f.forma_pagamento);
  const sel = cria('select', 'prov-forma');
  sel.setAttribute('aria-label', 'Forma de pagamento de ' + String(f.nome ?? ''));
  if(atual === 'classificar'){
    const vazio = cria('option', '', 'A classificar');
    vazio.value = ''; vazio.disabled = true;
    sel.appendChild(vazio);
  }
  FORMAS_PROVISAO.filter(x => x.id !== 'classificar').forEach(x => {
    const o = cria('option', '', x.nome);
    o.value = x.id;
    sel.appendChild(o);
  });
  sel.value = atual === 'classificar' ? '' : atual;
  const recado = cria('span', 'prov-salvo', '');
  let gravada = sel.value;
  sel.addEventListener('change', async () => {
    const nova = sel.value;
    sel.disabled = true;
    recado.className = 'prov-salvo';
    recado.textContent = 'gravando…';
    try{
      await gravaFormaFornecedorProvisao(f.id, nova);
      gravada = nova;
      f.forma_pagamento = nova;
      recado.className = 'prov-salvo prov-salvo-ok';
      recado.textContent = 'salvo';
      sel.closest('tr').classList.remove('linha-aviso');
      const vazio = sel.querySelector('option[value=""]');
      if(vazio) vazio.remove();
      fornecedoresProv().then(l => { elProv('provFornInfo').textContent = contadorFornecedoresProv(l); }).catch(() => {});
      desenhaAvisosProv();   // o contador de "a classificar" muda
    }catch(err){
      sel.value = gravada;
      recado.className = 'prov-salvo prov-salvo-erro';
      recado.textContent = 'não salvo';
      mostraErro(elProv('provFornAlerta'), `${String(f.nome ?? '')}: ${err.message}`);
    }
    sel.disabled = false;
  });
  return [sel, recado];
}

// Liga o período (30/60 dias úteis) e o Exportar Excel da aba Previsão.
function iniciaListasProv(){
  elProv('provPrevDias').addEventListener('change', () => { if(telaProv.aberta){ telaProv.prontas.previsao = true; atualizaPrevisaoProv(); } });
  elProv('provPrevExcel').addEventListener('click', exportaPrevisaoProv);
}
