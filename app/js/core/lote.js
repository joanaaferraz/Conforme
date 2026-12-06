// Análise do lote lido no LXi pelo plugin (plugin 0.7.26 e 0.7.27).
// O ficheiro traz o lote em bruto (campo «lote»: lote, elementos, vizinhos, ruas, ruido, estac…); a análise faz-se aqui,
// com os mesmos critérios do painel do Revit, para o iPhone mostrar o mesmo que o 04 Requisitos:
//  · traçado urbano (A–D) e espaço consolidado / a consolidar — «Qualificação Espaço» (RPDM, art. 42.º);
//  · zona acústica (mista / sensível) e classes Lden e Ln no lote — mapa global, à falta dele o de cada fonte (RGR, art. 11.º);
//  · frente edificada — edifícios do mesmo lado da rua, no troço entre as duas transversais, e os confinantes;
//  · zona de estacionamento do PDM (A–D) — a da maior parte do lote (RPDM, art. 74.º, n.º 3).
// Só lê o que já vem no ficheiro: não consulta serviços.

const N = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const aneis = x => (Array.isArray(x) && Array.isArray(x[0]) && typeof x[0][0] === 'number' ? [x] : (x || []));

function area(rings) {
  return Math.abs((rings || []).reduce((t, r) => {
    let q = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; q += a[0] * b[1] - b[0] * a[1]; }
    return t + q / 2;
  }, 0));
}
function centroide(ring) {
  let a = 0, x = 0, y = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], f = p[0] * q[1] - q[0] * p[1]; a += f; x += (p[0] + q[0]) * f; y += (p[1] + q[1]) * f; });
  return a ? [x / (3 * a), y / (3 * a)] : (ring[0] || [0, 0]);
}

/** Classe de ruído a partir do texto do LXi («55-60», «5560», «> 65»…). */
export function classeRuido(t, lo, hi) {
  if (lo != null && hi != null && hi > 0) return { lo, hi, txt: t };
  const s = String(t || ''), m4 = s.match(/(\d{2})(\d{2})\s*$/);
  if (m4 && !/\d{2}\D+\d{2}/.test(s)) return { lo: +m4[1], hi: +m4[2], txt: s };
  const n = (s.match(/\d{2,3}/g) || []).map(Number);
  if (n.length >= 2) return { lo: Math.min(n[0], n[1]), hi: Math.max(n[0], n[1]), txt: s };
  if (n.length === 1) return />/.test(s) ? { lo: n[0], hi: n[0] + 5, txt: s, aberta: true } : { lo: 0, hi: n[0], txt: s };
  return null;
}
const pior = (a, b) => (!a ? b : !b ? a : (b.hi > a.hi ? b : a));

// distância de p ao eixo, posição ao longo do troço e lado (+1 / −1)
function projetar(eixo, p) {
  let melhor = null, acc = 0;
  for (let i = 0; i + 1 < eixo.length; i++) {
    const A = eixo[i], B = eixo[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy, len = Math.sqrt(l2);
    if (!l2) continue;
    const t = ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / l2, tc = Math.max(0, Math.min(1, t));
    const d = Math.hypot(p[0] - (A[0] + tc * dx), p[1] - (A[1] + tc * dy));
    const lado = Math.sign(dx * (p[1] - A[1]) - dy * (p[0] - A[0])) || 1;
    if (!melhor || d < melhor.d) melhor = { d, s: acc + t * len, lado, fora: t < -0.02 || t > 1.02 };
    acc += len;
  }
  if (melhor) melhor.comp = acc;
  return melhor;
}

/** Devolve a análise do lote, ou null se o ficheiro não trouxer o polígono do lote. */
export function analisarLote(L) {
  if (!L || !L.lote || !Array.isArray(L.lote.rings) || !L.lote.rings.length) return null;
  const c0 = centroide(L.lote.rings[0] || []);
  const incide = (L.elementos || []).filter(e => e && e.incide);
  const qual = incide.find(e => /qualificacao/.test(N(e.camada)) && /espaco|tracado/.test(N(e.valor)));
  const qv = qual ? N(qual.valor) : '';
  const zEl = incide.find(e => /zonamento acustico/.test(N(e.camada + ' ' + e.valor)));
  const zv = zEl ? N(zEl.camada + ' ' + zEl.valor) : '';
  const r = {
    codigo: L.lote.codigo || '', rotulo: L.lote.rotulo || '', areaLote: Math.round(area(L.lote.rings) * 10) / 10,
    data: L.data || '', lido: L.lido || '',
    qualificacao: qual ? qual.valor : '', tracado: ((qv.match(/tracado urbano ([a-d])\b/) || [])[1] || '').toUpperCase(),
    consolidado: /a consolidar/.test(qv) ? false : /consolidad/.test(qv) ? true : null,
    zonaAcustica: /sensivel/.test(zv) ? 'sensível' : /mista/.test(zv) ? 'mista' : '',
    rua: '', troco: null, frente: [], pisosLote: null, confinantes: [], lerFrente: Array.isArray(L.vizinhos), semEixo: false,
    lden: null, ln: null, lnEdificio: '', ruidoFonte: [], lerRuido: Array.isArray(L.ruido),
    lerEstac: Array.isArray(L.estac), estZona: '', estQuota: null, estZonas: [],
  };

  // ---- ruído: o global conta primeiro; os mapas de cada fonte só à falta dele
  const cand = { lden: { g: null, f: null }, ln: { g: null, f: null } };
  (L.ruido || []).filter(x => x && x.incide).forEach(x => {
    const nc = N(x.camada), k = classeRuido(x.valor, x.lo, x.hi); if (!k) return;
    k.camada = x.camada;
    const ind = /lden|diurno/.test(nc) ? 'lden' : /\bln\b|noturno|nocturno|lnight|isofona/.test(nc) ? 'ln' : ''; if (!ind) return;
    const f = /rodoviario|ferroviario|aereo|industri/.test(nc) ? 'f' : 'g';
    cand[ind][f] = pior(cand[ind][f], k);
    r.ruidoFonte.push(x.camada + ': ' + x.valor);
  });
  r.lden = cand.lden.g || cand.lden.f; r.ln = cand.ln.g || cand.ln.f;

  // ---- frente edificada
  const viz = [], vistos = {};
  (L.vizinhos || []).forEach(v => {
    if (!v) return; const k = v.cod || v.morada;
    if (vistos[k]) { if (v.npav > vistos[k].npav) vistos[k].npav = v.npav; return; }
    vistos[k] = { ...v }; viz.push(vistos[k]);
  });
  const doLote = viz.find(v => (r.codigo && v.cod === r.codigo) || v.incide);
  if (doLote) {
    r.pisosLote = doLote.npav || null; r.lnEdificio = doLote.ln || '';
    const k = classeRuido(doLote.ln); if (k) { k.camada = 'Edifícios LN (fachada do edifício existente)'; r.ln = pior(r.ln, k); }
  }
  const rua = String(r.rotulo).split('|')[0].replace(/,\s*[\d\s\-–a-z]*$/i, '').trim();
  r.rua = rua;
  const eixos = [];
  (L.ruas || []).filter(x => x && N(x.nome) === N(rua)).forEach(x => aneis(x.paths).forEach(p => eixos.push(p)));
  let eixo = null, pl = null;
  eixos.forEach(p => { const q = projetar(p, c0); if (q && (!pl || q.d < pl.d)) { pl = q; eixo = p; } });
  if (eixo) {
    r.troco = Math.round(pl.comp);
    viz.forEach(v => {
      if (v === doLote || !Array.isArray(v.c)) return;
      const q = projetar(eixo, v.c); if (!q || q.lado !== pl.lado || q.d > 40) return;
      if (q.s < -3 || q.s > pl.comp + 3) return; // fora do troço entre as duas transversais
      const outra = (L.ruas || []).filter(x => x && N(x.nome) !== N(rua))
        .some(x => aneis(x.paths).some(p => { const o = projetar(p, v.c); return o && o.d + 2 < q.d && !o.fora; }));
      if (outra && !N(v.morada).startsWith(N(rua))) return;
      r.frente.push({ morada: v.morada, pisos: v.npav, s: Math.round(q.s * 10) / 10 });
    });
    r.frente.sort((a, b) => a.s - b.s);
    const esq = r.frente.filter(f => f.s < pl.s).pop(), dir = r.frente.find(f => f.s > pl.s);
    r.confinantes = [esq ? esq.pisos : null, dir ? dir.pisos : null];
  } else if (viz.length) {
    // sem eixo da rua: edifícios da mesma rua com números da mesma paridade
    const nLote = (String(r.rotulo).split('|')[0].match(/,\s*(\d+)/) || [])[1] || '';
    viz.forEach(v => {
      if (v === doLote || !N(v.morada).startsWith(N(rua) + ',')) return;
      const n = (String(v.morada).match(/,\s*(\d+)/) || [])[1] || '';
      if (nLote && n && (+n % 2) !== (+nLote % 2)) return;
      r.frente.push({ morada: v.morada, pisos: v.npav, s: +n || 0 });
    });
    r.semEixo = true;
  }
  r.frente = r.frente.filter(f => f.pisos > 0);

  // ---- zona de estacionamento do PDM: o LXi só tem A, B e C; o resto do lote é zona D, se a leitura foi completa
  if (r.lerEstac) {
    const soma = {};
    L.estac.forEach(z => { if (z && z.zona) soma[z.zona] = (soma[z.zona] || 0) + (+z.quota || 0); });
    const resto = 1 - Object.values(soma).reduce((t, q) => t + q, 0);
    if (L.estacLida && resto > 0.005) soma.D = resto;
    const ord = Object.keys(soma).sort((a, b) => soma[b] - soma[a]);
    if (ord.length) {
      r.estZona = ord[0]; r.estQuota = Math.round(Math.min(1, soma[ord[0]]) * 100) / 100;
      r.estZonas = ord.map(z => `zona ${z} (${Math.round(Math.min(1, soma[z]) * 100)} %)`);
    }
  }
  return r;
}

/** Média dos pisos da frente sem o mais alto e o mais baixo (RPDM, art. 42.º), como no painel. */
export function mediaFrente(frente) {
  const p = frente.map(f => f.pisos).filter(n => n > 0).sort((a, b) => a - b);
  const q = p.length > 2 ? p.slice(1, -1) : p;
  return q.length ? q.reduce((t, n) => t + n, 0) / q.length : null;
}
