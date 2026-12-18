// Central de Tratativas (item 10 do contrato) — usada na Área da equipe.
// Banco: banco/07-tratativas.sql (funções tratativa_*).
//
// montarTratativas(raiz, { papel, pedidoId, abrirId }) desenha a lista, com
// indicadores, filtros e ordenação por prioridade; abre o detalhe (histórico
// completo) e o formulário de nova tratativa.
import { supabase } from './supabase-config.js';
import { reduzirFoto } from './app-chat.js';

const esc = (s) => (s == null ? '' : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'));
const aviso = (m, t) => (window.showToast ? window.showToast(m, t || 'error') : alert(m));
const erroTexto = (e) => (e && e.message ? e.message.replace(/^.*?ERROR:\s*/, '') : 'Algo deu errado. Tente de novo.');
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataHora = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const numPedido = (id) => (id ? '#' + String(id).slice(0, 8).toUpperCase() : '');

export const TIPOS = {
  cliente_ausente: 'Cliente ausente',
  endereco_errado: 'Endereço errado ou não encontrado',
  produto_avariado: 'Produto avariado',
  erro_separacao: 'Erro ou falta na separação',
  entrega_sem_codigo: 'Entrega sem código',
  cliente_recusou: 'Cliente recusou o pedido',
  outro: 'Outro problema'
};
const STATUS = {
  aberta: 'Aberta', aguardando_analise: 'Aguardando análise', em_analise: 'Em análise',
  aguardando_informacoes: 'Aguardando informações', aguardando_admin: 'Aguardando o administrador',
  aprovada: 'Aprovada', reprovada: 'Reprovada', resolvida: 'Resolvida', encerrada: 'Encerrada'
};
const FECHADAS = ['aprovada', 'reprovada', 'resolvida', 'encerrada'];

// Prazo de 3 dias: verde, amarelo (menos de 24 h) ou vermelho (vencido)
function prazo(t) {
  if (FECHADAS.includes(t.status)) return { cor: 'var(--text-muted)', texto: 'Finalizada', ordem: 3 };
  const ms = new Date(t.prazo_em) - Date.now();
  const h = Math.abs(ms) / 3600e3;
  const dur = h >= 24 ? `${Math.floor(h / 24)} d ${Math.floor(h % 24)} h` : `${Math.floor(h)} h ${Math.floor((h * 60) % 60)} min`;
  if (ms < 0) return { cor: '#f87171', texto: `Atrasada há ${dur}`, ordem: 0 };
  if (h < 24) return { cor: '#facc15', texto: `Vence em ${dur}`, ordem: 1 };
  return { cor: 'var(--primary)', texto: `Faltam ${dur}`, ordem: 2 };
}

const CSS = `
.tr-ind { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px; }
.tr-ind div { background: var(--bg-card); border: 1px solid var(--border); border-radius: 12px; padding: 10px 8px; text-align: center; }
.tr-ind strong { display: block; font-size: 20px; font-weight: 900; }
.tr-ind span { font-size: 11px; color: var(--text-muted); }
.tr-filtros { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
.tr-filtros input, .tr-filtros select { width: 100%; min-height: 42px; background: var(--bg-muted); border: 1px solid var(--border); color: var(--text);
  border-radius: 10px; padding: 8px 10px; font-size: 14px; font-family: inherit; }
.tr-filtros .tr-busca { grid-column: 1 / -1; }
.tr-card { display: block; width: 100%; text-align: left; font-family: inherit; color: inherit; cursor: pointer; background: var(--bg-card);
  border: 1px solid var(--border); border-left: 4px solid var(--border); border-radius: var(--radius); padding: 12px 14px; margin-bottom: 10px; }
.tr-topo { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
.tr-num { font-size: 12px; color: var(--text-muted); font-weight: 700; }
.tr-tipo { font-size: 15px; font-weight: 800; margin: 2px 0; }
.tr-linha { font-size: 13px; color: var(--text-muted); margin: 2px 0; overflow-wrap: anywhere; }
.tr-prazo { font-size: 12px; font-weight: 800; white-space: nowrap; }
.tr-st { display: inline-block; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 999px; background: var(--bg-muted); color: var(--text); margin-top: 6px; }
.tr-form { display: grid; gap: 8px; }
.tr-form label { font-size: 13px; color: var(--text-muted); }
.tr-form input, .tr-form select, .tr-form textarea { width: 100%; min-height: 44px; background: var(--bg-muted); border: 1px solid var(--border); color: var(--text);
  border-radius: 10px; padding: 10px 12px; font-size: 14px; font-family: inherit; }
.tr-form textarea { min-height: 90px; }
.tr-fotos { display: flex; gap: 8px; flex-wrap: wrap; }
.tr-fotos img { width: 72px; height: 72px; object-fit: cover; border-radius: 8px; border: 1px solid var(--border); }
.tr-voltar { background: none; border: 0; color: var(--text); font-size: 14px; font-weight: 700; padding: 8px 0; cursor: pointer; font-family: inherit; }
.tr-eventos { border-left: 2px solid var(--border); margin: 12px 0 12px 6px; padding-left: 14px; }
.tr-ev { margin-bottom: 12px; }
.tr-ev p { margin: 0; font-size: 13px; }
.tr-ev .tr-ev-quem { color: var(--text-muted); font-size: 12px; }
.tr-acoes { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
.tr-acoes .btn { flex: 1 1 auto; justify-content: center; }
`;

export function montarTratativas(raiz, { papel, pedidoId = null, abrirId = null, pedidos = [] } = {}) {
  if (!document.getElementById('tr-css')) {
    const s = document.createElement('style');
    s.id = 'tr-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }
  const podeAndamento = papel === 'admin' || papel === 'separador';
  let filtros = { busca: '', tipo: '', status: 'abertas', pessoa: '' };
  let LISTA = [];

  async function lista() {
    raiz.innerHTML = '<p class="eq-vazio">Carregando...</p>';
    const { data, error } = await supabase.rpc('tratativa_listar');
    if (error) { raiz.innerHTML = `<p class="eq-vazio">${esc(erroTexto(error))}</p>`; return; }
    LISTA = data || [];
    desenharLista();
  }

  function desenharLista() {
    const abertas = LISTA.filter((t) => !FECHADAS.includes(t.status));
    const atrasadas = abertas.filter((t) => new Date(t.prazo_em) < Date.now());
    const doMes = LISTA.filter((t) => FECHADAS.includes(t.status) && t.fechada_em && new Date(t.fechada_em).getMonth() === new Date().getMonth());
    const pessoas = [...new Set(LISTA.flatMap((t) => [t.aberta_por_nome, t.responsavel_nome, t.entregador_nome, t.separador_nome]).filter(Boolean))].sort();

    const q = filtros.busca.trim().toLowerCase().replace(/^#/, '');
    const vis = LISTA.filter((t) =>
      (!q || String(t.numero) === q || String(t.pedido_id || '').toLowerCase().startsWith(q) || t.motivo.toLowerCase().includes(q)) &&
      (!filtros.tipo || t.tipo === filtros.tipo) &&
      (filtros.status === 'todas' || (filtros.status === 'abertas' ? !FECHADAS.includes(t.status) : filtros.status === 'atrasadas'
        ? !FECHADAS.includes(t.status) && new Date(t.prazo_em) < Date.now() : t.status === filtros.status)) &&
      (!filtros.pessoa || [t.aberta_por_nome, t.responsavel_nome, t.entregador_nome, t.separador_nome].includes(filtros.pessoa)))
      // Prioridade: atrasadas, vencendo, no prazo; dentro disso, o prazo mais curto primeiro
      .sort((a, b) => prazo(a).ordem - prazo(b).ordem || new Date(a.prazo_em) - new Date(b.prazo_em));

    raiz.innerHTML = `
      <div class="tr-ind" aria-label="Indicadores">
        <div><strong>${abertas.length}</strong><span>Abertas</span></div>
        <div><strong style="color:${atrasadas.length ? '#f87171' : 'inherit'}">${atrasadas.length}</strong><span>Atrasadas</span></div>
        <div><strong>${abertas.filter((t) => t.status === 'aguardando_admin').length}</strong><span>Com o admin</span></div>
        <div><strong>${doMes.length}</strong><span>Finalizadas no mês</span></div>
      </div>
      <button type="button" class="btn btn-primary" data-tr="nova" style="width:100%;margin-bottom:12px">+ Nova tratativa</button>
      <div class="tr-filtros">
        <input class="tr-busca" type="search" placeholder="Buscar nº da tratativa, pedido ou motivo" aria-label="Buscar" value="${esc(filtros.busca)}" data-f="busca">
        <select data-f="status" aria-label="Situação">
          ${[['abertas', 'Em andamento'], ['atrasadas', 'Atrasadas'], ['todas', 'Todas'], ...Object.entries(STATUS)].map(([v, n]) => `<option value="${v}"${filtros.status === v ? ' selected' : ''}>${n}</option>`).join('')}
        </select>
        <select data-f="tipo" aria-label="Tipo">
          <option value="">Todos os tipos</option>
          ${Object.entries(TIPOS).map(([v, n]) => `<option value="${v}"${filtros.tipo === v ? ' selected' : ''}>${n}</option>`).join('')}
        </select>
        ${pessoas.length > 1 ? `<select data-f="pessoa" aria-label="Pessoa" style="grid-column:1/-1">
          <option value="">Todas as pessoas</option>
          ${pessoas.map((p) => `<option${filtros.pessoa === p ? ' selected' : ''}>${esc(p)}</option>`).join('')}
        </select>` : ''}
      </div>
      ${vis.length ? vis.map((t) => {
        const pz = prazo(t);
        return `<button type="button" class="tr-card" data-tr-abrir="${t.id}" style="border-left-color:${pz.cor}">
          <div class="tr-topo">
            <div><p class="tr-num">Tratativa #${t.numero}${t.pedido_id ? ' · Pedido ' + numPedido(t.pedido_id) : ''}</p>
              <p class="tr-tipo">${esc(t.tipo_nome)}</p></div>
            <span class="tr-prazo" style="color:${pz.cor}">${pz.texto}</span>
          </div>
          <p class="tr-linha">${esc(t.motivo)}</p>
          <p class="tr-linha">Aberta por ${esc(t.aberta_por_nome)}${t.responsavel_nome ? ' · com ' + esc(t.responsavel_nome) : ''}</p>
          <span class="tr-st">${STATUS[t.status] || esc(t.status)}</span>
        </button>`;
      }).join('') : '<p class="eq-vazio">Nenhuma tratativa aqui.</p>'}`;
  }

  // A área é a mesma das outras abas: tira os ouvintes de uma montagem anterior
  if (raiz._trLimpar) raiz._trLimpar();
  const aoDigitar = (e) => {
    const f = e.target.closest('[data-f]');
    if (!f || !raiz.querySelector('.tr-ind')) return;
    filtros[f.dataset.f] = f.value;
    if (f.dataset.f === 'busca') {
      const pos = f.selectionStart;
      desenharLista();
      const novo = raiz.querySelector('[data-f="busca"]');
      novo.focus(); novo.setSelectionRange(pos, pos);
    } else desenharLista();
  };
  const aoTocar = (e) => {
    if (e.target.closest('[data-tr="nova"]')) { nova(null); return; }
    const c = e.target.closest('[data-tr-abrir]');
    if (c) detalhe(c.dataset.trAbrir);
  };
  raiz.addEventListener('input', aoDigitar);
  raiz.addEventListener('click', aoTocar);
  raiz._trLimpar = () => {
    raiz.removeEventListener('input', aoDigitar);
    raiz.removeEventListener('click', aoTocar);
    raiz._trLimpar = null;
  };

  // ── Fotos: reduz e envia para a pasta privada da pessoa ──
  async function enviarFotos(arquivos) {
    const { data: { session } } = await supabase.auth.getSession();
    const caminhos = [];
    for (const f of [...arquivos].slice(0, 5)) {
      const blob = await reduzirFoto(f);
      const nome = `${session.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await supabase.storage.from('tratativas').upload(nome, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      caminhos.push(nome);
    }
    return caminhos;
  }
  async function fotosHTML(caminhos) {
    if (!caminhos || !caminhos.length) return '';
    const urls = await Promise.all(caminhos.map(async (c) => (await supabase.storage.from('tratativas').createSignedUrl(c, 3600)).data?.signedUrl));
    return `<div class="tr-fotos" style="margin-top:6px">${urls.filter(Boolean).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Foto anexada"></a>`).join('')}</div>`;
  }

  // ── Nova tratativa ──
  function nova(pedido) {
    raiz.innerHTML = `<button type="button" class="tr-voltar" data-tr="voltar">← Voltar</button>
      <h2 style="font-size:18px;margin:6px 0 12px">Nova tratativa</h2>
      <form class="tr-form" id="tr-nova">
        <label for="tr-pedido">Pedido</label>
        <select id="tr-pedido">
          <option value="">Sem pedido (problema geral)</option>
          ${pedidos.map((p) => `<option value="${p.id}"${p.id === pedido ? ' selected' : ''}>${numPedido(p.id)} · ${esc(p.cliente_nome || 'Cliente')}</option>`).join('')}
          ${pedido && !pedidos.some((p) => p.id === pedido) ? `<option value="${esc(pedido)}" selected>${numPedido(pedido)}</option>` : ''}
        </select>
        <label for="tr-tipo">O que aconteceu</label>
        <select id="tr-tipo" required>${Object.entries(TIPOS).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>
        <label for="tr-motivo">Motivo (curto)</label>
        <input id="tr-motivo" maxlength="120" required placeholder="Ex.: ninguém atendeu no endereço">
        <label for="tr-obs">Observação (opcional)</label>
        <textarea id="tr-obs" maxlength="1000" placeholder="Conte os detalhes"></textarea>
        <label for="tr-fotos-in">Fotos (até 5)</label>
        <input id="tr-fotos-in" type="file" accept="image/*" multiple>
        <div class="tr-fotos" id="tr-prev"></div>
        <button type="submit" class="btn btn-primary">Abrir tratativa</button>
      </form>`;
    const entrada = raiz.querySelector('#tr-fotos-in');
    entrada.addEventListener('change', () => {
      if (entrada.files.length > 5) aviso('No máximo 5 fotos. Vamos usar as 5 primeiras.');
      raiz.querySelector('#tr-prev').innerHTML = [...entrada.files].slice(0, 5).map((f) => `<img src="${URL.createObjectURL(f)}" alt="Foto escolhida">`).join('');
    });
    raiz.querySelector('#tr-nova').addEventListener('submit', async (e) => {
      e.preventDefault();
      const botao = e.target.querySelector('button[type=submit]');
      botao.disabled = true; botao.textContent = 'Enviando...';
      try {
        const fotos = entrada.files.length ? await enviarFotos(entrada.files) : [];
        const { data, error } = await supabase.rpc('tratativa_abrir', {
          p_pedido: raiz.querySelector('#tr-pedido').value || null, p_tipo: raiz.querySelector('#tr-tipo').value,
          p_motivo: raiz.querySelector('#tr-motivo').value, p_observacao: raiz.querySelector('#tr-obs').value, p_fotos: fotos
        });
        if (error) throw error;
        aviso('Tratativa aberta. A equipe foi avisada.', 'success');
        detalhe(data);
      } catch (err) {
        aviso(erroTexto(err));
        botao.disabled = false; botao.textContent = 'Abrir tratativa';
      }
    });
    raiz.querySelector('[data-tr="voltar"]').addEventListener('click', lista);
  }

  // ── Detalhe com histórico completo ──
  async function detalhe(id) {
    raiz.innerHTML = '<p class="eq-vazio">Carregando...</p>';
    const [{ data: d, error }, { data: pessoas }] = await Promise.all([
      supabase.rpc('tratativa_detalhe', { p_tratativa: id }),
      podeAndamento ? supabase.rpc('tratativa_pessoas') : Promise.resolve({ data: [] })
    ]);
    if (error) { raiz.innerHTML = `<button type="button" class="tr-voltar" data-tr="voltar">← Voltar</button><p class="eq-vazio">${esc(erroTexto(error))}</p>`;
      raiz.querySelector('[data-tr="voltar"]').addEventListener('click', lista); return; }
    const t = d.tratativa;
    const pz = prazo(t);
    const fechada = t.status === 'encerrada';
    const eventos = await Promise.all((d.eventos || []).map(async (ev) => {
      const o = ev.acao === 'abriu' ? 'abriu a tratativa'
        : ev.acao === 'status' ? `mudou para <strong>${STATUS[ev.para] || esc(ev.para)}</strong>`
        : ev.acao === 'encaminhou' ? `passou para <strong>${esc(ev.para_nome || '')}</strong>` : 'comentou';
      return `<div class="tr-ev"><p class="tr-ev-quem">${esc(ev.autor || 'Equipe')} ${o} · ${dataHora(ev.em)}</p>
        ${ev.texto ? `<p style="white-space:pre-wrap">${esc(ev.texto)}</p>` : ''}${await fotosHTML(ev.fotos)}</div>`;
    }));

    const b = (status, texto, estilo = 'btn-outline') => `<button type="button" class="btn ${estilo} btn-sm" data-st="${status}">${texto}</button>`;
    let botoes = '';
    if (podeAndamento && !fechada) {
      botoes += t.status !== 'em_analise' ? b('em_analise', 'Em análise') : '';
      botoes += b('aguardando_informacoes', 'Pedir informações');
      if (papel === 'separador') botoes += b('aguardando_admin', 'Mandar para o administrador', 'btn-primary');
      botoes += !FECHADAS.includes(t.status) ? b('resolvida', 'Resolvida') : '';
      if (papel === 'admin') botoes += b('aprovada', 'Aprovar', 'btn-primary') + b('reprovada', 'Reprovar') + b('encerrada', 'Encerrar');
    }

    raiz.innerHTML = `<button type="button" class="tr-voltar" data-tr="voltar">← Voltar</button>
      <div class="eq-card">
        <p class="tr-num">Tratativa #${t.numero} · aberta em ${dataHora(t.criado_em)} por ${esc(d.aberta_por_nome)}</p>
        <p class="tr-tipo" style="font-size:18px">${esc(d.tipo_nome)}</p>
        <p class="tr-linha"><strong style="color:var(--text)">${esc(t.motivo)}</strong></p>
        <p class="tr-prazo" style="color:${pz.cor};margin:6px 0">${pz.texto} · prazo ${dataHora(t.prazo_em)}</p>
        <span class="tr-st">${STATUS[t.status] || esc(t.status)}</span>
        ${d.responsavel_nome ? `<p class="tr-linha" style="margin-top:6px">Responsável: <strong style="color:var(--text)">${esc(d.responsavel_nome)}</strong></p>` : ''}
        ${d.pedido ? `<p class="tr-linha" style="margin-top:6px">Pedido ${numPedido(d.pedido.id)} · ${esc(d.pedido.cliente || 'Cliente')}${d.pedido.bairro ? ' · ' + esc(d.pedido.bairro) : ''} · ${brl(d.pedido.total)} · ${esc(d.pedido.status)}</p>` : ''}
        ${t.tipo === 'entrega_sem_codigo' && papel === 'admin' && !FECHADAS.includes(t.status) ? '<p class="tr-linha" style="color:#facc15">Ao aprovar, o pedido fica como entregue (registrado no histórico).</p>' : ''}
      </div>
      ${botoes ? `<div class="tr-acoes">${botoes}</div>` : ''}
      ${podeAndamento && !fechada && (pessoas || []).length ? `<div class="tr-form" style="margin-bottom:10px">
        <label for="tr-para">Passar para</label>
        <div style="display:flex;gap:8px"><select id="tr-para">${pessoas.map((p) => `<option value="${p.id}"${p.id === t.responsavel_id ? ' selected' : ''}>${esc(p.nome)} (${p.papel === 'admin' ? 'administrador' : p.papel})</option>`).join('')}</select>
        <button type="button" class="btn btn-outline btn-sm" data-tr="passar">Passar</button></div></div>` : ''}
      <h3 style="font-size:15px;margin:14px 0 0">Histórico</h3>
      <div class="tr-eventos">${eventos.join('')}</div>
      ${!fechada ? `<form class="tr-form" id="tr-com">
        <label for="tr-com-txt">Escrever na tratativa</label>
        <textarea id="tr-com-txt" maxlength="1000" placeholder="Informação nova, resposta ou observação"></textarea>
        <input id="tr-com-fotos" type="file" accept="image/*" multiple aria-label="Anexar fotos">
        <button type="submit" class="btn btn-primary">Enviar</button>
      </form>` : '<p class="eq-vazio">Tratativa encerrada. O histórico fica guardado.</p>'}`;

    raiz.querySelector('[data-tr="voltar"]').addEventListener('click', lista);
    raiz.querySelectorAll('[data-st]').forEach((bt) => bt.addEventListener('click', async () => {
      const st = bt.dataset.st;
      let texto = null;
      if (['aguardando_informacoes', 'reprovada'].includes(st)) {
        texto = prompt(st === 'reprovada' ? 'Motivo da reprovação:' : 'Que informação falta?');
        if (!texto) return;
      } else if (['aprovada', 'encerrada', 'resolvida'].includes(st)) {
        if (!confirm(`Confirmar: ${STATUS[st]}?`)) return;
        texto = prompt('Observação (opcional):') || null;
      }
      bt.disabled = true;
      const { error: er } = await supabase.rpc('tratativa_mudar_status', { p_tratativa: id, p_status: st, p_texto: texto });
      if (er) { aviso(erroTexto(er)); bt.disabled = false; return; }
      aviso('Atualizado.', 'success');
      detalhe(id);
    }));
    raiz.querySelector('[data-tr="passar"]')?.addEventListener('click', async () => {
      const para = raiz.querySelector('#tr-para').value;
      const { error: er } = await supabase.rpc('tratativa_encaminhar', { p_tratativa: id, p_usuario: para, p_texto: prompt('Recado (opcional):') || null });
      if (er) { aviso(erroTexto(er)); return; }
      aviso('Tratativa passada. O prazo continua o mesmo.', 'success');
      detalhe(id);
    });
    raiz.querySelector('#tr-com')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const botao = e.target.querySelector('button[type=submit]');
      botao.disabled = true;
      try {
        const arq = raiz.querySelector('#tr-com-fotos').files;
        const fotos = arq.length ? await enviarFotos(arq) : [];
        const { error: er } = await supabase.rpc('tratativa_comentar', { p_tratativa: id, p_texto: raiz.querySelector('#tr-com-txt').value, p_fotos: fotos });
        if (er) throw er;
        detalhe(id);
      } catch (err) { aviso(erroTexto(err)); botao.disabled = false; }
    });
  }

  if (abrirId) detalhe(abrirId);
  else if (pedidoId) nova(pedidoId);
  else lista();
}
