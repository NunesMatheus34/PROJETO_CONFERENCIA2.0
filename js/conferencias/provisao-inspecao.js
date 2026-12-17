/* =====================================================================
   PROVISÃO — REGRAS DA INSPEÇÃO E DOS FORNECEDORES
   Regras puras (sem tela e sem Supabase):
     - a ordem das notas em inspeção pelo alerta que a view
       aguardando_inspecao calcula ("vencida e em inspeção", depois
       "vence em até 7 dias", depois "aguardando");
     - a ordem dos fornecedores (os "a classificar" primeiro) e as
       quantidades/totais em aberto de cada um, a partir da view previsao.
   O texto do alerta vem do banco e vai para a tela como veio; aqui só
   se decide a ordem e a cor.
   Precisa de js/leitura/formatos.js (normaliza).
   ===================================================================== */

// Os três alertas, na ordem da tela, com a cor (status) de cada um.
const ALERTAS_INSPECAO = [
  { id: 'vencida',    nome: 'Vencida e em inspeção', cor: 'alerta' },
  { id: 'vence7',     nome: 'Vence em até 7 dias',   cor: 'aviso' },
  { id: 'aguardando', nome: 'Aguardando',            cor: 'neutro' },
];

// Qual dos três alertas é o texto do banco: "vencida..." → vencida; "vence em até 7 dias" → vence7;
// qualquer outro (inclusive vazio) → aguardando.
function alertaInspecao(texto){
  const t = normaliza(texto);
  if(t.includes('VENCIDA')) return ALERTAS_INSPECAO[0];
  if(t.includes('VENCE')) return ALERTAS_INSPECAO[1];
  return ALERTAS_INSPECAO[2];
}

// Número (ou null) de um campo que pode vir como texto.
function numeroOuNulo(v){
  if(v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
}

// Notas em inspeção em ordem: alerta (vencida, vence em 7 dias, aguardando), depois menos dias
// para vencer (sem número no fim), depois fornecedor. Não muda os registros: devolve outra lista.
function ordenaInspecao(registros){
  const posicao = r => ALERTAS_INSPECAO.indexOf(alertaInspecao(r.alerta));
  const dias = r => { const n = numeroOuNulo(r.dias_para_vencer); return n === null ? Infinity : n; };
  return [...(registros || [])].sort((a, b) => posicao(a) - posicao(b) || dias(a) - dias(b)
    || String(a.fornecedor || '').localeCompare(String(b.fornecedor || '')));
}

// Quantas notas há em cada alerta: { vencida, vence7, aguardando }.
function contaAlertasInspecao(registros){
  const conta = { vencida: 0, vence7: 0, aguardando: 0 };
  (registros || []).forEach(r => { conta[alertaInspecao(r.alerta).id]++; });
  return conta;
}

// Prazo médio por fornecedor em ordem: maior prazo médio primeiro (sem número no fim).
function ordenaPrazoInspecao(registros){
  const m = r => { const n = numeroOuNulo(r.dias_medio); return n === null ? -Infinity : n; };
  return [...(registros || [])].sort((a, b) => m(b) - m(a) || String(a.fornecedor || '').localeCompare(String(b.fornecedor || '')));
}

/* ---------- Fornecedores ---------- */

// Fornecedor sem forma de pagamento escolhida (vazia ou só espaço) = "a classificar".
function fornecedorAClassificar(f){ return !String((f && f.forma_pagamento) || '').trim(); }

// Fornecedores em ordem: os "a classificar" primeiro, depois por nome. Devolve outra lista.
function ordenaFornecedoresProvisao(lista){
  return [...(lista || [])].sort((a, b) => Number(fornecedorAClassificar(b)) - Number(fornecedorAClassificar(a))
    || String(a.nome || '').localeCompare(String(b.nome || '')));
}

// Chave para juntar o fornecedor da tabela com o da view previsao: empresa + nome, sem acento.
function chaveFornecedorProvisao(empresa, nome){ return normaliza(empresa) + '|' + normaliza(nome).replace(/\s+/g, ' '); }

// Quantidade de notas (número de nota diferente) e total em aberto por fornecedor, a partir das
// linhas já conferidas da previsao (linhaPrevisaoProvisao). Devolve { chave: { notas, total } }.
function abertoPorFornecedorProvisao(linhas){
  const soma = {};
  (linhas || []).forEach(l => {
    const k = chaveFornecedorProvisao(l.empresa, l.fornecedor);
    const s = soma[k] = soma[k] || { notas: new Set(), centavos: 0 };
    s.notas.add(l.nota);
    s.centavos += l.centavos;
  });
  const saida = {};
  Object.entries(soma).forEach(([k, s]) => { saida[k] = { notas: s.notas.size, total: s.centavos / 100 }; });
  return saida;
}
