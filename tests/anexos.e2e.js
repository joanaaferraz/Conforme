// Teste ponta-a-ponta dos anexos dos avisos (fotografias e PDF), com GitHub e ntfy simulados.
// Uso: (cd app && python3 -m http.server 8123) & node tests/anexos.e2e.js /tmp
const { chromium, devices } = require('playwright');
const { webcrypto: C } = require('crypto');
const OUT = process.argv[2];
const b64 = u => Buffer.from(u).toString('base64'), de = s => Uint8Array.from(Buffer.from(s, 'base64'));
const SENHA = 'senha-de-teste', SAL = C.getRandomValues(new Uint8Array(16)), COD = 'aaaaaaaaaaaaaaaaaaaa';
async function chave() { const base = await C.subtle.importKey('raw', new TextEncoder().encode(SENHA), 'PBKDF2', false, ['deriveKey']); return C.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: SAL, iterations: 1000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function cifra(obj, k) { const iv = C.getRandomValues(new Uint8Array(12)); const d = await C.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj))); return { formato: 'conforme-cifrado', versao: 1, kdf: 'PBKDF2-SHA256', iteracoes: 1000, sal: b64(SAL), iv: b64(iv), dados: b64(d) }; }
const ok = (c, t) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + t); if (!c) process.exitCode = 1; };
// um PDF mínimo e uma imagem PNG grande (para ver a redução)
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

(async () => {
  const k = await chave();
  const ex = require('../app/data/exemplo.conforme.json');
  const env = await cifra({ ...ex, exemplo: false, id: COD }, k);
  const gh = new Map(), ntfy = [], ficheiros = new Map(); let nid = 0;
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const H = { 'Access-Control-Allow-Origin': '*' };
  await ctx.route('https://api.github.com/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (/\/repos\/[^/]+\/[^/]+$/.test(u.pathname)) return r.fulfill({ status: r.request().headers().authorization === 'Bearer bom' ? 200 : 401, headers: H, body: JSON.stringify({ permissions: { push: true } }) });
    const cam = decodeURIComponent(u.pathname.replace(/^\/repos\/[^/]+\/[^/]+\/contents\//, ''));
    if (cam === `p/${COD}.json`) return r.fulfill({ status: 200, headers: { ...H, ETag: '"x"' }, body: JSON.stringify(env) });
    if (m === 'PUT') { gh.set(cam, de(JSON.parse(r.request().postData()).content)); return r.fulfill({ status: 201, headers: H, body: '{"content":{"sha":"1"}}' }); }
    if (gh.has(cam)) return r.fulfill({ status: 200, headers: H, body: Buffer.from(gh.get(cam)) });
    r.fulfill({ status: 404, headers: H, body: '{}' });
  });
  await ctx.route('https://raw.githubusercontent.com/**', r => r.fulfill({ status: 404, headers: H, body: '' })); // a cópia raw ainda não apareceu (atraso do GitHub)
  await ctx.route('https://ntfy.sh/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (m === 'PUT') { const id = 'f' + (++nid); ficheiros.set(id, r.request().postDataBuffer()); return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ id: 'm' + nid, attachment: { name: u.searchParams.get('filename'), url: `https://ntfy.sh/file/${id}.bin` } }) }); }
    if (u.pathname.startsWith('/file/')) { const f = ficheiros.get(u.pathname.slice(6).replace('.bin', '')); return r.fulfill({ status: f ? 200 : 404, headers: H, body: f || '' }); }
    if (m === 'POST') { if (u.pathname !== '/') ntfy.push({ id: 'm' + (++nid), time: Math.floor(Date.now() / 1000), event: 'message', topic: u.pathname.slice(1), message: r.request().postData() }); return r.fulfill({ status: 200, headers: H, body: '{}' }); }
    if (u.pathname.endsWith('/sse')) return r.fulfill({ status: 200, headers: { ...H, 'Content-Type': 'text/event-stream' }, body: 'retry: 60000\n\n' });
    const tops = u.pathname.split('/')[1].split(',');
    r.fulfill({ status: 200, headers: H, body: ntfy.filter(x => tops.includes(x.topic)).map(x => JSON.stringify(x)).join('\n') + '\n' });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERRO PÁGINA', e.message));
  await p.goto('http://localhost:8123/#p=' + COD); await p.waitForTimeout(500);
  await p.fill('#ligSenha', SENHA); await p.click('#fligar button[type=submit]'); await p.waitForTimeout(800);
  // uma fotografia grande (3000×2000) gerada na página
  const png = Buffer.from(await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const g = c.getContext('2d'); g.fillStyle = '#c0281b'; g.fillRect(0, 0, 3000, 2000); g.fillStyle = '#fff'; g.font = '300px sans-serif'; g.fillText('obra', 900, 1100); const bl = await new Promise(ok => c.toBlob(ok, 'image/png')); return [...new Uint8Array(await bl.arrayBuffer())]; }));

  async function reportar(titulo, ficheirosSel) {
    await p.click('[data-tab=avisos]'); await p.waitForTimeout(200);
    await p.click('[data-reportar]'); await p.waitForTimeout(200);
    await p.fill('#repTit', titulo); await p.fill('#repNome', 'Rita');
    await p.setInputFiles('#repAnexo', ficheirosSel); await p.waitForTimeout(800);
    await p.screenshot({ path: OUT + `/x-reportar-${titulo.length}.png` });
    await p.click('#freportar button[type=submit]'); await p.waitForTimeout(1500);
  }
  // 1) sem chave do GitHub: vai pelo ntfy
  await reportar('Fissura na escada', [{ name: 'IMG_0001.png', mimeType: 'image/png', buffer: png }, { name: 'auto.pdf', mimeType: 'application/pdf', buffer: PDF }]);
  let ult = JSON.parse(ntfy.filter(x => x.topic === 'cf-' + COD).pop().message);
  let aviso = JSON.parse(new TextDecoder().decode(await C.subtle.decrypt({ name: 'AES-GCM', iv: de(ult.iv) }, k, de(ult.dados))));
  ok(aviso.anexos.length === 2 && aviso.anexos.every(a => a.url && !a.gh), 'sem chave: 2 anexos no ntfy ' + JSON.stringify(aviso.anexos.map(a => [a.nome, a.tipo, a.tamanho])));
  const foto = ficheiros.get('f1');
  const claroFoto = Buffer.from(await C.subtle.decrypt({ name: 'AES-GCM', iv: de(aviso.anexos[0].iv) }, k, foto));
  ok(claroFoto.slice(0, 3).toString('hex') === 'ffd8ff' && aviso.anexos[0].nome === 'IMG_0001.jpg', 'fotografia convertida em JPEG e cifrada (' + claroFoto.length + ' bytes; original ' + png.length + ')');
  ok(!foto.includes(Buffer.from('JFIF')), 'o ntfy só vê bytes cifrados');
  // abrir os anexos
  await p.click('[data-avfiltro=todas]').catch(() => {}); await p.waitForTimeout(200);
  await p.click(`[data-aviso="${aviso.id}"] .av-t`); await p.waitForTimeout(200);
  await p.screenshot({ path: OUT + '/x-aviso.png' });
  await p.click(`[data-anexo="${aviso.anexos[0].id}"]`); await p.waitForTimeout(800);
  const dim = await p.$eval('.visor-img', i => [i.naturalWidth, i.naturalHeight]).catch(() => null);
  ok(dim && dim[0] === 2048 && dim[1] === 1365, 'fotografia abre no visor, reduzida a ' + JSON.stringify(dim));
  await p.screenshot({ path: OUT + '/x-visor.png' });
  await p.click('[data-fecharvisor]');
  await p.click(`[data-anexo="${aviso.anexos[1].id}"]`); await p.waitForTimeout(600);
  const href = await p.$eval('.visor a.btn', a => a.href).catch(() => '');
  const pdf = href ? await p.evaluate(async u => [...new Uint8Array(await (await fetch(u)).arrayBuffer())].slice(0, 8), href) : [];
  ok(Buffer.from(pdf).toString() === '%PDF-1.4', 'PDF decifrado e pronto a abrir');
  await p.click('[data-fecharvisor]');
  // 2) com chave do GitHub (a errada é recusada)
  await p.click('[data-tab=ficheiros]'); await p.waitForTimeout(200);
  await p.fill('#ghToken', 'mau'); await p.click('#fchavegh button'); await p.waitForTimeout(400);
  ok(/Não ficou guardada/.test(await p.textContent('#toast')), 'chave inválida recusada');
  await p.fill('#ghToken', 'bom'); await p.click('#fchavegh button'); await p.waitForTimeout(400);
  ok(await p.$('[data-chavegh=apagar]') !== null, 'chave válida guardada');
  await p.screenshot({ path: OUT + '/x-ficheiros.png', fullPage: true });
  await reportar('Auto de medição', [{ name: 'auto.pdf', mimeType: 'application/pdf', buffer: PDF }]);
  ult = JSON.parse(ntfy.filter(x => x.topic === 'cf-' + COD).pop().message);
  aviso = JSON.parse(new TextDecoder().decode(await C.subtle.decrypt({ name: 'AES-GCM', iv: de(ult.iv) }, k, de(ult.dados))));
  const cam = `p/${COD}-anexos/${aviso.anexos[0].id}.bin`;
  ok(aviso.anexos[0].gh && !aviso.anexos[0].url && gh.has(cam), 'com chave: anexo no GitHub em ' + cam);
  await p.click(`[data-aviso="${aviso.id}"] .av-t`); await p.waitForTimeout(200);
  await p.click(`[data-anexo="${aviso.anexos[0].id}"]`); await p.waitForTimeout(600);
  ok(!!(await p.$('.visor a.btn')), 'abre a partir do GitHub (API, antes de a cópia raw aparecer)');
  await p.click('[data-fecharvisor]');
  // 3) anexo do ntfy que expirou e que o Revit não guardou
  ficheiros.clear();
  await p.evaluate(() => location.reload()); await p.waitForTimeout(1500);
  await p.click('[data-tab=avisos]'); await p.click('[data-avfiltro=todas]').catch(() => {}); await p.waitForTimeout(200);
  await p.click(`[data-aviso]:has-text("Fissura") .av-t`); await p.waitForTimeout(200);
  await p.click('[data-aviso]:has-text("Fissura") .chipb.anexo >> nth=0'); await p.waitForTimeout(600);
  await p.screenshot({ path: OUT + '/x-expirado.png' });
  const tExp = await p.textContent('.visor').catch(() => '(sem visor)');
  ok(/3 horas/.test(tExp), 'anexo expirado explica porquê: ' + tExp.trim().slice(0, 160));
  await b.close();
})();
