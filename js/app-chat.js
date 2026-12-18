// ZipShop: tela de conversa do atendimento (item 7 do contrato).
// Usada pelo cliente (atendimento.html) e pela equipe (equipe.html, aba Atendimento).
// Banco: banco/03-atendimento-chat.sql
import { supabase } from './supabase-config.js';

const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const aviso = (m, t) => (window.showToast ? window.showToast(m, t || 'error') : alert(m));
const hora = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const ASSUNTOS = {
  pedido: 'Dúvida sobre um pedido',
  defeito: 'Produto com defeito',
  troca: 'Troca ou devolução',
  pagamento: 'Pagamento',
  outro: 'Outro assunto'
};
const STATUS_PEDIDO = { pendente: 'Recebido', pago: 'Preparando', enviado: 'Saiu para entrega', entregue: 'Entregue', cancelado: 'Cancelado' };

const CSS = `
.ch-caixa{display:flex;flex-direction:column;height:calc(100vh - var(--app-barra-altura,0px) - 150px);min-height:380px;background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden}
.ch-topo{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--border)}
.ch-topo button{background:none;border:0;color:var(--text);font-size:22px;padding:4px 8px;cursor:pointer}
.ch-topo h2{font-size:15px;margin:0;flex:1}
.ch-topo small{display:block;color:var(--text-muted);font-weight:400;font-size:12px}
.ch-prazo{font-size:12px;padding:8px 12px;background:rgba(170,239,0,.08);color:var(--text-muted);border-bottom:1px solid var(--border)}
.ch-pedido{font-size:12px;padding:8px 12px;border-bottom:1px solid var(--border);color:var(--text-muted)}
.ch-pedido strong{color:var(--text)}
.ch-lista{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}
.ch-msg{max-width:80%;padding:8px 12px;border-radius:14px;font-size:14px;line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap}
.ch-msg.minha{align-self:flex-end;background:var(--primary);color:#0A0A0A;border-bottom-right-radius:4px}
.ch-msg.outra{align-self:flex-start;background:var(--bg-muted);border-bottom-left-radius:4px}
.ch-msg small{display:block;font-size:10.5px;opacity:.7;margin-top:4px}
.ch-msg img{display:block;max-width:100%;max-height:260px;border-radius:10px;margin-bottom:4px;cursor:zoom-in}
.ch-vazio{color:var(--text-muted);text-align:center;font-size:13px;margin:auto}
.ch-form{display:flex;gap:8px;padding:10px;border-top:1px solid var(--border);align-items:flex-end}
.ch-form textarea{flex:1;min-width:0;resize:none;max-height:120px;min-height:42px;background:var(--bg-muted);border:1px solid var(--border);color:var(--text);border-radius:20px;padding:10px 14px;font-size:14px;font-family:inherit}
.ch-btn-foto{width:42px;height:42px;flex:0 0 42px;border-radius:50%;border:1px solid var(--border);background:var(--bg-muted);color:var(--text);display:flex;align-items:center;justify-content:center;cursor:pointer}
.ch-fechada{padding:12px;text-align:center;font-size:13px;color:var(--text-muted);border-top:1px solid var(--border)}
`;
function garantirCss() {
  if (document.getElementById('ch-css')) return;
  const s = document.createElement('style');
  s.id = 'ch-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const urlsFotos = {};
async function urlFoto(caminho) {
  if (urlsFotos[caminho]) return urlsFotos[caminho];
  const { data } = await supabase.storage.from('atendimento').createSignedUrl(caminho, 3600);
  urlsFotos[caminho] = data && data.signedUrl;
  return urlsFotos[caminho];
}

// Diminui a foto antes de enviar (celular tira fotos enormes)
export function reduzirFoto(arquivo) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const leitor = new FileReader();
    leitor.onload = () => { img.src = leitor.result; };
    leitor.onerror = reject;
    img.onload = () => {
      const max = 1600;
      const escala = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * escala);
      c.height = Math.round(img.height * escala);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('foto'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => reject(new Error('Foto não suportada.'));
    leitor.readAsDataURL(arquivo);
  });
}

// Abre uma conversa dentro de "raiz". modo: 'cliente' ou 'loja'. aoVoltar: função do botão ←
export async function abrirConversa(raiz, atendimentoId, modo, aoVoltar) {
  garantirCss();
  const { data: { session } } = await supabase.auth.getSession();
  const eu = session && session.user;
  const { data: atd, error } = await supabase.from('atendimentos').select('*').eq('id', atendimentoId).single();
  if (error || !atd) { raiz.innerHTML = '<p class="ch-vazio">Conversa não encontrada.</p>'; return () => {}; }

  const prazo = new Date(new Date(atd.ultima_msg_em).getTime() + 48 * 3600e3);
  const textoPrazo = modo === 'cliente'
    ? 'Respondemos em até 48 horas. Quando a loja responder, aparece um aviso no app.'
    : (atd.status === 'aguardando_loja' ? `Responder até ${hora(prazo)}` : 'Aguardando o cliente');

  raiz.innerHTML = `<div class="ch-caixa">
    <div class="ch-topo">
      ${aoVoltar ? '<button type="button" data-ch="voltar" aria-label="Voltar">←</button>' : ''}
      <h2>${esc(modo === 'loja' ? atd.cliente_nome : (ASSUNTOS[atd.assunto] || 'Atendimento'))}
        <small>${esc(modo === 'loja' ? (ASSUNTOS[atd.assunto] || '') : 'Atendimento ZipShop')}</small></h2>
      ${atd.status !== 'encerrado' ? '<button type="button" data-ch="encerrar" class="btn btn-outline btn-sm" style="font-size:12px">Encerrar</button>' : ''}
    </div>
    <div class="ch-prazo">${esc(textoPrazo)}</div>
    <div class="ch-pedido" hidden></div>
    <div class="ch-lista" aria-live="polite"><p class="ch-vazio">Carregando...</p></div>
    <form class="ch-form">
      ${modo === 'cliente' ? `<label class="ch-btn-foto" aria-label="Enviar foto" title="Enviar foto">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="4"/></svg>
        <input type="file" accept="image/*" hidden></label>` : ''}
      <textarea rows="1" maxlength="2000" placeholder="Escreva sua mensagem..." aria-label="Mensagem"></textarea>
      <button type="submit" class="btn btn-primary btn-sm">Enviar</button>
    </form>
  </div>`;

  const lista = raiz.querySelector('.ch-lista');
  const campo = raiz.querySelector('textarea');
  const vistos = new Set();

  async function htmlMensagem(m) {
    const minha = eu && m.autor_id === eu.id;
    const foto = m.foto ? await urlFoto(m.foto) : null;
    const quem = minha ? 'Você' : esc(m.autor_nome || (m.autor_tipo === 'loja' ? 'ZipShop' : 'Cliente'));
    return `<div class="ch-msg ${minha ? 'minha' : 'outra'}">` +
      (foto ? `<img src="${esc(foto)}" alt="Foto enviada" loading="lazy">` : '') +
      (m.texto ? esc(m.texto) : '') +
      `<small>${quem} · ${hora(m.criado_em)}</small></div>`;
  }
  async function adicionar(m) {
    if (vistos.has(m.id)) return;
    vistos.add(m.id);
    const vazio = lista.querySelector('.ch-vazio');
    if (vazio) vazio.remove();
    lista.insertAdjacentHTML('beforeend', await htmlMensagem(m));
    lista.scrollTop = lista.scrollHeight;
  }

  const { data: msgs } = await supabase.from('atendimento_mensagens').select('*')
    .eq('atendimento_id', atendimentoId).order('criado_em', { ascending: true }).limit(500);
  lista.innerHTML = msgs && msgs.length ? '' : '<p class="ch-vazio">Escreva sua primeira mensagem.</p>';
  for (const m of msgs || []) await adicionar(m);
  supabase.rpc('atendimento_marcar_lido', { p_atendimento: atendimentoId }).then(() => {});

  // Resumo do pedido ligado à conversa
  if (atd.pedido_id) {
    const { data: ped } = await supabase.rpc('atendimento_pedido', { p_atendimento: atendimentoId });
    const p = ped && ped[0];
    if (p) {
      const itens = (Array.isArray(p.itens) ? p.itens : []).map((i) => `${i.quantidade || 1}x ${esc(i.nome || '')}`).join(', ');
      const caixa = raiz.querySelector('.ch-pedido');
      caixa.hidden = false;
      caixa.innerHTML = `Pedido <strong>#${esc(String(p.id).slice(0, 8).toUpperCase())}</strong> · ${hora(p.criado_em)} · <strong>${esc(STATUS_PEDIDO[p.status] || p.status)}</strong> · ${brl(p.total)}<br>${itens}`;
    }
  }

  // Mensagem nova aparece sozinha (tempo real)
  const canal = supabase.channel('atd-' + atendimentoId)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'atendimento_mensagens', filter: `atendimento_id=eq.${atendimentoId}` },
      (ev) => { adicionar(ev.new); supabase.rpc('atendimento_marcar_lido', { p_atendimento: atendimentoId }).then(() => {}); })
    .subscribe();

  async function enviar(dados) {
    const { data, error: erro } = await supabase.from('atendimento_mensagens')
      .insert({ atendimento_id: atendimentoId, autor_tipo: modo === 'loja' ? 'loja' : 'cliente', ...dados })
      .select().single();
    if (erro) { aviso(/seguidas|inválida|permissão/i.test(erro.message) ? erro.message : 'Não foi possível enviar. Tente de novo.'); return false; }
    adicionar(data);
    return true;
  }

  raiz.querySelector('.ch-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    const botao = e.target.querySelector('button[type=submit]');
    botao.disabled = true;
    if (await enviar({ texto })) campo.value = '';
    botao.disabled = false;
    campo.focus();
  });
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(hover: hover)').matches) {
      e.preventDefault();
      raiz.querySelector('.ch-form').requestSubmit();
    }
  });

  const entradaFoto = raiz.querySelector('input[type=file]');
  if (entradaFoto) entradaFoto.addEventListener('change', async () => {
    const arq = entradaFoto.files && entradaFoto.files[0];
    entradaFoto.value = '';
    if (!arq || !eu) return;
    try {
      const blob = await reduzirFoto(arq);
      if (blob.size > 5 * 1024 * 1024) { aviso('A foto ficou grande demais. Tente outra.'); return; }
      const caminho = `${eu.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      aviso('Enviando foto...', 'info');
      const { error: erroUp } = await supabase.storage.from('atendimento').upload(caminho, blob, { contentType: 'image/jpeg' });
      if (erroUp) throw erroUp;
      await enviar({ foto: caminho });
    } catch (err) {
      aviso('Não foi possível enviar a foto.');
    }
  });

  lista.addEventListener('click', (e) => {
    const img = e.target.closest('img');
    if (img) window.open(img.src, '_blank');
  });

  raiz.querySelector('.ch-topo').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ch]');
    if (!b) return;
    if (b.dataset.ch === 'voltar') { fechar(); aoVoltar(); return; }
    if (b.dataset.ch === 'encerrar') {
      if (!confirm('Encerrar esta conversa? ' + (modo === 'cliente' ? 'Se precisar, é só mandar outra mensagem que ela reabre.' : ''))) return;
      const { error: erro } = await supabase.rpc('atendimento_encerrar', { p_atendimento: atendimentoId });
      if (erro) { aviso('Não foi possível encerrar.'); return; }
      aviso('Conversa encerrada.', 'success');
      b.remove();
    }
  });

  function fechar() { supabase.removeChannel(canal); }
  return fechar;
}
