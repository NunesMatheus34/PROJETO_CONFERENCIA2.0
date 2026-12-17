/* =====================================================================
   TELA PROVISÃO (Caixa › Provisão) — só desenho
   Duas abas:
     A) Importar notas de entrada: lê um ou mais Relatórios de Entradas I
        (RCO0408R) no navegador, mostra o resumo de cada arquivo e, no
        Gravar, manda cada dia de digitação para a importar_dia do banco;
        depois mostra o resultado por dia.
     B) Conferência: total firme e estimado por data de pagamento dos
        próximos 30 dias (view previsao).
   As regras estão em js/conferencias/provisao-entradas.js e
   provisao-previsao.js; a conversa com o banco em js/provisao-dados.js.
   Tudo que vem do arquivo ou do banco vai para a tela com textContent.
   O histórico do Firestore recebe só quantidades (títulos e dias).
   ===================================================================== */

// Estado da tela: arquivos lidos ({ nome, empresa, grupo, linhas, resumo } ou { nome, erro }),
// número da leitura (para descartar uma leitura velha) e se está gravando.
const telaProv = { arquivos: [], pedido: 0, gravando: false };

// Atalho para os elementos da tela.
function elProv(id){ return document.getElementById(id); }

// Data AAAA-MM-DD como dd/mm/aaaa (só para mostrar).
function dataProv(iso){ return dataBR(iso); }

/* ---------- Abas ---------- */

// Mostra a aba escolhida ('importar' ou 'conferencia') e marca o botão dela.
function trocaAbaProv(aba){
  elProv('provImportar').hidden = aba !== 'importar';
  elProv('provConferencia').hidden = aba !== 'conferencia';
  elProv('provImportarAba').setAttribute('aria-selected', String(aba === 'importar'));
  elProv('provConferenciaAba').setAttribute('aria-selected', String(aba === 'conferencia'));
  if(aba === 'conferencia' && elProv('provPrevisao').hidden) atualizaPrevisaoProv();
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

// Célula de texto (textContent) com classe opcional.
function celProv(texto, classe){ return cria('td', classe || '', texto); }

// Desenha o resumo antes de gravar: uma linha por arquivo lido.
function desenhaResumoProv(bons){
  const corpo = elProv('provResumoCorpo');
  corpo.replaceChildren(...bons.map(a => {
    const r = a.resumo;
    const dias = r.dias.length === 1 ? dataProv(r.dias[0].dia)
      : `${r.dias.length} dias (${dataProv(r.dias[0].dia)} a ${dataProv(r.dias[r.dias.length - 1].dia)})`;
    return criaCom('tr', '', [
      celProv(a.nome), celProv(a.empresa.nome), celProv(dias),
      celProv(String(r.titulos), 'num'), celProv(brl(r.total), 'num'), celProv(String(r.inspecao), 'num'),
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
  elProv('provPrevisao').hidden = true;   // a conferência lê de novo ao abrir a aba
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

/* ---------- B) Conferência ---------- */

// Lê a previsão dos próximos 30 dias e desenha a tabela por data de pagamento.
async function atualizaPrevisaoProv(){
  const botao = elProv('provAtualizar');
  limpaMensagem(elProv('provPrevAlerta')); limpaMensagem(elProv('provPrevAviso'));
  botao.disabled = true;
  const { de, ate } = periodoPrevisao(new Date());
  try{
    const soma = somaPrevisaoPorData(await lePrevisao(de, ate));
    elProv('provPrevCorpo').replaceChildren(...(soma.dias.length ? soma.dias.map(d => criaCom('tr', '', [
      celProv(dataProv(d.data), 'num'), celProv(brl(d.firme), 'num'), celProv(brl(d.estimado), 'num'), celProv(brl(d.total), 'num'),
    ])) : [criaCom('tr', '', [Object.assign(celProv('Nenhum pagamento previsto no período.', 'vazio'), { colSpan: 4 })])]));
    elProv('provPrevFirme').textContent = brl(soma.firme);
    elProv('provPrevEstimado').textContent = brl(soma.estimado);
    elProv('provPrevTotal').textContent = brl(soma.total);
    elProv('provPrevInfo').textContent = `De ${dataProv(de)} a ${dataProv(ate)} · ${soma.dias.length} data(s) de pagamento`;
    if(soma.ignoradas) mostraMensagem(elProv('provPrevAviso'), 'aviso',
      `${soma.ignoradas} linha(s) da previsão sem data, sem valor ou com tipo desconhecido ficaram fora da soma.`);
    elProv('provPrevisao').hidden = false;
  }catch(err){
    elProv('provPrevisao').hidden = true;
    mostraErro(elProv('provPrevAlerta'), err.message);
  }
  botao.disabled = false;
}

/* ---------- Ligação ---------- */

// Liga as abas, a caixa de arquivos e os botões da tela (chamada uma vez pelo js/app.js).
// Sem Supabase (SDK não carregou ou não configurado), a tela diz o porquê e trava a caixa.
function iniciaTelaProvisao(){
  elProv('provImportarAba').addEventListener('click', () => trocaAbaProv('importar'));
  elProv('provConferenciaAba').addEventListener('click', () => trocaAbaProv('conferencia'));
  ligaCaixaEnvio(elProv('provCaixa'), recebeArquivosProv, { varios: true });
  elProv('provGravar').addEventListener('click', gravaProv);
  elProv('provNova').addEventListener('click', recomecaProv);
  elProv('provAtualizar').addEventListener('click', atualizaPrevisaoProv);
  window.addEventListener('load', () => {
    const motivo = typeof motivoSemSupabase === 'function' ? motivoSemSupabase() : 'Supabase indisponível.';
    if(!motivo) return;
    mostraErro(elProv('provSemBanco'), motivo);
    preparaCaixaEnvio(elProv('provCaixa'), true, 'Banco da Provisão indisponível');
    elProv('provAtualizar').disabled = true;
  });
}
