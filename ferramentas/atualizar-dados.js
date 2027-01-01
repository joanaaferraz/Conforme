// Atualiza os dados da app a partir de uma versão do plugin: tabela de legislação (lista LEG do painel) e regras.
// Uso: node ferramentas/atualizar-dados.js <pasta ui do plugin descompactado>
// Só lê ficheiros (não executa código do plugin). O código do plugin não entra neste repositório, que é público.
const fs = require('fs'), path = require('path');
const ui = process.argv[2];
if (!ui) { console.error('Indica a pasta ui do plugin.'); process.exit(1); }
const destino = path.join(__dirname, '..', 'app', 'data');
const linhas = fs.readFileSync(path.join(ui, 'index.html'), 'utf8').split(/\r?\n/);
const inicio = re => { const i = linhas.findIndex(l => re.test(l)); if (i < 0) throw new Error('Não encontrei ' + re + ' no index.html do plugin: o formato mudou.'); return i; };

// uma linha JSON por diploma, entre «const LEG = [» e «];»
const LEG = [];
for (let i = inicio(/^const LEG = \[/) + 1; !/^\];/.test(linhas[i]); i++) {
  const l = linhas[i].trim();
  if (l && !l.startsWith('//')) LEG.push(JSON.parse(l.replace(/,$/, '')));
}
const camadas = {};
for (let i = inicio(/^const LEG_CAMADAS = \[/) + 1; !/^\];/.test(linhas[i]); i++) { const m = linhas[i].match(/cam:(\d+), nome:'([^']+)'/); if (m) camadas[m[1]] = m[2]; }
const REM = linhas[inicio(/^const LEG_REMISSOES = \[/)];
const remissoes = JSON.parse(REM.slice(REM.indexOf('['), REM.lastIndexOf(']') + 1));

// g capítulo · sg secção · t título · d diploma · r o que regula · rg relação · u ligação · a âmbito · qa quando se aplica
// s usos · i tipos de intervenção · cond depende do caso · loc depende do lote · dep diploma de que depende · h alterações
const saida = [], especialidade = [];
function junta(n, pai, esp) {
  const e = esp || n.esp;
  const o = { id: n.id, g: e ? 'Projetos de especialidade' : camadas[n.cam], sg: n.sg, t: n.t || n.k, d: n.d, r: n.r, rg: n.rg, u: n.url, a: n.amb, qa: n.qa, s: n.u, i: n.i,
    cond: n.cond || n.condLisboa ? 1 : undefined, est: n.est, loc: n.loc, dep: pai, av: n.av, edr: /^(Em vigor|Não aplicável)$/.test(n.edr) ? undefined : n.edr,
    h: n.hist && n.hist.length ? n.hist.map(([tipo, d]) => (/^alter/i.test(tipo) ? d : `${d} (${tipo.toLowerCase()})`)) : undefined };
  (e ? especialidade : saida).push(JSON.parse(JSON.stringify(o)));
  (n.sub || []).forEach(s => junta(s, n.id, e));
}
LEG.forEach(n => { junta(n); });
const total = saida.length + especialidade.length;
const rem = remissoes.map(r => ({ id: r.id, g: camadas[4], sg: 'Remissões · estacionamento', t: r.t, d: r.x, r: '', u: r.url, a: '', qa: r.qa, cond: 1 }));
const fim4 = saida.map(l => l.g).lastIndexOf(camadas[4]) + 1;
saida.splice(fim4, 0, ...rem);
const lista = [...saida, ...especialidade];
const ids = new Set(lista.map(l => l.id));
if (ids.size !== lista.length) throw new Error('Há IDs repetidos na tabela de legislação.');
if (lista.some(l => !l.g || !l.t || !/^https:\/\//.test(l.u))) throw new Error('Há linhas sem capítulo, título ou ligação.');

const regras = JSON.parse(fs.readFileSync(path.join(ui, 'regras.json'), 'utf8').replace(/^\uFEFF/, ''));
const perdidas = regras.regras.filter(r => r.legId && !ids.has(r.legId)).map(r => r.id);
if (perdidas.length) throw new Error('Regras ligadas a diplomas que não existem: ' + perdidas.join(', '));
fs.writeFileSync(path.join(destino, 'legislacao.json'), '[\n' + lista.map(l => JSON.stringify(l)).join(',\n') + '\n]\n');
fs.writeFileSync(path.join(destino, 'regras.json'), JSON.stringify(regras, null, 1) + '\n');
console.log(`${total} diplomas, ${rem.length} remissões, ${regras.regras.length} regras (${regras.versao}).`);
