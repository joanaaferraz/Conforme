// Planta do lote a partir do que o plugin leu no LXi (edifício da morada, edifícios, eixos e camadas do PDM).
// Devolve uma string SVG; as coordenadas vêm no sistema do LXi, por isso a escala é real.
import { camadasDoLote, metrosPorUnidade } from './impacto.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** camadas: resultado de camadasDoLote; sel: n da camada escolhida (fica só ela, com a parte da implantação que abrange); tema: só as desse tema. */
export function plantaLote(lote, { largura = 340, altura = 220, camadas = null, sel = null, tema = 'tudo' } = {}) {
  if (!lote || !lote.lote || !Array.isArray(lote.lote.rings)) return '';
  const todas = camadas || camadasDoLote(lote);
  let [x0, y0, x1, y1] = Array.isArray(lote.rect) && lote.rect.length === 4 ? lote.rect : [Infinity, Infinity, -Infinity, -Infinity];
  if (!isFinite(x0)) { lote.lote.rings.flat().forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }); x0 -= 15; y0 -= 15; x1 += 15; y1 += 15; }
  const s = Math.min(largura / (x1 - x0), altura / (y1 - y0));
  const ox = (largura - (x1 - x0) * s) / 2, oy = (altura - (y1 - y0) * s) / 2;
  const P = ([x, y]) => `${(ox + (x - x0) * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`;
  const normal = r => (Array.isArray(r) && Array.isArray(r[0]) && typeof r[0][0] === 'number' ? [r] : r || []);
  const caminho = (rings, fechar = true) => normal(rings).filter(r => Array.isArray(r) && r.length > 1).map(r => 'M' + r.map(P).join('L') + (fechar ? 'Z' : '')).join('');
  const varios = (l, fechar) => (l || []).map(r => caminho(r, fechar)).join('');

  const escolhida = sel == null ? null : todas.find(c => c.n === sel);
  const visiveis = escolhida ? [escolhida] : todas.filter(c => (tema === 'tudo' ? !c.cobreTudo || c.tema === 'ord' : c.tema === tema));
  const impl = caminho(lote.lote.rings);
  const desenha = c => {
    const cheio = c.fill || c.stroke, op = escolhida ? .4 : c.cobreTudo ? .18 : .32;
    return `<g data-camada="${c.n}" style="cursor:pointer"><title>${esc(c.camada)} · ${esc(c.valor)}</title>${c.manchas.map(m => `<path d="${caminho(m)}" fill-rule="evenodd" fill="${cheio}" fill-opacity="${op}" stroke="${c.stroke}" stroke-width="${escolhida ? 2.2 : 1.5}"${c.oficial ? '' : ' stroke-dasharray="5 3"'}/>`).join('')}${c.linhas.length ? `<path d="${caminho(c.linhas, false)}" fill="none" stroke="${c.stroke}" stroke-width="${escolhida ? 4 : 2.4}"/>` : ''}</g>`;
  };
  // manchas grandes por baixo, linhas por cima
  const ordem = [...visiveis].sort((a, b) => (b.cobreTudo - a.cobreTudo) || (!a.manchas.length - !b.manchas.length));
  const dentro = escolhida && escolhida.manchas.length && escolhida.quota > 0
    ? `<clipPath id="cfImpl"><path d="${impl}" clip-rule="evenodd"/></clipPath><g clip-path="url(#cfImpl)" pointer-events="none">${escolhida.manchas.map(m => `<path d="${caminho(m)}" fill-rule="evenodd" fill="var(--stamp)" fill-opacity=".55"/>`).join('')}</g>` : '';

  const metros = 20, bpx = metros / metrosPorUnidade(lote) * s;
  return `<svg viewBox="0 0 ${largura} ${altura}" role="img" aria-label="Planta do edifício da morada com as camadas do LXi">
    <rect width="${largura}" height="${altura}" fill="var(--canvas-bg)"/>
    <path d="${varios(lote.edificios, true)}" fill="var(--line)" fill-opacity=".55" stroke="var(--line-strong)" stroke-width=".8"/>
    ${ordem.map(desenha).join('')}
    <path d="${varios(lote.eixos, false)}" fill="none" stroke="var(--line-strong)" stroke-width="1" stroke-dasharray="6 3" pointer-events="none"/>
    ${dentro}<path d="${impl}" fill="var(--stamp)" fill-opacity="${escolhida ? 0 : .12}" stroke="var(--stamp)" stroke-width="2.2" pointer-events="none"/>
    <g transform="translate(${largura - 18} 22)"><path d="M0 -10 L4.5 4 L0 0.5 L-4.5 4Z" fill="var(--ink)"/><text y="15" font-family="Inter,system-ui,sans-serif" font-size="8" fill="var(--ink)" text-anchor="middle">N</text></g>
    <g transform="translate(10 ${altura - 12})"><path d="M0 0 H${bpx.toFixed(1)}" stroke="var(--ink)" stroke-width="2"/><text x="${(bpx + 6).toFixed(1)}" y="3" font-family="Inter,system-ui,sans-serif" font-size="8" fill="var(--ink)">${metros} m</text></g>
  </svg>`;
}

/** Cor de cada camada na planta, para as listas. */
export function legendaZonas(lote) {
  const m = new Map();
  camadasDoLote(lote).filter(c => c.manchas.length || c.linhas.length).forEach(c => { if (!m.has(c.camada)) m.set(c.camada, c.fill || c.stroke); });
  return m;
}
