/* =====================================================================
   PROVISÃO — CONFERÊNCIA SIMPLES DA PREVISÃO
   Regras puras (sem tela e sem Supabase): junta as linhas da view
   previsao por data de pagamento e soma o total FIRME (nota lançada)
   e o total ESTIMADO. Os painéis completos ficam para a etapa 6B.
   Os nomes das colunas da view ficam em COLUNAS_PREVISAO: se a view
   mudar, só muda aqui.
   ===================================================================== */

// Colunas lidas da view previsao.
const COLUNAS_PREVISAO = { data: 'data_pagamento', valor: 'valor', tipo: 'tipo', empresa: 'empresa_id' };
const DIAS_PREVISAO = 30;

// Período da conferência: de hoje até hoje + 30 dias, em AAAA-MM-DD (dia local).
function periodoPrevisao(hoje){
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ate = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + DIAS_PREVISAO);
  return { de: iso(hoje), ate: iso(ate) };
}

// Soma por data de pagamento: [{ data, firme, estimado, total }] em ordem de data,
// mais { firme, estimado, total, ignoradas } do período. Linha sem data, sem valor numérico
// ou com tipo que não é "firme" nem "estimado" não entra na soma e é contada em ignoradas
// (a tela avisa: nada é somado às cegas).
function somaPrevisaoPorData(registros){
  const C = COLUNAS_PREVISAO;
  const porData = {};
  let ignoradas = 0;
  (registros || []).forEach(r => {
    const data = typeof r[C.data] === 'string' ? r[C.data].slice(0, 10) : '';
    const valor = typeof r[C.valor] === 'number' ? r[C.valor] : Number(r[C.valor]);
    const tipo = String(r[C.tipo] || '').toLowerCase();
    if(!/^\d{4}-\d{2}-\d{2}$/.test(data) || !isFinite(valor) || r[C.valor] === null || (tipo !== 'firme' && tipo !== 'estimado')){
      ignoradas++;
      return;
    }
    const d = porData[data] = porData[data] || { data, firme: 0, estimado: 0 };
    d[tipo] += Math.round(valor * 100);
  });
  const dias = Object.keys(porData).sort().map(k => {
    const d = porData[k];
    return { data: k, firme: d.firme / 100, estimado: d.estimado / 100, total: (d.firme + d.estimado) / 100 };
  });
  const soma = campo => Math.round(dias.reduce((s, d) => s + Math.round(d[campo] * 100), 0)) / 100;
  return { dias, firme: soma('firme'), estimado: soma('estimado'), total: soma('total'), ignoradas };
}
