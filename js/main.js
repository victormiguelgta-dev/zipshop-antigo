const BASE = document.querySelector('meta[name="base"]')?.content || '';

// Link de "esqueci minha senha" que caiu em outra página (ex.: a inicial):
// manda pra tela de nova senha mantendo o código do link
if (/[#&]type=recovery/.test(location.hash) && !/conta(\.html)?$/.test(location.pathname)) {
  location.replace(BASE + '/conta.html?secao=security' + location.hash);
}

// Captura o código de indicação (?ref=CODIGO) em qualquer página do site,
// não só na home — assim funciona mesmo se o link compartilhado for de
// um produto específico.
(function capturarIndicacao() {
  const ref = new URLSearchParams(window.location.search).get('ref');
  if (ref) localStorage.setItem('codigo_indicacao', ref.toUpperCase());
})();

const ADMIN_EMAILS = [
  'victormiguelgta@gmail.com',
  'admin@zipshop.com',
];

// A navbar e o footer são injetados por JS, então os textos editáveis
// dentro deles precisam ser aplicados DEPOIS da injeção — e de novo
// quando a navbar é recriada no login. Como este arquivo é um script
// comum (não module), o loader entra por import() dinâmico.
// Se falhar, cada elemento simplesmente mantém o texto padrão do HTML.
function aplicarTextosEm(el) {
  if (!el) return;
  import(`${BASE}/js/textos-loader.js`)
    .then(m => m.aplicarTextosSite(el))
    .catch(() => {});
}

// Ícone do usuário na navbar: a foto de perfil (se tiver) ou 👤
// Ícone de linha (js/icones.js); sem o arquivo, não mostra nada
function ic(nome, tamanho) { return typeof icone === 'function' ? icone(nome, tamanho) : ''; }

function navAvatarHTML(url) {
  return (url && /^https:\/\//i.test(url))
    ? `<img src="${String(url).replace(/"/g, '%22')}" alt="" class="nav-avatar" id="nav-avatar">`
    : `<span id="nav-avatar">${ic('usuario', 20)}</span>`;
}

// Chamado pela conta.html quando a pessoa troca/remove a foto
window.atualizarAvatarNavbar = function(url) {
  const el = document.getElementById('nav-avatar');
  if (el) el.outerHTML = navAvatarHTML(url);
};

// Categorias vêm do painel (tabela categorias). Guardamos uma cópia pra
// barra aparecer na hora; o initPage busca a versão atual e atualiza.
const CATS_CACHE_KEY = 'zipshop_categorias_v1';
function categoriasSalvas() {
  try { const c = JSON.parse(localStorage.getItem(CATS_CACHE_KEY) || '[]'); return Array.isArray(c) ? c : []; }
  catch (e) { return []; }
}
function escTexto(t) {
  return String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[ch]));
}
function navCategoriasHTML() {
  const atual = new URLSearchParams(location.search).get('cat');
  return categoriasSalvas().map(nome =>
    `<a href="${BASE}/produtos.html?cat=${encodeURIComponent(nome)}" class="nav-cat-link${nome === atual ? ' ativa' : ''}">${escTexto(nome)}</a>`
  ).join('');
}
function footerCategoriasHTML() {
  return categoriasSalvas().slice(0, 4).map(nome =>
    `<a href="${BASE}/produtos.html?cat=${encodeURIComponent(nome)}">${escTexto(nome)}</a>`
  ).join('');
}
async function atualizarCategoriasNav(sb) {
  try {
    const { data } = await sb.from('categorias').select('name').eq('ativo', true).order('name');
    if (!data) return;
    const nomes = data.map(c => c.name).filter(Boolean);
    if (JSON.stringify(nomes) === JSON.stringify(categoriasSalvas())) return;
    localStorage.setItem(CATS_CACHE_KEY, JSON.stringify(nomes));
    const col = document.querySelector('#footer .footer-links');
    if (col) {
      col.querySelectorAll('a[href*="?cat="]').forEach(a => a.remove());
      col.insertAdjacentHTML('beforeend', footerCategoriasHTML());
    }
  } catch (e) { /* sem rede: fica a cópia salva */ }
}

// Faixa de vantagens abaixo do topo (no lugar da faixa de categorias,
// que ficava repetida com as categorias da home e da lista de produtos).
// Os textos podem ser trocados em Painel → Textos do Site (faixa_vantagem_1..4).
function faixaVantagensHTML() {
  const itens = [
    ['local', 'faixa_vantagem_1', 'Feito pra Santa Maria', null],
    ['caminhao', 'faixa_vantagem_2', 'Frete grátis em até 24h', null],
    ['raio', 'faixa_vantagem_3', 'Receba em até 3h', `${BASE}/produtos.html?deal=1`],
    ['cupom', 'faixa_vantagem_4', 'Cupons', `${BASE}/cupons.html`]
  ];
  return itens.map(([ico, chave, texto, link]) => {
    const tag = link ? 'a' : 'span';
    return `<${tag} class="faixa-item"${link ? ` href="${link}"` : ''}>${ic(ico, 16)}<span data-texto="${chave}">${texto}</span></${tag}>`;
  }).join('<span class="faixa-ponto" aria-hidden="true"></span>');
}
// No celular, se a faixa não couber, ela desliza sozinha (devagar)
function ligarFaixaVantagens() {
  const faixa = document.getElementById('faixa-vantagens');
  const trilho = faixa?.querySelector('.faixa-trilho');
  if (!trilho || trilho.dataset.ligada) return;
  trilho.dataset.ligada = '1';
  if (trilho.scrollWidth > faixa.clientWidth + 4 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    trilho.insertAdjacentHTML('beforeend', '<span class="faixa-ponto" aria-hidden="true"></span>' + trilho.innerHTML);
    faixa.classList.add('rolando');
  }
}

// Link pro login que volta pra página atual depois de entrar (ex: o
// produto aberto pelo link de indicação), em vez de cair no perfil
function linkLogin() {
  const pagina = location.pathname.split('/').pop() || 'index.html';
  if (BASE || /^(login|cadastro|conta)\.html$/.test(pagina)) return `${BASE}/login.html`;
  return 'login.html?redirect=' + encodeURIComponent(pagina + location.search);
}
window.linkLogin = linkLogin;

function navbarHTML(user, isAdmin = false) {
  const primeiroNome = (user?.user_metadata?.full_name || user?.email || '').split(' ')[0].split('@')[0]
    .replace(/[<>&"']/g, '');
  const userBtn = user
    ? `<a href="${BASE}/conta.html" class="nav-btn" style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-flex;align-items:center">
        ${navAvatarHTML(user.user_metadata?.avatar_url)} ${primeiroNome}
       </a>`
    : `<a href="${linkLogin()}" class="nav-btn" style="display:inline-flex;align-items:center;gap:6px">${ic('usuario', 18)}<span data-texto="navbar_btn_entrar">Entrar</span></a>`;

  return `
  <nav class="navbar" aria-label="Menu principal">
    <div class="navbar-inner">
      <a href="${BASE}/index.html" class="logo">
        <img src="${BASE}/img/logo-icon.jpeg" alt="" class="logo-img" onerror="this.style.display='none'">
        <span class="logo-text"><span>ZIP</span><span>SHOP</span></span>
      </a>
      <form class="search-form" onsubmit="handleSearch(event)" style="position:relative">
        <input type="search" id="search-input" placeholder="Buscar produtos, marcas e categorias..." data-texto="navbar_busca_placeholder" data-texto-attr="placeholder" autocomplete="off" oninput="buscarSugestoes(this.value, 'search-suggest')">
        <button type="submit" aria-label="Buscar">${ic('busca', 18)}</button>
        <div class="search-suggest" id="search-suggest"></div>
      </form>
      <div class="nav-actions">
        <button type="button" class="search-toggle-btn" onclick="toggleMobileSearch()" aria-label="Buscar">${ic('busca', 20)}</button>
        ${isAdmin ? `<a href="${BASE}/admin/index.html" class="nav-btn" style="background:var(--primary);color:#000;font-weight:900;font-size:12px;padding:6px 12px;display:inline-flex;align-items:center;gap:5px">${ic('grade', 14)} Admin</a>` : ''}
        ${userBtn}
        ${user ? `<a href="${BASE}/notificacoes.html" id="nav-sino" class="nav-btn" aria-label="Notificações" style="position:relative;display:inline-flex;align-items:center">${ic('sino', 21)}<span class="cart-count" id="nav-sino-num" style="display:none"></span></a>` : ''}
        <a href="${BASE}/carrinho.html" class="nav-btn cart-btn" aria-label="Carrinho">
          ${ic('carrinho', 22)}
          <span class="cart-count" id="cart-count" style="display:none">0</span>
        </a>
      </div>
    </div>
    <form class="mobile-search-bar" id="mobile-search-bar" onsubmit="handleSearch(event)" style="position:relative">
      <input type="search" id="mobile-search-input" placeholder="Buscar produtos, marcas e categorias..." data-texto="navbar_busca_placeholder" data-texto-attr="placeholder" autocomplete="off" oninput="buscarSugestoes(this.value, 'mobile-search-suggest')">
      <button type="submit" aria-label="Buscar">${ic('busca', 18)}</button>
      <div class="search-suggest" id="mobile-search-suggest"></div>
    </form>
    <div class="faixa-vantagens" id="faixa-vantagens">
      <div class="faixa-trilho">${faixaVantagensHTML()}</div>
    </div>
  </nav>`;
}

function footerHTML() {
  return `
  <footer>
    <div class="footer-inner">
      <div class="footer-grid">
        <div>
          <div class="footer-brand">
            <a href="${BASE}/index.html" class="logo">
              <img src="${BASE}/img/logo-icon.jpeg" alt="" class="logo-img" style="width:32px;height:32px" onerror="this.style.display='none'">
              <span class="logo-text"><span>ZIP</span><span>SHOP</span></span>
            </a>
          </div>
          <p class="footer-desc"><span data-texto="footer_descricao_1">A loja de eletrônicos mais rápida do Brasil.</span><br><span data-texto="footer_descricao_2">Pra ontem, pra agora, pra você.</span></p>
          <div style="display:flex;gap:12px;margin-top:16px">
            <a href="https://www.instagram.com/zipshopsm?igsh=bWhwMG1haTZpYzdn" target="_blank" rel="noopener" aria-label="Instagram da ZipShop"
              style="width:36px;height:36px;border-radius:50%;background:linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888);display:flex;align-items:center;justify-content:center;color:white;text-decoration:none">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
            </a>
            <a href="https://wa.me/5555981159575" target="_blank" rel="noopener" aria-label="WhatsApp da ZipShop"
              style="width:36px;height:36px;border-radius:50%;background:#25D366;display:flex;align-items:center;justify-content:center;color:white;text-decoration:none">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.122.554 4.118 1.528 5.855L.057 23.928a.5.5 0 00.636.607l6.263-1.643A11.944 11.944 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.886 0-3.655-.52-5.17-1.427l-.36-.214-3.733.979.997-3.645-.235-.374A9.953 9.953 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/></svg>
            </a>
          </div>
        </div>
        <div>
          <p class="footer-col-title" data-texto="footer_col_comprar">Comprar</p>
          <div class="footer-links">
            <a href="${BASE}/produtos.html" data-texto="footer_link_todos">Todos os Produtos</a>
            <a href="${BASE}/produtos.html?deal=1" data-texto="footer_link_ofertas">Ofertas do Dia</a>
            ${footerCategoriasHTML()}
          </div>
        </div>
        <div>
          <p class="footer-col-title" data-texto="footer_col_ajuda">Ajuda</p>
          <div class="footer-links">
            <a href="${BASE}/conta.html" data-texto="footer_link_conta">Minha Conta</a>
            <a href="${BASE}/conta.html" data-texto="footer_link_rastrear">Rastrear Pedido</a>
            <a href="https://wa.me/5555984566918" target="_blank" rel="noopener" data-texto="footer_link_devolucoes">Trocas e Devoluções</a>
          </div>
        </div>
        <div>
          <p class="footer-col-title" data-texto="footer_col_suporte">Suporte</p>
          <div class="footer-links">
            <a href="https://wa.me/5555984566918" target="_blank" rel="noopener" style="display:flex;align-items:center;gap:6px">
              <span style="background:#127a3f;border-radius:4px;padding:2px 6px;font-size:11px;color:white;font-weight:700">WhatsApp</span>
              <span data-texto="footer_link_whatsapp">Fale pelo WhatsApp</span>
            </a>
            <a href="mailto:zipshopsm@gmail.com" style="display:flex;align-items:center;gap:6px">
              <span style="background:#b3261e;border-radius:4px;padding:2px 6px;font-size:11px;color:white;font-weight:700">E-mail</span>
              <span data-texto="footer_link_email" data-texto-mailto>zipshopsm@gmail.com</span>
            </a>
            <a href="${BASE}/termos.html" style="color:var(--text-muted);font-size:12px" data-texto="footer_link_termos">Termos de Uso</a>
          </div>
        </div>
      </div>
      <div class="footer-bottom">
        <span data-texto="footer_copyright">© 2024 Zipshop. Todos os direitos reservados.</span>
        <div class="footer-pay">
          <img src="${BASE}/img/pix.jpeg" alt="PIX" title="PIX" style="height:24px;border-radius:4px">
          <img src="${BASE}/img/visa.jpeg" alt="Visa" title="Visa" style="height:24px;border-radius:4px">
          <img src="${BASE}/img/marstercard.jpeg" alt="Mastercard" title="Mastercard" style="height:24px;border-radius:4px">
        </div>
      </div>
    </div>
  </footer>`;
}

function handleSearch(e) {
  e.preventDefault();
  const q = (document.getElementById('search-input')?.value || document.getElementById('mobile-search-input')?.value || '').trim();
  if (q) window.location.href = `${BASE}/produtos.html?q=${encodeURIComponent(q)}`;
}

// Busca "de verdade" com sugestões ao vivo: consulta o banco enquanto
// a pessoa digita (com debounce), em vez de só filtrar o que já tinha
// carregado na tela.
let _searchClient = null;
let _searchDebounce = null;
async function getSearchClient() {
  if (_searchClient) return _searchClient;
  // Mesmo cliente do resto do site (um só por página — evita o aviso
  // "Multiple GoTrueClient" e briga entre eles pelo login)
  _searchClient = (await import('./supabase-config.js')).supabase;
  return _searchClient;
}

window.buscarSugestoes = function(termo, containerId) {
  clearTimeout(_searchDebounce);
  const box = document.getElementById(containerId);
  if (!box) return;
  const q = termo.trim();
  if (q.length < 2) { box.innerHTML = ''; box.classList.remove('active'); return; }

  _searchDebounce = setTimeout(async () => {
    const sb = await getSearchClient();
    const termoSeguro = q.replace(/[,()]/g, ' ').trim();

    // Sinônimos: se a pessoa digitar "celular", isso traduz pra
    // categoria "Smartphones" (tabela categoria_sinonimos) e inclui
    // os produtos dessa categoria na busca também.
    let orFilter = `name.ilike.%${termoSeguro}%,brand.ilike.%${termoSeguro}%,category.ilike.%${termoSeguro}%`;
    try {
      const { data: sinonimos } = await sb.from('categoria_sinonimos')
        .select('categoria')
        .ilike('termo', termoSeguro);
      const categoriasSinonimo = [...new Set((sinonimos || []).map(s => s.categoria))];
      categoriasSinonimo.forEach(cat => { orFilter += `,category.ilike.%${cat}%`; });
    } catch (e) { /* se a tabela ainda não existir, segue a busca normal */ }

    const { data } = await sb.from('produtos')
      .select('id, name, brand, price, image_thumb_url, image_url, emoji')
      .or(orFilter)
      .limit(6);

    import('/js/analytics.js').then(m => m.registrarEvento('busca', { termoBusca: q, meta: { resultados: data?.length || 0 } })).catch(() => {});

    if (!data || !data.length) {
      box.innerHTML = '';
      const vazio = document.createElement('div');
      vazio.className = 'search-suggest-empty';
      vazio.textContent = `Nenhum produto encontrado para "${q}"`; // textContent nunca interpreta HTML
      box.appendChild(vazio);
      box.classList.add('active');
      return;
    }
    box.innerHTML = data.map(p => `
      <a href="${BASE}/produto.html?id=${p.id}" class="search-suggest-item">
        <div class="search-suggest-thumb">${p.image_url ? `<img src="${p.image_thumb_url || p.image_url}" loading="lazy">` : (p.emoji || ic('caixa', 18))}</div>
        <div>
          <div class="search-suggest-name">${String(p.name||'').replace(/[<>&"]/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c])}</div>
          <div class="search-suggest-price">${Number(p.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</div>
        </div>
      </a>`).join('') + `
      <a href="${BASE}/produtos.html?q=${encodeURIComponent(q)}" class="search-suggest-vertodos">Ver todos os resultados →</a>`;
    box.classList.add('active');
  }, 250);
};

document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-form') && !e.target.closest('.mobile-search-bar')) {
    document.querySelectorAll('.search-suggest').forEach(el => el.classList.remove('active'));
  }
});

window.toggleMobileSearch = function() {
  const bar = document.getElementById('mobile-search-bar');
  if (!bar) return;
  const abrindo = !bar.classList.contains('active');
  bar.classList.toggle('active', abrindo);
  if (abrindo) setTimeout(() => document.getElementById('mobile-search-input')?.focus(), 50);
};

// Acessibilidade: o leitor de tela precisa saber onde fica o conteúdo da
// página. Junta o que fica entre o topo (#navbar) e o rodapé (#footer)
// num <main>, nas páginas que ainda não têm um, e cria o atalho
// "Pular para o conteúdo" (aparece só para quem navega pelo teclado).
function marcarConteudoPrincipal() {
  try {
    let principal = document.querySelector('main, [role="main"]');
    const topo = document.getElementById('navbar');
    if (!principal && topo && topo.parentNode === document.body) {
      principal = document.createElement('main');
      let no = topo.nextSibling;
      const mover = [];
      while (no && no.id !== 'footer') {
        const pular = no.nodeType === 1 && (no.tagName === 'SCRIPT' || no.tagName === 'NOSCRIPT' ||
          no.classList.contains('whatsapp-float') || getComputedStyle(no).position === 'fixed');
        if (!pular) mover.push(no);
        no = no.nextSibling;
      }
      if (mover.length) {
        topo.after(principal);
        mover.forEach((n) => principal.appendChild(n));
      } else principal = null;
    }
    if (principal && !document.getElementById('pular-conteudo')) {
      if (!principal.id) principal.id = 'conteudo';
      principal.setAttribute('tabindex', '-1');
      const pular = document.createElement('a');
      pular.id = 'pular-conteudo';
      pular.href = '#' + principal.id;
      pular.className = 'pular-conteudo';
      pular.textContent = 'Pular para o conteúdo';
      document.body.prepend(pular);
    }
  } catch (e) {}
}

async function initPage() {
  marcarConteudoPrincipal();
  let currentUser = null;
  let isAdmin = false;
  let sb = null;
  try {
    sb = (await import('./supabase-config.js')).supabase;
    // getSession() lê a sessão salva localmente (sem depender de uma
    // chamada de rede terminar a tempo). getUser() faz essa chamada
    // de rede pra revalidar no servidor — se ela falhar ou demorar,
    // cai no catch e mostra "Entrar" mesmo com o usuário logado,
    // que era o bug do cabeçalho mostrando "Entrar" na tela de conta.
    const { data: { session } } = await sb.auth.getSession();
    currentUser = session?.user || null;
    isAdmin = !!(currentUser && ADMIN_EMAILS.includes(currentUser.email));
    // Admin cadastrado pela equipe (app): pergunta ao banco uma vez por aba
    if (currentUser && !isAdmin) {
      const chave = 'zipshop_eh_admin_' + currentUser.id;
      let salvo = null;
      try { salvo = sessionStorage.getItem(chave); } catch(e) {}
      if (salvo === null) {
        const { data } = await sb.rpc('is_admin');
        salvo = data === true ? '1' : '0';
        try { sessionStorage.setItem(chave, salvo); } catch(e) {}
      }
      isAdmin = salvo === '1';
    }
  } catch(e) {}

  const navEl = document.getElementById('navbar');
  if (navEl) {
    navEl.innerHTML = navbarHTML(currentUser, isAdmin);
    aplicarTextosEm(navEl);
    setTimeout(ligarFaixaVantagens, 300);
  }
  const footEl = document.getElementById('footer');
  if (footEl) {
    footEl.innerHTML = footerHTML();
    aplicarTextosEm(footEl);
  }
  updateCartBadge();
  if (sb) atualizarCategoriasNav(sb);
  if (sb && currentUser) contarAvisosSino(sb);

  // Se a sessão mudar depois (login, logout, token renovado) em
  // qualquer aba, atualiza o cabeçalho sem precisar recarregar a página.
  //
  // CORREÇÃO: o Supabase costuma disparar esse evento uma vez a mais,
  // logo depois do getSession() acima, mesmo sem nada ter mudado.
  // Sem essa checagem, a navbar (com o campo de busca) era recriada do
  // zero bem no início — se a pessoa clicasse e começasse a digitar
  // rápido, o texto digitado sumia porque o campo antigo era trocado
  // por um novo vazio. Agora só re-renderiza se o usuário realmente mudou.
  if (sb) {
    let ultimoUserId = currentUser?.id || null;
    sb.auth.onAuthStateChange((_event, session) => {
      const user = session?.user || null;
      const novoUserId = user?.id || null;
      if (novoUserId === ultimoUserId) return;
      ultimoUserId = novoUserId;
      let admin = !!(user && ADMIN_EMAILS.includes(user.email));
      try { admin = admin || (!!user && sessionStorage.getItem('zipshop_eh_admin_' + user.id) === '1'); } catch(e) {}
      if (navEl) {
        navEl.innerHTML = navbarHTML(user, admin);
        aplicarTextosEm(navEl);
        setTimeout(ligarFaixaVantagens, 300);
        if (user) contarAvisosSino(sb);
      }
    });
  }
}

// Número de avisos não lidos no sino do topo
async function contarAvisosSino(sb) {
  try {
    const { data } = await sb.rpc('notificacoes_nao_lidas');
    const num = document.getElementById('nav-sino-num');
    if (!num) return;
    const qtd = Number(data) || 0;
    num.textContent = qtd > 9 ? '9+' : String(qtd);
    num.style.display = qtd ? '' : 'none';
    document.getElementById('nav-sino')?.setAttribute('aria-label', qtd ? `Notificações, ${qtd} novas` : 'Notificações');
  } catch (e) {}
}
// Para outras páginas (ex.: notificacoes.html) atualizarem o número
window.atualizarSino = () => import(new URL('js/supabase-config.js', document.baseURI).href).then(m => contarAvisosSino(m.supabase)).catch(() => {});

document.addEventListener('DOMContentLoaded', initPage);
