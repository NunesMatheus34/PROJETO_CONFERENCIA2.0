/* =====================================================================
   TELA PROVISÃO — ABA PAINEL (só desenho)
   Os próximos 7 dias úteis a partir da data escolhida: 4 números (total,
   firme, estimado e o maior dia), o gráfico de barras empilhadas
   (Chart.js) com a legenda em HTML acima, e a tabela dia × série com os
   mesmos valores. Agrupa por empresa (cor fixa de cada uma) ou por forma;
   o Estimado é sempre a última série, hachurada em cinza, no topo.
   As contas estão em js/conferencias/provisao-previsao.js; a leitura em
   js/provisao-dados.js. Sem o Chart.js (CDN fora do ar) a tabela continua.
   ===================================================================== */

// Como o Painel está: agrupar por 'empresa' ou 'forma', o último agrupamento lido (para trocar o
// agrupamento sem ler o banco de novo) e o gráfico desenhado (para apagar antes do próximo).
const painelProv = { por: 'empresa', linhas: null, dias: [], grafico: null };

// Lê a previsão dos 7 dias úteis a partir da data escolhida (empresa do filtro) e desenha.
async function atualizaPainelProv(){
  const g = telaProv.geracao;
  limpaMensagem(elProv('provPainelAlerta')); limpaMensagem(elProv('provPainelAviso'));
  const inicio = elProv('provPainelData').value || hojeIsoProvisao();
  const emp = empresaFiltroProv();
  try{
    const dias = proximosDiasUteis(inicio, DIAS_UTEIS_PAINEL, await feriadosProv());
    const linhas = await lePrevisaoProvisao({ de: dias[0], ate: dias[dias.length - 1], empresa: emp ? emp.nome : '' });
    if(g !== telaProv.geracao || inicio !== (elProv('provPainelData').value || hojeIsoProvisao())) return;
    painelProv.linhas = linhas;
    painelProv.dias = dias;
    desenhaPainelProv();
  }catch(err){
    if(g !== telaProv.geracao) return;
    telaProv.prontas.painel = false;
    elProv('provPainelResultado').hidden = true;
    mostraErro(elProv('provPainelAlerta'), err.message);
  }
}

// Dia do eixo e da tabela: "seg 21/12".
function rotuloDiaProv(iso){ return `${diaSemanaProvisao(iso)} ${dataProv(iso).slice(0, 5)}`; }

// Desenha números, legenda, gráfico e tabela com a última leitura e o agrupamento escolhido.
function desenhaPainelProv(){
  if(!painelProv.linhas) return;
  const a = agrupaPainelProvisao(painelProv.linhas, painelProv.dias, painelProv.por);
  const dias = a.dias;
  elProv('provPainelTotal').textContent = brl(a.total);
  elProv('provPainelPeriodo').textContent = `${dataProv(dias[0])} a ${dataProv(dias[dias.length - 1])}`;
  elProv('provPainelFirme').textContent = brl(a.firme);
  elProv('provPainelEstimado').textContent = brl(a.estimado);
  elProv('provPainelMaior').textContent = a.maiorDia ? brl(a.maiorDia.valor) : brl(0);
  elProv('provPainelMaiorDia').textContent = a.maiorDia ? rotuloDiaProv(a.maiorDia.data) : 'nenhum pagamento';
  if(a.ignoradas) mostraMensagem(elProv('provPainelAviso'), 'aviso',
    `${a.ignoradas} linha(s) da previsão sem data, sem valor ou sem a marca de estimado ficaram fora da soma.`);
  desenhaLegendaProv(a);
  desenhaGraficoProv(a);
  desenhaTabelaPainelProv(a);
  elProv('provPainelResultado').hidden = false;
}

// Amostra de cor da legenda (o Estimado ganha a classe da hachura).
function amostraCorProv(serie){
  const amostra = cria('span', 'prov-legenda-cor' + (serie.estimado ? ' prov-hachura' : ''));
  if(!serie.estimado) amostra.style.backgroundColor = serie.cor;   // CSSOM: a CSP não bloqueia
  return amostra;
}

// Soma de valores em reais, feita em centavos (sem erro de arredondamento).
function somaReaisProv(valores){ return valores.reduce((t, v) => t + Math.round(v * 100), 0) / 100; }

// Legenda em HTML acima do gráfico: cor, nome e total de cada série no período.
function desenhaLegendaProv(a){
  elProv('provLegenda').replaceChildren(...a.series.map(s => criaCom('li', '', [
    amostraCorProv(s), cria('span', '', s.nome),
    cria('span', 'mono prov-legenda-valor', brl(somaReaisProv(s.valores))),
  ])));
}

// Hachura cinza do Estimado (listras finas na diagonal), desenhada num canvas pequeno.
function hachuraProv(ctx){
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const g = c.getContext('2d');
  g.fillStyle = '#e4e4e4';
  g.fillRect(0, 0, 8, 8);
  g.strokeStyle = '#9a9a9a';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-1, 9); g.lineTo(9, -1);
  g.moveTo(-1, 1); g.lineTo(1, -1);
  g.moveTo(7, 9); g.lineTo(9, 7);
  g.stroke();
  return ctx.createPattern(c, 'repeat');
}

// Desenha (ou redesenha) o gráfico de barras empilhadas: barras de no máximo 24px, 2px de
// espaço entre os pedaços (borda branca no topo de cada um), eixo em R$ mil ou R$ mi e tooltip
// do dia com cada série e o total. Sem o Chart.js, só avisa (a tabela tem os mesmos valores).
function desenhaGraficoProv(a){
  const canvas = elProv('provGrafico');
  if(painelProv.grafico){ painelProv.grafico.destroy(); painelProv.grafico = null; }
  const temChart = typeof Chart !== 'undefined' && canvas.getContext && canvas.getContext('2d');
  elProv('provGraficoSem').hidden = !!temChart;
  canvas.hidden = !temChart;
  if(!temChart) return;
  const unidade = unidadeEixoProvisao(Math.max(0, ...a.totaisDia));
  const hachura = hachuraProv(canvas.getContext('2d'));
  const fonte = getComputedStyle(document.body).fontFamily;
  painelProv.grafico = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: a.dias.map(rotuloDiaProv),
      datasets: a.series.map(s => ({
        label: s.nome, data: s.valores, stack: 'dia',
        backgroundColor: s.estimado ? hachura : s.cor,
        borderColor: '#FFFFFF', borderWidth: { top: 2, right: 0, bottom: 0, left: 0 }, borderSkipped: false,
        maxBarThickness: 24,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      font: { family: fonte },
      plugins: {
        legend: { display: false },
        tooltip: {
          filter: item => item.raw > 0,
          callbacks: {
            title: itens => itens.length ? `${diaSemanaProvisao(a.dias[itens[0].dataIndex])} ${dataProv(a.dias[itens[0].dataIndex])}` : '',
            label: item => `${item.dataset.label}: ${brl(item.raw)}`,
            footer: itens => itens.length ? `Total do dia: ${brl(a.totaisDia[itens[0].dataIndex])}` : '',
          },
        },
      },
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { font: { family: fonte } } },
        y: { stacked: true, beginAtZero: true,
             title: { display: true, text: unidade.nome, font: { family: fonte } },
             ticks: { callback: v => marcaEixoProvisao(v, unidade), font: { family: fonte } } },
      },
    },
  });
}

// Tabela dia × série: uma linha por dia, uma coluna por série e o total; linha de total embaixo.
function desenhaTabelaPainelProv(a){
  const th = (texto, classe) => cria('th', classe || '', texto);
  elProv('provPainelCab').replaceChildren(th('Dia'), ...a.series.map(s => th(s.nome, 'num')), th('Total', 'num'));
  elProv('provPainelCorpo').replaceChildren(...a.dias.map((d, i) => criaCom('tr', '', [
    celProv(`${diaSemanaProvisao(d)} ${dataProv(d)}`, 'num prov-dia'),
    ...a.series.map(s => celProv(brl(s.valores[i]), 'num')),
    celProv(brl(a.totaisDia[i]), 'num'),
  ])));
  elProv('provPainelRodape').replaceChildren(celProv('Total'), ...a.series.map(s => celProv(brl(somaReaisProv(s.valores)), 'num')), celProv(brl(a.total), 'num'));
}

// Liga a data (padrão: hoje) e o botão Agrupar por. Trocar a data lê o banco de novo;
// trocar o agrupamento só redesenha.
function iniciaPainelProv(){
  const data = elProv('provPainelData');
  data.value = hojeIsoProvisao();
  data.addEventListener('change', () => { if(telaProv.aberta){ telaProv.prontas.painel = true; atualizaPainelProv(); } });
  document.querySelectorAll('#provParte-painel [data-agrupar]').forEach(b => b.addEventListener('click', () => {
    painelProv.por = b.dataset.agrupar;
    document.querySelectorAll('#provParte-painel [data-agrupar]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    desenhaPainelProv();
  }));
}
