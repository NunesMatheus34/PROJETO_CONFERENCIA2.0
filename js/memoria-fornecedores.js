/* =====================================================================
   MEMÓRIA DE FORNECEDORES (DDA → .RET, alertas de fraude)
   Guarda, para cada CPF/CNPJ de beneficiário já confirmado, o nome e os
   bancos pelos quais os boletos dele já vieram. Serve para alertar quando
   um fornecedor conhecido aparece por um banco novo, ou quando um nome
   conhecido aparece com outro CNPJ (golpe do boleto trocado).
   Só é gravada quando o ADM clica em "Confirmei com o fornecedor" ou
   "Confirmei todos os novos sem alerta": nada entra sozinho.
   Desde a etapa 9 fica no Firestore, coleção fornecedores/{CPF/CNPJ sem
   pontuação}: vale para todos os computadores. Cada documento guarda SÓ
   nome, bancos ("033,341"), confirmadoPor (login), confirmadoPorNome e
   confirmadoEm (hora do servidor). NUNCA valor, código ou Nº Doc.
   As regras do firestore.rules: lê quem pode usar a tela DDA → .RET;
   cria e acrescenta banco só o adm; o nome guardado não muda; ninguém
   tira banco nem apaga (só pelo console do Firebase).
   A memória antiga do localStorage deste computador só é lida pelo botão
   do adm que a leva uma vez para o Firestore (levarMemoriaLocal).
   Só lerMemoriaFornecedores, gravarMemoriaFornecedores e levarMemoriaLocal
   tocam no armazenamento; o resto são funções puras que recebem e
   devolvem a memória, sem mexer na memória recebida.
   Formato na página: { versao:1, atualizadaEm:'<ISO da última confirmação>', erro:'',
              fornecedores: { '<documento sem pontuação>': { nome, bancos:['341', ...] } } }.
   Precisa de js/leitura/formatos.js (normaliza, apenasDigitos), js/cpf-cnpj.js,
   js/login/permissoes.js e js/controle-nsa.js (quemNoSite).
   ===================================================================== */

const CHAVE_MEMORIA_FORNECEDORES = 'central-financeira.ret.memoria-fornecedores';           // memória antiga, só deste computador
const CHAVE_MEMORIA_LEVADA = 'central-financeira.ret.memoria-fornecedores.levada-em';     // quando o adm levou para o Firestore
const COLECAO_FORNECEDORES = 'fornecedores';
// Quantos fornecedores por transação (folga para o limite do Firestore e das regras).
const FORNECEDORES_POR_LOTE = 100;

// Memória vazia (primeira vez, ou armazenamento ilegível).
function memoriaVazia(){
  return { versao: 1, fornecedores: {} };
}

// Bancos guardados no Firestore ("033,341") → lista ['033', '341']; texto estranho → [].
function bancosDoTexto(texto){
  return typeof texto === 'string' && /^\d{3}(,\d{3})*$/.test(texto) ? texto.split(',') : [];
}

// Monta a memória a partir dos documentos lidos ([{ id, dados }]). Documento com CPF/CNPJ
// inválido ou sem banco é ignorado. atualizadaEm = a confirmação mais recente.
// confirmadoEm vem como Date (o leitor converte o Timestamp do Firestore).
function memoriaDeRegistros(registros){
  const m = memoriaVazia();
  let ultima = null;
  registros.forEach(({ id, dados }) => {
    const bancos = bancosDoTexto(dados && dados.bancos);
    if(!cpfCnpjValido(id) || chaveFornecedor(id) !== id || !bancos.length) return;
    m.fornecedores[id] = { nome: String(dados.nome || ''), bancos };
    const q = dados.confirmadoEm;
    if(q instanceof Date && !isNaN(q) && (!ultima || q > ultima)) ultima = q;
  });
  if(ultima) m.atualizadaEm = ultima.toISOString();
  return m;
}

// O que gravar: os fornecedores da memória "depois" que não existem em "antes", ou que
// ganharam banco. Devolve [{ documento, nome, bancos }] (só os bancos novos). Não muda nada.
function mudancasMemoria(antes, depois){
  const lista = [];
  Object.keys(depois.fornecedores).forEach(k => {
    const d = depois.fornecedores[k], a = antes.fornecedores[k];
    const novos = d.bancos.filter(b => !a || !a.bancos.includes(b));
    if(novos.length) lista.push({ documento: k, nome: d.nome, bancos: novos });
  });
  return lista;
}

// Documento a gravar para uma mudança, juntando com o que já está no Firestore (existente,
// ou null). Novo: nome + bancos. Já existe: o nome guardado fica e os bancos novos entram no
// FIM (as regras só aceitam acrescentar). quem = { login, nome }. Devolve o registro (sem o
// confirmadoEm, que é a hora do servidor) ou null se não há nada a mudar.
function registroFornecedor(existente, mudanca, quem){
  const ja = existente ? bancosDoTexto(existente.bancos) : [];
  const bancos = [...ja, ...mudanca.bancos.filter((b, i, l) => /^\d{3}$/.test(b) && !ja.includes(b) && l.indexOf(b) === i)];
  if(bancos.length === ja.length) return null;
  const nome = existente ? String(existente.nome || '') : String(mudanca.nome || '').trim().slice(0, 200);
  return { nome, bancos: bancos.join(','), confirmadoPor: quem.login, confirmadoPorNome: quem.nome };
}

// LEITURA: a memória do Firestore. Sem login, sem internet ou sem permissão, devolve uma
// vazia com erro (todo fornecedor vira "novo", que é o lado seguro: nada passa como conhecido).
async function lerMemoriaFornecedores(){
  if(!quemNoSite()) return { ...memoriaVazia(), erro: 'sem login' };
  try{
    const snap = await firebaseConectado().db.collection(COLECAO_FORNECEDORES).get();
    const registros = snap.docs.map(d => {
      const dados = d.data();
      const q = dados.confirmadoEm && typeof dados.confirmadoEm.toDate === 'function' ? dados.confirmadoEm.toDate() : null;
      return { id: d.id, dados: { ...dados, confirmadoEm: q } };
    });
    return { ...memoriaDeRegistros(registros), erro: '' };
  }catch(err){
    return { ...memoriaVazia(), erro: (err && err.code) || 'erro' };
  }
}

// GRAVAÇÃO (só o adm): grava no Firestore o que a memória "nova" tem a mais que a "anterior"
// (fornecedor novo ou banco novo), em transações de até FORNECEDORES_POR_LOTE, juntando com o
// que já está lá (outro computador pode ter gravado antes). Depois lê tudo de novo.
// Devolve { ok, memoria, motivo }: memoria = a lida depois (null se nem isso deu).
async function gravarMemoriaFornecedores(nova, anterior){
  const quem = quemNoSite();
  if(!quem) return { ok: false, memoria: null, motivo: 'Você não está conectado: entre de novo.' };
  if(!ehAdmCadastro(cadastroComPermissoes)) return { ok: false, memoria: null, motivo: 'Só o administrador grava fornecedores na memória.' };
  const mudancas = mudancasMemoria(anterior || memoriaVazia(), nova);
  const db = firebaseConectado().db;
  try{
    for(let i = 0; i < mudancas.length; i += FORNECEDORES_POR_LOTE){
      const lote = mudancas.slice(i, i + FORNECEDORES_POR_LOTE);
      await db.runTransaction(async tx => {
        const refs = lote.map(m => db.collection(COLECAO_FORNECEDORES).doc(m.documento));
        const docs = await Promise.all(refs.map(r => tx.get(r)));
        lote.forEach((m, j) => {
          const reg = registroFornecedor(docs[j].exists ? docs[j].data() : null, m, quem);
          if(reg) tx.set(refs[j], { ...reg, confirmadoEm: firebase.firestore.FieldValue.serverTimestamp() });
        });
      });
    }
  }catch(err){
    return { ok: false, memoria: await lerMemoriaFornecedores(), motivo: 'Não consegui gravar no Firebase (' + mensagemErroConta(err) + ')' };
  }
  return { ok: true, memoria: await lerMemoriaFornecedores(), motivo: '' };
}

// A memória antiga deste computador (localStorage), ou null se não há ou está estragada.
function memoriaLocalAntiga(){
  try{
    const m = JSON.parse(localStorage.getItem(CHAVE_MEMORIA_FORNECEDORES));
    if(m && m.versao === 1 && m.fornecedores && typeof m.fornecedores === 'object' && Object.keys(m.fornecedores).length) return m;
  }catch(e){ /* localStorage bloqueado ou valor estranho */ }
  return null;
}

// Tem memória neste computador que ainda não foi levada para o Firestore? (mostra o botão do adm)
function temMemoriaLocalParaLevar(){
  try{ if(localStorage.getItem(CHAVE_MEMORIA_LEVADA)) return false; }catch(e){ return false; }
  return !!memoriaLocalAntiga();
}

// Botão do adm: leva UMA vez a memória deste computador para o Firestore. Passa pela mesma
// confirmaFornecedores (CPF/CNPJ com DV inválido ou banco estranho não entram) e grava só o que
// o Firestore ainda não tem. Deu certo: marca neste computador que já levou (o botão some).
// O localStorage antigo não é apagado. Devolve o mesmo que gravarMemoriaFornecedores (+ qtd).
async function levarMemoriaLocal(atual){
  const local = memoriaLocalAntiga();
  if(!local) return { ok: false, memoria: null, motivo: 'Não há memória guardada neste computador.', qtd: 0 };
  const lista = [];
  Object.keys(local.fornecedores).forEach(k => {
    const f = local.fornecedores[k] || {};
    (Array.isArray(f.bancos) ? f.bancos : []).forEach(b => lista.push({ documento: k, nome: f.nome, banco: b }));
  });
  const base = atual || memoriaVazia();
  const nova = confirmaFornecedores(base, lista);
  const qtd = mudancasMemoria(base, nova).length;
  const r = await gravarMemoriaFornecedores(nova, base);
  if(r.ok){ try{ localStorage.setItem(CHAVE_MEMORIA_LEVADA, new Date().toISOString()); }catch(e){ /* sem localStorage: o botão volta, e levar de novo não duplica */ } }
  return { ...r, qtd };
}

// Resumo da memória para mostrar: "N fornecedor(es) · última gravação em dd/mm/aaaa às hh:mm"
// (ou "nunca gravada"). Só conta e formata; não lê nem grava nada.
function resumoMemoriaFornecedores(memoria){
  const qtd = Object.keys(memoria.fornecedores).length;
  const d = memoria.atualizadaEm ? new Date(memoria.atualizadaEm) : null;
  const dois = n => String(n).padStart(2, '0');
  const quando = d && !isNaN(d) ? `última gravação em ${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} às ${dois(d.getHours())}:${dois(d.getMinutes())}`
                                : 'nunca gravada';
  return `${qtd} fornecedor(es) · ${quando}`;
}

// Chave de um fornecedor na memória: o CPF/CNPJ sem pontuação, como veio ('' se não houver).
function chaveFornecedor(documento){
  return documentoSemPontuacao(documento);
}

// Banco com 3 dígitos ("341"), para comparar o que veio no DDA com o que está na memória.
function chaveBanco(banco){
  const d = apenasDigitos(banco);
  return d ? d.padStart(3, '0') : '';
}

// O fornecedor guardado para este CPF/CNPJ, ou null se ele nunca foi confirmado.
function fornecedorNaMemoria(memoria, documento){
  return memoria.fornecedores[chaveFornecedor(documento)] || null;
}

// Os CPFs/CNPJs da memória guardados com este nome (comparado sem acento, caixa e espaços duplos).
function documentosDoNome(memoria, nome){
  const alvo = normaliza(nome).replace(/\s+/g, ' ');
  if(!alvo) return [];
  return Object.keys(memoria.fornecedores).filter(k => normaliza(memoria.fornecedores[k].nome).replace(/\s+/g, ' ') === alvo);
}

// Devolve uma memória NOVA com estes fornecedores confirmados (lista de { documento, nome, banco }):
// CPF/CNPJ novo entra com o nome e o banco; já conhecido ganha o banco (o nome guardado não muda).
// Documento com DV inválido não entra (não deveria chegar aqui: as travas já tiram esses boletos).
function confirmaFornecedores(memoria, lista){
  const nova = { versao: 1, atualizadaEm: memoria.atualizadaEm, fornecedores: {} };
  Object.keys(memoria.fornecedores).forEach(k => {
    nova.fornecedores[k] = { nome: memoria.fornecedores[k].nome, bancos: [...memoria.fornecedores[k].bancos] };
  });
  lista.forEach(({ documento, nome, banco }) => {
    const k = chaveFornecedor(documento), b = chaveBanco(banco);
    if(!cpfCnpjValido(k) || !b) return;
    const f = nova.fornecedores[k] || (nova.fornecedores[k] = { nome: String(nome || '').trim(), bancos: [] });
    if(!f.bancos.includes(b)) f.bancos.push(b);
  });
  return nova;
}
