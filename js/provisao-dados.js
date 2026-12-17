/* =====================================================================
   PROVISÃO — CONVERSA COM O SUPABASE
   O que a tela Provisão pede ao banco:
     - a tabela empresas (para reconhecer o A1 + B1 do relatório e o filtro);
     - importar_dia (grava UM dia de digitação de uma empresa; a função do
       banco substitui o dia inteiro, tudo ou nada);
     - as views previsao, aguardando_inspecao e prazo_inspecao e as tabelas
       feriados, fornecedores e notas_entrada (painéis da etapa 6B);
     - a forma de pagamento de um fornecedor (a única alteração dos painéis).
   Quem decide quem pode ler e gravar é o RLS do banco, pelo token do
   Firebase (js/login/supabase.js). Aqui não há regra de conferência:
   elas ficam em js/conferencias/provisao-*.js.
   ===================================================================== */

const TAMANHO_PAGINA_SUPABASE = 1000;   // o PostgREST devolve no máximo isso por pedido

// Erro do Supabase numa frase para a tela (sem mostrar dado de arquivo).
function mensagemErroSupabase(err){
  const codigo = err && (err.code || err.status);
  if(codigo === '42501' || codigo === 401 || codigo === 403 || codigo === 'PGRST301')
    return 'O banco recusou: sem permissão. Saia e entre de novo; se continuar, peça ao administrador para rodar a ferramenta de acesso.';
  return 'O banco não respondeu como esperado' + (err && err.message ? ': ' + err.message : '.');
}

// Cliente do Supabase ou erro com o motivo (para as funções abaixo).
function clienteProvisao(){
  const cliente = supabaseConectado();
  if(!cliente) throw new Error(motivoSemSupabase());
  return cliente;
}

// Lê a tabela empresas do banco: [{ id, codigo_a1, nome }].
async function carregaEmpresasProvisao(){
  const { data, error } = await clienteProvisao().from('empresas').select('id, codigo_a1, nome');
  if(error) throw new Error(mensagemErroSupabase(error));
  return data || [];
}

// Grava um dia de digitação de uma empresa (substitui o dia inteiro no banco).
// Devolve { notas, fornecedores_novos, prefixos_desconhecidos }, como a função do banco.
async function gravaDiaProvisao(empresaId, dia, arquivo, linhas){
  const { data, error } = await clienteProvisao().rpc('importar_dia', {
    p_empresa_id: empresaId, p_dia: dia, p_arquivo: arquivo, p_linhas: linhas });
  if(error) throw new Error(mensagemErroSupabase(error));
  return data || {};
}

// Lê TODAS as linhas de um pedido, em páginas de 1000, para nenhuma ficar de fora da soma.
// monta() devolve o pedido já com select (com count 'exact'), filtros e uma ordem que não empata
// (senão uma linha pode cair em duas páginas). O total lido é conferido com a contagem do banco:
// não bateu (alguém gravou no meio da leitura) = erro, para ler de novo.
async function leTodasPaginasProvisao(monta){
  const todas = [];
  let contagem = null;
  for(let inicio = 0; ; inicio += TAMANHO_PAGINA_SUPABASE){
    const { data, error, count } = await monta().range(inicio, inicio + TAMANHO_PAGINA_SUPABASE - 1);
    if(error) throw new Error(mensagemErroSupabase(error));
    if(contagem === null) contagem = count;
    todas.push(...(data || []));
    if(!data || data.length < TAMANHO_PAGINA_SUPABASE) break;
  }
  if(typeof contagem === 'number' && contagem !== todas.length)
    throw new Error('Os dados mudaram durante a leitura. Clique em Atualizar.');
  return todas;
}

// Põe as ordens dadas no pedido (todas crescentes).
function ordenaPedidoProvisao(pedido, colunas){
  colunas.forEach(c => { pedido = pedido.order(c, { ascending: true }); });
  return pedido;
}

// Linhas da view previsao. filtro = { de, ate, empresa } (todos opcionais): de/ate em AAAA-MM-DD
// (as duas incluídas) sobre data_pagamento; empresa = o NOME da empresa (a view traz o nome).
async function lePrevisaoProvisao(filtro){
  const f = filtro || {};
  return leTodasPaginasProvisao(() => {
    let p = clienteProvisao().from('previsao').select(COLUNAS_PREVISAO.join(', '), { count: 'exact' });
    if(f.de) p = p.gte('data_pagamento', f.de);
    if(f.ate) p = p.lte('data_pagamento', f.ate);
    if(f.empresa) p = p.eq('empresa', f.empresa);
    return ordenaPedidoProvisao(p, ['id']);
  });
}

// Datas dos feriados (tabela feriados): ['AAAA-MM-DD'].
async function leFeriadosProvisao(){
  const linhas = await leTodasPaginasProvisao(() =>
    ordenaPedidoProvisao(clienteProvisao().from('feriados').select('data', { count: 'exact' }), ['data']));
  return linhas.map(l => String(l.data || '').slice(0, 10)).filter(Boolean);
}

// Notas em inspeção (view aguardando_inspecao), de uma empresa (nome) ou de todas.
async function leInspecaoProvisao(empresa){
  const colunas = ['empresa', 'fornecedor', 'numero_nota', 'prefixo', 'digitacao', 'emissao', 'vencimento',
    'valor_nota', 'dias_em_inspecao', 'dias_para_vencer', 'alerta'];
  return leTodasPaginasProvisao(() => {
    let p = clienteProvisao().from('aguardando_inspecao').select(colunas.join(', '), { count: 'exact' });
    if(empresa) p = p.eq('empresa', empresa);
    return ordenaPedidoProvisao(p, colunas);
  });
}

// Prazo médio de inspeção por fornecedor (view prazo_inspecao; a view não separa por empresa).
async function lePrazoInspecaoProvisao(){
  const colunas = ['fornecedor', 'dias_medio', 'dias_maximo'];
  return leTodasPaginasProvisao(() =>
    ordenaPedidoProvisao(clienteProvisao().from('prazo_inspecao').select(colunas.join(', '), { count: 'exact' }), colunas));
}

// Fornecedores (tabela fornecedores), de uma empresa (id) ou de todas.
async function leFornecedoresProvisao(empresaId){
  return leTodasPaginasProvisao(() => {
    let p = clienteProvisao().from('fornecedores').select('id, empresa_id, codigo_erp, nome, forma_pagamento', { count: 'exact' });
    if(empresaId) p = p.eq('empresa_id', empresaId);
    return ordenaPedidoProvisao(p, ['id']);
  });
}

// Quantas notas de entrada estão com prefixo desconhecido (tipo_id vazio), de uma empresa (id) ou
// de todas. A empresa vem da importação de cada nota.
async function contaPrefixoDesconhecidoProvisao(empresaId){
  let p = clienteProvisao().from('notas_entrada')
    .select('id, importacoes!inner(empresa_id)', { count: 'exact', head: true }).is('tipo_id', null);
  if(empresaId) p = p.eq('importacoes.empresa_id', empresaId);
  const { count, error } = await p;
  if(error) throw new Error(mensagemErroSupabase(error));
  return count || 0;
}

// Grava a forma de pagamento de UM fornecedor. Confere que o banco devolveu a linha gravada:
// o RLS recusa em silêncio (0 linhas) quando a pessoa não pode gravar, e isso vira erro aqui.
async function gravaFormaFornecedorProvisao(id, forma){
  const { data, error } = await clienteProvisao().from('fornecedores')
    .update({ forma_pagamento: forma }).eq('id', id).select('id, forma_pagamento');
  if(error) throw new Error(mensagemErroSupabase(error));
  if(!data || data.length !== 1) throw new Error('O banco não gravou (sem permissão para alterar este fornecedor).');
  return data[0];
}
