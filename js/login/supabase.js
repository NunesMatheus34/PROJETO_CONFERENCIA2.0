/* =====================================================================
   CONEXÃO COM O SUPABASE (só a tela Provisão)
   O Supabase guarda as notas de entrada da Provisão (tabelas com RLS).
   O login continua sendo o do Firebase: o Supabase confia no token do
   Firebase (Third-Party Auth) e lê nele as marcações role/provisao/adm,
   gravadas pela ferramenta ferramentas/acesso-supabase.
   O SDK (supabase-js v2, UMD) vem do jsDelivr com versão fixa e integrity
   (SRI) no index.html; ele cria a variável global "supabase".
   A chave abaixo é a PUBLISHABLE (anon): ela vai para qualquer navegador
   e NÃO é senha; quem protege os dados é o RLS do banco.
   NUNCA coloque aqui a chave secret / service_role.
   ===================================================================== */

// Endereço do projeto (sem /rest/v1: o supabase-js acrescenta sozinho) e chave publishable (anon).
// Vazios = Supabase ainda não configurado. O mesmo endereço tem que estar no connect-src do index.html.
const CONFIG_SUPABASE = {
  url: 'https://vpcsccokpkenfxxmbxqt.supabase.co',
  chavePublica: 'sb_publishable_3f_fAP8OZRhIuTFP4rc91w_DCr1uNGx',
};

// A conexão, guardada depois da primeira vez (undefined = ainda não tentou; null = não deu).
let conexaoSupabase;

// A chave parece secreta? (service_role ou sb_secret_): o site se recusa a usá-la.
function chaveSupabaseSecreta(chave){
  const k = String(chave || '');
  if(k.startsWith('sb_secret_')) return true;
  try{
    const partes = k.split('.');
    if(partes.length !== 3) return false;
    const carga = JSON.parse(atob(partes[1].replace(/-/g, '+').replace(/_/g, '/')));
    return carga && carga.role === 'service_role';
  }catch(e){ return false; }
}

// Liga o Supabase uma vez e devolve o cliente, ou null se não der (SDK não carregou,
// configuração vazia ou chave secreta). Cada pedido leva o token do Firebase de quem
// está no site (sem login = sem token, e o RLS recusa).
function supabaseConectado(){
  if(conexaoSupabase !== undefined) return conexaoSupabase;
  const sdk = typeof supabase !== 'undefined' && supabase && typeof supabase.createClient === 'function';
  if(!sdk || !CONFIG_SUPABASE.url || !CONFIG_SUPABASE.chavePublica || chaveSupabaseSecreta(CONFIG_SUPABASE.chavePublica)){
    conexaoSupabase = null;
    return null;
  }
  conexaoSupabase = supabase.createClient(CONFIG_SUPABASE.url, CONFIG_SUPABASE.chavePublica, {
    accessToken: async () => {
      const fb = firebaseConectado();
      const usuario = fb && fb.auth.currentUser;
      return usuario ? (await usuario.getIdToken(false)) : null;
    },
  });
  return conexaoSupabase;
}

// Por que o Supabase não está disponível (frase para a tela), ou '' se está.
function motivoSemSupabase(){
  if(supabaseConectado()) return '';
  if(typeof supabase === 'undefined') return 'Não foi possível carregar o Supabase. Verifique a internet e recarregue a página.';
  if(chaveSupabaseSecreta(CONFIG_SUPABASE.chavePublica)) return 'A chave do Supabase no site é secreta: troque pela publishable.';
  return 'O Supabase ainda não foi configurado no site (js/login/supabase.js).';
}
