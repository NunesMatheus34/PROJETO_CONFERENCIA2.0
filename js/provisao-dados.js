/* =====================================================================
   PROVISÃO — CONVERSA COM O SUPABASE
   As três coisas que a tela Provisão pede ao banco:
     - a tabela empresas (para reconhecer o A1 + B1 do relatório);
     - importar_dia (grava UM dia de digitação de uma empresa; a função do
       banco substitui o dia inteiro, tudo ou nada);
     - a view previsao (conferência dos próximos 30 dias).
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

// Lê a view previsao entre duas datas (AAAA-MM-DD, as duas incluídas), em páginas de 1000,
// para nenhuma linha ficar de fora da soma. Ordena por todas as colunas lidas (linhas empatadas
// são iguais, então a página em que caem não muda a soma) e confere o total de linhas com a
// contagem do banco: não bateu (alguém gravou no meio da leitura) = erro, para ler de novo.
async function lePrevisao(de, ate){
  const C = COLUNAS_PREVISAO;
  const colunas = [C.data, C.empresa, C.tipo, C.valor];
  const todas = [];
  let contagem = null;
  for(let inicio = 0; ; inicio += TAMANHO_PAGINA_SUPABASE){
    let pedido = clienteProvisao().from('previsao').select(colunas.join(', '), { count: 'exact' })
      .gte(C.data, de).lte(C.data, ate);
    colunas.forEach(c => { pedido = pedido.order(c, { ascending: true }); });
    const { data, error, count } = await pedido.range(inicio, inicio + TAMANHO_PAGINA_SUPABASE - 1);
    if(error) throw new Error(mensagemErroSupabase(error));
    if(contagem === null) contagem = count;
    todas.push(...(data || []));
    if(!data || data.length < TAMANHO_PAGINA_SUPABASE) break;
  }
  if(typeof contagem === 'number' && contagem !== todas.length)
    throw new Error('A previsão mudou durante a leitura. Clique em Atualizar.');
  return todas;
}
