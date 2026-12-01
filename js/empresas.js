/* =====================================================================
   EMPRESAS
   As 4 empresas que usam o site e como reconhecer cada uma pelo relatório
   do sistema. Serve para avisar quando o relatório é de outra empresa
   (no projeto antigo qualquer relatório era aceito).
   A 1ª linha do relatório vem em dois formatos:
     - tudo em A1, como texto: "5 CRV INDUSTRIAL LTDA   Empresa(s): 1 / 5 /   Data/Hora : ..."
     - número em A1 e nome em B1: A1 = 5, B1 = "CRV INDUSTRIAL LTDA".
   CRV ou Rubi pelo nome; matriz ou filial pelo número do começo da linha.
   Na Rubi, o campo "Empresa(s): 1 / 4 /" com outra empresa além da escolhida
   indica relatório que pode trazer a outra empresa junto
   (avisoRelatorioConsolidado): confere normalmente e mostra um aviso amarelo.
   CADASTRO (etapa 9): a tabela vem do Firestore (coleção empresas/{id}),
   editável só pelo adm (js/empresas-cadastro.js e Administração › Empresas).
   EMPRESAS_FIXAS abaixo é o valor inicial e a reserva: se o Firestore não
   responder, ou trouxer algo que não passa em montaEmpresas, vale a fixa.
   Os 4 ids e o grupo (CRV/RUBI) são fixos: as permissões, as regras do
   firestore.rules e o aviso de relatório consolidado da Rubi dependem deles.
   O adm edita nome, número no A1, nome na 1ª linha, CNPJ e bancos.
   Precisa de js/leitura/formatos.js (normaliza) e, para conferir o cadastro,
   js/cpf-cnpj.js (cpfCnpjValido, documentoSemPontuacao).
   ===================================================================== */

// Tabela fixa (valor inicial e reserva). numero = o número que o sistema põe no começo da 1ª
// linha (A1); nomeNaLinha = como o nome aparece na 1ª linha, já normalizado (maiúsculo, sem acento).
const EMPRESAS_FIXAS = Object.freeze([
  { id:'crv-matriz',  nome:'CRV Matriz',  grupo:'CRV',  numero:'1', nomeNaLinha:'CRV INDUSTRIAL LTDA',
    cnpj:'03.937.452/0001-92', bancos:['Santander', 'Itaú'] },
  { id:'crv-filial',  nome:'CRV Filial',  grupo:'CRV',  numero:'5', nomeNaLinha:'CRV INDUSTRIAL LTDA',
    cnpj:'03.937.452/0004-35', bancos:['Santander', 'Itaú'] },
  { id:'rubi-matriz', nome:'Rubi Matriz', grupo:'RUBI', numero:'1', nomeNaLinha:'RUBIATABA INDUSTRIAL S A',
    cnpj:'03.347.747/0001-09', bancos:['Santander', 'Bradesco'] },
  { id:'rubi-filial', nome:'Rubi Filial', grupo:'RUBI', numero:'4', nomeNaLinha:'RUBIATABA',
    cnpj:'03.347.747/0003-70', bancos:['Santander', 'Bradesco'] },
].map(e => Object.freeze({ ...e, bancos: Object.freeze(e.bancos.slice()) })));

// Bancos que uma empresa pode ter (os mesmos nomes de NOMES_BANCO do js/bancos/detecta.js).
const BANCOS_EMPRESA = ['Santander', 'Itaú', 'Bradesco'];

// Cópia solta de uma empresa (para ninguém mexer na tabela fixa).
function copiaEmpresa(e){
  return { ...e, bancos: e.bancos.slice() };
}

// Tabela em uso pelo site inteiro. Começa igual à fixa; aplicaEmpresas troca o conteúdo
// (no mesmo array, para todo arquivo que já guardou EMPRESAS ver a tabela nova).
const EMPRESAS = EMPRESAS_FIXAS.map(copiaEmpresa);

// CNPJ (14 caracteres, numérico ou alfanumérico) com a pontuação 00.000.000/0000-00.
function formataCnpjEmpresa(cnpj){
  const d = documentoSemPontuacao(cnpj).toUpperCase();
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

// Confere os dados de UMA empresa (os 5 campos editáveis) e devolve { dados } limpos, prontos para
// gravar, ou { erro } com a frase da tela. nome: 2 a 40 caracteres; numero: 1 a 3 dígitos (sem zero
// à esquerda); nomeNaLinha: normalizado (maiúsculo, sem acento, espaços simples), 3 a 60 letras,
// números e espaços; CNPJ com DV válido (14 caracteres); bancos: 1 ou mais de BANCOS_EMPRESA.
function confereEmpresa(pedido){
  const nome = String(pedido.nome || '').replace(/\s+/g, ' ').trim();
  if(nome.length < 2 || nome.length > 40) return { erro: 'O nome precisa ter de 2 a 40 caracteres.' };
  const numero = String(pedido.numero == null ? '' : pedido.numero).trim();
  if(!/^[1-9]\d{0,2}$/.test(numero)) return { erro: 'O número no A1 tem que ter de 1 a 3 dígitos (sem zero à esquerda).' };
  const nomeNaLinha = normaliza(pedido.nomeNaLinha).replace(/\s+/g, ' ');
  if(!/^[A-Z0-9 ]{3,60}$/.test(nomeNaLinha)) return { erro: 'O nome na 1ª linha precisa ter de 3 a 60 letras, números ou espaços.' };
  const cnpjSem = documentoSemPontuacao(pedido.cnpj).toUpperCase();
  if(cnpjSem.length !== 14 || !cpfCnpjValido(cnpjSem)) return { erro: 'CNPJ inválido (confira os dígitos verificadores).' };
  const pedidos = Array.isArray(pedido.bancos) ? pedido.bancos : [];
  const bancos = BANCOS_EMPRESA.filter(b => pedidos.includes(b));
  if(!bancos.length || bancos.length !== new Set(pedidos).size) return { erro: 'Marque pelo menos um banco (Santander, Itaú ou Bradesco).' };
  return { dados: { nome, numero, nomeNaLinha, cnpj: formataCnpjEmpresa(cnpjSem), bancos } };
}

// Problema da tabela INTEIRA, ou '' se ela pode ser usada: CNPJ repetido, ou duas empresas com o
// mesmo número em que um nome na 1ª linha começa com o outro (o relatório ficaria ambíguo).
function conflitoEmpresas(lista){
  for(let i = 0; i < lista.length; i++) for(let j = i + 1; j < lista.length; j++){
    const a = lista[i], b = lista[j];
    if(documentoSemPontuacao(a.cnpj) === documentoSemPontuacao(b.cnpj)) return `${a.nome} e ${b.nome} estão com o mesmo CNPJ.`;
    if(a.numero === b.numero && (a.nomeNaLinha.startsWith(b.nomeNaLinha) || b.nomeNaLinha.startsWith(a.nomeNaLinha)))
      return `${a.nome} e ${b.nome} têm o mesmo número no A1 e nomes na 1ª linha que se confundem.`;
  }
  return '';
}

// Monta a tabela a partir do que veio do Firestore ({ id: dados }). Empresa que não está lá usa a
// fixa. Se QUALQUER registro não passa em confereEmpresa, ou a tabela tem conflito, usa a fixa
// INTEIRA (nada pela metade). Devolve { empresas, origem: 'firestore' | 'fixa', erro }.
function montaEmpresas(registros){
  const fixa = () => EMPRESAS_FIXAS.map(copiaEmpresa);
  const lista = [];
  for(const f of EMPRESAS_FIXAS){
    const r = registros && registros[f.id];
    if(!r){ lista.push(copiaEmpresa(f)); continue; }
    const c = confereEmpresa(r);
    if(c.erro) return { empresas: fixa(), origem: 'fixa', erro: `${f.nome}: ${c.erro}` };
    lista.push({ id: f.id, grupo: f.grupo, ...c.dados });
  }
  const conflito = conflitoEmpresas(lista);
  if(conflito) return { empresas: fixa(), origem: 'fixa', erro: conflito };
  const algum = EMPRESAS_FIXAS.some(f => registros && registros[f.id]);
  return { empresas: lista, origem: algum ? 'firestore' : 'fixa', erro: '' };
}

// Troca o conteúdo de EMPRESAS pela tabela recebida (já montada por montaEmpresas).
function aplicaEmpresas(lista){
  EMPRESAS.splice(0, EMPRESAS.length, ...lista.map(copiaEmpresa));
}

// Lê a 1ª linha de um relatório do sistema (matriz = lista de linhas, como em
// lerMatrizComTexto) e devolve a empresa da tabela EMPRESAS (a em uso), ou null se não reconhecer.
// Junta as células da 1ª linha num texto só, para os dois formatos darem o mesmo:
// "<número> <nome> ...". O número tem que ser o PRIMEIRO da linha (o "Empresa(s): 1 / 5"
// do meio não conta). Nome e número têm que fechar com a mesma empresa; senão, null.
function identificaEmpresa(matriz){
  const primeira = (matriz && matriz[0]) || [];
  const texto = normaliza(primeira.filter(c => c !== null && c !== undefined && c !== '').map(String).join(' '))
                  .replace(/\s+/g, ' ');
  const partes = texto.match(/^(\d+) (.+)$/);
  if(!partes) return null;
  const [, numero, resto] = partes;
  return EMPRESAS.find(e => e.numero === numero && resto.startsWith(e.nomeNaLinha)) || null;
}

// Números do campo "Empresa(s): 1 / 4 /" da 1ª linha do relatório, na ordem (ex.: ['1', '4']).
// Lista vazia quando a linha não tem esse campo (ex.: relatório com o número em A1 e o nome em B1).
function empresasDoRelatorio(matriz){
  const primeira = (matriz && matriz[0]) || [];
  const texto = primeira.filter(c => c !== null && c !== undefined && c !== '').map(String).join(' ');
  const campo = texto.match(/Empresa\(s\)\s*:\s*((?:\d+\s*\/?\s*)+)/i);
  return campo ? campo[1].match(/\d+/g) : [];
}

// Relatório "consolidado" da Rubi: tirado no sistema com mais de uma empresa
// ("Empresa(s): 1 / 4 /"), pode trazer títulos da outra empresa junto. NÃO bloqueia
// (pedido do usuário em 01/12/2026: o sistema às vezes diz "1 / 4" mesmo tirado certo):
// a conferência roda e a tela mostra este aviso amarelo. Se a lista tiver mais de uma empresa
// e alguma além da escolhida, devolve o texto do aviso; senão ''. Vale SÓ para a Rubi: nos
// relatórios da CRV o campo diz "1 / 5" mesmo quando a empresa foi tirada separada.
// empresa = a escolhida (da tabela EMPRESAS); só olha relatório cuja 1ª linha é da Rubi.
// onde = onde os títulos da outra empresa apareceriam (ex.: "em 'Só no sistema'").
function avisoRelatorioConsolidado(empresa, matriz, onde){
  if(!empresa || empresa.grupo !== 'RUBI') return '';
  const primeira = (matriz && matriz[0]) || [];
  const texto = normaliza(primeira.filter(c => c !== null && c !== undefined && c !== '').map(String).join(' ')).replace(/\s+/g, ' ');
  if(!/^\d+ RUBIATABA/.test(texto)) return '';
  const lista = empresasDoRelatorio(matriz);
  // só uma empresa na lista: não é consolidado (se for a outra, o alerta é o de "outra empresa")
  if(lista.length < 2 || !lista.some(n => n !== empresa.numero)) return '';
  return `O relatório diz Empresa(s): ${lista.join(' / ')}. Se aparecerem títulos da outra empresa ${onde}, tire o relatório só com a empresa da conferência.`;
}
