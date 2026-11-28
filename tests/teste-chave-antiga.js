// Projeto ligado antes da 0.3.0 (chave só para ler): ao reportar, a app pede a senha uma vez.
module.exports = async (p, SENHA, SAL) => {
  await p.evaluate(async ({ SENHA, SAL }) => {
    const db = await new Promise(ok => { const r = indexedDB.open('conforme', 1); r.onsuccess = () => ok(r.result); });
    const reg = await new Promise(ok => { const r = db.transaction('projetos').objectStore('projetos').get('r-aaaaaaaaaaaaaaaaaaaa'); r.onsuccess = () => ok(r.result); });
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(SENHA), 'PBKDF2', false, ['deriveKey']);
    reg.remoto.chave.chave = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(SAL), c => c.charCodeAt(0)), iterations: 1000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    await new Promise(ok => { const t = db.transaction('projetos', 'readwrite'); t.objectStore('projetos').put(reg); t.oncomplete = ok; });
  }, { SENHA, SAL });
  await p.reload(); await p.waitForTimeout(1200);
  await p.click('[data-tab=avisos]'); await p.click('[data-reportar]'); await p.waitForTimeout(300);
  await p.selectOption('#repProj', 'r-aaaaaaaaaaaaaaaaaaaa'); await p.waitForTimeout(200);
  console.log('pede senha (chave antiga):', !!(await p.$('#repSenha')));
  await p.fill('#repTit', 'Teste chave antiga'); await p.fill('#repSenha', 'errada');
  await p.click('#freportar button[type=submit]'); await p.waitForTimeout(800);
  console.log('senha errada →', await p.textContent('.sheet .err').catch(() => '(sem erro)'));
  await p.fill('#repSenha', SENHA); await p.click('#freportar button[type=submit]'); await p.waitForTimeout(1200);
  console.log('senha certa →', await p.textContent('#toast'));
  await p.click('[data-reportar]'); await p.waitForTimeout(200); await p.selectOption('#repProj', 'r-aaaaaaaaaaaaaaaaaaaa'); await p.waitForTimeout(200);
  console.log('volta a pedir senha:', !!(await p.$('#repSenha')));
  await p.click('[data-fechar]');
};
