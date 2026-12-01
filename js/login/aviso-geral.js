/* =====================================================================
   AVISO GERAL (Firestore, documento avisos/geral)
   O adm escreve um recado curto (até 300 caracteres, só texto) que
   aparece no topo de todas as telas, para todos que entraram. O adm
   pode trocar ou apagar. Campos: texto, autor (login), nome e quando
   (hora do servidor). As regras do firestore.rules: lê quem está
   liberado; grava e apaga só o adm.
   O texto vai para a tela SEMPRE por textContent (js/telas/aviso-geral.js).
   Nada de planilha, boleto, fornecedor ou valor passa por aqui.
   ===================================================================== */

const COLECAO_AVISOS = 'avisos';
const ID_AVISO_GERAL = 'geral';
const AVISO_MAXIMO = 300;

// Confere e limpa o texto digitado: troca quebras de linha, tabulações e outros caracteres
// de controle por espaço, junta espaços repetidos e tira os das pontas.
// Devolve { texto } pronto para gravar ou { erro } com a frase da tela.
function confereAvisoGeral(digitado){
  const texto = String(digitado == null ? '' : digitado).replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if(!texto) return { erro: 'Escreva o aviso (ou use "Apagar aviso" para tirar o que está no ar).' };
  if(texto.length > AVISO_MAXIMO) return { erro: `O aviso pode ter no máximo ${AVISO_MAXIMO} caracteres (tem ${texto.length}).` };
  return { texto };
}

// Endereço do documento do aviso geral.
function refAvisoGeral(){
  return firebaseConectado().db.collection(COLECAO_AVISOS).doc(ID_AVISO_GERAL);
}

// Acompanha o aviso ao vivo: aoMudar recebe { texto, nome, quando } ou null (sem aviso).
// Devolve a função que para de acompanhar.
function acompanhaAvisoGeral(aoMudar, aoFalhar){
  return refAvisoGeral().onSnapshot(doc => {
    const d = doc.exists ? doc.data() : null;
    aoMudar(d && typeof d.texto === 'string' && d.texto ? { texto: d.texto, nome: d.nome || '', quando: d.quando || null } : null);
  }, aoFalhar);
}

// Grava o aviso (só o adm: as regras recusam os outros). texto já conferido; quem = { login, nome }.
function gravaAvisoGeral(texto, quem){
  return refAvisoGeral().set({ texto, autor: quem.login, nome: quem.nome,
                               quando: firebase.firestore.FieldValue.serverTimestamp() });
}

// Apaga o aviso (só o adm): some do topo de todas as telas.
function apagaAvisoGeral(){
  return refAvisoGeral().delete();
}
