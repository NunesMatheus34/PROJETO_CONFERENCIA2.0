/* =====================================================================
   TELA PROVISÃO (Caixa › Provisão) — só desenho
   Filtro de empresa no topo (vale para todas as abas), avisos sempre
   visíveis e cinco abas: Painel (abre primeiro), Previsão, Em inspeção,
   Fornecedores e Importar.
   Este arquivo tem o esqueleto (filtro, abas, avisos, quando ler o banco)
   e a aba Importar (etapa 6A, sem mudança: lê um ou mais Relatórios de
   Entradas I no navegador e grava cada dia de digitação com a
   importar_dia). O Painel está em js/telas/provisao-painel.js; Previsão,
   Em inspeção e Fornecedores em js/telas/provisao-listas.js.
   As regras estão em js/conferencias/provisao-*.js; a conversa com o
   banco em js/provisao-dados.js. Tudo que vem do arquivo ou do banco vai
   para a tela com textContent. O histórico do Firestore recebe só
   quantidades (títulos e dias).
   ===================================================================== */

const ABAS_PROVISAO = ['painel', 'previsao', 'inspecao', 'fornecedores', 'importar'];

// Estado da tela.
//   Importar: arquivos lidos ({ nome, empresa, grupo, linhas, resumo } ou { nome, erro }), número da
//   leitura (para descartar uma leitura velha) e se está gravando.
//   Painéis: aba aberta, empresas do banco (filtro), "geração" da leitura (sobe a cada Atualizar ou
//   troca de filtro: resposta de uma geração velha é descartada), leituras guardadas da geração
//   (cache) e abas já desenhadas nela (prontas).
const telaProv = { arquivos: [], pedido: 0, gravando: false,
  aba: 'painel', aberta: false, empresas: [], geracao: 0, cache: {}, prontas: {} };

// Atalho para os elementos da tela.
function elProv(id){ return document.getElementById(id); }

// Data AAAA-MM-DD como dd/mm/aaaa (só para mostrar).
function dataProv(iso){ return dataBR(iso); }

// Célula de texto (textContent) com classe opcional.
function celProv(texto, classe){ return cria('td', classe || '', texto); }

// Linha "nada para mostrar" que ocupa a tabela inteira.
function linhaVaziaProv(texto, colunas){
  return criaCom('tr', '', [Object.assign(celProv(texto, 'vazio'), { colSpan: colunas })]);
}

/* ---------- Filtro de empresa e leituras guardadas ---------- */

// Empresa escolhida no filtro ({ id, nome } da tabela empresas) ou null para "Todas".
function empresaFiltroProv(){
  const id = elProv('provEmpresa').value;
  return telaProv.empresas.find(e => String(e.id) === id) || null;
}

// Lê do banco UMA vez por geração: a mesma chave devolve a mesma leitura (as abas e os avisos
// dividem as leituras). Se a leitura falhar, ela sai da memória (o próximo pedido tenta de novo).
function dadoProv(chave, ler){
  if(!telaProv.cache[chave]){
    const g = telaProv.geracao;
    telaProv.cache[chave] = ler().catch(err => { if(g === telaProv.geracao) delete telaProv.cache[chave]; throw err; });
  }
  return telaProv.cache[chave];
}

// Feriados (não mudam com o filtro; ficam guardados até o Atualizar).
function feriadosProv(){ return dadoProv('feriados', leFeriadosProvisao); }

// Notas em inspeção da empresa do filtro (Em inspeção e avisos).
function inspecaoProv(){
  const emp = empresaFiltroProv();
  return dadoProv('inspecao', () => leInspecaoProvisao(emp ? emp.nome : ''));
}

// Fornecedores da empresa do filtro (Fornecedores e avisos).
function fornecedoresProv(){
  const emp = empresaFiltroProv();
  return dadoProv('fornecedores', () => leFornecedoresProvisao(emp ? emp.id : ''));
}

// Começa uma geração nova: esquece as leituras e as abas desenhadas, redesenha os avisos e a aba
// aberta. Chamada pelo Atualizar, pela troca de empresa e depois de gravar.
function recarregaProv(){
  telaProv.geracao++;
  telaProv.cache = {};
  telaProv.prontas = {};
  limpaMensagem(elProv('provErro'));
  desenhaAvisosProv();
  carregaAbaProv(telaProv.aba);
}

// Desenha a aba se ela ainda não foi desenhada nesta geração (a Importar não lê o banco).
function carregaAbaProv(aba){
  if(aba === 'importar' || telaProv.prontas[aba] || !telaProv.aberta) return;
  telaProv.prontas[aba] = true;
  const desenha = { painel: atualizaPainelProv, previsao: atualizaPrevisaoProv,
                    inspecao: atualizaInspecaoProv, fornecedores: atualizaFornecedoresProv }[aba];
  desenha();
}

/* ---------- Abas ---------- */

// Mostra a aba escolhida, marca o botão dela e desenha o que ainda não foi lido.
function trocaAbaProv(aba){
  telaProv.aba = aba;
  ABAS_PROVISAO.forEach(a => {
    elProv('provParte-' + a).hidden = a !== aba;
    elProv('provAba-' + a).setAttribute('aria-selected', String(a === aba));
  });
  carregaAbaProv(aba);
}

/* ---------- Avisos do topo ---------- */

// Os quatro avisos do topo (sempre visíveis), cada um um botão que leva para a aba certa.
// Só aparece o aviso que tem quantidade maior que zero. Leituras que falharem não derrubam os outros.
async function desenhaAvisosProv(){
  const g = telaProv.geracao;
  const area = elProv('provAvisos');
  const emp = empresaFiltroProv();
  const [insp, forn, prefixos] = await Promise.allSettled([
    inspecaoProv(), fornecedoresProv(),
    dadoProv('prefixos', () => contaPrefixoDesconhecidoProvisao(emp ? emp.id : '')),
  ]);
  if(g !== telaProv.geracao) return;
  const avisos = [];
  if(insp.status === 'fulfilled'){
    const c = contaAlertasInspecao(insp.value);
    avisos.push({ n: c.vencida, cor: 'alerta', texto: c.vencida === 1 ? 'nota vencida e em inspeção' : 'notas vencidas e em inspeção', aba: 'inspecao' });
    avisos.push({ n: c.vence7, cor: 'aviso', texto: c.vence7 === 1 ? 'nota vence em até 7 dias (em inspeção)' : 'notas vencem em até 7 dias (em inspeção)', aba: 'inspecao' });
  }
  if(forn.status === 'fulfilled'){
    const n = forn.value.filter(fornecedorAClassificar).length;
    avisos.push({ n, cor: 'aviso', texto: n === 1 ? 'fornecedor a classificar' : 'fornecedores a classificar', aba: 'fornecedores' });
  }
  if(prefixos.status === 'fulfilled'){
    const n = prefixos.value;
    avisos.push({ n, cor: 'aviso', texto: n === 1 ? 'nota com prefixo desconhecido' : 'notas com prefixo desconhecido', aba: 'importar' });
  }
  area.replaceChildren(...avisos.filter(a => a.n > 0).map(a => {
    const b = criaCom('button', 'prov-aviso st-' + a.cor, [cria('span', 'prov-aviso-qtd', String(a.n)), cria('span', '', a.texto)]);
    b.type = 'button';
    b.addEventListener('click', () => trocaAbaProv(a.aba));
    return b;
  }));
  const falha = [insp, forn, prefixos].find(x => x.status === 'rejected');
  if(falha) mostraErro(elProv('provErro'), 'Alguns avisos não carregaram. ' + falha.reason.message);
}

/* ---------- Abertura da tela ---------- */

// Primeira vez que a tela aparece com o site liberado: lê as empresas do banco (filtro) e desenha
// os avisos e a aba aberta. Sem Supabase não faz nada (a tela já diz o porquê).
async function abreTelaProv(){
  if(telaProv.aberta || !supabaseConectado()) return;
  telaProv.aberta = true;
  try{
    telaProv.empresas = await carregaEmpresasProvisao();
  }catch(err){
    telaProv.aberta = false;
    mostraErro(elProv('provErro'), err.message);
    return;
  }
  const filtro = elProv('provEmpresa');
  filtro.replaceChildren(cria('option', '', 'Todas'),
    ...[...telaProv.empresas].sort((a, b) => String(a.nome).localeCompare(String(b.nome))).map(e => {
      const o = cria('option', '', e.nome);
      o.value = String(e.id);
      return o;
    }));
  filtro.firstChild.value = '';
  recarregaProv();
}

// A tela está à vista com o site liberado (depois do login)?
function telaProvVisivel(){
  return !document.getElementById('tela-provisao').hidden && !document.body.classList.contains('travado');
}

/* ---------- A) Importar ---------- */

// Volta a importação ao começo: sem arquivo, sem resumo e sem resultado.
function recomecaProv(){
  if(telaProv.gravando) return;
  telaProv.pedido++;
  telaProv.arquivos = [];
  preparaCaixaEnvio(elProv('provCaixa'), false, 'Nenhum arquivo escolhido');
  limpaMensagem(elProv('provAlerta')); limpaMensagem(elProv('provAviso'));
  elProv('provResumo').hidden = true;
  elProv('provGravado').hidden = true;
  elProv('provGravar').disabled = true;
}

// Lê UM arquivo e devolve { nome, empresa, grupo, linhas, resumo } ou { nome, erro }.
// Empresa não reconhecida ou sem permissão também recusa o arquivo.
async function leArquivoProv(arquivo, empresasBanco){
  const nome = arquivo.name;
  if(!/\.xlsx$/i.test(nome)) return { nome, erro: 'Não é um Excel .xlsx.' };
  let leitura;
  try{ leitura = await lerMatrizComTexto(arquivo); }
  catch(e){ return { nome, erro: 'Não consegui abrir o Excel.' }; }
  const r = leRelatorioEntradas(leitura);
  if(r.erro) return { nome, erro: r.erro };
  const emp = empresaDoRelatorioEntradas(r.a1, r.b1, empresasBanco);
  if(emp.erro) return { nome, erro: emp.erro };
  const local = empresaLocalProv(r.a1, emp.grupo);
  if(!local || !empresaPermitida(local)) return { nome, erro: `Você não tem permissão para a empresa ${emp.empresa.nome}.` };
  return { nome, empresa: emp.empresa, local, linhas: r.linhas, resumo: resumoEntradas(r.linhas) };
}

// Empresa da tabela do site (js/empresas.js) com o mesmo número no A1 e o mesmo grupo (CRV/RUBI):
// serve para a permissão por empresa e para o histórico. null se não houver.
function empresaLocalProv(a1, grupo){
  return EMPRESAS.find(e => e.numero === a1 && e.grupo === grupo) || null;
}

// Arquivos escolhidos: lê todos (cada um no navegador), mostra recusas e o resumo.
async function recebeArquivosProv(lista){
  if(telaProv.gravando) return;
  const pedido = ++telaProv.pedido;
  limpaMensagem(elProv('provAlerta')); limpaMensagem(elProv('provAviso'));
  elProv('provGravado').hidden = true;
  elProv('provGravar').disabled = true;
  let empresasBanco;
  try{ empresasBanco = await carregaEmpresasProvisao(); }
  catch(err){
    if(pedido !== telaProv.pedido) return;
    recusaCaixaEnvio(elProv('provCaixa'));
    mostraErro(elProv('provAlerta'), err.message);
    return;
  }
  const lidos = [];
  for(const arquivo of lista) lidos.push(await leArquivoProv(arquivo, empresasBanco));
  if(pedido !== telaProv.pedido) return;   // escolheram outros arquivos no meio da leitura
  telaProv.arquivos = lidos;
  mostraLeituraProv();
}

// Mostra as recusas (alerta), os dias em dois arquivos (alerta) e o resumo; libera o Gravar
// só se tudo estiver certo: nenhum arquivo recusado e nenhum dia repetido.
function mostraLeituraProv(){
  const recusados = telaProv.arquivos.filter(a => a.erro);
  const bons = telaProv.arquivos.filter(a => !a.erro);
  const repetidos = diasEmDoisArquivosEntradas(bons.map(a => ({
    nome: a.nome, empresaId: a.empresa.id, dias: a.resumo.dias.map(d => d.dia) })));
  const itens = recusados.map(a => `${a.nome}: ${a.erro}`);
  repetidos.forEach(x => {
    const emp = bons.find(a => a.empresa.id === x.empresaId).empresa.nome;
    itens.push(`${emp}, dia ${dataProv(x.dia)}: está em ${x.arquivos.length} arquivos (${x.arquivos.join(', ')}). Envie só um arquivo por período.`);
  });
  if(itens.length){
    recusaCaixaEnvio(elProv('provCaixa'));
    mostraMensagens(elProv('provAlerta'), 'alerta', ['Nada foi gravado. Corrija e escolha os arquivos de novo:', ...itens]);
  }
  desenhaResumoProv(bons);
  elProv('provGravar').disabled = !bons.length || itens.length > 0;
}

// Desenha o resumo antes de gravar: uma linha por arquivo lido.
function desenhaResumoProv(bons){
  const corpo = elProv('provResumoCorpo');
  corpo.replaceChildren(...bons.map(a => {
    const r = a.resumo;
    const dias = r.dias.length === 1 ? dataProv(r.dias[0].dia)
      : `${r.dias.length} dias (${dataProv(r.dias[0].dia)} a ${dataProv(r.dias[r.dias.length - 1].dia)})`;
    return criaCom('tr', '', [
      celProv(a.nome), celProv(a.empresa.nome), celProv(dias),
      celProv(String(r.titulos), 'num'), celProv(String(r.parcelas), 'num'), celProv(brl(r.total), 'num'), celProv(String(r.inspecao), 'num'),
      celProv('aparecem depois de gravar', 'sub'),
    ]);
  }));
  elProv('provResumo').hidden = !bons.length;
}

// Grava todos os dias de todos os arquivos, um por vez, e mostra o resultado de cada dia.
// Um dia que o banco recusar não grava nada dele (a função é tudo ou nada) e não para os outros.
async function gravaProv(){
  const bons = telaProv.arquivos.filter(a => !a.erro);
  if(!bons.length || telaProv.gravando) return;
  telaProv.gravando = true;
  elProv('provGravar').disabled = true;
  elProv('provNova').disabled = true;
  elProv('provCaixa').querySelector('input').disabled = true;
  const corpo = elProv('provGravadoCorpo');
  corpo.replaceChildren();
  elProv('provGravado').hidden = false;
  let ok = 0, falhas = 0;
  for(const a of bons){
    let notasArquivo = 0, diasArquivo = 0;
    for(const d of separaPorDiaEntradas(a.linhas)){
      elProv('provGravadoInfo').textContent = `Gravando ${a.empresa.nome}, dia ${dataProv(d.dia)}…`;
      try{
        const r = await gravaDiaProvisao(a.empresa.id, d.dia, a.nome, d.linhas.map(linhaParaBancoEntradas));
        ok++; diasArquivo++; notasArquivo += Number(r.notas) || 0;
        corpo.append(linhaGravadoProv(a.empresa.nome, d.dia, r, ''));
      }catch(err){
        falhas++;
        corpo.append(linhaGravadoProv(a.empresa.nome, d.dia, null, err.message));
      }
    }
    if(diasArquivo) registraUso({ tela: 'provisao', banco: '', empresa: a.local, abas: { notas: notasArquivo, dias: diasArquivo } });
  }
  telaProv.gravando = false;
  elProv('provNova').disabled = false;
  elProv('provCaixa').querySelector('input').disabled = false;
  elProv('provGravadoInfo').textContent = falhas
    ? `${ok} dia(s) gravado(s) e ${falhas} recusado(s) pelo banco: veja a coluna Situação.`
    : `Pronto: ${ok} dia(s) gravado(s).`;
  if(falhas) mostraErro(elProv('provAlerta'), `${falhas} dia(s) não foram gravados. Os outros foram. Confira e grave de novo o mesmo arquivo.`);
  if(ok && telaProv.aberta) recarregaProv();   // os painéis e os avisos leem de novo
}

// Uma linha do resultado da gravação (r = o que a importar_dia devolveu; erro = frase da recusa).
function linhaGravadoProv(empresa, dia, r, erro){
  const prefixos = r && Array.isArray(r.prefixos_desconhecidos) ? r.prefixos_desconhecidos.map(String).join(', ')
                 : (r && r.prefixos_desconhecidos != null ? String(r.prefixos_desconhecidos) : '');
  const situacao = cria('span', 'etiqueta st-' + (erro ? 'alerta' : 'ok'), erro ? 'Recusado' : 'Gravado');
  const tdSit = criaCom('td', '', [situacao, erro ? cria('span', 'sub', erro) : null]);
  return criaCom('tr', erro ? 'linha-alerta' : '', [
    celProv(empresa), celProv(dataProv(dia), 'num'),
    celProv(r ? String(r.notas ?? '') : '—', 'num'), celProv(r ? String(r.fornecedores_novos ?? '') : '—', 'num'),
    celProv(prefixos || (r ? 'nenhum' : '—')), tdSit,
  ]);
}

/* ---------- Ligação ---------- */

// Liga o filtro, as abas, a caixa de arquivos e os botões da tela (chamada uma vez pelo js/app.js).
// Os painéis leem o banco quando a tela aparece pela primeira vez depois do login (o observador
// olha a tela e o "travado" do site). Sem Supabase (SDK não carregou ou não configurado), a tela
// diz o porquê e trava a caixa e os botões.
function iniciaTelaProvisao(){
  ABAS_PROVISAO.forEach(a => elProv('provAba-' + a).addEventListener('click', () => trocaAbaProv(a)));
  elProv('provEmpresa').addEventListener('change', recarregaProv);
  elProv('provAtualizar').addEventListener('click', recarregaProv);
  ligaCaixaEnvio(elProv('provCaixa'), recebeArquivosProv, { varios: true });
  elProv('provGravar').addEventListener('click', gravaProv);
  elProv('provNova').addEventListener('click', recomecaProv);
  iniciaPainelProv();
  iniciaListasProv();
  const olha = () => { if(telaProvVisivel()) abreTelaProv(); };
  const observador = new MutationObserver(olha);
  observador.observe(document.getElementById('tela-provisao'), { attributes: true, attributeFilter: ['hidden'] });
  observador.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('load', () => {
    const motivo = typeof motivoSemSupabase === 'function' ? motivoSemSupabase() : 'Supabase indisponível.';
    if(!motivo){ olha(); return; }
    mostraErro(elProv('provSemBanco'), motivo);
    preparaCaixaEnvio(elProv('provCaixa'), true, 'Banco da Provisão indisponível');
    elProv('provAtualizar').disabled = true;
    elProv('provEmpresa').disabled = true;
  });
}
