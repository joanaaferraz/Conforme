// Legislação e regras, geradas dos ficheiros do plugin por ferramentas/atualizar-dados.js:
// tabela de legislação do painel → data/legislacao.json · ui/regras.json → data/regras.json.
let LEG = null, REGRAS = null;

export async function carregar() {
  if (!LEG) {
    const [a, b] = await Promise.all([fetch('data/legislacao.json'), fetch('data/regras.json')]);
    LEG = await a.json(); REGRAS = (await b.json()).regras || [];
  }
  return { leg: LEG, regras: REGRAS };
}

// os mesmos tipos de utilização do 01 Enquadramento do plugin
export const USOS = ['Habitação', 'Comércio e serviços', 'Equipamento', 'Industrial/armazém', 'Turismo'];
export const INTERVENCOES = ['Construção nova', 'Alteração', 'Ampliação', 'Reconstrução', 'Conservação', 'Demolição'];
// natureza da obra → tipo de intervenção por que a tabela filtra
const intervencaoDaTabela = i => (i === 'Conservação' || i === 'Demolição' ? i : 'Edificação');

const chave = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const textoDe = els => chave(els.map(e => `${e.nome} ${e.valor}`).join(' | '));

// diplomas que dependem do lote → o que tem de aparecer nas camadas encontradas
const PATRIMONIO = /patrim|classificad|em vias de classifica|monumento|interesse (publico|municipal)|\bzep\b|zona (especial|geral) de protec/;
const NO_LOTE_LEG = {
  'LIS-PU': /plano de urbanizacao/, 'LIS-PP': /plano de pormenor/,
  'PT-DL-307-2009': /reabilitacao urbana|\baru\b/, 'LIS-ARU-ORU': /reabilitacao urbana|\baru\b/,
  'PT-LEI-107-2001': PATRIMONIO, 'PT-DL-309-2009': PATRIMONIO,
  'LIS-SERVIDOES': /servid|militar|aeronaut|aeroporto|dominio hidrico|ferroviari/,
};

/**
 * Diplomas aplicáveis em Lisboa a um uso e a uma intervenção, com o estado de cada um (como no 03 Legislação do plugin):
 * 'aplica' (sempre), 'incide' (o lote tem a restrição), 'confirmar' (está na envolvente ou por confirmar) ou 'cond' (depende do caso).
 */
export function aplicavel(leg, { uso = 'Habitação', interv = 'Alteração', elementos = [] } = {}) {
  const tipo = intervencaoDaTabela(interv);
  const noLote = textoDe(elementos.filter(e => e.incide)), perto = textoDe(elementos);
  return leg.filter(l => l.est !== 'não incide' && (!l.s || l.s.includes(uso)) && (!l.i || l.i.includes(tipo))).map(l => {
    const re = NO_LOTE_LEG[l.id];
    const estado = re && re.test(noLote) ? 'incide' : (re && re.test(perto)) || l.est === 'confirmar' ? 'confirmar' : l.cond ? 'cond' : 'aplica';
    return { ...l, estado };
  });
}

// regra do plugin que depende do lote → o que tem de aparecer nas camadas encontradas.
// As outras usam a expressão da própria regra (loteRe), que é a que o plugin aplica ao lote lido no LXi.
const NO_LOTE = { zep: /\bzep\b|zona especial de protec/, aeronautica: /aeronaut|aeroporto/, arqueologia: /arqueol/, estacionamento: /estacionamento/,
  inundacoes: /inunda/, 'servidao-militar': /militar/ };
function expressaoDoLote(r) {
  if (NO_LOTE[r.id]) return NO_LOTE[r.id];
  if (!r.loteRe) return null;
  try { return new RegExp(r.loteRe); } catch { return null; }
}
/** Regras do plugin que uma camada do LXi traz ao projeto. */
export function regrasDaCamada(regras, c) {
  const t = chave(`${c.camada} ${c.valor}`);
  return regras.filter(r => { const re = r.lote && expressaoDoLote(r); return !!re && re.test(t) && (r.id !== 'arqueologia' || /\biii\b/.test(t)); }); // a regra de arqueologia é só a do nível III
}

/** Requisitos do regras.json que se aplicam ao uso e às camadas encontradas no lote. */
export function requisitos(regras, { uso = 'Habitação', elementos = [] } = {}) {
  const textoLote = textoDe(elementos);
  return regras.filter(r => {
    if (r.usos && !r.usos.includes(uso)) return false;
    if (!r.lote) return /RGEU|DL 163|SCIE/.test(r.artigo);
    const re = expressaoDoLote(r);
    return !!re && re.test(textoLote);
  });
}

export function agrupar(lista) {
  const g = new Map();
  lista.forEach(l => { if (!g.has(l.g)) g.set(l.g, []); g.get(l.g).push(l); });
  return [...g.entries()];
}
