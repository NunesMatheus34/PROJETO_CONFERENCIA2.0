/* =====================================================================
   PROVISÃO — REGRAS DA PREVISÃO DE PAGAMENTOS
   Regras puras (sem tela e sem Supabase) sobre as linhas da view
   previsao: dias úteis (sem sábado, domingo e feriado), o agrupamento do
   Painel (por empresa ou por forma, com o Estimado à parte), a soma por
   data de pagamento da aba Previsão e a aba do Excel.
   Somas sempre em centavos inteiros (nada de erro de arredondamento).
   Nada aqui cria ou corrige valor, data ou fornecedor: linha sem data,
   sem valor ou sem a marca de estimado fica fora da soma e é contada em
   "ignoradas" (a tela avisa).
   Precisa de js/leitura/formatos.js (normaliza, dataBR).
   ===================================================================== */

// Colunas lidas da view previsao (se a view mudar, só muda aqui).
const COLUNAS_PREVISAO = ['id', 'empresa', 'fornecedor', 'numero_nota', 'prefixo', 'forma',
  'data_pagamento', 'vencimento', 'valor', 'estimado', 'situacao'];

// As formas de pagamento: valor gravado no banco, nome na tela e cor do gráfico.
// "classificar" = fornecedor sem forma escolhida (forma vazia na view).
const FORMAS_PROVISAO = [
  { id: 'boleto',      nome: 'Boleto',        cor: '#257de0' },
  { id: 'deposito',    nome: 'Depósito',      cor: '#f47230' },
  { id: 'guia',        nome: 'Guia',          cor: '#00b894' },
  { id: 'classificar', nome: 'A classificar', cor: '#b3b3b3' },
];

// Cor FIXA de cada empresa no gráfico (pelo nome, sem acento e maiúsculo): não muda com o filtro.
// "CRV FILIAL" é o mesmo lugar que "CRV MINAS" (nome antigo).
const CORES_EMPRESA_PROVISAO = [
  { nomes: ['CRV MATRIZ'],               cor: '#257de0' },
  { nomes: ['CRV MINAS', 'CRV FILIAL'],  cor: '#f47230' },
  { nomes: ['RUBI MATRIZ'],              cor: '#00b894' },
  { nomes: ['RUBI FILIAL'],              cor: '#f2a600' },
];
const COR_EMPRESA_OUTRA_PROVISAO = '#6b7a8c';   // empresa que não está na lista acima
const SERIE_ESTIMADO_PROVISAO = { id: 'estimado', nome: 'Estimado (em inspeção)', cor: '#b3b3b3', estimado: true };

const DIAS_UTEIS_PAINEL = 7;
const NOMES_DIA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/* ---------- Datas ---------- */

// 'AAAA-MM-DD' → Date em UTC (meia-noite), para contar dias sem depender do fuso.
function utcDoIso(iso){
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

// Date em UTC → 'AAAA-MM-DD'.
function isoDoUtc(data){ return data.toISOString().slice(0, 10); }

// Dia de hoje (do computador) em 'AAAA-MM-DD'.
function hojeIsoProvisao(agora){
  const d = agora || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Texto é uma data 'AAAA-MM-DD' (pode vir com hora depois)? Devolve só a data, ou ''.
function dataIsoProvisao(v){
  const s = typeof v === 'string' ? v.slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

// Os n próximos dias úteis a partir de inicioIso (ele incluído, se for útil), pulando
// sábado, domingo e os feriados dados (lista de 'AAAA-MM-DD'). Devolve ['AAAA-MM-DD'].
function proximosDiasUteis(inicioIso, n, feriados){
  const fora = new Set(feriados || []);
  const dias = [];
  const d = utcDoIso(inicioIso);
  for(let voltas = 0; dias.length < n && voltas < 3660; voltas++){
    const iso = isoDoUtc(d);
    const semana = d.getUTCDay();
    if(semana !== 0 && semana !== 6 && !fora.has(iso)) dias.push(iso);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dias;
}

// Dia da semana curto ('seg', 'sáb'...) de uma data 'AAAA-MM-DD'.
function diaSemanaProvisao(iso){ return NOMES_DIA_SEMANA[utcDoIso(iso).getUTCDay()]; }

// "vence sáb → paga seg" quando o vencimento não é o dia do pagamento; '' quando é o mesmo
// (ou quando falta uma das datas).
function rotuloVenceProvisao(vencimento, pagamento){
  const v = dataIsoProvisao(vencimento), p = dataIsoProvisao(pagamento);
  if(!v || !p || v === p) return '';
  return `vence ${diaSemanaProvisao(v)} → paga ${diaSemanaProvisao(p)}`;
}

/* ---------- Linhas da view ---------- */

// Forma de pagamento da linha: 'boleto' | 'deposito' | 'guia' | 'classificar' (vazio ou desconhecida).
function formaDaLinhaProvisao(forma){
  const f = normaliza(forma).toLowerCase();
  return FORMAS_PROVISAO.some(x => x.id === f && x.id !== 'classificar') ? f : 'classificar';
}

// Uma linha da view já conferida: { id, empresa, fornecedor, nota, prefixo, forma, data, vencimento,
// centavos, estimado, situacao }, ou null se faltar data de pagamento, valor numérico ou a marca
// estimado (true/false). Nota e prefixo continuam texto, como vieram.
function linhaPrevisaoProvisao(r){
  const data = dataIsoProvisao(r && r.data_pagamento);
  const valor = r && r.valor !== null && r.valor !== '' ? Number(r.valor) : NaN;
  if(!data || !isFinite(valor) || typeof r.estimado !== 'boolean') return null;
  const texto = v => (v === null || v === undefined) ? '' : String(v);
  return {
    id: r.id, empresa: texto(r.empresa), fornecedor: texto(r.fornecedor), nota: texto(r.numero_nota),
    prefixo: texto(r.prefixo), forma: formaDaLinhaProvisao(r.forma), data,
    vencimento: dataIsoProvisao(r.vencimento), centavos: Math.round(valor * 100), estimado: r.estimado,
    situacao: texto(r.situacao),
  };
}

// Separa as linhas boas das que ficam fora da soma: { linhas, ignoradas }.
function linhasPrevisaoProvisao(registros){
  const linhas = [];
  let ignoradas = 0;
  (registros || []).forEach(r => { const l = linhaPrevisaoProvisao(r); if(l) linhas.push(l); else ignoradas++; });
  return { linhas, ignoradas };
}

// Cor fixa da empresa pelo nome (a mesma com ou sem filtro).
function corEmpresaProvisao(nome){
  const n = normaliza(nome).replace(/\s+/g, ' ');
  const achada = CORES_EMPRESA_PROVISAO.find(c => c.nomes.includes(n));
  return achada ? achada.cor : COR_EMPRESA_OUTRA_PROVISAO;
}

// Posição da empresa na ordem fixa da pilha (as que não estão na lista vão depois).
function ordemEmpresaProvisao(nome){
  const n = normaliza(nome).replace(/\s+/g, ' ');
  const i = CORES_EMPRESA_PROVISAO.findIndex(c => c.nomes.includes(n));
  return i < 0 ? CORES_EMPRESA_PROVISAO.length : i;
}

/* ---------- Painel (7 dias úteis) ---------- */

// Agrupa as linhas por dia e por série para o gráfico e a tabela do Painel.
// dias = ['AAAA-MM-DD'] (os 7 dias úteis); por = 'empresa' | 'forma'.
// Firme (estimado = false) vai para a série da empresa ou da forma; o Estimado é SEMPRE a última
// série (fica no topo da pilha). Por forma, as 4 formas aparecem sempre; por empresa, só as que têm
// valor, na ordem fixa. Valores em reais (calculados em centavos).
// Devolve { dias, series:[{ id, nome, cor, estimado, valores:[por dia] }], totaisDia, firme, estimado,
// total, maiorDia:{ data, valor } | null, foraDosDias, ignoradas }.
function agrupaPainelProvisao(registros, dias, por){
  const { linhas, ignoradas } = linhasPrevisaoProvisao(registros);
  const posicao = {};
  dias.forEach((d, i) => { posicao[d] = i; });
  const series = {};
  const zeros = () => dias.map(() => 0);
  if(por === 'forma') FORMAS_PROVISAO.forEach(f => { series[f.id] = { id: f.id, nome: f.nome, cor: f.cor, estimado: false, valores: zeros() }; });
  const estimado = { ...SERIE_ESTIMADO_PROVISAO, valores: zeros() };
  let foraDosDias = 0;
  linhas.forEach(l => {
    const i = posicao[l.data];
    if(i === undefined){ foraDosDias++; return; }
    let serie = estimado;
    if(!l.estimado){
      const id = por === 'forma' ? l.forma : 'emp:' + normaliza(l.empresa);
      serie = series[id] = series[id] || { id, nome: l.empresa || '(sem empresa)', cor: corEmpresaProvisao(l.empresa), estimado: false, valores: zeros() };
    }
    serie.valores[i] += l.centavos;
  });
  let lista = Object.values(series);
  if(por !== 'forma') lista = lista.sort((a, b) => ordemEmpresaProvisao(a.nome) - ordemEmpresaProvisao(b.nome) || a.nome.localeCompare(b.nome));
  lista.push(estimado);
  const totaisDia = dias.map((_, i) => lista.reduce((s, x) => s + x.valores[i], 0));
  const somaEst = estimado.valores.reduce((s, v) => s + v, 0);
  const total = totaisDia.reduce((s, v) => s + v, 0);
  let maior = null;
  totaisDia.forEach((v, i) => { if(v > 0 && (!maior || v > maior.valor)) maior = { data: dias[i], valor: v }; });
  return {
    dias,
    series: lista.map(x => ({ ...x, valores: x.valores.map(v => v / 100) })),
    totaisDia: totaisDia.map(v => v / 100),
    firme: (total - somaEst) / 100, estimado: somaEst / 100, total: total / 100,
    maiorDia: maior ? { data: maior.data, valor: maior.valor / 100 } : null,
    foraDosDias, ignoradas,
  };
}

// Unidade do eixo do gráfico pelo maior valor: R$ mi a partir de 1 milhão, senão R$ mil.
function unidadeEixoProvisao(maiorValor){
  return maiorValor >= 1e6 ? { nome: 'R$ mi', divisor: 1e6 } : { nome: 'R$ mil', divisor: 1e3 };
}

// Número do eixo na unidade escolhida: 1250000 em R$ mi → "1,3"; 0 → "0".
function marcaEixoProvisao(valor, unidade){
  return (valor / unidade.divisor).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

/* ---------- Aba Previsão (30 ou 60 dias úteis) ---------- */

// Soma por data de pagamento: firme separado por forma, estimado à parte, e os títulos de cada dia
// (em ordem de empresa, fornecedor e nota). Devolve { dias:[{ data, boleto, deposito, guia,
// classificar, firme, estimado, total, titulos }], boleto, deposito, guia, classificar, firme,
// estimado, total, titulos (todas as linhas boas), ignoradas }. Valores em reais.
function somaPrevisaoDiaria(registros){
  const { linhas, ignoradas } = linhasPrevisaoProvisao(registros);
  const campos = ['boleto', 'deposito', 'guia', 'classificar', 'estimado'];
  const porData = {};
  linhas.forEach(l => {
    const d = porData[l.data] = porData[l.data] || { data: l.data, cent: { boleto: 0, deposito: 0, guia: 0, classificar: 0, estimado: 0 }, titulos: [] };
    d.cent[l.estimado ? 'estimado' : l.forma] += l.centavos;
    d.titulos.push(l);
  });
  const geral = { boleto: 0, deposito: 0, guia: 0, classificar: 0, estimado: 0 };
  const ordem = (a, b) => a.empresa.localeCompare(b.empresa) || a.fornecedor.localeCompare(b.fornecedor) || a.nota.localeCompare(b.nota, undefined, { numeric: true });
  const dias = Object.keys(porData).sort().map(k => {
    const d = porData[k];
    campos.forEach(c => { geral[c] += d.cent[c]; });
    const firme = d.cent.boleto + d.cent.deposito + d.cent.guia + d.cent.classificar;
    const saida = { data: k, titulos: d.titulos.sort(ordem) };
    campos.forEach(c => { saida[c] = d.cent[c] / 100; });
    saida.firme = firme / 100;
    saida.total = (firme + d.cent.estimado) / 100;
    return saida;
  });
  const firme = geral.boleto + geral.deposito + geral.guia + geral.classificar;
  const saida = { dias, titulos: dias.flatMap(d => d.titulos), ignoradas };
  campos.forEach(c => { saida[c] = geral[c] / 100; });
  saida.firme = firme / 100;
  saida.total = (firme + geral.estimado) / 100;
  return saida;
}

// Data 'AAAA-MM-DD' como data do Excel (UTC, sem hora), ou '' sem data.
function dataExcelProvisao(iso){ return iso ? utcDoIso(iso) : ''; }

// Aba do Excel com os títulos do período (para escreveAba de js/excel.js). Nota e prefixo vão como
// TEXTO (fmt '@'), para não perder zero à esquerda; datas como data; valor como número.
function abaExcelPrevisao(titulos, de, ate, empresaNome){
  const nomeForma = id => (FORMAS_PROVISAO.find(f => f.id === id) || {}).nome || '';
  return {
    nome: 'Previsão',
    titulo: `Previsão de pagamentos de ${dataBR(de)} a ${dataBR(ate)} · ${empresaNome || 'Todas as empresas'}`,
    cor: 'neutro',
    colunas: [
      { cab: 'Empresa', w: 16 }, { cab: 'Fornecedor', w: 38 }, { cab: 'Nota', w: 12, fmt: '@' },
      { cab: 'Prefixo', w: 10, fmt: '@' }, { cab: 'Vencimento', w: 12, fmt: 'dd/mm/yyyy' },
      { cab: 'Data de pagamento', w: 17, fmt: 'dd/mm/yyyy' }, { cab: 'Valor', w: 15, fmt: '#,##0.00' },
      { cab: 'Forma', w: 14 }, { cab: 'Estimado', w: 10 }, { cab: 'Situação', w: 22 },
    ],
    linhas: titulos.map(t => [
      t.empresa, t.fornecedor, t.nota, t.prefixo, dataExcelProvisao(t.vencimento), dataExcelProvisao(t.data),
      t.centavos / 100, t.estimado ? '' : nomeForma(t.forma), t.estimado ? 'Sim' : 'Não', t.situacao,
    ]),
  };
}
