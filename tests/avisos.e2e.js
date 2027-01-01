// Teste ponta-a-ponta das notificações e do layout no iPhone, com GitHub e ntfy simulados.
// Uso: (cd app && python3 -m http.server 8123) & node tests/avisos.e2e.js /tmp
const { chromium, devices } = require('playwright');
const { webcrypto: C } = require('crypto');
const OUT = process.argv[2];
const b64 = u => Buffer.from(u).toString('base64'), de = s => Uint8Array.from(Buffer.from(s, 'base64'));
const SENHA = 'senha-de-teste', SAL = C.getRandomValues(new Uint8Array(16));
async function chave() { const base = await C.subtle.importKey('raw', new TextEncoder().encode(SENHA), 'PBKDF2', false, ['deriveKey']); return C.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: SAL, iterations: 1000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function cifra(obj, k, formato) { const iv = C.getRandomValues(new Uint8Array(12)); const d = await C.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj))); return formato === 'aviso' ? { formato: 'conforme-aviso', versao: 1, sal: b64(SAL), iv: b64(iv), dados: b64(d) } : { formato: 'conforme-cifrado', versao: 1, kdf: 'PBKDF2-SHA256', iteracoes: 1000, sal: b64(SAL), iv: b64(iv), dados: b64(d) }; }
const PROJ = [['aaaaaaaaaaaaaaaaaaaa', 'Rua de São Bernardo 22'], ['bbbbbbbbbbbbbbbbbbbb', 'Avenida Almirante Gago Coutinho 151 — Reabilitação_do_edifício_principal_com_ampliação'], ['cccccccccccccccccccc', 'Travessa do Monte 4']];
(async () => {
  const k = await chave();
  const ex = require('../app/data/exemplo.conforme.json');
  const envs = {};
  for (const [cod, morada] of PROJ) envs[cod] = await cifra({ ...ex, exemplo: false, id: cod, enquadramento: { ...ex.enquadramento, morada }, avisos: cod === 'cccccccccccccccccccc' ? [{ id: 'antigo1', projeto: cod, tipo: 'aviso', nivel: 'info', titulo: 'Aviso guardado no ficheiro (já não está no ntfy)', texto: 'vem do GitHub', autor: 'Joana', origem: 'revit', data: '2026-11-27T10:00:00Z' }] : [] }, k);
  const ntfy = []; let nid = 0; const alertas = []; let sse = 0;
  const pub = (topic, message) => ntfy.push({ id: 'm' + (++nid), time: Math.floor(Date.now() / 1000), event: 'message', topic, message });
  pub('cf-bbbbbbbbbbbbbbbbbbbb', JSON.stringify(await cifra({ id: 'rv1', projeto: 'bbbbbbbbbbbbbbbbbbbb', tipo: 'aviso', nivel: 'urgente', titulo: 'Infiltração na cobertura — obra parada', texto: 'Vi água no 3.º piso junto à caixa de escada.\nÉ preciso chamar o empreiteiro hoje.', autor: 'Joana (Revit)', origem: 'revit', data: new Date().toISOString() }, k, 'aviso')));
  pub('cf-aaaaaaaaaaaaaaaaaaaa', JSON.stringify(await cifra({ id: 'rv2', projeto: 'aaaaaaaaaaaaaaaaaaaa', tipo: 'aviso', nivel: 'importante', titulo: 'Falta a ficha do INE', texto: '', autor: 'Pedro', origem: 'iphone', data: new Date(Date.now() - 3600e3).toISOString() }, k, 'aviso')));
  pub('cf-aaaaaaaaaaaaaaaaaaaa', JSON.stringify({ formato: 'conforme-aviso', versao: 1, sal: b64(SAL), iv: b64(new Uint8Array(12)), dados: 'bGl4bw==' })); // lixo: deve ser ignorado
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone SE'] });
  await ctx.route('https://api.github.com/**', async r => { const m = r.request().url().match(/p\/([a-z0-9]+)\.json/); if (m && envs[m[1]]) return r.fulfill({ status: 200, headers: { ETag: '"x"', 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(envs[m[1]]) }); r.fulfill({ status: 404, body: '{}' }); });
  await ctx.route('https://ntfy.sh/**', async r => {
    const u = new URL(r.request().url());
    if (r.request().method() === 'POST') { if (u.pathname === '/') alertas.push(JSON.parse(r.request().postData())); else pub(u.pathname.slice(1), r.request().postData()); return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); }
    // ligação contínua (SSE): o simulador responde com uma mensagem e fecha; o navegador volta a ligar
    if (u.pathname.endsWith('/sse')) { sse++; return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/event-stream' }, body: 'retry: 1500\ndata: {"event":"message"}\n\n' }); }
    const tops = u.pathname.split('/')[1].split(',');
    r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, body: ntfy.filter(m => tops.includes(m.topic)).map(m => JSON.stringify(m)).join('\n') + '\n' });
  });
  await ctx.route('https://fonts.**', r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERRO PÁGINA', e.message));
  const ver = async nome => { const r = await p.evaluate(() => { const W = document.documentElement.clientWidth, out = []; document.querySelectorAll('body *').forEach(el => { if (el.closest('.seg') || (el.closest('svg') && el.tagName !== 'svg')) return; // o desenho é cortado pelo próprio SVG
 const b = el.getBoundingClientRect(); if (b.width && getComputedStyle(el).visibility !== 'hidden' && (b.right > W + 0.5 || b.left < -0.5)) out.push(el.tagName + '.' + el.className + ' ' + Math.round(b.left) + '..' + Math.round(b.right)); }); return { W, sw: document.documentElement.scrollWidth, out: out.slice(0, 5) }; }); console.log('layout', nome, r.out.length ? JSON.stringify(r) : 'ok'); };
  for (const [cod] of PROJ) {
    await p.goto('about:blank'); await p.goto('http://localhost:8123/#p=' + cod); await p.waitForTimeout(500);
    await p.fill('#ligSenha', SENHA); await p.click('#fligar button[type=submit]'); await p.waitForTimeout(800);
  }
  await p.goto('http://localhost:8123/'); await p.waitForTimeout(1500);
  console.log('badge', await p.textContent('.badge').catch(() => '(sem)'));
  await ver('projetos'); await p.screenshot({ path: OUT + '/a-projetos.png' });
  await p.click('[data-tab=avisos]'); await p.waitForTimeout(300);
  await ver('avisos'); await p.screenshot({ path: OUT + '/a-avisos.png', fullPage: true });
  console.log('grupos', await p.$$eval('.av-gn', e => e.map(x => x.textContent)));
  console.log('avisos', await p.$$eval('.av-t', e => e.map(x => x.textContent)));
  await p.click('[data-avfiltro=todas]'); await p.waitForTimeout(200);
  console.log('todas', await p.$$eval('.av-t', e => e.map(x => x.textContent)));
  // reportar
  await p.click('[data-reportar]'); await p.waitForTimeout(300);
  await ver('folha'); await p.screenshot({ path: OUT + '/a-reportar.png' });
  await p.selectOption('#repProj', 'r-cccccccccccccccccccc');
  await p.click('[data-nivel=urgente]');
  await p.fill('#repTit', 'Andaime instável na fachada'); await p.fill('#repTxt', 'Fotografei; travar antes de segunda.'); await p.fill('#repNome', 'Rita');
  await p.click('#freportar button[type=submit]'); await p.waitForTimeout(1200);
  console.log('toast', await p.textContent('#toast'));
  const ult = ntfy[ntfy.length - 1]; const env = JSON.parse(ult.message);
  const claro = JSON.parse(new TextDecoder().decode(await C.subtle.decrypt({ name: 'AES-GCM', iv: de(env.iv) }, k, de(env.dados))));
  console.log('ntfy recebeu', ult.topic, claro.titulo, claro.nivel, claro.autor, 'cifrado:', !ult.message.includes('Andaime'));
  console.log('alerta iPhone', JSON.stringify(alertas[alertas.length - 1]));
  // tempo real: uma mensagem nova chega sem esperar pelo minuto
  pub('cf-bbbbbbbbbbbbbbbbbbbb', JSON.stringify(await cifra({ id: 'rt1', projeto: 'bbbbbbbbbbbbbbbbbbbb', tipo: 'aviso', nivel: 'importante', titulo: 'Chegou em tempo real', texto: '', autor: 'Revit', origem: 'revit', data: new Date().toISOString() }, k, 'aviso')));
  await p.waitForTimeout(4000);
  console.log('ligações sse', sse, '| tempo real', (await p.$$eval('.av-t', e => e.map(x => x.textContent))).includes('Chegou em tempo real'));
  // resolver o urgente do projeto b
  await p.click('[data-avfiltro=abertas]'); await p.waitForTimeout(200);
  await p.click('[data-aviso=rv1]'); await p.waitForTimeout(200);
  await p.screenshot({ path: OUT + '/a-aberto.png', fullPage: true });
  await p.click('[data-resolver=rv1]'); await p.waitForTimeout(800);
  console.log('após resolver', await p.$$eval('.av-t', e => e.map(x => x.textContent)));
  // projeto: separador Avisos
  await p.click('[data-tab=projetos]'); await p.waitForTimeout(200);
  await p.click('[data-proj="r-bbbbbbbbbbbbbbbbbbbb"]'); await p.waitForTimeout(200);
  await ver('projeto-resumo'); await p.screenshot({ path: OUT + '/a-proj.png' });
  await p.click('[data-seg=avisos]'); await p.waitForTimeout(200);
  await ver('projeto-avisos'); await p.screenshot({ path: OUT + '/a-proj-avisos.png', fullPage: true });
  console.log('tópico iPhone', await p.$eval('.tel-row code', e => e.textContent));
  for (const t of ['morada', 'leg', 'ficheiros']) { await p.click(`[data-tab=${t}]`); await p.waitForTimeout(300); await ver(t); }
  // persistência: recarregar e ver que o resolvido continua
  await p.reload(); await p.waitForTimeout(1500);
  console.log('badge após recarregar', await p.textContent('.badge').catch(() => '(sem)'));
  await require('./teste-chave-antiga.js')(p, SENHA, b64(SAL));
  await b.close();
})();
