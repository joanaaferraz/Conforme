// Interface da app Conforme. Toda a lógica está em js/core (sem interface), para poder ser reaproveitada numa app nativa.
import { VERSAO_APP, PLUGIN_DADOS, SO_NO_LXI, LXI_URL, REMOTO, AVISOS } from './config.js';
import { lerProjeto, medicao, fmtNum, FormatoInvalido } from './core/formato.js';
import * as armazem from './core/armazem.js';
import { carregar, aplicavel, requisitos, agrupar, USOS, INTERVENCOES } from './core/legislacao.js';
import { procurarMorada, consultarPonto, elementosDoLote } from './core/lisboa.js';
import { plantaLote, legendaZonas } from './core/planta.js';
import { agruparVerificacoes, resumo, separarNota } from './core/verificacoes.js';
import { analisarLote, mediaFrente } from './core/lote.js';
import { TEMAS, alcance, impactoNaImplantacao } from './core/impacto.js';
import * as remoto from './core/remoto.js';
import * as avisos from './core/avisos.js';
import * as anexos from './core/anexos.js';

const S = { tab: 'projetos', projetos: [], proj: null, seg: 'resumo', filtro: 'todas', abertos: {}, legAbertos: {}, camada: null, temaLote: 'tudo', legQ: '',
  ligar: null, reportar: null, avFiltro: 'abertas', avAbertos: {}, q: '', procura: null, morada: null, consulta: null, uso: 'Habitação', interv: 'Alteração', dados: null };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const urlSegura = u => (/^https:\/\//.test(u || '') ? u : '#');
const pill = (k, t) => `<span class="pill p-${k}">${esc(t)}</span>`;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const quando = iso => { if (!iso) return '—'; const d = new Date(iso); if (isNaN(d)) return iso; const h = new Date(); const dia = d.toDateString() === h.toDateString() ? 'hoje' : d.toLocaleDateString('pt-PT'); return `${dia}, ${d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`; };
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2800); }

const ICON = {
  projetos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  morada: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  leg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 5v15M5 8h14M7 8l-3 6h6zM17 8l-3 6h6z"/><path d="M8 20h8"/></svg>',
  avisos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  ficheiros: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M7 17.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9a4.25 4.25 0 0 0 0 8.5z"/></svg>',
};
// logótipo do Conforme (caixa em perspectiva, como no plugin 0.7.26); a 16 px ou menos usa-se o quadrado
const LOGO = '<svg class="cf-logo" viewBox="250 172 682 804" fill="none" stroke="currentColor" stroke-width="44" stroke-linejoin="miter" aria-hidden="true"><path d="M665 205 L900 325 L900 705 L487 943 L281 823 L281 443 Z M281 443 L487 562 L900 325"/></svg>';
const ICON_FOTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5.5-5 4 3.5L17 13l3 3"/></svg>';
const ICON_PDF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 16.5h6"/></svg>';
const ICON_CLIPE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/></svg>';
const LUPA = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l3.5 3.5"/></svg>';

function bar(titulo, eyebrow, voltar, direita = '') {
  const marca = eyebrow === 'CONFORME' ? `<span class="brand">${LOGO}Conforme</span>` : `<span class="eyebrow"><span class="cf-sq"></span>${esc(eyebrow || '')}</span>`;
  $('#appbar').innerHTML = `<div class="appbar-row">${voltar ? `<button class="back" data-voltar="1">‹ ${esc(voltar)}</button>` : marca}${direita}</div><h2>${esc(titulo)}</h2>`;
}
function tabs() {
  const t = [['projetos', 'Projetos'], ['avisos', 'Avisos'], ['morada', 'Morada'], ['leg', 'Legislação'], ['ficheiros', 'Ficheiros']];
  const n = totalNovos();
  $('#tabbar').innerHTML = t.map(([k, l]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}><span class="tab-ic">${ICON[k]}${k === 'avisos' && n ? `<span class="badge" aria-label="${n} novas">${n > 99 ? '99+' : n}</span>` : ''}</span><span>${l}</span></button>`).join('');
  try { if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch { }
}
const botaoAbrir = (texto = 'Abrir ficheiro .conforme.json', ghost = false) =>
  `<label class="file-in"><input type="file" data-abrir="1" accept=".json,application/json" multiple><span class="btn ${ghost ? 'ghost' : ''}" role="button" tabindex="0" style="display:block;text-align:center">${esc(texto)}</span></label>`;

/* ---------- Projetos ---------- */
function contagem(p) { const c = k => p.verificacoes.filter(v => v.estado === k).length; return { fail: c('fail'), warn: c('warn'), ok: c('ok') }; }
function vProjetos() {
  bar('Projetos', 'CONFORME');
  if (!S.projetos.length) return `<div class="empty"><h3>Ainda não há projetos no telemóvel</h3>
    <p>No Revit, carrega em <b>Telemóvel</b>, no separador <b>CONFORME</b>. O plugin grava o projeto na pasta <b>OneDrive › Conforme › Telemóvel</b>. Depois abre-o aqui.</p>
    <button class="btn" data-ligar="1">Ler QR Code do projeto</button><div style="height:8px"></div>${botaoAbrir('Abrir ficheiro .conforme.json', true)}<div style="height:8px"></div><button class="btn ghost" data-exemplo="1">Ver um projeto de exemplo</button></div>`;
  const novos = S.projetos.map(p => [p, resumoAvisos(p)]).filter(([, r]) => r.novos);
  const faixa = novos.length ? `<button class="alert-strip ${novos.some(([, r]) => r.urgentes) ? 'urg' : ''}" data-tab="avisos"><span class="alert-ic">${ICON.avisos}</span><span><b>${novos.reduce((t, [, r]) => t + r.novos, 0)} notificações novas</b><br>${esc(novos.slice(0, 3).map(([p]) => p.nome).join(' · '))}${novos.length > 3 ? ` e mais ${novos.length - 3}` : ''}</span><span class="ext">›</span></button>` : '';
  return faixa + S.projetos.map(p => { const c = contagem(p), ra = resumoAvisos(p);
    return `<button class="proj ${ra.urgAbertos ? 'proj-urg' : ''}" data-proj="${esc(p.id)}"><div class="proj-top"><div class="proj-name">${esc(p.nome)}</div>${ra.novos ? `<span class="pill ${ra.urgentes ? 'p-fail' : 'p-warn'}">${ICON_SINO}${ra.novos}</span>` : '<span class="ext">›</span>'}</div>
      <div class="proj-meta">${esc([p.enquadramento.intervencao || p.enquadramento.natureza, p.enquadramento.procedimento].filter(Boolean).join(' · ') || p.modelo)}<br>exportado ${esc(quando(p.exportado))}${p.exemplo ? ' · exemplo' : ''}${p.remoto ? `<br><span class="sync">● ligado ao Revit${p.remoto.erro ? ' · ' + esc(p.remoto.erro) : ''}</span>` : ''}</div>
      <div class="proj-stats">${p.verificacoes.length ? `${c.fail ? pill('fail', c.fail + ' não cumpre') : ''}${c.warn ? pill('warn', c.warn + ' inconclusiva' + (c.warn === 1 ? '' : 's')) : ''}${pill('ok', c.ok + ' cumpre')}` : pill('mute', 'sem verificação')}${p.lote ? pill('info', 'lote lido no LXi') : ''}</div></button>`; }).join('')
    + `<div style="margin-top:14px;display:grid;gap:8px"><button class="btn" data-ligar="1">Ler QR Code de outro projeto</button>${botaoAbrir('Abrir ficheiro .conforme.json', true)}</div>`;
}
function kpi(p, conceito, rotulo) { const r = medicao(p, conceito); return `<div class="kpi"><div class="l">${esc(rotulo)}</div><div class="n ${r && r.provisorio ? 'prov' : ''}">${r ? fmtNum(r.valor, r.casas) : '—'} <small>${esc(r ? r.unidade : '')}</small></div></div>`; }
/** A versão do plugin que enviou o projeto é posterior à que a app acompanha? */
function maisRecente(v) {
  const a = (String(v || '').match(/\d+/g) || []).slice(0, 3).map(Number), b = PLUGIN_DADOS.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i];
  return false;
}
function vProjeto() {
  const p = S.projetos.find(x => x.id === S.proj); if (!p) { S.proj = null; return vProjetos(); }
  bar(p.nome, '', 'Projetos');
  const ra = resumoAvisos(p);
  const segs = [['resumo', 'Resumo'], ['avisos', `Avisos${ra.novos ? ' · ' + ra.novos : ''}`], ['lote', 'Lote'], ['verif', 'Verificação'], ['med', 'Medições'], ...(p.documentos.length ? [['docs', 'Documentos']] : [])];
  let h = `<div class="seg" role="tablist">${segs.map(([k, l]) => `<button role="tab" aria-selected="${S.seg === k}" class="${S.seg === k ? 'on' : ''} ${k === 'avisos' && ra.novos ? 'has-new' : ''}" data-seg="${k}">${l}</button>`).join('')}</div>`;
  if (S.seg === 'avisos') {
    const lista = ra.lista;
    h += p.remoto ? `<button class="btn" data-reportar="${esc(p.id)}">Reportar uma situação</button>` : `<p class="note" style="margin-top:0">Este projeto foi aberto a partir de um ficheiro. Para receber e enviar notificações, liga-o pelo QR Code do Revit.</p>`;
    h += `<div class="sec-title"><span>Notificações</span><span>${ra.abertos} por resolver · ${lista.length} no total</span></div>`;
    h += lista.length ? `<div class="card">${lista.map(a => itemAviso(a, p)).join('')}</div>` : `<p class="note">Ainda não há notificações neste projeto. Quem tiver o QR Code e a senha recebe aqui tudo o que for reportado, no iPhone ou no Revit.</p>`;
    if (p.remoto) h += blocoTelemovel([p]);
    return h;
  }
  if (S.seg === 'resumo' && ra.abertos) h += `<button class="alert-strip ${ra.urgAbertos ? 'urg' : ''}" data-seg="avisos"><span class="alert-ic">${ICON.avisos}</span><span><b>${ra.abertos} ${ra.abertos === 1 ? 'notificação por resolver' : 'notificações por resolver'}</b>${ra.novos ? ` · ${ra.novos} ${ra.novos === 1 ? 'nova' : 'novas'}` : ''}<br>${esc(ra.ultima ? ra.ultima.titulo : '')}</span><span class="ext">›</span></button>`;
  const e = p.enquadramento, c = contagem(p);
  if (S.seg === 'resumo') {
    const linhas = [['Morada', [e.morada, e.cp, e.localidade].filter(Boolean).join(', ')], ['Freguesia', e.freguesia], ['Uso', e.uso], ['Intervenção', [e.intervencao, e.natureza].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')], ['Procedimento', e.procedimento], ['Pedido', e.pedido]].filter(x => x[1]);
    h += `<div class="card">${linhas.map(([k, v]) => `<div class="row"><span class="k kf">${k}</span><span class="v">${esc(v)}</span></div>`).join('') || '<div class="row"><span class="k">Enquadramento por preencher no plugin</span></div>'}</div>`;
    if ((e.porIndicar || []).length) h += `<p class="note">Por indicar no 01 Enquadramento: ${esc(e.porIndicar.join(', '))}. O que depende destes campos fica a confirmar.</p>`;
    if (p.medicoes) h += `<div class="sec-title"><span>Modelo medido</span><span>${esc(p.modelo)}</span></div><div class="kpis">${kpi(p, 'Área de implantação', 'ÁREA DE IMPLANTAÇÃO')}${kpi(p, 'Área de construção', 'ÁREA DE CONSTRUÇÃO')}${kpi(p, 'Área útil', 'ÁREA ÚTIL')}${kpi(p, 'Altura da fachada', 'ALTURA DA FACHADA')}</div>`;
    h += `<div class="sec-title"><span>Verificação de normas</span></div>` + (p.verificacoes.length
      ? `<div class="card"><button class="row" style="width:100%;background:none;border:none;cursor:pointer;color:var(--ink);font-family:var(--font-sans)" data-seg="verif"><span class="k">${c.fail} não cumpre · ${c.warn} inconclusiva${c.warn === 1 ? '' : 's'} · ${c.ok} cumpre</span><span class="ext">ver ›</span></button></div>`
      : `<p class="note">O ficheiro não traz verificações. Corre «Verificar normas» no Revit e envia de novo.</p>`);
    if (p.lote) h += `<div class="sec-title"><span>Lote</span><span>${elementosDoLote(p.lote).length} elementos LXi</span></div><div class="plan">${plantaLote(p.lote)}</div>${resumoLote(p.lote)}`;
    if (maisRecente(p.plugin)) h += `<div class="err">Este projeto foi enviado pelo plugin ${esc(p.plugin)}, mais recente do que a versão que esta app acompanha (${PLUGIN_DADOS}). Os resultados são os do Revit, mas a legislação e as regras da app podem estar desatualizadas.</div>`;
    h += `<p class="note">Exportado ${esc(quando(p.exportado))} pelo Conforme ${esc(p.plugin)}${p.remoto ? ` · ligado ao Revit (GitHub ${esc((p.remoto.local || {}).repo || '')}${(p.remoto.local || {}).ramo ? ' · ' + esc(p.remoto.local.ramo) : ''}), verificado ${esc(quando(p.remoto.verificado))}${p.remoto.erro ? ' · ' + esc(p.remoto.erro) : ''}` : ' · ' + esc(p.ficheiro)}</p>
      <div style="margin-top:16px"><button class="btn ghost" data-apagar="${esc(p.id)}">Retirar este projeto do telemóvel</button></div>`;
  }
  if (S.seg === 'lote') {
    if (!p.lote) return h + `<p class="note">O plugin ainda não leu o lote no LXi. No Revit: separador CONFORME › «Dados do lote (LXi)», e depois envia de novo para o telemóvel.</p>`;
    h += camadasLote(p) + analiseLote(p.lote);
  }
  if (S.seg === 'verif') {
    if (!p.verificacoes.length) return h + `<p class="note">Sem verificações neste ficheiro.</p>`;
    const grupos = agruparVerificacoes(p.verificacoes, S.dados.regras);
    h += `<div class="filter">${[['todas', 'Todas', p.verificacoes.length], ...grupos.map(g => [g.estado, g.nome, g.total])].map(([k, l, n]) => `<button class="chipb ${S.filtro === k ? 'on' : ''}" data-filtro="${k}">${l} · ${n}</button>`).join('')}</div>`;
    const item = ([v, i]) => { const op = S.abertos['v' + i], alerta = v.estado === 'fail' || v.estado === 'warn', r = alerta ? resumo(v) : '', { texto, nota } = separarNota(v.detalhe || v.meta);
      return `<div class="check" data-abre="v${i}" role="button" tabindex="0" aria-expanded="${!!op}"><span class="dot d-${v.estado === 'skip' ? 'mute' : v.estado}"></span><div>
        <div class="check-t">${esc(v.titulo)}</div>${r && !op ? `<div class="check-r">${esc(r)}</div>` : ''}<div class="check-m">${esc(v.artigo || v.meta)}</div>
        ${op ? `<div class="check-x ${v.estado === 'warn' ? 'w' : v.estado === 'ok' ? 'o' : v.estado === 'skip' ? 'n' : ''}">${esc(texto)}${v.falhas.length ? `<ul>${v.falhas.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</div>${nota ? `<div class="check-n"><b>Nota.</b> ${esc(nota)}</div>` : ''}` : ''}</div></div>`; };
    // como no 07 Modelo do Revit: o que falha e o que é inconclusivo abertos, o resto fechado
    h += grupos.filter(g => S.filtro === 'todas' || g.estado === S.filtro).map(g => { const k = 'g-' + g.estado, op = S.filtro !== 'todas' || (S.abertos[k] ?? (g.estado === 'fail' || g.estado === 'warn'));
      return `<div class="vg"><button class="vg-h" data-grupo="${k}" data-aberto="${op ? 1 : ''}" aria-expanded="${op}"><span class="chev ${op ? 'on' : ''}">›</span><span class="dot d-${g.estado === 'skip' ? 'mute' : g.estado}"></span><b>${g.nome}</b><span class="lg-n">${g.total}</span></button>
        ${op ? g.temas.map(x => `${g.temas.length > 1 ? `<div class="vg-t"><span>${esc(x.tema)}</span><span>${x.itens.length}</span></div>` : ''}${x.itens.map(item).join('')}`).join('') : ''}</div>`; }).join('') || '<div class="card"><div class="row"><span class="k">Nenhuma neste filtro</span></div></div>';
    h += `
      <p class="note">As marcas a vermelho no modelo ficam no Revit; aqui vês o resultado e o artigo.</p>`;
  }
  if (S.seg === 'med') {
    if (!p.medicoes) return h + `<p class="note">Sem medições neste ficheiro.</p>`;
    const m = p.medicoes;
    h += `${m.erros.map(x => `<div class="err">${esc(x)}</div>`).join('')}
      <div class="sec-title" style="margin-top:2px"><span>Medições · DR 5/2019</span><span>${esc(m.fase)}</span></div>
      <div class="card">${m.resultados.map(r => `<div class="row"><span class="k">${esc(r.conceito)}${r.provisorio ? '<small class="prov">provisório</small>' : ''}</span><span class="v">${fmtNum(r.valor, r.casas)} ${esc(r.unidade)}</span></div>`).join('')}</div>`;
    const pisos = m.niveis.filter(n => n.conta);
    if (pisos.length) h += `<div class="sec-title"><span>Por piso</span></div><div class="card">${pisos.map(n => `<div class="row"><span class="k">${esc(n.nome)}<small>${n.compartimentos} compartimentos · ${n.acima ? 'acima' : 'abaixo'} da soleira</small></span><span class="v">${fmtNum(n.area, 1)} m²</span></div>`).join('')}</div>`;
    if (m.fogos.length) h += `<div class="sec-title"><span>Fogos</span></div><div class="card">${m.fogos.map(f => `<div class="row"><span class="k">${esc(f.fogo)} ${esc(f.tipologia)}<small>área útil ${fmtNum(f.util, 1)} m²</small></span><span class="v">${fmtNum(f.bruta, 1)} m²</span></div>`).join('')}</div>`;
    if (m.avisos.length) h += `<div class="sec-title"><span>Avisos da medição</span></div><div class="card">${m.avisos.map(a => `<div class="row"><span class="k">${esc(a)}</span></div>`).join('')}</div>`;
  }
  if (S.seg === 'docs') {
    const est = d => /entreg|pronto|gerad|feito/i.test(d.estado) ? 'ok' : /falta|carregar/i.test(d.estado) ? 'fail' : 'info';
    h += `<div class="card">${p.documentos.map(d => `<div class="doc"><div><div class="doc-n">${esc(d.nome)}</div><div class="doc-m">${esc(d.nota)}</div></div>${pill(est(d), d.estado || '—')}</div>`).join('')}</div>`;
  }
  return h;
}
/* ---------- Análise do lote (plugin 0.7.26 e seguintes) ---------- */
const fmtLido = L => (L && L.lido ? new Date(L.lido).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' }) : '');
const nPisos = n => (n == null ? '—' : `${n}\u00a0${n === 1 ? 'piso' : 'pisos'}`);
const tracadoTxt = a => (a.tracado ? `Traçado urbano ${a.tracado}` : '') + (a.consolidado === true ? ' · consolidado' : a.consolidado === false ? ' · a consolidar' : '');
function resumoLote(L) {
  const a = analisarLote(L); if (!a) return '';
  const linhas = [['Traçado', tracadoTxt(a)], ['Zona acústica', a.zonaAcustica], ['Estacionamento (PDM)', a.estZona ? `Zona ${a.estZona}` : '']].filter(x => x[1]);
  return (linhas.length ? `<div class="card" style="margin-top:8px">${linhas.map(([k, v]) => `<div class="row"><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('')}</div>` : '')
    + `<p class="note">Leitura do LXi: ${esc(fmtLido(L) || 'data desconhecida')}</p>`;
}
function analiseLote(L) {
  const a = analisarLote(L); if (!a) return '';
  const row = (k, v, sub = '') => `<div class="row"><span class="k">${k}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="v">${v}</span></div>`;
  const faltam = [!a.lerFrente && 'frente edificada', !a.lerRuido && 'ruído', !a.lerEstac && 'zona de estacionamento'].filter(Boolean);
  let h = `<p class="note" style="margin-top:8px">Leitura do LXi guardada no PC para esta morada: <b>${esc(fmtLido(L) || 'data desconhecida')}</b>${L.lido ? '' : ' (leitura anterior à 0.7.27)'}.${faltam.length ? ` Esta leitura não traz ${faltam.join(', ')}: no Revit, separador CONFORME › «Dados do lote (LXi)», e envia para o telemóvel.` : ''}</p>`;

  // PDM
  h += `<div class="sec-title"><span>PDM no lote</span><span>RPDM</span></div><div class="card">`
    + row('Qualificação do espaço', esc(tracadoTxt(a) || '—'), a.qualificacao)
    + row('Área do lote', a.areaLote ? `${fmtNum(a.areaLote, 1)} m²` : '—', a.codigo ? 'edifício COD_SIG ' + a.codigo : '')
    + (a.lerEstac ? row('Zona de estacionamento', a.estZona ? `<b>Zona&nbsp;${esc(a.estZona)}</b>` : '—',
      a.estZona ? (a.estZonas.length > 1 ? `várias zonas: ${a.estZonas.join(', ')} · conta a da maior parte (art. 74.º, n.º 3)` : a.estZona === 'D' ? 'resto do município (art. 74.º, n.º 1, al. d))' : 'art. 74.º') : 'zona não concluída: a camada do PDM não respondeu por completo') : '')
    + `</div>`;

  // Ruído
  if (a.lerRuido || a.zonaAcustica || a.lnEdificio) {
    const cl = k => (k ? `${esc(k.txt)} dB(A)` : '—');
    h += `<div class="sec-title"><span>Ruído</span><span>RGR · RRAE</span></div><div class="card">`
      + row('Zona acústica', esc(a.zonaAcustica || 'sem classificação'), a.zonaAcustica === 'mista' ? 'limites Lden 65 · Ln 55' : a.zonaAcustica === 'sensível' ? 'limites Lden 55 · Ln 45' : 'limites Lden 63 · Ln 53')
      + row('Lden no lote', cl(a.lden), a.lden && a.lden.camada || '')
      + row('Ln no lote', cl(a.ln), a.ln && a.ln.camada || '')
      + (a.lnEdificio ? row('Ln na fachada do edifício', esc(a.lnEdificio), 'Edifícios LN') : '')
      + `</div>`;
  }

  // Frente edificada
  if (a.lerFrente) {
    const m = mediaFrente(a.frente);
    h += `<div class="sec-title"><span>Frente edificada</span><span>${a.frente.length} edifícios</span></div><div class="card">`
      + row('Arruamento', esc(a.rua || '—'), a.semEixo ? 'sem eixo da rua no LXi: mesma rua e mesma paridade' : a.troco ? `troço entre transversais · ${a.troco} m` : '')
      + row('Edifício do lote', nPisos(a.pisosLote))
      + row('Confinantes', a.confinantes.length ? a.confinantes.map(nPisos).join(' · ') : '—', 'de um lado e do outro')
      + (m != null ? row('Média da frente', `${fmtNum(m, 1)}&nbsp;pisos`, `≈ ${fmtNum(m * 3, 1)} m a 3,0 m por piso${a.frente.length >= 3 ? ' · sem o mais alto e o mais baixo' : ''}`) : '')
      + `</div>`;
    if (a.frente.length) h += `<details class="card det"><summary class="row"><span class="k">Ver os ${a.frente.length} edifícios da frente</span><span class="ext">›</span></summary>${a.frente.map(f => row(esc(f.morada || '—'), nPisos(f.pisos))).join('')}</details>`;
  }
  return h;
}
/* ---------- Camadas do LXi e impacto na implantação ---------- */
const ESTADO_V = { fail: ['fail', 'não cumpre'], warn: ['warn', 'inconclusiva'], ok: ['ok', 'cumpre'], skip: ['mute', 'não verificada'] };
function camadasLote(p) {
  const L = p.lote, { area, camadas } = impactoNaImplantacao(L, S.dados.regras, p.verificacoes);
  if (!camadas.length) return `<div class="plan">${plantaLote(L)}</div><div class="err">A leitura do lote neste projeto não traz nenhuma camada do LXi. No Revit, separador CONFORME › «Dados do lote (LXi)»: espera que a leitura acabe (pode demorar uns minutos) e carrega em «Telemóvel».</div>`;
  if (!camadas.some(c => c.n === S.camada)) S.camada = null;
  const sel = camadas.find(c => c.n === S.camada), inc = camadas.filter(c => c.incide), fora = camadas.filter(c => !c.incide);
  const temas = TEMAS.filter(([k]) => camadas.some(c => c.tema === k)); if (!temas.some(([k]) => k === S.temaLote)) S.temaLote = 'tudo';
  const passa = c => S.temaLote === 'tudo' || c.tema === S.temaLote;
  const med = medicao(p, 'Área de implantação'), falham = inc.filter(c => c.regras.some(r => r.verificacao && r.verificacao.estado === 'fail')).length, comRegras = inc.filter(c => c.regras.length).length;
  const ocultas = S.temaLote === 'tudo' ? camadas.filter(c => c.cobreTudo && c.tema !== 'ord').length : 0;
  const oficial = camadas.some(c => c.oficial);
  return `<div class="filter">${[['tudo', 'Todas'], ...temas].map(([k, l]) => `<button class="chipb ${S.temaLote === k ? 'on' : ''}" data-temalote="${k}">${l} · ${k === 'tudo' ? camadas.length : camadas.filter(c => c.tema === k).length}</button>`).join('')}</div>
    <div class="plan plan-fixa">${plantaLote(L, { camadas, sel: S.camada, tema: S.temaLote })}<div class="plan-cap">${sel ? `<span><b>${esc(sel.nome)}</b><br>${esc(alcance(sel, area))}</span><button class="chipb" data-camada="${sel.n}">ver todas</button>` : '<span>Vermelho: edifício da morada. Toca numa mancha ou na lista para ver o que faz à implantação.</span>'}</div></div>
    ${ocultas && !sel ? `<p class="note">${ocultas === 1 ? 'Uma camada cobre' : ocultas + ' camadas cobrem'} toda a área da planta e só ${ocultas === 1 ? 'aparece' : 'aparecem'} quando a escolhes.</p>` : ''}
    ${oficial ? '' : '<p class="note">Cores provisórias: esta leitura não traz a legenda oficial do LXi, que o plugin lê desde a 0.7.35. Para a ter, no Revit: «Dados do lote (LXi)» e depois «Telemóvel».</p>'}
    <div class="sec-title"><span>Impacto na implantação</span></div>
    <div class="card"><div class="row"><span class="k">Implantação existente<small>edifício da morada no LXi</small></span><span class="v">${fmtNum(area, 1)} m²</span></div>
      ${med && med.valor != null ? `<div class="row"><span class="k">Implantação no Revit<small>medida no modelo${med.provisorio ? ' · provisória' : ''}</small></span><span class="v">${fmtNum(med.valor, 1)} m²<small>${med.valor >= area ? '+' : '−'}${fmtNum(Math.abs(med.valor - area), 1)} m²</small></span></div>` : ''}
      <div class="row"><span class="k">Camadas que incidem<small>${comRegras} com regras do Conforme${falham ? ` · ${falham} com verificações que não cumprem` : ''}</small></span><span class="v">${inc.length}</span></div></div>
    <p class="note">As percentagens medem-se sobre o edifício existente no LXi. O modelo do Revit não está posicionado neste mapa, por isso uma ampliação pode entrar em zonas que aqui ficam fora.</p>
    ${inc.some(passa) ? `<div class="sec-title"><span>Incidem na implantação</span><span>${inc.filter(passa).length}</span></div><div class="card">${inc.filter(passa).map(c => linhaCamada(c, area)).join('')}</div>` : ''}
    ${fora.some(passa) ? `<div class="sec-title"><span>Na envolvente</span><span>${fora.filter(passa).length}</span></div><div class="card">${fora.filter(passa).map(c => linhaCamada(c, area)).join('')}</div>` : ''}`;
}
function linhaCamada(c, area) {
  const op = S.camada === c.n, pc = c.quota == null ? '' : c.quota >= .995 ? '100 %' : c.quota < .01 ? '< 1 %' : Math.round(c.quota * 100) + ' %';
  const estados = ['fail', 'warn'].filter(e => c.regras.some(r => r.verificacao && r.verificacao.estado === e));
  return `<div class="cam ${op ? 'on' : ''}"><button class="cam-h" data-camada="${c.n}" aria-expanded="${op}">
      ${c.amostra ? `<img class="sw" src="${esc(c.amostra)}" alt="">` : `<span class="sw" style="background:${c.fill || c.stroke}"></span>`}
      <span class="cam-n"><b>${esc(c.nome)}</b>${c.camada !== c.nome ? `<small>${esc(c.camada)}</small>` : ''}${estados.length ? `<span class="cam-e">${estados.map(e => pill(...ESTADO_V[e])).join('')}</span>` : ''}</span>
      <span class="cam-q">${c.incide ? pc || 'incide' : c.dist != null ? (c.dist < 1 ? '< 1 m' : `${Math.round(c.dist)} m`) : 'fora'}</span></button>
    ${c.incide && c.quota != null ? `<div class="cam-b"><span style="width:${Math.max(1, Math.round(c.quota * 100))}%"></span></div>` : ''}
    ${op ? `<div class="cam-x"><p>${esc(alcance(c, area))}</p>${c.info.map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('')}${c.artigos ? `<p><b>Regulamento:</b> ${esc(c.artigos)}</p>` : ''}
      ${c.regras.map(r => { const v = r.verificacao; return `<div class="cam-r"><div class="req-t"><span>${esc(r.titulo)}</span>${v ? pill(...ESTADO_V[v.estado]) : pill('mute', 'sem resultado')}</div>${v && v.detalhe && v.estado !== 'skip' ? `<p>${esc(resumo(v))}</p>` : ''}${textoReq({ texto: r.texto })}<div class="req-s">${esc(r.artigo)}</div>${v ? `<button class="back" data-ververif="${r.indice}">ver a verificação ›</button>` : ''}</div>`; }).join('')}
      ${c.incide && !c.regras.length ? '<p>O Conforme ainda não tem nenhuma regra automática para esta camada: confirma no regulamento o que ela condiciona.</p>' : ''}</div>` : ''}</div>`;
}
function listaElementos(els, cores = new Map()) {
  if (!els.length) return `<p class="note">Nenhuma camada encontrada.</p>`;
  return `<div class="card">${els.map(e => `<div class="layer"><div class="layer-top"><div class="layer-n">${e.amostra ? `<img class="sw" src="${esc(e.amostra)}" alt="">` : `<span class="sw" style="background:${cores.get(e.camada) || 'var(--line-strong)'};opacity:.75"></span>`}<span>${esc(e.nome)}${e.valor && e.valor !== e.nome ? ` · ${esc(e.valor)}` : ''}</span></div>${pill(e.incide ? 'info' : 'mute', e.incide ? 'incide no lote' : 'na envolvente')}</div>
    ${e.artigos ? `<div class="layer-a">${esc(e.artigos)}</div>` : ''}${(e.info || []).map(([k, v]) => `<div class="layer-x"><b>${esc(k)}:</b> ${esc(v)}</div>`).join('')}<div class="src">${esc(e.fonte)}</div></div>`).join('')}</div>`;
}

/* ---------- Morada ---------- */
function projetoDaMorada(m) { const k = norm(m); return S.projetos.find(p => p.lote && norm(p.enquadramento.morada) && (norm(p.enquadramento.morada).includes(k) || k.includes(norm(p.enquadramento.morada)))); }
function vMorada() {
  bar('Consultar morada', 'LISBOA');
  let h = `<form id="fq"><div class="search">${LUPA}<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Rua e número, ex. Rua de São Bento 100" value="${esc(S.q)}" aria-label="Morada em Lisboa"></div><button class="btn" type="submit" style="margin-top:8px">Consultar</button></form>
    <div class="opts"><div><label for="uso">USO</label><select id="uso">${USOS.map(u => `<option ${S.uso === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
    <div><label for="interv">INTERVENÇÃO</label><select id="interv">${INTERVENCOES.map(u => `<option ${S.interv === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div>`;
  const pr = S.procura;
  if (pr && !S.morada) {
    if (pr.estado === 'a procurar') h += `<div class="steps"><div class="step run"><span class="s"><span class="spin"></span></span><span>A procurar a morada…</span></div></div>`;
    else if (pr.erro) h += `<div class="err">Não foi possível procurar a morada (${esc(pr.erro)}). Verifica a ligação à internet e tenta de novo.</div>`;
    else if (!pr.resultados.length) h += `<p class="note">Não encontrei esta morada em Lisboa. Experimenta escrever o nome da rua sem abreviaturas, com o número.</p>`;
    else h += `<div class="sec-title"><span>Escolhe a morada</span></div><div class="sugg" style="border-top:1px solid var(--line-strong)">${pr.resultados.map((r, i) => `<button data-escolhe="${i}">${esc(r.morada)}<small>${esc(r.detalhe)}${r.exacta ? '' : ' · sem número de porta'}</small></button>`).join('')}</div>`;
  }
  if (!pr && !S.morada) {
    const comLote = S.projetos.filter(p => p.lote && p.enquadramento.morada);
    if (comLote.length) h += `<div class="sec-title"><span>Moradas dos teus projetos</span></div><div class="card">${comLote.map(p => `<button class="row rowb" data-pesquisa="${esc(p.enquadramento.morada)}"><span class="k" style="color:var(--ink)">${esc(p.enquadramento.morada)}</span><span class="ext">›</span></button>`).join('')}</div>`;
    h += `<p class="note">A app procura a morada, consulta as camadas públicas da Câmara de Lisboa nesse ponto e cruza o resultado com as regras e a legislação do Conforme. As camadas do PDM que só existem no LXi aparecem como «por confirmar», a não ser que a morada seja de um projeto teu, lido pelo plugin.</p>`;
  }
  if (!S.morada) return h + blocoGeral();
  const m = S.morada, c = S.consulta;
  h += `<div class="sec-title"><span>Resultado</span><button class="back" data-limpar="1" style="font-size:10.5px">nova consulta</button></div>
    <div class="addr-head"><div class="a">${esc(m.morada)}</div><div class="m">${esc(m.detalhe)}<br>${m.lat.toFixed(5)}, ${m.lon.toFixed(5)} · ${esc(S.uso)} · ${esc(S.interv)}</div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px"><a class="ln" href="https://www.openstreetmap.org/?mlat=${m.lat}&mlon=${m.lon}#map=19/${m.lat}/${m.lon}" target="_blank" rel="noopener">ver no mapa ↗</a><a class="ln" href="${LXI_URL}" target="_blank" rel="noopener">abrir o LXi ↗</a></div></div>`;
  if (!c || c.estado === 'a consultar') return h + `<div class="steps"><div class="step done"><span class="s">✓</span><span>Morada → coordenadas</span></div><div class="step run"><span class="s"><span class="spin"></span></span><span>Camadas da CML · ${c ? c.feitos : 0} de ${c ? c.total : '…'}</span></div><div class="step"><span class="s">·</span><span>Regras e legislação aplicável</span></div></div>`;
  const proj = projetoDaMorada(m.morada);
  const doLxi = proj ? elementosDoLote(proj.lote) : [];
  const els = [...doLxi, ...c.elementos];
  if (proj) h += `<div class="sec-title"><span>Lote lido no LXi pelo plugin</span><button class="back" data-proj="${esc(proj.id)}" style="font-size:10.5px">abrir projeto ›</button></div><div class="plan">${plantaLote(proj.lote)}</div>${listaElementos(doLxi, legendaZonas(proj.lote))}`;
  h += `<div class="sec-title"><span>Camadas públicas da CML</span><span>${c.elementos.length}</span></div>${listaElementos(c.elementos)}`;
  if (c.falhas.length) h += `<div class="err">Não responderam: ${esc(c.falhas.map(f => f.camada).join(', '))}. O resultado pode estar incompleto.</div>`;
  if (!proj) h += `<div class="sec-title"><span>Por confirmar no LXi</span></div><ul class="lxi-list">${SO_NO_LXI.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="note">Estas camadas do PDM não estão nos serviços públicos que a app consegue ler. Abre o LXi para as ver, ou lê o lote com o plugin no Revit.</p>`;
  const { leg, regras } = S.dados;
  const req = requisitos(regras, { uso: S.uso, elementos: els });
  h += `<div class="sec-title"><span>Requisitos do Conforme</span><span>${req.length}</span></div><div class="card">${req.map(r => `<div class="req"><div class="req-t"><span>${esc(r.titulo)}</span>${pill(r.lote ? 'warn' : 'mute', r.lote ? 'do lote' : 'geral')}</div>${textoReq(r)}<div class="req-s">${esc(r.artigo)}</div></div>`).join('')}</div>`;
  const la = aplicavel(leg, { uso: S.uso, interv: S.interv, elementos: els });
  h += `<div class="sec-title"><span>Legislação aplicável</span><span>${la.length} diplomas</span></div>${legLista(la, 'm')}`;
  return h;
}
async function pesquisar(texto) {
  S.q = texto; S.morada = null; S.consulta = null; S.procura = { estado: 'a procurar' }; render(true);
  try { S.procura = { estado: 'ok', resultados: await procurarMorada(texto) }; }
  catch (e) { S.procura = { estado: 'erro', erro: e.message || 'erro' }; }
  if (S.procura.resultados && S.procura.resultados.length === 1 && S.procura.resultados[0].exacta) return escolher(0);
  render(true);
}
async function escolher(i) {
  const m = S.procura.resultados[i]; S.morada = m; S.consulta = { estado: 'a consultar', feitos: 0, total: 0 }; render(true);
  const r = await consultarPonto(m.lat, m.lon, { onPasso: (f, t) => { if (S.morada === m) { S.consulta.feitos = f; S.consulta.total = t; render(true); } } });
  if (S.morada !== m) return;
  S.consulta = { estado: 'ok', ...r }; render(true);
}

/** Requisitos gerais e legislação aplicável em Lisboa para o uso escolhido, mesmo sem morada ou sem resposta dos serviços. */
function blocoGeral() {
  const { leg, regras } = S.dados;
  const req = requisitos(regras, { uso: S.uso, elementos: [] });
  const la = aplicavel(leg, { uso: S.uso, interv: S.interv, elementos: [] });
  return `<div class="sec-title"><span>Requisitos gerais · ${esc(S.uso)}</span><span>${req.length}</span></div><div class="card">${req.map(r => `<div class="req"><div class="req-t"><span>${esc(r.titulo)}</span>${pill('mute', 'geral')}</div>${textoReq(r)}<div class="req-s">${esc(r.artigo)}</div></div>`).join('')}</div>
    <div class="sec-title"><span>Legislação aplicável em Lisboa</span><span>${la.length} diplomas</span></div>${legLista(la, 'g')}
    <p class="note">Sem morada, o que depende do lote (património, planos de pormenor, servidões) fica como «depende do caso». Consulta uma morada para o confirmar.</p>`;
}

/* ---------- Legislação ---------- */
const ESTADO_LEG = { incide: ['warn', 'incide no lote'], confirmar: ['warn', 'a confirmar'], cond: ['mute', 'depende do caso'], aplica: ['ok', 'aplica-se'] };
/** Uma linha da tabela: diploma, o que regula, quando se aplica, e as alterações fechadas. */
function itemLeg(l) {
  const e = ESTADO_LEG[l.estado];
  return `<div class="lg-item ${l.dep ? 'lg-dep' : ''}"><a href="${esc(urlSegura(l.u))}" target="_blank" rel="noopener"><div class="lg-t"><span>${l.dep ? '↳ ' : ''}${esc(l.t)}</span><span class="ext">${esc(l.a || '')} ↗</span></div><div class="lg-d">${esc(l.d)}</div></a>
    ${l.r ? `<div class="lg-r">${esc(l.r)}</div>` : ''}${l.rg ? `<div class="lg-r">${esc(l.rg)}</div>` : ''}
    <div class="lg-q">${e ? pill(e[0], e[1]) : ''}<span>${esc(l.qa || '')}</span></div>
    ${l.edr || l.av ? `<div class="lg-av">${esc([l.edr && 'Estado no DR: ' + l.edr.toLowerCase(), l.av].filter(Boolean).join(' · '))}</div>` : ''}
    ${l.h ? `<details class="lg-h"><summary>Alterações · ${l.h.length}</summary>${esc(l.h.join(' · '))}</details>` : ''}</div>`;
}
/** Texto de um requisito: os das regras de acessibilidade são longos, por isso só o começo fica à vista. */
function textoReq(r) {
  const nota = r.nota ? `<div class="check-n"><b>Nota.</b> ${esc(r.nota)}</div>` : '';
  if (r.texto.length <= 220 && !nota) return `<div class="req-v">${esc(r.texto)}</div>`;
  const curto = r.texto.length > 220 ? r.texto.slice(0, 200).replace(/\s+\S*$/, '') + '…' : r.texto;
  return `<details class="req-d"><summary><span class="req-v">${esc(curto)}</span><span class="req-mais"></span></summary>${curto === r.texto ? '' : `<div class="req-v">${esc(r.texto)}</div>`}${nota}</details>`;
}
function legLista(lista, pref) {
  return agrupar(lista).map(([g, it]) => { const k = pref + g, op = S.legAbertos[k];
    return `<details class="lg" ${op ? 'open' : ''} data-lg="${esc(k)}"><summary><span class="chev">›</span><span class="lg-name">${esc(g)}</span><span class="lg-n">${it.length}</span></summary>
    ${op ? it.map((l, i) => (l.sg && l.sg !== (it[i - 1] || {}).sg ? `<div class="lg-sg">${esc(l.sg)}</div>` : '') + itemLeg(l)).join('') : ''}</details>`; }).join('');
}
function vLeg() {
  bar('Legislação', 'TABELA DO CONFORME');
  const q = norm(S.legQ), leg = S.dados.leg;
  const lista = q ? leg.filter(l => norm([l.t, l.d, l.r, l.rg, l.sg, l.qa, ...(l.h || [])].join(' ')).includes(q)) : leg;
  if (q) agrupar(lista).forEach(([g]) => S.legAbertos['l' + g] = true);
  return `<div class="search">${LUPA}<input id="lq" type="search" autocomplete="off" placeholder="Procurar, ex. RGEU, 555/99, acústica" value="${esc(S.legQ)}" aria-label="Procurar na legislação"></div>
    <p class="note" style="margin-bottom:12px">${lista.filter(l => !l.id.startsWith('REM-')).length} diplomas${q ? '' : ', da tabela do plugin ' + PLUGIN_DADOS} · carrega no nome para abrir o texto oficial.</p>${legLista(lista, 'l')}`;
}

/* ---------- Ficheiros ---------- */
function vFicheiros() {
  bar('Ficheiros', 'LIGAÇÃO AO REVIT');
  return `<div class="card"><div class="row"><span class="k">Projetos no telemóvel</span><span class="v">${S.projetos.length}</span></div>
    <div class="row"><span class="k">Ligados ao Revit</span><span class="v">${S.projetos.filter(p => p.remoto).length}</span></div>
    <div class="row"><span class="k">Pasta no PC</span><span class="v">OneDrive › Conforme › Telemóvel</span></div>
    <div class="row"><span class="k">Versão da app</span><span class="v">${VERSAO_APP}</span></div>
    <div class="row"><span class="k">Acompanha o plugin até à versão<small>legislação, regras e formato dos projetos</small></span><span class="v">${PLUGIN_DADOS}</span></div></div>
    <div style="margin-top:14px;display:grid;gap:8px"><button class="btn" data-ligar="1">Ler QR Code do projeto</button><button class="btn ghost" data-ligar="manual">Escrever o código do projeto</button></div>
    <div class="sec-title"><span>Com QR Code (recomendado)</span></div>
    <ol class="lxi-list" style="color:var(--ink)"><li>No Revit, no separador <b>CONFORME</b>, carrega em <b>Telemóvel</b> e depois em <b>QR Code</b>.</li>
    <li>Aqui, «Ler QR Code do projeto», aponta para o ecrã do PC e escreve a senha. Só a pedimos uma vez.</li>
    <li>A partir daí o projeto atualiza-se sozinho: ao abrir a app e de minuto a minuto enquanto ela está aberta. Com «automático» ligado no plugin, cada alteração no modelo chega em menos de um minuto.</li></ol>
    <p class="note">Os projetos viajam cifrados com a tua senha; sem ela ninguém os consegue ler. Lê o QR Code dentro desta app (e não com a câmara do iPhone), porque a app instalada no ecrã principal e o Safari guardam os dados em sítios diferentes.</p>
    <div class="sec-title"><span>Com ficheiro</span></div>
    <div>${botaoAbrir('Abrir ficheiro .conforme.json', true)}</div>
    <p class="note">O plugin grava também uma cópia em <b>OneDrive › Conforme › Telemóvel</b>, que podes abrir pela app Ficheiros. Um projeto aberto assim não se atualiza sozinho.</p>
    ${blocoChaveGh()}`;
}
function blocoChaveGh() {
  const tem = !!chaveGh.ler();
  return `<div class="sec-title"><span>Anexos dos avisos</span><span>${tem ? 'GitHub' : 'ntfy · 3 h'}</span></div>
    <div class="card" style="padding:12px">${tem
      ? `<p class="note" style="margin:0 0 10px">Este iPhone tem a chave do GitHub: as fotografias e os PDF que anexares ficam guardados no GitHub, cifrados, para sempre.</p><button class="btn ghost" data-chavegh="apagar">Retirar a chave deste iPhone</button>`
      : `<p class="note" style="margin:0 0 10px">Sem chave, os anexos vão pelo serviço de notificações, que só os guarda 3 horas. O Revit guarda-os no GitHub se estiver aberto nesse tempo. Com a chave do GitHub (a mesma da «Ligação ao iPhone» no Revit, com «Contents: Read and write»), ficam guardados para sempre.</p>
        <form id="fchavegh" style="display:grid;gap:8px"><input type="password" id="ghToken" autocomplete="off" placeholder="github_pat_…" style="width:100%;font-size:16px;padding:12px;border:1px solid var(--line-strong);background:var(--paper-raised);color:var(--ink);border-radius:var(--cf-raio)"><button class="btn" type="submit">Guardar a chave neste iPhone</button></form>`}</div>`;
}

/* ---------- abrir ficheiros ---------- */
async function abrirFicheiros(files) {
  let ok = 0, ult = null;
  for (const f of files) {
    try { const p = lerProjeto(await f.text(), f.name); await armazem.guardar(p); ok++; ult = p; }
    catch (e) { toast(e instanceof FormatoInvalido ? `${f.name}: ${e.message}` : `${f.name}: não foi possível ler o ficheiro`); }
  }
  S.projetos = await armazem.listar();
  if (ok) { toast(ok === 1 ? `Projeto «${ult.nome}» atualizado` : `${ok} projetos atualizados`); S.tab = 'projetos'; S.proj = ok === 1 ? ult.id : null; S.seg = 'resumo'; }
  render();
}

/* ---------- ligar por QR Code + atualização automática ---------- */
const modal = () => $('#modal');
function pintarLigar() {
  const L = S.ligar, m = modal();
  if (!L) { if (S.reportar) return pintarReportar(); m.hidden = true; m.innerHTML = ''; return; }
  m.hidden = false;
  let h = '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="ligT">';
  if (L.scan && !L.codigo) {
    h += `<h3 id="ligT">Ler QR Code</h3><p class="note" style="margin-top:0">Aponta para o QR Code que o plugin mostra no Revit.</p>
      <div class="scan"><video id="cam" playsinline muted></video><div class="mira"></div></div>
      ${L.erro ? `<div class="err">${esc(L.erro)}</div>` : ''}
      <div class="acoes"><button class="btn ghost" data-ligar="manual">Escrever o código</button><button class="btn ghost" data-fechar="1">Cancelar</button></div>`;
  } else {
    h += `<form id="fligar"><h3 id="ligT">Ligar projeto do Revit</h3>
      ${L.codigo && !L.manual ? `<div class="code">código ${esc(L.codigo)}</div>` : `<input type="text" id="ligCod" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Código do projeto (no painel, por baixo do QR)" value="${esc(L.codigo || '')}">`}
      <input type="password" id="ligSenha" autocomplete="current-password" placeholder="Senha" aria-label="Senha">
      ${L.erro ? `<div class="err">${esc(L.erro)}</div>` : ''}
      <div class="acoes"><button class="btn" type="submit" ${L.ocupado ? 'disabled' : ''}>${L.ocupado ? 'A abrir…' : 'Abrir projeto'}</button><button class="btn ghost" type="button" data-fechar="1">Cancelar</button></div></form>`;
  }
  m.innerHTML = h + '</div>';
  if (L.scan && !L.codigo) iniciarCamara(); else setTimeout(() => { const i = $('#ligCod') || $('#ligSenha'); i && i.focus(); }, 50);
}
function abrirLigar(o) { pararCamara(); S.ligar = { ...o }; pintarLigar(); }
function fecharLigar() { pararCamara(); S.ligar = null; pintarLigar(); }

let camara = null;
function carregarJsQR() {
  if (window.jsQR) return Promise.resolve();
  return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = ok; s.onerror = () => erro(new Error('jsQR')); document.head.appendChild(s); });
}
async function iniciarCamara() {
  if (camara) return;
  const v = $('#cam'); if (!v) return;
  camara = { vivo: true };
  try {
    await carregarJsQR();
    camara.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (!camara || !camara.vivo) return;
    v.srcObject = camara.stream; await v.play();
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    const passo = () => {
      if (!camara || !camara.vivo) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
        cx.drawImage(v, 0, 0, cv.width, cv.height);
        const r = window.jsQR(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
        if (r && r.data) {
          const c = remoto.codigoDe(r.data);
          if (c) { if (navigator.vibrate) navigator.vibrate(40); abrirLigar({ codigo: c, local: remoto.localDe(r.data) }); return; }
          S.ligar.erro = 'Este QR Code não é de um projeto do Conforme.';
        }
      }
      camara.raf = requestAnimationFrame(passo);
    };
    passo();
  } catch (e) {
    pararCamara();
    if (S.ligar) { S.ligar = { manual: true, erro: 'Não foi possível usar a câmara. Autoriza o acesso nas definições do iPhone, ou escreve o código que aparece por baixo do QR Code.' }; pintarLigar(); }
  }
}
function pararCamara() {
  if (!camara) return;
  camara.vivo = false; cancelAnimationFrame(camara.raf);
  if (camara.stream) camara.stream.getTracks().forEach(t => t.stop());
  camara = null;
}

async function submeterLigar() {
  const L = S.ligar; if (!L || L.ocupado) return;
  const codigo = L.manual || !L.codigo ? remoto.codigoDe($('#ligCod') && $('#ligCod').value) : L.codigo;
  const senha = $('#ligSenha').value;
  if (!codigo) { L.erro = 'Código inválido. Copia-o tal como aparece no painel do Revit.'; pintarLigar(); return; }
  if (!senha) { L.codigo = codigo; L.erro = 'Escreve a senha que definiste no plugin.'; pintarLigar(); return; }
  L.codigo = codigo; L.ocupado = true; L.erro = ''; pintarLigar();
  try {
    const local = L.local || remoto.localDe('');
    const r = await remoto.buscar(codigo, '', local);
    const { texto, chave } = await remoto.abrir(r.env, { senha });
    const p = await guardarRemoto(codigo, texto, { etag: r.etag, chave, local });
    fecharLigar(); S.projetos = await armazem.listar();
    S.tab = 'projetos'; S.proj = p.id; S.seg = 'resumo'; render();
    toast(`«${p.nome}» ligado. Vai atualizar-se sozinho.`);
  } catch (e) {
    if (!S.ligar) return;
    S.ligar.ocupado = false; S.ligar.erro = e.message || 'Não foi possível abrir o projeto.'; pintarLigar();
  }
}
async function guardarRemoto(codigo, texto, { etag, chave, local }) {
  const p = lerProjeto(texto, 'GitHub');
  p.id = 'r-' + codigo;
  const antes = S.projetos.find(x => x.id === p.id);
  p.avisos = avisos.bruto(p.avisos, antes && antes.avisos); // as notificações recebidas no telemóvel não se perdem
  p.remoto = { codigo, local: local || remoto.localDe(''), etag: etag || '', chave, verificado: new Date().toISOString(), erro: '' };
  await armazem.guardar(p);
  return p;
}

let aSincronizar = false;
async function sincronizar() {
  if (aSincronizar || !navigator.onLine) return;
  const lista = S.projetos.filter(p => p.remoto && p.remoto.chave);
  if (!lista.length) return;
  aSincronizar = true;
  let mudou = [];
  try {
    for (const p of lista) {
      try {
        const r = await remoto.buscar(p.remoto.codigo, p.remoto.etag, p.remoto.local);
        if (!r) { p.remoto.verificado = new Date().toISOString(); p.remoto.erro = ''; await armazem.guardar(p); continue; }
        const { texto, chave } = await remoto.abrir(r.env, { chave: p.remoto.chave });
        const novo = lerProjeto(texto, 'GitHub');
        if (novo.exportado !== p.exportado) mudou.push(novo.nome);
        await guardarRemoto(p.remoto.codigo, texto, { etag: r.etag, chave, local: p.remoto.local });
      } catch (e) {
        p.remoto.erro = e.senha ? 'a senha mudou: lê o QR Code de novo' : e.estado === 404 ? 'já não está no GitHub' : e.name === 'SenhaErrada' || /Senha errada/.test(e.message) ? 'a senha mudou: lê o QR Code de novo' : navigator.onLine ? 'não foi possível atualizar (' + String(e.message || e).slice(0, 60) + ')' : '';
        await armazem.guardar(p);
      }
    }
  } finally { aSincronizar = false; }
  S.projetos = await armazem.listar();
  if (mudou.length) toast(mudou.length === 1 ? `«${mudou[0]}» atualizado a partir do Revit` : `${mudou.length} projetos atualizados`);
  // só volta a desenhar o ecrã se algo mudou e a pessoa não está a escrever
  const aEscrever = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (mudou.length && !S.ligar && !aEscrever && !(S.consulta && S.consulta.estado === 'a consultar')) render(true);
}

/* ---------- notificações (avisos) ---------- */
const ICON_SINO = '<svg class="sino" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/></svg>';
const NOME_NIVEL = Object.fromEntries(avisos.NIVEIS);
const PILL_NIVEL = { urgente: 'fail', importante: 'warn', info: 'info' };
/* chave do GitHub deste aparelho (opcional): com ela, os anexos ficam guardados no GitHub para sempre */
const chaveGh = { ler: () => { try { return localStorage.getItem('cf-gh-token') || ''; } catch { return ''; } }, gravar: v => { try { v ? localStorage.setItem('cf-gh-token', v) : localStorage.removeItem('cf-gh-token'); } catch { } } };
const lidos = (() => { try { return new Set(JSON.parse(localStorage.getItem('cf-lidos') || '[]')); } catch { return new Set(); } })();
function marcarLidos(ids) {
  let mudou = false; for (const i of ids) if (!lidos.has(i)) { lidos.add(i); mudou = true; }
  if (!mudou) return;
  try { localStorage.setItem('cf-lidos', JSON.stringify([...lidos].slice(-3000))); } catch { }
  tabs();
}
const lerNome = () => { try { return localStorage.getItem('cf-nome') || ''; } catch { return ''; } };
function resumoAvisos(p) {
  const l = avisos.juntar(p.avisos), ab = l.filter(a => !a.resolvida), nv = ab.filter(a => !lidos.has(a.id));
  return { lista: l, abertos: ab.length, novos: nv.length, urgentes: nv.filter(a => a.nivel === 'urgente').length, urgAbertos: ab.filter(a => a.nivel === 'urgente').length, ultima: ab[0] || l[0] || null };
}
const totalNovos = () => S.projetos.reduce((t, p) => t + resumoAvisos(p).novos, 0);

function itemAviso(a, p) {
  const novo = !a.resolvida && !lidos.has(a.id), op = S.avAbertos[a.id];
  return `<div class="av av-${a.nivel} ${a.resolvida ? 'av-ok' : ''} ${novo ? 'av-novo' : ''}" data-aviso="${esc(a.id)}" role="button" tabindex="0" aria-expanded="${!!op}">
    <div class="av-top"><span class="av-t">${novo ? '<span class="av-dot" aria-label="nova"></span>' : ''}${esc(a.titulo || '(sem título)')}</span>${a.resolvida ? pill('ok', 'resolvida') : pill(PILL_NIVEL[a.nivel], NOME_NIVEL[a.nivel])}</div>
    ${a.texto ? `<div class="av-x ${op ? 'open' : ''}">${esc(a.texto)}</div>` : ''}
    ${a.anexos && a.anexos.length ? `<div class="av-anexos">${a.anexos.map(x => `<button type="button" class="chipb anexo" data-anexo="${esc(x.id)}" data-avisoid="${esc(a.id)}" data-projeto="${esc(p.id)}">${anexos.eFoto(x) ? ICON_FOTO : ICON_PDF}<span>${esc(x.nome)}</span><small>${anexos.tamanhoTxt(x.tamanho)}</small></button>`).join('')}</div>` : ''}
    <div class="av-m">${esc(a.autor || 'sem nome')} · ${a.origem === 'revit' ? 'Revit' : 'iPhone'} · ${esc(quando(a.data))}${a.resolvida ? `<br>resolvida por ${esc(a.resolvida.autor || 'sem nome')} · ${esc(quando(a.resolvida.data))}` : ''}</div>
    ${op && !a.resolvida && p.remoto ? `<button class="btn ghost av-b" data-resolver="${esc(a.id)}" data-projeto="${esc(p.id)}">Marcar como resolvida</button>` : ''}</div>`;
}

function vAvisos() {
  bar('Notificações', 'TODOS OS PROJETOS');
  const ligados = S.projetos.filter(p => p.remoto);
  if (!ligados.length) return `<div class="empty"><h3>Ainda não há projetos ligados</h3><p>As notificações chegam a todos os que leram o QR Code de um projeto e escreveram a senha. Liga primeiro um projeto a partir do Revit.</p><button class="btn" data-ligar="1">Ler QR Code do projeto</button></div>`;
  const grupos = ligados.map(p => [p, resumoAvisos(p)]);
  const tot = grupos.reduce((t, [, r]) => ({ novos: t.novos + r.novos, urg: t.urg + r.urgAbertos, ab: t.ab + r.abertos }), { novos: 0, urg: 0, ab: 0 });
  // primeiro os projetos com urgências novas, depois com novas, depois por resolver, depois a mais recente
  grupos.sort(([, a], [, b]) => (b.urgentes - a.urgentes) || (b.novos - a.novos) || (b.urgAbertos - a.urgAbertos) || (b.abertos - a.abertos) || String(b.ultima ? b.ultima.data : '').localeCompare(String(a.ultima ? a.ultima.data : '')));
  const filtro = a => S.avFiltro === 'todas' || (S.avFiltro === 'abertas' ? !a.resolvida : !a.resolvida && a.nivel === 'urgente');
  let h = `<button class="btn" data-reportar="">Reportar uma situação</button>
    <div class="kpis av-kpis"><div class="kpi"><div class="l">NOVAS</div><div class="n ${tot.novos ? 'warn' : ''}">${tot.novos}</div></div><div class="kpi"><div class="l">URGENTES POR RESOLVER</div><div class="n ${tot.urg ? 'fail' : ''}">${tot.urg}</div></div>
    <div class="kpi"><div class="l">POR RESOLVER</div><div class="n">${tot.ab}</div></div><div class="kpi"><div class="l">PROJETOS LIGADOS</div><div class="n">${ligados.length}</div></div></div>
    <div class="filter" style="margin-top:12px">${[['abertas', 'Por resolver'], ['urgentes', 'Urgentes'], ['todas', 'Todas']].map(([k, l]) => `<button class="chipb ${S.avFiltro === k ? 'on' : ''}" data-avfiltro="${k}">${l}</button>`).join('')}${tot.novos ? '<button class="chipb" data-lidas="1">marcar todas como lidas</button>' : ''}</div>`;
  const comAlgo = grupos.filter(([, r]) => r.lista.some(filtro)), sem = grupos.filter(([, r]) => !r.lista.some(filtro));
  h += comAlgo.map(([p, r]) => {
    const l = r.lista.filter(filtro), mostra = l.slice(0, 3);
    return `<div class="av-grupo ${r.urgAbertos ? 'urg' : r.novos ? 'nov' : ''}"><button class="av-gh" data-proj="${esc(p.id)}" data-irseg="avisos"><span class="av-gn">${esc(p.nome)}</span><span class="av-gc">${r.novos ? pill(r.urgentes ? 'fail' : 'warn', r.novos + (r.novos === 1 ? ' nova' : ' novas')) : ''}${pill('mute', r.abertos + ' por resolver')}</span></button>
      ${mostra.map(a => itemAviso(a, p)).join('')}${l.length > mostra.length ? `<button class="av-mais" data-proj="${esc(p.id)}" data-irseg="avisos">ver as ${l.length} deste projeto ›</button>` : ''}</div>`;
  }).join('');
  if (!comAlgo.length) h += `<p class="note">${S.avFiltro === 'todas' ? 'Ainda não há notificações.' : 'Nada por resolver.'} Quando alguém reportar uma situação num projeto, aparece aqui e no painel do Revit.</p>`;
  if (sem.length) h += `<div class="sec-title"><span>Sem notificações ${S.avFiltro === 'todas' ? '' : 'por resolver'}</span><span>${sem.length}</span></div><div class="card">${sem.map(([p]) => `<button class="row rowb" data-proj="${esc(p.id)}" data-irseg="avisos"><span class="k">${esc(p.nome)}</span><span class="ext">›</span></button>`).join('')}</div>`;
  h += blocoTelemovel(ligados);
  h += `<p class="note">Recebes as notificações de todos os projetos que ligaste com o QR Code. Vão cifradas com a senha do projeto: só quem a tem as consegue ler ou enviar. Com a app aberta, chegam em poucos segundos.</p>`;
  return h;
}

/* alertas no ecrã bloqueado: app gratuita ntfy, um tópico por projeto */
function blocoTelemovel(ps) {
  return `<div class="sec-title"><span>Receber no iPhone</span><span>app ntfy</span></div>
    <div class="card tel-card"><p class="note" style="margin:0 0 8px">Para o iPhone tocar com cada aviso novo, mesmo com a Conforme fechada: instala a app gratuita <b>ntfy</b> (App Store), carrega em «+» e cola o nome do tópico${ps.length > 1 ? ' de cada projeto' : ''}. O alerta só diz o nível; o texto continua cifrado e lê-se aqui.</p>
    ${ps.map(p => { const t = avisos.topicoTelemovel(p.remoto.codigo); return `<div class="row rowb tel-row">${ps.length > 1 ? `<span class="k">${esc(p.nome)}<br><code>${esc(t)}</code></span>` : `<span class="k"><code>${esc(t)}</code></span>`}<button class="chipb" data-copiar="${esc(t)}">Copiar</button></div>`; }).join('')}</div>`;
}

/* folha «Reportar uma situação» */
function abrirReportar(id) {
  const lig = S.projetos.filter(p => p.remoto && p.remoto.chave);
  if (!lig.length) { toast('Liga primeiro um projeto pelo QR Code.'); return; }
  S.reportar = { proj: (lig.find(p => p.id === id) || (S.proj && lig.find(p => p.id === S.proj)) || lig[0]).id, nivel: 'importante', titulo: '', texto: '', nome: lerNome(), senha: false, erro: '', ocupado: false, anexos: [], progresso: '' };
  pintarReportar();
}
function fecharReportar() { if (!S.reportar) return; S.reportar = null; if (!S.ligar) { modal().hidden = true; modal().innerHTML = ''; } }
function lerFormReportar() {
  const R = S.reportar; if (!R) return;
  const v = id => { const el = $('#' + id); return el ? el.value : null; };
  if (v('repProj') != null) R.proj = v('repProj');
  if (v('repTit') != null) R.titulo = v('repTit');
  if (v('repTxt') != null) R.texto = v('repTxt');
  if (v('repNome') != null) R.nome = v('repNome');
}
function pintarReportar() {
  const R = S.reportar, m = modal(); if (!R) return;
  const lig = S.projetos.filter(p => p.remoto && p.remoto.chave), p = lig.find(x => x.id === R.proj) || lig[0];
  const precisaSenha = R.senha || !podeCifrar(p);
  m.hidden = false;
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="repT"><form id="freportar">
    <h3 id="repT">Reportar uma situação</h3><p class="note" style="margin-top:0">Chega a todos os que têm o QR Code deste projeto, no iPhone e no Revit.</p>
    <label class="lbl" for="repProj">PROJETO</label><select id="repProj">${lig.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>
    <span class="lbl">GRAVIDADE</span><div class="niveis">${avisos.NIVEIS.map(([k, l]) => `<button type="button" class="chipb nv-${k} ${R.nivel === k ? 'on' : ''}" data-nivel="${k}" aria-pressed="${R.nivel === k}">${l}</button>`).join('')}</div>
    <label class="lbl" for="repTit">ASSUNTO</label><input type="text" id="repTit" maxlength="140" placeholder="ex. Fissura na parede da escada" value="${esc(R.titulo)}">
    <label class="lbl" for="repTxt">DESCRIÇÃO</label><textarea id="repTxt" rows="4" maxlength="1500" placeholder="O que se passa, onde, e o que é preciso fazer">${esc(R.texto)}</textarea>
    <span class="lbl">ANEXOS</span>
    ${R.anexos.length ? `<div class="rep-anexos">${R.anexos.map((f, i) => `<div class="rep-anexo">${f.tipo === 'application/pdf' ? ICON_PDF : ICON_FOTO}<span class="n">${esc(f.nome)}</span><small>${anexos.tamanhoTxt(f.bytes.length)}</small><button type="button" class="chipb" data-tirar="${i}" aria-label="Retirar ${esc(f.nome)}">✕</button></div>`).join('')}</div>` : ''}
    ${R.anexos.length < anexos.ANEXOS.maximo ? `<label class="btn ghost file-in rep-anexar">${ICON_CLIPE}<span>${R.aPreparar ? 'A preparar…' : 'Anexar fotografia ou PDF'}</span><input type="file" id="repAnexo" accept="image/*,application/pdf" multiple hidden></label>` : ''}
    <p class="note" style="margin-top:6px">Até ${anexos.ANEXOS.maximo} ficheiros, cifrados com a senha do projeto. As fotografias são reduzidas antes de seguir. ${chaveGh.ler() ? 'Ficam guardados no GitHub.' : 'Sem a chave do GitHub neste iPhone (em Ficheiros), ficam 3 horas no serviço de notificações, até o Revit os guardar.'}</p>
    <label class="lbl" for="repNome">O TEU NOME</label><input type="text" id="repNome" maxlength="60" autocomplete="name" placeholder="para os outros saberem quem reportou" value="${esc(R.nome)}">
    ${precisaSenha ? `<label class="lbl" for="repSenha">SENHA DO PROJETO</label><input type="password" id="repSenha" autocomplete="current-password" placeholder="só é pedida uma vez para enviar"><p class="note">Para enviar a partir deste telemóvel, escreve a senha do projeto uma vez.</p>` : ''}
    ${R.erro ? `<div class="err">${esc(R.erro)}</div>` : ''}
    <div class="acoes"><button class="btn" type="submit" ${R.ocupado ? 'disabled' : ''}>${R.ocupado ? esc(R.progresso || 'A enviar…') : 'Enviar a todos'}</button><button class="btn ghost" type="button" data-fechar="1">Cancelar</button></div></form></div>`;
}
document.addEventListener('change', e => { if (e.target.id === 'repProj' && S.reportar) { lerFormReportar(); S.reportar.erro = ''; pintarReportar(); } });
document.addEventListener('change', async e => {
  if (e.target.id !== 'repAnexo' || !S.reportar) return;
  const R = S.reportar, fs = [...e.target.files]; lerFormReportar();
  if (!fs.length) return;
  R.aPreparar = true; R.erro = ''; pintarReportar();
  for (const f of fs) {
    if (R.anexos.length >= anexos.ANEXOS.maximo) { R.erro = `No máximo ${anexos.ANEXOS.maximo} anexos por aviso.`; break; }
    try { R.anexos.push(await anexos.preparar(f)); } catch (x) { R.erro = x.message; }
  }
  R.aPreparar = false; if (S.reportar === R) pintarReportar();
});

const podeCifrar = p => !!(p && p.remoto && p.remoto.chave && p.remoto.chave.chave && p.remoto.chave.chave.usages && p.remoto.chave.chave.usages.includes('encrypt'));
/** Chave do projeto que também serve para cifrar. Projetos ligados antes da 0.3.0 só guardaram a chave para ler: pede a senha uma vez. */
async function chaveParaEnviar(p, senha) {
  if (podeCifrar(p)) return p.remoto.chave;
  if (!senha) { const e = new Error('Escreve a senha do projeto.'); e.senha = true; throw e; }
  const r = await remoto.buscar(p.remoto.codigo, '', p.remoto.local);
  const { texto, chave } = await remoto.abrir(r.env, { senha }); // confirma a senha (e gera uma chave que também cifra)
  const novo = await guardarRemoto(p.remoto.codigo, texto, { etag: r.etag, chave, local: p.remoto.local });
  S.projetos = await armazem.listar();
  return novo.remoto.chave;
}
async function enviarAviso(p, aviso, senha) {
  const chave = await chaveParaEnviar(p, senha);
  const env = await avisos.cifrarAviso(aviso, chave.chave, chave.sal);
  await avisos.publicar(p.remoto.codigo, env);
  if (aviso.tipo === 'aviso') avisos.alertarTelemovel(p.remoto.codigo, aviso.nivel);
  const atual = S.projetos.find(x => x.id === p.id) || p;
  atual.avisos = avisos.bruto([aviso], atual.avisos);
  await armazem.guardar(atual);
  S.projetos = await armazem.listar();
}
async function submeterReportar() {
  const R = S.reportar; if (!R || R.ocupado) return;
  lerFormReportar();
  const senha = $('#repSenha') ? $('#repSenha').value : '';
  const p = S.projetos.find(x => x.id === R.proj);
  if (!R.titulo.trim()) { R.erro = 'Escreve o assunto.'; pintarReportar(); return; }
  if (!R.nome.trim()) { R.erro = 'Escreve o teu nome, para os outros saberem quem reportou.'; pintarReportar(); return; }
  try { localStorage.setItem('cf-nome', R.nome.trim()); } catch { }
  const aviso = { id: avisos.novoId(), projeto: p.remoto.codigo, tipo: 'aviso', nivel: R.nivel, titulo: R.titulo.trim(), texto: R.texto.trim(), autor: R.nome.trim(), origem: 'iphone', data: new Date().toISOString(), anexos: [] };
  R.ocupado = true; R.erro = ''; R.progresso = ''; pintarReportar();
  try {
    if (R.anexos.length) {
      const chave = await chaveParaEnviar(p, senha), token = chaveGh.ler();
      for (let i = 0; i < R.anexos.length; i++) {
        R.progresso = `A enviar anexo ${i + 1} de ${R.anexos.length}…`; pintarReportar();
        aviso.anexos.push(await anexos.enviar(R.anexos[i], { chave: chave.chave, codigo: p.remoto.codigo, local: p.remoto.local, token }));
      }
      R.progresso = 'A enviar…'; pintarReportar();
    }
    await enviarAviso(p, aviso, senha);
    marcarLidos([aviso.id]); fecharReportar();
    toast(`Notificação enviada a todos os que têm «${p.nome}»`); render(true);
  } catch (e) {
    if (!S.reportar) return;
    R.ocupado = false; R.senha = R.senha || !!e.senha || /senha/i.test(e.message || '');
    R.erro = e.name === 'SenhaErrada' || /Senha errada/.test(e.message || '') ? 'Senha errada.' : (e.message || 'Não foi possível enviar.') + (navigator.onLine ? '' : ' Sem ligação à internet.');
    pintarReportar();
  }
}
async function resolverAviso(id, projId) {
  const p = S.projetos.find(x => x.id === projId); if (!p) return;
  if (!podeCifrar(p)) { abrirReportar(p.id); S.reportar.senha = true; S.reportar.erro = 'Para marcar como resolvida, primeiro envia uma notificação ou escreve a senha do projeto ao reportar.'; pintarReportar(); return; }
  let nome = lerNome();
  if (!nome) { nome = (prompt('O teu nome (para os outros saberem quem resolveu):') || '').trim(); if (!nome) return; try { localStorage.setItem('cf-nome', nome); } catch { } }
  try {
    await enviarAviso(p, { id: avisos.novoId(), projeto: p.remoto.codigo, tipo: 'resolvida', ref: id, nivel: 'info', titulo: '', texto: '', autor: nome, origem: 'iphone', data: new Date().toISOString() });
    toast('Marcada como resolvida para todos'); render(true);
  } catch (e) { toast('Não foi possível: ' + (e.message || e)); }
}

// com a app à vista, fica ligada ao ntfy e vai buscar as notificações logo que chegam
let fecharOuvir = null, ouvirAssin = '', esperaAviso = null;
function tempoReal() {
  const cods = document.visibilityState === 'visible' ? S.projetos.filter(p => p.remoto && p.remoto.chave && p.remoto.chave.chave).map(p => p.remoto.codigo).sort() : [];
  const assin = cods.join(','); if (assin === ouvirAssin) return;
  ouvirAssin = assin; if (fecharOuvir) fecharOuvir(); fecharOuvir = null;
  if (cods.length) fecharOuvir = avisos.ouvir(cods, () => { clearTimeout(esperaAviso); esperaAviso = setTimeout(sincronizarAvisos, 800); });
}

let aBuscarAvisos = false;
async function sincronizarAvisos() {
  if (aBuscarAvisos || !navigator.onLine) return;
  const lig = S.projetos.filter(p => p.remoto && p.remoto.chave && p.remoto.chave.chave);
  if (!lig.length) return;
  aBuscarAvisos = true;
  const chegaram = [];
  try {
    const porCod = await avisos.buscar(lig.map(p => p.remoto.codigo));
    for (const p of lig) {
      const envs = (porCod.get(p.remoto.codigo) || []).filter(e => e && e.sal === p.remoto.chave.sal);
      if (!envs.length) continue;
      const ja = new Set((p.avisos || []).map(a => a.id)), novos = [];
      for (const e of envs) { const a = await avisos.decifrarAviso(e, p.remoto.chave.chave, p.remoto.codigo); if (a && !ja.has(a.id)) { novos.push(a); ja.add(a.id); } }
      if (!novos.length) continue;
      p.avisos = avisos.bruto(novos, p.avisos);
      await armazem.guardar(p);
      novos.filter(a => a.tipo === 'aviso' && !lidos.has(a.id)).forEach(a => chegaram.push([p, a]));
    }
  } catch { /* sem rede ou serviço em baixo: tenta no próximo minuto */ }
  finally { aBuscarAvisos = false; tempoReal(); }
  if (!chegaram.length) return;
  S.projetos = await armazem.listar();
  const urg = chegaram.find(([, a]) => a.nivel === 'urgente');
  const [p, a] = urg || chegaram[0];
  toast(chegaram.length === 1 ? `${a.nivel === 'urgente' ? 'URGENTE · ' : ''}«${p.nome}»: ${a.titulo}` : `${chegaram.length} notificações novas${urg ? ' (há urgentes)' : ''}`);
  const aEscrever = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (!S.ligar && !S.reportar && !aEscrever) render(true); else tabs();
}

/* ---------- ver um anexo (foto no ecrã, PDF no visualizador do iPhone) ---------- */
const anexosAbertos = new Map(); // id → URL do Blob já decifrado
function visor() { let v = $('#visor'); if (!v) { v = document.createElement('div'); v.id = 'visor'; v.className = 'modal visor'; v.hidden = true; document.body.appendChild(v); } return v; }
function fecharVisor() { const v = visor(); v.hidden = true; v.innerHTML = ''; }
async function abrirAnexo(projId, avisoId, anexoId) {
  const p = S.projetos.find(x => x.id === projId); if (!p || !p.remoto) return;
  const av = avisos.juntar(p.avisos).find(a => a.id === avisoId), a = av && (av.anexos || []).find(x => x.id === anexoId); if (!a) return;
  const v = visor(), foto = anexos.eFoto(a);
  const pinta = (corpo, url) => { v.hidden = false; v.innerHTML = `<div class="sheet visor-s" role="dialog" aria-modal="true" aria-label="${esc(a.nome)}"><div class="visor-top"><span class="visor-n">${esc(a.nome)}</span><button class="chipb" data-fecharvisor="1">Fechar</button></div>${corpo}${url ? `<div class="acoes"><a class="btn" href="${url}" target="_blank" rel="noopener" download="${esc(a.nome)}">${foto ? 'Abrir ou guardar a fotografia' : 'Abrir o PDF'}</a></div>` : ''}</div>`; };
  let url = anexosAbertos.get(a.id);
  if (!url) {
    pinta('<p class="note"><span class="spin"></span> A descarregar e a decifrar…</p>');
    try {
      const blob = await anexos.obter(a, { chave: p.remoto.chave.chave, codigo: p.remoto.codigo, local: p.remoto.local });
      url = URL.createObjectURL(blob); anexosAbertos.set(a.id, url);
    } catch (x) { pinta(`<div class="err">${esc(x.message || x)}</div>`); return; }
  }
  pinta(foto ? `<img class="visor-img" src="${url}" alt="${esc(a.nome)}">` : `<p class="note">PDF · ${anexos.tamanhoTxt(a.tamanho)}. Abre-se no visualizador do iPhone, onde o podes guardar ou partilhar.</p>`, url);
}

/* ---------- render + eventos ---------- */
function render(manterScroll) {
  tabs();
  const c = $('#content'), st = c.scrollTop;
  if (!S.dados) { c.innerHTML = '<p class="note">A carregar…</p>'; return; }
  c.innerHTML = S.tab === 'projetos' ? (S.proj ? vProjeto() : vProjetos()) : S.tab === 'avisos' ? vAvisos() : S.tab === 'morada' ? vMorada() : S.tab === 'leg' ? vLeg() : vFicheiros();
  c.scrollTop = manterScroll ? st : 0;
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-tab],[data-proj],[data-seg],[data-voltar],[data-filtro],[data-grupo],[data-camada],[data-temalote],[data-ververif],[data-abre],[data-escolhe],[data-limpar],[data-pesquisa],[data-exemplo],[data-apagar],[data-ligar],[data-fechar],[data-reportar],[data-aviso],[data-resolver],[data-avfiltro],[data-lidas],[data-nivel],[data-copiar],[data-anexo],[data-tirar],[data-chavegh],[data-fecharvisor]');
  if (!t) return;
  const d = t.dataset;
  if (d.tab) { if (S.tab === d.tab && d.tab === 'projetos') S.proj = null; S.tab = d.tab; render(); return; }
  if (d.proj) { S.tab = 'projetos'; S.proj = d.proj; S.seg = d.irseg || 'resumo'; S.abertos = {}; S.filtro = 'todas'; S.camada = null; S.temaLote = 'tudo'; render(); return; }
  if (d.seg) { S.seg = d.seg; render(); return; }
  if (d.voltar) { S.proj = null; render(); return; }
  if (d.filtro) { S.filtro = d.filtro; render(true); return; }
  if (d.camada != null) { if (!(S.proj && S.seg === 'lote')) return; const n = +d.camada; S.camada = S.camada === n ? null : n; render(true);
    // escolhida no desenho: leva à linha da lista; escolhida na lista: fica onde está (a planta acompanha)
    if (S.camada != null && t.closest('svg')) { const l = $('.cam.on'); if (l) l.scrollIntoView({ block: 'center' }); } return; }
  if (d.temalote) { S.temaLote = d.temalote; S.camada = null; render(true); return; }
  if (d.ververif) { S.seg = 'verif'; S.filtro = 'todas'; const i = d.ververif, v = S.projetos.find(x => x.id === S.proj).verificacoes[+i]; S.abertos['v' + i] = true; S.abertos['g-' + v.estado] = true; render(); const el = $(`[data-abre="v${i}"]`); if (el) el.scrollIntoView({ block: 'center' }); return; }
  if (d.grupo) { S.abertos[d.grupo] = !d.aberto; if (S.filtro !== 'todas') S.filtro = 'todas'; render(true); return; }
  if (d.abre) { S.abertos[d.abre] = !S.abertos[d.abre]; render(true); return; }
  if (d.escolhe) { escolher(+d.escolhe); return; }
  if (d.limpar) { S.morada = null; S.consulta = null; S.procura = null; S.q = ''; render(); return; }
  if (d.pesquisa) { pesquisar(d.pesquisa); return; }
  if (d.exemplo) { const r = await fetch('data/exemplo.conforme.json'); await abrirFicheiros([new File([await r.text()], 'exemplo.conforme.json')]); return; }
  if (d.ligar) { abrirLigar(d.ligar === 'manual' ? { manual: true } : { scan: true }); return; }
  if (d.fechar) { fecharLigar(); fecharReportar(); return; }
  if (d.reportar != null) { abrirReportar(d.reportar); return; }
  if (d.nivel) { lerFormReportar(); S.reportar.nivel = d.nivel; pintarReportar(); return; }
  if (d.resolver) { resolverAviso(d.resolver, d.projeto); return; }
  if (d.aviso) { const k = d.aviso; S.avAbertos[k] = !S.avAbertos[k]; marcarLidos([k]); render(true); return; }
  if (d.anexo) { abrirAnexo(d.projeto, d.avisoid, d.anexo); return; }
  if (d.tirar != null && S.reportar) { lerFormReportar(); S.reportar.anexos.splice(+d.tirar, 1); S.reportar.erro = ''; pintarReportar(); return; }
  if (d.chavegh === 'apagar') { if (confirm('Retirar a chave do GitHub deste iPhone? Os anexos novos passam a ir pelo serviço de notificações.')) { chaveGh.gravar(''); render(true); } return; }
  if (d.fecharvisor) { fecharVisor(); return; }
  if (d.copiar) { try { await navigator.clipboard.writeText(d.copiar); toast('Copiado. Cola-o na app ntfy, em «+».'); } catch { prompt('Copia o nome do tópico:', d.copiar); } return; }
  if (d.avfiltro) { S.avFiltro = d.avfiltro; render(true); return; }
  if (d.lidas) { marcarLidos(S.projetos.flatMap(p => avisos.juntar(p.avisos).map(a => a.id))); render(true); return; }
  if (d.apagar) { await armazem.apagar(d.apagar); S.projetos = await armazem.listar(); S.proj = null; toast('Projeto retirado do telemóvel'); render(); return; }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-abre],[data-aviso]')) { e.preventDefault(); e.target.click(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.file-in .btn')) { e.preventDefault(); e.target.closest('label').querySelector('input').click(); }
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'fchavegh') return;
  e.preventDefault();
  const v = ($('#ghToken').value || '').trim(); if (!v) return;
  const p = S.projetos.find(x => x.remoto);
  try { await anexos.testarChave(v, p ? p.remoto.local : remoto.localDe('')); chaveGh.gravar(v); toast('Chave guardada neste iPhone'); render(true); }
  catch (x) { toast('Não ficou guardada: ' + (x.message || x)); }
});
document.addEventListener('submit', e => { if (e.target.id === 'fligar') { e.preventDefault(); submeterLigar(); return; } if (e.target.id === 'freportar') { e.preventDefault(); submeterReportar(); return; } if (e.target.id === 'fq') { e.preventDefault(); const v = $('#q').value.trim(); if (v.length >= 3) { $('#q').blur(); pesquisar(v); } } });
document.addEventListener('toggle', e => { const el = e.target; if (el.matches && el.matches('details[data-lg]') && S.legAbertos[el.dataset.lg] !== el.open) { S.legAbertos[el.dataset.lg] = el.open; render(true); } }, true);
document.addEventListener('input', e => { if (e.target.id === 'lq') { S.legQ = e.target.value; const pos = e.target.selectionStart; render(true); const i = $('#lq'); i.focus(); i.setSelectionRange(pos, pos); } if (e.target.id === 'q') S.q = e.target.value; });
document.addEventListener('change', e => {
  if (e.target.id === 'uso') { S.uso = e.target.value; render(true); }
  if (e.target.id === 'interv') { S.interv = e.target.value; render(true); }
  if (e.target.matches('[data-abrir]') && e.target.files.length) abrirFicheiros([...e.target.files]);
});

(async function iniciar() {
  render();
  try { S.dados = await carregar(); } catch { $('#content').innerHTML = '<div class="err">Não foi possível carregar a legislação. Abre a app com ligação à internet pelo menos uma vez.</div>'; return; }
  S.projetos = await armazem.listar();
  render();
  const doQr = remoto.codigoDe(location.hash);
  if (doQr) { const local = remoto.localDe(location.hash); history.replaceState(null, '', location.pathname); abrirLigar({ codigo: doQr, local }); }
  sincronizar(); sincronizarAvisos();
  setInterval(() => { if (document.visibilityState === 'visible') sincronizar(); }, REMOTO.intervalo);
  setInterval(() => { if (document.visibilityState === 'visible') sincronizarAvisos(); }, AVISOS.intervalo);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sincronizar(); sincronizarAvisos(); } tempoReal(); });
  tempoReal();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
