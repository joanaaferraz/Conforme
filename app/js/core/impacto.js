// Camadas do LXi lidas pelo plugin e o que cada uma faz à área de implantação do edifício da morada.
// O polígono «lote» do ficheiro é o EDIFÍCIO da morada na camada «Edificado» do LXi (não há cadastro de lotes em Lisboa):
// a parte abrangida mede-se sobre essa implantação existente, não sobre a que está desenhada no Revit. Sem interface.
import { regrasDaCamada } from './legislacao.js';

const N = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const soAneis = r => (Array.isArray(r) ? (Array.isArray(r[0]) && typeof r[0][0] === 'number' ? [r] : r).filter(a => Array.isArray(a) && a.length > 1) : []);

/** Metros no terreno por unidade do mapa: o Web Mercator estica as distâncias; os outros sistemas já vêm em metros. */
export function metrosPorUnidade(lote) {
  if (!lote || (lote.wkid !== 102100 && lote.wkid !== 3857)) return 1;
  const p = ((lote.lote && lote.lote.rings || [])[0] || [])[0]; if (!p) return 1;
  return Math.cos(2 * Math.atan(Math.exp(p[1] / 6378137)) - Math.PI / 2);
}
const areaAneis = rings => Math.abs(rings.reduce((t, r) => t + r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, 0));
export const areaImplantacao = lote => areaAneis(soAneis(lote.lote.rings)) * metrosPorUnidade(lote) ** 2;

function dentro(p, rings) {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
const caixa = rings => rings.flat().reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
/** Pontos regulares dentro da implantação: a fracção deles dentro de uma mancha é a parte abrangida (erro de cerca de 1 %). */
function amostrar(rings, n = 60) {
  const [x0, y0, x1, y1] = caixa(rings), pts = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const p = [x0 + (i + .5) * (x1 - x0) / n, y0 + (j + .5) * (y1 - y0) / n]; if (dentro(p, rings)) pts.push(p); }
  return pts;
}
function distSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
function distancia(A, B) {
  let m = Infinity; const ver = (P, L) => P.forEach(r => r.forEach(p => L.forEach(s => { for (let i = 0; i + 1 < s.length; i++) m = Math.min(m, distSeg(p, s[i], s[i + 1])); })));
  ver(A, B); ver(B, A); return m;
}

// os temas da planta do painel (04 Requisitos)
export const TEMAS = [
  ['ord', 'Qualificação do espaço', /qualifica/],
  ['eco', 'Estrutura ecológica', /espacos? verdes|logradouro|estrutura ecologica|sistema (humido|corredores|de vistas)|frente ribeirinha|eixos? arborizad/],
  ['mob', 'Mobilidade', /hierarquia|rede viaria|estacionamento|interfaces|percursos/],
  ['cond', 'Servidões e restrições', /servid|militar|aeroporto|aeronaut|protec?cao (do|dos|de|ao|as|a)\b|metro|cemiterio|abastecimento|infraestrutura|rede principal|linhas|gasoduto|eletric|porto|ferrovi|desafectad/],
  ['pat', 'Património', /patrimonio|especial de protec|imoveis|classificad|arqueolog|carta municipal/],
  ['risc', 'Riscos e ruído', /vulnerabilidade|risco|inundac|sismic|acustic|ruido|lden|\bln\b/],
  ['ges', 'Gestão urbanística', /reabilitacao|\baru\b|ifrru|planos? de (pormenor|urbanizacao)|unidades de execucao|creditos|unidades operativas/],
  ['out', 'Outras', /^/],
];
const PROVISORIAS = ['#1e6aa8', '#b5651d', '#2e7d5b', '#8a4fa3', '#a08a00', '#c2477f', '#3a8f9e', '#6b6b2f'];
const cor = c => (typeof c === 'string' && /^rgb\(\d{1,3}, ?\d{1,3}, ?\d{1,3}\)$/.test(c) ? c : '');
const imagem = i => (typeof i === 'string' && /^data:image\/(png|gif|jpeg);base64,[A-Za-z0-9+/=]+$/.test(i) ? i : '');

/** As camadas do lote, uma por camada e valor, com a geometria, a cor e a parte da implantação que abrangem. */
export function camadasDoLote(lote) {
  if (!lote || !lote.lote || !soAneis(lote.lote.rings).length || !Array.isArray(lote.elementos)) return [];
  const impl = soAneis(lote.lote.rings), pts = amostrar(impl), km = metrosPorUnidade(lote), area = areaImplantacao(lote), porChave = new Map();
  const R = Array.isArray(lote.rect) && lote.rect.length === 4 ? lote.rect : null;
  const cantos = R ? [[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]] : [];
  lote.elementos.forEach(e => {
    if (!e) return;
    const k = N(e.camada) + '|' + N(e.valor);
    let c = porChave.get(k);
    if (!c) {
      const L = e.leg || {}, at = e.at && typeof e.at === 'object' ? e.at : {}, oficial = !!(cor(L.fill) || cor(L.stroke)), prov = PROVISORIAS[porChave.size % PROVISORIAS.length];
      const diz = v => (v && !/^\s*(none|null)?\s*$/i.test(String(v)) && N(v) !== N(e.valor) ? String(v) : '');
      c = { n: porChave.size, camada: String(e.camada || ''), valor: String(e.valor || ''), nome: String(e.valor || e.camada || '—'), tema: TEMAS.find(t => t[2].test(N(e.camada)))[0], incide: false, manchas: [], linhas: [],
        artigos: diz(e.artigos), amostra: imagem(L.img), oficial, fill: oficial ? cor(L.fill) : prov, stroke: oficial ? cor(L.stroke) || cor(L.fill) : prov,
        info: [['Classe no PDM', diz(at.INFOPDM)], ['Condiciona', diz(at.CONDICIONA)], ['Legislação', diz(at.LEGISLACAO)], ['Entidade a consultar', diz(at.ENTIDADE)]].filter(x => x[1]) };
      porChave.set(k, c);
    }
    if (e.incide === true) c.incide = true;
    const m = soAneis(e.rings), l = soAneis(e.paths);
    if (m.length) c.manchas.push(m); else if (l.length) c.linhas.push(...l);
  });
  return [...porChave.values()].map(c => {
    if (c.manchas.length) {
      c.quota = pts.length ? pts.filter(p => c.manchas.some(m => dentro(p, m))).length / pts.length : 0;
      if (c.quota > 0) c.incide = true;
      c.m2 = c.quota * area;
      c.cobreTudo = cantos.length > 0 && cantos.every(p => c.manchas.some(m => dentro(p, m)));
    } else { c.quota = null; c.m2 = null; c.cobreTudo = false; }
    if (!c.incide && (c.manchas.length || c.linhas.length)) c.dist = distancia(impl, [...c.manchas.flat(), ...c.linhas]) * km;
    return c;
  });
}

/** Em palavras: que parte da implantação a camada abrange. */
export function alcance(c, area) {
  const n = v => Math.round(v).toLocaleString('pt-PT');
  if (!c.incide) return c.dist == null ? 'Está na envolvente: não toca na implantação.' : `Está na envolvente: não toca na implantação (fica a cerca de ${c.dist < 1 ? 'menos de 1' : n(c.dist)} m).`.replace('a cerca de menos', 'a menos');
  if (c.quota == null) return c.linhas.length ? 'É uma linha que toca na implantação.' : 'Incide na implantação, mas a leitura do LXi não traz o contorno: não dá para medir a parte abrangida.';
  if (c.quota >= .995) return `Abrange toda a implantação (${n(area)} m²).`;
  if (c.quota < .01) return 'Toca no limite da implantação.';
  return `Abrange ${Math.round(c.quota * 100)} % da implantação: cerca de ${n(c.m2)} de ${n(area)} m².`;
}

/**
 * Camadas com as regras do Conforme que trazem e o resultado de cada uma no projeto.
 * Primeiro as que incidem; dentro delas, as que falham, as que têm regras, e depois a parte abrangida.
 */
export function impactoNaImplantacao(lote, regras = [], verificacoes = []) {
  const camadas = camadasDoLote(lote).map(c => ({ ...c, regras: !c.incide ? [] : regrasDaCamada(regras, c).map(r => {
    const i = verificacoes.findIndex(v => v.titulo === r.titulo);
    return { id: r.id, titulo: r.titulo, texto: r.texto, artigo: r.artigo, indice: i, verificacao: i < 0 ? null : verificacoes[i] };
  }) }));
  const peso = c => (c.regras.some(r => r.verificacao && r.verificacao.estado === 'fail') ? 3 : c.regras.some(r => r.verificacao && r.verificacao.estado === 'warn') ? 2 : c.regras.length ? 1 : 0);
  camadas.sort((a, b) => (b.incide - a.incide) || (a.incide ? peso(b) - peso(a) || (b.quota || 0) - (a.quota || 0) : (a.dist ?? 1e9) - (b.dist ?? 1e9)) || a.n - b.n);
  return { area: lote && lote.lote ? areaImplantacao(lote) : 0, camadas };
}
