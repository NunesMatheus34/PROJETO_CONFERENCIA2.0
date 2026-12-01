/* =====================================================================
   CADASTRO DAS EMPRESAS NO FIRESTORE — coleção empresas/{id}
   Um documento por empresa (os 4 ids fixos do js/empresas.js), com nome,
   numero (o número no A1), nomeNaLinha, cnpj, bancos e quem alterou e
   quando. Lê quem está liberado; grava só o adm; ninguém apaga (as
   regras do firestore.rules garantem).
   Ao entrar, carregaEmpresas lê a coleção e troca a tabela EMPRESAS do
   site inteiro. Se o Firestore não responder (ou demorar mais de
   ESPERA_EMPRESAS_MS), ou trouxer algo que não passa nas conferências
   do js/empresas.js, o site usa a tabela fixa: nunca uma tabela pela metade.
   Só cadastro de empresa passa por aqui: nada de planilha, boleto ou valor.
   ===================================================================== */

const COLECAO_EMPRESAS = 'empresas';
const ESPERA_EMPRESAS_MS = 8000;

// De onde veio a tabela em uso: { origem: 'fixa' | 'firestore', erro: '' | motivo }.
let situacaoEmpresas = { origem: 'fixa', erro: 'ainda não lido' };

// Lê a coleção (com tempo máximo) e aplica a tabela. Qualquer falha → tabela fixa, com o motivo.
// Devolve situacaoEmpresas.
async function carregaEmpresas(){
  let registros = {};
  try{
    const tempo = new Promise((_, nao) => setTimeout(() => nao({ code: 'deadline-exceeded' }), ESPERA_EMPRESAS_MS));
    const snap = await Promise.race([firebaseConectado().db.collection(COLECAO_EMPRESAS).get(), tempo]);
    snap.docs.forEach(d => { registros[d.id] = d.data(); });
  }catch(err){
    aplicaEmpresas(EMPRESAS_FIXAS);
    situacaoEmpresas = { origem: 'fixa', erro: 'o Firebase não respondeu (' + mensagemErroConta(err) + ')' };
    return situacaoEmpresas;
  }
  const m = montaEmpresas(registros);
  aplicaEmpresas(m.empresas);
  situacaoEmpresas = { origem: m.origem, erro: m.erro };
  return situacaoEmpresas;
}

// Grava UMA empresa (só o adm). Confere os dados e a tabela inteira com ela trocada (CNPJ
// repetido ou números/nomes que se confundem não gravam). quem = { login, nome }.
// Devolve { ok } ou { erro }.
async function gravaEmpresa(id, pedido, quem){
  if(!EMPRESAS_FIXAS.some(e => e.id === id)) return { erro: 'Empresa desconhecida.' };
  const c = confereEmpresa(pedido);
  if(c.erro) return { erro: c.erro };
  const conflito = conflitoEmpresas(EMPRESAS.map(e => e.id === id ? { ...e, ...c.dados } : e));
  if(conflito) return { erro: conflito };
  try{
    await firebaseConectado().db.collection(COLECAO_EMPRESAS).doc(id).set({ ...c.dados,
      alteradoPor: quem.login, alteradoPorNome: quem.nome, alteradoEm: firebase.firestore.FieldValue.serverTimestamp() });
  }catch(err){ return { erro: mensagemErroConta(err) }; }
  return { ok: true };
}
