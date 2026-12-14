/**
 * admin-guard.js
 * Protege todas as páginas do painel admin.
 * 
 * Como funciona:
 * 1. Verifica se há usuário logado
 * 2. Verifica se o e-mail está na lista de admins
 * 3. Se não for admin, redireciona para o login
 * 
 * Para adicionar um admin novo: no app, Área da equipe → Equipe → papel "Administrador".
 * (Os e-mails da lista ADMIN_EMAILS abaixo continuam sempre entrando.)
 */

// Mesmo cliente do resto do site (um só por página)
import { supabase } from './supabase-config.js';

// ✏️ LISTA DE ADMINS — adicione o e-mail do cliente aqui quando precisar
const ADMIN_EMAILS = [
  'victormiguelgta@gmail.com',
  'admin@zipshop.com',
  // 'email-do-cliente@exemplo.com',
];

async function verificarAdmin() {
  const { data: { session } } = await supabase.auth.getSession();
  const user = session?.user || null;

  if (!user) {
    // Não está logado — redireciona para o login
    window.location.replace('../login.html?redirect=admin');
    return false;
  }

  // Quem não está na lista pode ser admin da equipe (cadastrado pelo app).
  // A conferência é feita no banco (is_admin), não só aqui na tela.
  let ehAdmin = ADMIN_EMAILS.includes(user.email);
  if (!ehAdmin) {
    const { data } = await supabase.rpc('is_admin');
    ehAdmin = data === true;
  }

  if (!ehAdmin) {
    // Está logado mas não é admin — mostra erro e redireciona
    document.body.innerHTML = `
      <div style="
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        min-height:100vh;background:#0a0a0a;color:#fff;font-family:sans-serif;text-align:center;padding:20px
      ">
        <div style="font-size:64px;margin-bottom:16px">🚫</div>
        <h1 style="font-size:24px;margin-bottom:8px">Acesso negado</h1>
        <p style="color:#888;margin-bottom:24px">
          Você não tem permissão para acessar o painel administrativo.<br>
          Logado como: <strong>${user.email}</strong>
        </p>
        <div style="display:flex;gap:12px">
          <a href="../index.html" style="
            background:#AAEF00;color:#000;padding:10px 20px;border-radius:8px;
            text-decoration:none;font-weight:700
          ">Ir para a Loja</a>
          <button onclick="logout()" style="
            background:transparent;border:1px solid #444;color:#fff;padding:10px 20px;
            border-radius:8px;cursor:pointer;font-weight:700
          ">Trocar de Conta</button>
        </div>
      </div>
    `;

    window.logout = async () => {
      await supabase.auth.signOut();
      window.location.href = '../login.html';
    };

    return false;
  }

  return true; // É admin — pode continuar
}

// Apaga do armazenamento as fotos que nenhum produto, banner, categoria
// ou pedido usa mais (ex.: a foto antiga quando você troca por outra).
// Só mexe em arquivos com mais de 1h, pra não apagar foto de um cadastro
// que ainda está sendo feito. A lista vem do banco (fotos_sem_uso).
async function limparFotosSemUso({ forcar = false } = {}) {
  try {
    const CHAVE = 'zipshop_limpeza_fotos';
    if (!forcar && Date.now() - Number(localStorage.getItem(CHAVE) || 0) < 3600000) return 0;
    localStorage.setItem(CHAVE, String(Date.now()));
    const { data: nomes, error } = await supabase.rpc('fotos_sem_uso', { p_min_horas: 1 });
    if (error || !nomes?.length) return 0;
    const { error: erroRemover } = await supabase.storage.from('Produtos').remove(nomes);
    if (erroRemover) { console.warn('Limpeza de fotos:', erroRemover.message); return 0; }
    return nomes.length;
  } catch (e) { return 0; }
}

// Executa a verificação ao carregar
const isAdmin = await verificarAdmin();
if (isAdmin) setTimeout(() => limparFotosSemUso(), 3000); // em segundo plano
export { isAdmin, supabase, limparFotosSemUso };
