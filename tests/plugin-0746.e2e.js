// Projeto com o formato do plugin 0.7.46: enquadramento com «-», verificações por resultado e tema, legenda do LXi e legislação nova.
// Uso: (cd app && python3 -m http.server 8123) & node tests/plugin-0746.e2e.js /tmp
const { chromium, devices } = require('playwright');
const assert = require('assert');
const OUT = process.argv[2] || '/tmp';
const ex = JSON.parse(JSON.stringify(require('../app/data/exemplo.conforme.json')));
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
ex.id = 'teste-0746'; ex.exemplo = false; ex.plugin = '0.7.47';
Object.assign(ex.enquadramento, { morada: 'Rua de Teste, 1', uso: '-', natureza: '-', proc: 'LIC', pedido: 'aperf' });
const comMancha = ex.lote.elementos.filter(e => e.rings && e.rings.length);
Object.assign(comMancha[0], { leg: { rotulo: 'Classe A', img: PNG, fill: 'rgb(255,200,10)', stroke: 'rgb(90,60,0)', padrao: false }, at: { CONDICIONA: 'Altura das construções', ENTIDADE: 'ANAC' } });
(comMancha[1] || ex.lote.elementos.find(e => e !== comMancha[0])).leg = { rotulo: 'x', img: 'https://mau.example/x.png', fill: 'url(#x)"><script>', stroke: '' }; // não pode passar para a página
const r = ex.lote.rect; ex.lote.elementos.push({ servico: 'PDM', camada: 'Rede viária', valor: '3.º nível', artigos: '', rings: null, paths: [[[r[0], r[1]], [r[2], r[3]]]], incide: false, leg: { stroke: 'rgb(1,2,3)', fill: '' } });
ex.medicoes.resultados.push({ conceito: 'Áreas comuns', valor: 41.5, unidade: 'm²', casas: 2, provisorio: false, metodo: '' });
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone SE'] })).newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  const largura = async nome => { const fora = await p.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll('#content *')].filter(el => !el.closest('.seg') && !el.closest('svg') && el.getBoundingClientRect().width && el.getBoundingClientRect().right > W + 0.5).map(el => el.tagName + '.' + el.className).slice(0, 4); }); assert.deepStrictEqual(fora, [], 'sai do ecrã: ' + nome); };
  const foto = n => p.screenshot({ path: `${OUT}/p46-${n}.png` });
  const texto = () => p.innerText('#content');
  await p.goto('http://localhost:8123/'); await p.waitForSelector('[data-tab="ficheiros"]'); await p.click('[data-tab="ficheiros"]');
  await p.setInputFiles('input[data-abrir]', { name: 'teste.conforme.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ex)) });
  await p.waitForSelector('[data-seg="verif"]');
  let t = await texto();
  assert(/Por indicar no 01 Enquadramento: tipo de utilização, natureza da obra/.test(t)); assert(/Licença/.test(t) && /Aperfeiçoamento do pedido/.test(t)); assert(/mais recente do que a versão/.test(t)); await largura('resumo'); await foto('resumo');

  await p.click('.seg [data-seg="verif"]'); t = await texto();
  assert(/Não cumpre[\s\S]*Inconclusiva[\s\S]*Cumpre/.test(t)); assert(/Acessibilidades · DL 163\/2006/.test(t) && /Habitabilidade · RGEU/.test(t));
  assert.strictEqual(await p.locator('.vg').count(), 4); assert.strictEqual(await p.locator('.vg .check').count(), ex.verificacoes.filter(v => /fail|warn/.test(v.status)).length);
  await largura('verificações'); await foto('verif');
  await p.click('.vg .check:has-text("Percurso acessível")'); assert(await p.locator('.check-n').count() === 1); assert(/largura 0,70 m < 0,77 m/.test(await texto())); await largura('verificação aberta'); await foto('verif-aberta');
  await p.click('[data-grupo="g-skip"]'); assert(/Não se aplica|Acesso entre pisos/.test(await texto()));
  await p.click('[data-grupo="g-fail"]'); assert(!/Percurso acessível/.test(await p.locator('.vg').first().innerText()));

  await p.click('.seg [data-seg="lote"]'); t = await texto();
  assert(/Condiciona: Altura das construções/.test(t) && /Entidade a consultar: ANAC/.test(t));
  const svg = await p.innerHTML('.plan'); assert(svg.includes('rgb(255,200,10)') && svg.includes('rgb(1,2,3)') && !svg.includes('<script')); assert.strictEqual(await p.locator('img.sw').count(), 1);
  await largura('lote'); await foto('lote');
  await p.click('.seg [data-seg="med"]'); assert(/Áreas comuns/.test(await texto()));

  await p.click('[data-tab="leg"]'); t = await texto(); assert(/103 diplomas/.test(t));
  await p.fill('#lq', 'DL 108/2026'); await p.waitForTimeout(150); assert(/RJUE/.test(await texto()));
  await p.fill('#lq', ''); await p.waitForTimeout(150); await p.click('details[data-lg] >> nth=0'); await p.waitForTimeout(200); await largura('legislação'); await foto('leg');
  await p.click('[data-tab="morada"]'); await p.waitForTimeout(100);
  const hab = await p.evaluate(async () => { const m = await import('./js/core/legislacao.js'); const d = await m.carregar(); const f = (uso, interv, elementos = []) => m.aplicavel(d.leg, { uso, interv, elementos });
    const ids = l => l.map(x => x.id), pat = [{ nome: 'Património', valor: 'ZEP da Basílica', incide: true }], tr = [{ nome: 'Qualificação do espaço', valor: 'Espaço Central e Habitacional · Traçado Urbano A', incide: true }];
    return { hab: ids(f('Habitação', 'Alteração')), tur: ids(f('Turismo', 'Alteração')), dem: ids(f('Habitação', 'Demolição')), pat: f('Habitação', 'Alteração', pat).find(x => x.id === 'PT-LEI-107-2001').estado, sem: f('Habitação', 'Alteração').find(x => x.id === 'PT-LEI-107-2001').estado, qual: f('Habitação', 'Alteração', tr).find(x => x.id === 'PT-LEI-107-2001').estado,
      req: m.requisitos(d.regras, {}).map(x => x.id), reqL: m.requisitos(d.regras, { elementos: tr }).map(x => x.id) }; });
  assert(hab.hab.includes('PT-PORT-304-2019') && !hab.hab.includes('PT-DL-39-2008') && !hab.hab.includes('RA-ADAPTACOES')); assert(hab.tur.includes('PT-DL-39-2008') && !hab.tur.includes('PT-LEI-83-2019')); assert(hab.dem.length < hab.hab.length);
  assert.deepStrictEqual([hab.pat, hab.sem, hab.qual], ['incide', 'cond', 'cond']);
  assert(['manobra-rotacao', 'percurso-acessivel', 'acesso-vertical'].every(x => hab.req.includes(x))); assert(hab.reqL.includes('frente-edificada') && !hab.req.includes('frente-edificada'));
  await largura('morada'); await foto('morada');
  assert.deepStrictEqual(erros, []); console.log('plugin 0.7.46: tudo ok', JSON.stringify({ hab: hab.hab.length, req: hab.req }));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
