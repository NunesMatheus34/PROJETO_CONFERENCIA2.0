/* =====================================================================
   PROVISÃO — LEITURA DO RELATÓRIO DE ENTRADAS I (RCO0408R)
   Regras puras (sem tela e sem Supabase): lê a planilha já aberta por
   lerMatrizComTexto (js/leitura/planilha.js), confere e monta as linhas
   que vão para a função importar_dia do banco.
   Formato do relatório:
     - linha 1: A1 = número da empresa, B1 = nome da empresa;
     - linha 4: cabeçalho (as colunas são achadas pelo NOME, nunca pela
       posição); a coluna SEM cabeçalho entre "Valor PIS" e "Valor IRRF"
       é o INSS;
     - da linha 5 até a linha "T  O  T  A  L": um título por linha;
     - linha de CONTINUAÇÃO (parcela adicional da nota de cima): Dt Vencto,
       Mod, N.Nota, Dt.Digit. e Código vazios, só Venc Dupl e Vlr Dupli
       preenchidos. Ela herda os dados da última linha principal e vai com
       valor_nota, valor_titulo e impostos 0 e parcela 2, 3... (a principal é 1).
   O arquivo inteiro é RECUSADO (nada é gravado) quando a quantidade de
   linhas PRINCIPAIS não bate com a da linha TOTAL ou a soma do Valor Título não bate
   com o total dela (tolerância 0,01), quando falta coluna, quando uma data
   não é data, ou quando a empresa não é reconhecida.
   Nada aqui corrige ou completa valor, data ou nota: só copia, confere e
   recusa o que não fechar.
   Precisa de js/leitura/formatos.js (normaliza, paraNumero).
   ===================================================================== */

const LINHA_EMPRESA_ENTRADAS = 1;
const LINHA_CABECALHO_ENTRADAS = 4;
const TOLERANCIA_TOTAL_ENTRADAS = 0.01;

// Colunas do relatório: campo da linha que vai para o banco, nomes aceitos no cabeçalho
// (comparados sem diferenciar maiúsculas, sem acento, sem espaço e sem pontuação:
// "Dt.Digit." = "DTDIGIT") e o tipo. O 1º nome de cada lista é o do relatório real
// (linha 4, A a R): Dt Vencto, Mod, N.Nota, Dt Emissão, Dt.Digit., Código, Nome Fornecedor,
// Valor IPI, Valor PIS, (sem nome = INSS), Valor IRRF, Valor CSLL, Valor COFINS, Valor ISQN,
// Venc Dupl, Vlr Dupli, Valor Nota, Valor Título. A coluna S ("Vr Imp.Tit.") é ignorada.
// Todas as outras são obrigatórias.
// O INSS não tem cabeçalho: é achado pela posição entre o PIS e o IRRF (colunaInss).
const COLUNAS_ENTRADAS = [
  { campo: 'digitacao',    tipo: 'data',   nomes: ['DTDIGIT', 'DTDIGITACAO', 'DATADIGITACAO'] },
  { campo: 'codigo',       tipo: 'texto',  nomes: ['CODIGO', 'COD', 'CODFORN', 'CODFORNECEDOR'] },
  { campo: 'nome',         tipo: 'nome',   nomes: ['NOME', 'FORNECEDOR', 'NOMEFORNECEDOR', 'RAZAOSOCIAL'] },
  { campo: 'mod',          tipo: 'texto',  nomes: ['MOD', 'MODELO'] },
  { campo: 'nota',         tipo: 'texto',  nomes: ['NNOTA', 'NOTA', 'NUMNOTA', 'NRNOTA', 'NUMERONOTA'] },
  { campo: 'emissao',      tipo: 'data',   nomes: ['EMISSAO', 'DTEMISSAO', 'DATAEMISSAO'] },
  { campo: 'dt_vencto',    tipo: 'data',   nomes: ['DTVENCTO', 'DTVENC', 'DTVENCIMENTO'] },
  { campo: 'venc_dupl',    tipo: 'data',   nomes: ['VENCDUPL', 'VENCDUP', 'DTVENCDUPL'] },
  { campo: 'vlr_dupl',     tipo: 'numero', nomes: ['VLRDUPLI', 'VLRDUPL', 'VALORDUPL', 'VLRDUP'] },
  { campo: 'valor_nota',   tipo: 'numero', nomes: ['VALORNOTA', 'VLRNOTA'] },
  { campo: 'valor_titulo', tipo: 'numero', nomes: ['VALORTITULO', 'VLRTITULO'] },
  { campo: 'ipi',          tipo: 'numero', nomes: ['VALORIPI', 'VLRIPI', 'IPI'] },
  { campo: 'pis',          tipo: 'numero', nomes: ['VALORPIS', 'VLRPIS', 'PIS'] },
  { campo: 'inss',         tipo: 'numero', nomes: ['VALORINSS', 'VLRINSS', 'INSS'] },
  { campo: 'irrf',         tipo: 'numero', nomes: ['VALORIRRF', 'VLRIRRF', 'IRRF'] },
  { campo: 'csll',         tipo: 'numero', nomes: ['VALORCSLL', 'VLRCSLL', 'CSLL'] },
  { campo: 'cofins',       tipo: 'numero', nomes: ['VALORCOFINS', 'VLRCOFINS', 'COFINS'] },
  { campo: 'iss',          tipo: 'numero', nomes: ['VALORISQN', 'VALORISS', 'VLRISS', 'ISS', 'ISQN'] },
];

// Ordem dos campos de cada linha enviada para importar_dia (a mesma do pedido da etapa),
// mais "parcela" (1 = linha principal; 2, 3... = parcelas adicionais da mesma nota).
const CAMPOS_LINHA_ENTRADAS = [...COLUNAS_ENTRADAS.map(c => c.campo), 'parcela'];

// Campos que a parcela adicional copia da última linha principal.
const CAMPOS_HERDADOS_PARCELA = ['digitacao', 'codigo', 'nome', 'mod', 'nota', 'emissao', 'dt_vencto'];
// Campos que a parcela adicional grava como 0 (o valor da nota já está na linha principal).
const CAMPOS_ZERADOS_PARCELA = ['valor_nota', 'valor_titulo', 'ipi', 'pis', 'inss', 'irrf', 'csll', 'cofins', 'iss'];

// Texto do cabeçalho reduzido para comparar: maiúsculo, sem acento, só letras e números.
function chaveCabecalhoEntradas(v){
  return normaliza(v).replace(/[^A-Z0-9]/g, '');
}

// Data AAAA-MM-DD com o dia e o mês conferidos (31/02 não existe), ou null.
function isoDataValida(ano, mes, dia){
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if(d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

// Converte o que veio na célula de data para 'AAAA-MM-DD'. Aceita:
//   - Date (a planilha já trouxe como data; lida com o dia local, como formatData);
//   - número de série do Excel (ex.: 46396), contado a partir de 30/12/1899;
//   - texto dd/mm/aaaa.
// Vazio → null. Qualquer outra coisa → undefined (a leitura recusa o arquivo).
function dataEntradasIso(v){
  if(v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null;
  if(v instanceof Date){
    if(isNaN(v.getTime())) return undefined;
    // dia mais próximo (+12 h): o SheetJS converte a data com o fuso de 1899 e ela pode chegar
    // segundos antes da meia-noite (09/01 23:59:59 = 10/01) ou alguns minutos depois
    const d = new Date(v.getTime() + 12 * 3600000);
    return isoDataValida(d.getFullYear(), d.getMonth() + 1, d.getDate()) || undefined;
  }
  if(typeof v === 'number'){
    // série do Excel: só número inteiro de dia, entre 1950 e 2100 (fora disso não é data de nota)
    if(!Number.isInteger(v) || v < 18264 || v > 73415) return undefined;
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return isoDataValida(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) || undefined;
  }
  const m = String(v).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m) return isoDataValida(+m[3], +m[2], +m[1]) || undefined;
  return undefined;
}

// Acha a coluna de cada campo pelo nome do cabeçalho. Devolve { colunas: { campo: j } } ou { erro }.
// Nome repetido (duas colunas para o mesmo campo) também recusa: não dá para saber qual é a certa.
function colunasDoCabecalhoEntradas(cabecalho){
  const chaves = (cabecalho || []).map(chaveCabecalhoEntradas);
  const colunas = {};
  for(const col of COLUNAS_ENTRADAS){
    const achadas = [];
    chaves.forEach((k, j) => { if(k && col.nomes.includes(k)) achadas.push(j); });
    if(achadas.length > 1) return { erro: `O cabeçalho (linha ${LINHA_CABECALHO_ENTRADAS}) tem mais de uma coluna "${col.campo}".` };
    if(achadas.length === 1) colunas[col.campo] = achadas[0];
  }
  if(colunas.inss === undefined){
    const r = colunaInss(chaves, colunas.pis, colunas.irrf);
    if(r.erro) return r;
    colunas.inss = r.coluna;
  }
  const faltam = COLUNAS_ENTRADAS.filter(c => colunas[c.campo] === undefined).map(c => c.campo);
  if(faltam.length) return { erro: `Não achei no cabeçalho (linha ${LINHA_CABECALHO_ENTRADAS}) a(s) coluna(s): ${faltam.join(', ')}. Confira se é o Relatório de Entradas I (RCO0408R).` };
  return { colunas };
}

// O INSS é a única coluna SEM cabeçalho entre "Valor PIS" e "Valor IRRF". Devolve { coluna } ou { erro }.
function colunaInss(chaves, jPis, jIrrf){
  if(jPis === undefined || jIrrf === undefined || jIrrf <= jPis)
    return { erro: 'Não achei a coluna do INSS: ela fica sem cabeçalho entre "Valor PIS" e "Valor IRRF".' };
  const vazias = [];
  for(let j = jPis + 1; j < jIrrf; j++) if(!chaves[j]) vazias.push(j);
  if(vazias.length !== 1)
    return { erro: `Entre "Valor PIS" e "Valor IRRF" esperava 1 coluna sem cabeçalho (o INSS) e achei ${vazias.length}.` };
  return { coluna: vazias[0] };
}

// Linha da matriz toda vazia?
function linhaVaziaEntradas(linha){
  return !linha || linha.every(v => v === null || v === undefined || String(v).trim() === '');
}

// É a linha "T  O  T  A  L"? Devolve { coluna, quantidade? } da célula do rótulo, ou null.
// O rótulo pode trazer a quantidade junto ("T O T A L   12").
function rotuloTotalEntradas(linha){
  for(let j = 0; j < (linha || []).length; j++){
    const v = linha[j];
    if(typeof v !== 'string') continue;
    const m = normaliza(v).replace(/\s+/g, '').match(/^TOTAL:?(\d+)?$/);
    if(m) return { coluna: j, quantidade: m[1] !== undefined ? Number(m[1]) : null };
  }
  return null;
}

// Quantidade de títulos escrita na linha TOTAL: no rótulo, ou o único número inteiro
// fora das colunas de valor. Devolve o número ou null (não achou ou ficou ambíguo).
function quantidadeDaLinhaTotal(linha, rotulo, colunas){
  if(rotulo.quantidade !== null) return rotulo.quantidade;
  const deValor = new Set(COLUNAS_ENTRADAS.filter(c => c.tipo === 'numero').map(c => colunas[c.campo]));
  const inteiros = [];
  linha.forEach((v, j) => {
    if(j === rotulo.coluna || deValor.has(j)) return;
    const n = typeof v === 'number' ? v : (typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : NaN);
    if(Number.isInteger(n) && n >= 0) inteiros.push(n);
  });
  return inteiros.length === 1 ? inteiros[0] : null;
}

// Soma de valores com 2 casas, sem erro de arredondamento (em centavos).
function somaCentavosEntradas(valores){
  return valores.reduce((s, v) => s + Math.round((v || 0) * 100), 0) / 100;
}

// Valor em reais para as mensagens de recusa (sem depender da tela).
function reaisEntradas(n){
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Lê o número (A1) e o nome (B1) da empresa na 1ª linha. Devolve { a1, b1 } ou { erro }.
function empresaDaPlanilhaEntradas(leitura){
  const i = LINHA_EMPRESA_ENTRADAS - leitura.linhaExcel(0);
  const linha = i >= 0 ? leitura.matriz[i] : null;
  const a1 = linha ? String(linha[0] === null || linha[0] === undefined ? '' : linha[0]).trim() : '';
  const b1 = linha && typeof linha[1] === 'string' ? linha[1].trim() : '';
  if(!/^\d{1,3}$/.test(a1) || !b1) return { erro: 'A 1ª linha não tem o número da empresa em A1 e o nome em B1: não parece o Relatório de Entradas I (RCO0408R).' };
  return { a1: String(Number(a1)), b1 };
}

// Acha a empresa da tabela empresas do banco ({ id, codigo_a1, nome }) pelo A1 e pelo B1.
// CRV Matriz e Rubi Matriz são as duas "1": o desempate é pelo nome (B1 com "CRV" ou "RUBI").
// Devolve { empresa, grupo } ou { erro } (o arquivo é recusado).
function empresaDoRelatorioEntradas(a1, b1, empresasBanco){
  const nome = normaliza(b1);
  const grupo = nome.includes('CRV') ? 'CRV' : nome.includes('RUBI') ? 'RUBI' : '';
  if(!grupo) return { erro: `Empresa não reconhecida: o nome em B1 ("${b1}") não tem CRV nem RUBI.` };
  const achadas = (empresasBanco || []).filter(e =>
    String(e.codigo_a1).trim() === a1 && normaliza(e.nome).includes(grupo));
  if(achadas.length !== 1) return { erro: `Empresa não reconhecida: A1 = ${a1} e B1 = "${b1}" não batem com ${achadas.length ? 'uma só' : 'nenhuma'} empresa cadastrada.` };
  return { empresa: achadas[0], grupo };
}

// Lê UMA linha de título e devolve { linha } ou { erro }. Linha principal sai com parcela 1;
// linha de continuação sai com { continuacao: true } e só os campos dela (a herança é feita
// em leRelatorioEntradas, que sabe qual é a última linha principal).
function linhaTituloEntradas(leitura, i, colunas){
  const bruta = leitura.matriz[i];
  const n = leitura.linhaExcel(i);
  const linha = {};
  for(const col of COLUNAS_ENTRADAS){
    const j = colunas[col.campo];
    const v = bruta[j];
    if(col.tipo === 'data'){
      const iso = dataEntradasIso(v);
      if(iso === undefined) return { erro: `Linha ${n}: "${col.campo}" não é uma data.` };
      linha[col.campo] = iso;
    } else if(col.tipo === 'numero'){
      const num = paraNumero(v);
      if(v !== null && v !== undefined && String(v).trim() !== '' && num === null) return { erro: `Linha ${n}: "${col.campo}" não é um número.` };
      linha[col.campo] = num;
    } else if(col.tipo === 'texto'){
      // Mod, N.Nota e código como TEXTO (cell.w quando a célula é número: o que aparece no Excel)
      linha[col.campo] = leitura.textoDe(i, j).texto.trim();
    } else {
      linha[col.campo] = v === null || v === undefined ? '' : String(v).trim();
    }
  }
  const semIdentificacao = !linha.dt_vencto && !linha.mod && !linha.nota && !linha.digitacao && !linha.codigo;
  if(semIdentificacao) return continuacaoEntradas(linha, n);
  if(!linha.digitacao) return { erro: `Linha ${n}: sem Dt.Digit. (data de digitação).` };
  if(linha.valor_titulo === null) return { erro: `Linha ${n}: sem Valor Título.` };
  linha.parcela = 1;
  return { linha };
}

// Confere a linha de continuação (sem Dt Vencto, Mod, N.Nota, Dt.Digit. e Código).
// Precisa ter Venc Dupl e Vlr Dupli; Valor Nota e Valor Título têm que vir vazios ou 0
// (se viessem com valor, zerar esconderia dinheiro: aí recusa). Devolve { linha } ou { erro }.
function continuacaoEntradas(linha, n){
  if(!linha.venc_dupl || linha.vlr_dupl === null)
    return { erro: `Linha ${n}: sem Dt.Digit. e sem Venc Dupl/Vlr Dupli: não é título nem parcela adicional.` };
  if(linha.valor_titulo || linha.valor_nota)
    return { erro: `Linha ${n}: parcela adicional (sem Dt.Digit.) com Valor Nota ou Valor Título preenchido.` };
  return { linha: { venc_dupl: linha.venc_dupl, vlr_dupl: linha.vlr_dupl }, continuacao: true };
}

// Completa a parcela adicional com os dados da última linha principal (que tem parcela 1, 2...).
function completaParcelaEntradas(parcela, anterior){
  const linha = {};
  CAMPOS_HERDADOS_PARCELA.forEach(c => { linha[c] = anterior[c]; });
  linha.venc_dupl = parcela.venc_dupl;
  linha.vlr_dupl = parcela.vlr_dupl;
  CAMPOS_ZERADOS_PARCELA.forEach(c => { linha[c] = 0; });
  linha.parcela = anterior.parcela + 1;
  return linha;
}

// Lê o relatório inteiro. leitura = o que lerMatrizComTexto devolve.
// Devolve { a1, b1, linhas, quantidadeTotal, totalTitulos } ou { erro } (o arquivo é recusado).
function leRelatorioEntradas(leitura){
  const emp = empresaDaPlanilhaEntradas(leitura);
  if(emp.erro) return emp;
  const iCab = LINHA_CABECALHO_ENTRADAS - leitura.linhaExcel(0);
  const cab = colunasDoCabecalhoEntradas(iCab >= 0 ? leitura.matriz[iCab] : null);
  if(cab.erro) return cab;
  const { colunas } = cab;

  let iTotal = -1, rotulo = null;
  for(let i = iCab + 1; i < leitura.matriz.length; i++){
    rotulo = rotuloTotalEntradas(leitura.matriz[i]);
    if(rotulo){ iTotal = i; break; }
  }
  if(iTotal < 0) return { erro: 'Não achei a linha "T  O  T  A  L" no fim do relatório: arquivo incompleto?' };
  const linhaTotal = leitura.matriz[iTotal];
  const quantidadeTotal = quantidadeDaLinhaTotal(linhaTotal, rotulo, colunas);
  if(quantidadeTotal === null) return { erro: `Linha ${leitura.linhaExcel(iTotal)} (TOTAL): não achei a quantidade de títulos.` };
  const totalTitulos = paraNumero(linhaTotal[colunas.valor_titulo]);
  if(totalTitulos === null) return { erro: `Linha ${leitura.linhaExcel(iTotal)} (TOTAL): não achei o total do Valor Título.` };

  const linhas = [];
  let ultima = null;   // última linha lida (principal ou parcela), para a parcela seguinte herdar
  for(let i = iCab + 1; i < iTotal; i++){
    if(linhaVaziaEntradas(leitura.matriz[i])) continue;
    const r = linhaTituloEntradas(leitura, i, colunas);
    if(r.erro) return r;
    if(r.continuacao){
      if(!ultima) return { erro: `Linha ${leitura.linhaExcel(i)}: parcela adicional (sem Dt.Digit.) sem uma linha de título antes dela.` };
      ultima = completaParcelaEntradas(r.linha, ultima);
    } else ultima = r.linha;
    linhas.push(ultima);
  }
  // o TOTAL conta só as linhas principais (as parcelas adicionais não são títulos novos)
  const principais = linhas.filter(l => l.parcela === 1).length;
  if(principais !== quantidadeTotal)
    return { erro: `A quantidade de títulos não bate: ${principais} linha(s) lidas e a linha TOTAL diz ${quantidadeTotal} (diferença de ${Math.abs(principais - quantidadeTotal)}). Nada foi gravado.` };
  const soma = somaCentavosEntradas(linhas.map(l => l.valor_titulo));
  const diferenca = Math.round((soma - totalTitulos) * 100) / 100;
  if(Math.abs(diferenca) > TOLERANCIA_TOTAL_ENTRADAS)
    return { erro: `A soma do Valor Título não bate: soma ${reaisEntradas(soma)} e a linha TOTAL diz ${reaisEntradas(totalTitulos)} (diferença de ${reaisEntradas(Math.abs(diferenca))}). Nada foi gravado.` };
  return { a1: emp.a1, b1: emp.b1, linhas, quantidadeTotal, totalTitulos };
}

// Separa as linhas por dia de digitação, do dia mais antigo ao mais novo: [{ dia, linhas }].
function separaPorDiaEntradas(linhas){
  const dias = {};
  linhas.forEach(l => (dias[l.digitacao] = dias[l.digitacao] || []).push(l));
  return Object.keys(dias).sort().map(dia => ({ dia, linhas: dias[dia] }));
}

// Monta a linha no formato de p_linhas da importar_dia: só os campos da lista, na ordem,
// datas AAAA-MM-DD ou null, números como número (ou null quando a célula está vazia).
function linhaParaBancoEntradas(l){
  const saida = {};
  CAMPOS_LINHA_ENTRADAS.forEach(c => { saida[c] = l[c] === undefined ? null : l[c]; });
  return saida;
}

// Resumo de um arquivo lido, para mostrar antes de gravar:
// { dias: [{ dia, titulos, total }], titulos, parcelas, total, inspecao }.
// Títulos e inspeção (Valor Título 0) contam só as linhas principais (parcela 1);
// parcelas = quantas parcelas adicionais (2ª, 3ª...) o arquivo tem.
function resumoEntradas(linhas){
  const principal = l => l.parcela === 1;
  const dias = separaPorDiaEntradas(linhas).map(d => ({
    dia: d.dia, titulos: d.linhas.filter(principal).length, total: somaCentavosEntradas(d.linhas.map(l => l.valor_titulo)) }));
  return {
    dias,
    titulos: linhas.filter(principal).length,
    parcelas: linhas.filter(l => !principal(l)).length,
    total: somaCentavosEntradas(linhas.map(l => l.valor_titulo)),
    inspecao: linhas.filter(l => principal(l) && l.valor_titulo === 0).length,
  };
}

// Dias da mesma empresa que aparecem em mais de um arquivo: como a importar_dia substitui o
// dia inteiro, o segundo apagaria o primeiro. arquivos = [{ nome, empresaId, dias: ['AAAA-MM-DD'] }].
// Devolve [{ empresaId, dia, arquivos: [nomes] }] (vazio = pode gravar).
function diasEmDoisArquivosEntradas(arquivos){
  const onde = {};
  arquivos.forEach(a => a.dias.forEach(dia => {
    const chave = a.empresaId + '|' + dia;
    (onde[chave] = onde[chave] || { empresaId: a.empresaId, dia, arquivos: [] }).arquivos.push(a.nome);
  }));
  return Object.values(onde).filter(x => x.arquivos.length > 1);
}
