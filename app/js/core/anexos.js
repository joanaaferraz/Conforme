// Anexos (fotografias e PDF) dos avisos. Sem interface. Ver schema/conforme-avisos.md.
//
// Cada ficheiro é cifrado com a chave do projeto (AES-GCM, iv próprio) antes de sair do telemóvel.
// Onde fica:
//  · com a chave do GitHub neste aparelho: no ramo «dados» do repositório do projeto, em <pasta>/<código>-anexos/<id>.bin
//    (para sempre; o conteúdo continua cifrado);
//  · sem chave: no ntfy.sh, tópico «cf-<código>-anexos», que só o guarda 3 horas. O plugin do Revit (0.7.29),
//    se estiver aberto nesse tempo, copia-o para o mesmo caminho do GitHub.
// Para abrir, tenta primeiro o GitHub e depois o ntfy.
import { AVISOS } from '../config.js';

export const ANEXOS = {
  maximo: 4,                 // ficheiros por aviso
  maxBytes: 10 * 1024 * 1024, // por ficheiro, depois de reduzir as fotografias
  ladoFoto: 2048,            // lado maior das fotografias, em píxeis
  qualidade: 0.82,           // JPEG
  horasNtfy: 3,              // quanto tempo o ntfy.sh guarda um ficheiro
};
const TIPOS = { 'application/pdf': 'pdf', 'image/jpeg': 'foto', 'image/png': 'foto', 'image/heic': 'foto', 'image/heif': 'foto', 'image/webp': 'foto', 'image/gif': 'foto' };
const ID = /^[a-z2-7]{12}$/;
const txt = (v, max) => String(v == null ? '' : v).slice(0, max);
const b64 = {
  de: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
  para: u => { let s = ''; const a = new Uint8Array(u); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); },
};
export const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');
export const eFoto = a => /^image\//.test(a.tipo);
export function tamanhoTxt(n) { return n >= 1048576 ? (n / 1048576).toLocaleString('pt-PT', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

/** Limpa a lista de anexos de um aviso (vinda de uma mensagem ou do ficheiro do projeto). */
export function limparLista(l) {
  if (!Array.isArray(l)) return [];
  return l.filter(a => a && ID.test(a.id) && TIPOS[a.tipo] && typeof a.iv === 'string' && a.iv.length <= 24).slice(0, ANEXOS.maximo).map(a => ({
    id: a.id, nome: txt(a.nome, 120) || 'anexo', tipo: a.tipo, tamanho: Math.max(0, +a.tamanho || 0), iv: a.iv,
    url: /^https:\/\/ntfy\.sh\/file\/[A-Za-z0-9_.-]+$/.test(a.url || '') ? a.url : '', gh: !!a.gh,
  }));
}

/** Prepara um ficheiro escolhido: reduz as fotografias e confirma o tipo e o tamanho. Devolve { nome, tipo, bytes }. */
export async function preparar(f) {
  const tipo = f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : '');
  if (!TIPOS[tipo]) throw new Error(`«${f.name}»: só se podem anexar fotografias e PDF.`);
  if (TIPOS[tipo] === 'foto') {
    try { return await reduzir(f); }
    catch { if (tipo === 'image/heic' || tipo === 'image/heif') throw new Error(`«${f.name}»: não foi possível ler esta fotografia.`); }
  }
  if (f.size > ANEXOS.maxBytes) throw new Error(`«${f.name}» tem ${tamanhoTxt(f.size)}; o máximo é ${tamanhoTxt(ANEXOS.maxBytes)}.`);
  return { nome: f.name || 'anexo', tipo, bytes: new Uint8Array(await f.arrayBuffer()) };
}
async function reduzir(f) {
  const img = await createImageBitmap(f, { imageOrientation: 'from-image' });
  const k = Math.min(1, ANEXOS.ladoFoto / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((ok, erro) => c.toBlob(b => (b ? ok(b) : erro(new Error('sem imagem'))), 'image/jpeg', ANEXOS.qualidade));
  if (blob.size > ANEXOS.maxBytes) throw new Error(`«${f.name}» continua acima de ${tamanhoTxt(ANEXOS.maxBytes)} depois de reduzida.`);
  return { nome: (f.name || 'fotografia').replace(/\.[a-z0-9]+$/i, '') + '.jpg', tipo: 'image/jpeg', bytes: new Uint8Array(await blob.arrayBuffer()) };
}

/* ---------- onde fica ---------- */
export const topicoAnexos = codigo => 'cf-' + codigo + '-anexos';
export const caminho = (local, codigo, id) => `${local.pasta ? local.pasta + '/' : ''}${codigo}-anexos/${id}.bin`;
const urlRaw = (local, codigo, id) => `https://raw.githubusercontent.com/${local.repo}/${local.ramo}/${caminho(local, codigo, id)}`;
const urlApi = (local, codigo, id) => `https://api.github.com/repos/${local.repo}/contents/${caminho(local, codigo, id)}`;

/** Confirma que a chave do GitHub pode escrever no repositório do projeto. */
export async function testarChave(token, local) {
  const r = await fetch(`https://api.github.com/repos/${local.repo}`, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token } });
  if (r.status === 401) throw new Error('a chave do GitHub não é válida ou expirou');
  if (!r.ok) throw new Error(`a chave não tem acesso ao repositório ${local.repo}`);
  const j = await r.json();
  if (j.permissions && j.permissions.push === false) throw new Error(`a chave só pode ler o repositório ${local.repo}; precisa de «Contents: Read and write»`);
  return true;
}

/** Cifra e envia um anexo. Devolve a descrição que vai dentro do aviso. */
export async function enviar(f, { chave, codigo, local, token }) {
  const id = novoId(), iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, f.bytes));
  const a = { id, nome: f.nome, tipo: f.tipo, tamanho: f.bytes.length, iv: b64.para(iv), url: '', gh: false };
  let erroGh = null;
  if (token) {
    try {
      const r = await fetch(urlApi(local, codigo, id), { method: 'PUT', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ message: 'Anexo de um aviso', branch: local.ramo, content: b64.para(cifrado) }) });
      if (!r.ok) throw new Error(r.status === 401 ? 'chave do GitHub inválida' : `GitHub ${r.status}`);
      a.gh = true; return a;
    } catch (e) { erroGh = e; } // sem rede para o GitHub ou chave sem acesso: segue pelo ntfy
  }
  const r = await fetch(`${AVISOS.servidor}/${topicoAnexos(codigo)}?filename=${id}.bin`, { method: 'PUT', body: new Blob([cifrado]) });
  if (!r.ok) throw new Error(r.status === 413 ? `«${f.nome}» é grande demais para o serviço de notificações` : `o serviço de notificações respondeu ${r.status}` + (erroGh ? ` (e o GitHub: ${erroGh.message})` : ''));
  const j = await r.json();
  if (!j.attachment || !j.attachment.url) throw new Error('o serviço de notificações não guardou o ficheiro');
  a.url = j.attachment.url;
  return a;
}

/** Vai buscar e decifra um anexo. Devolve um Blob. */
export async function obter(a, { chave, codigo, local }) {
  // raw (sem limite de pedidos, mas com até 5 min de atraso), API do GitHub (logo a seguir ao envio) e, por fim, o ntfy
  const fontes = [[urlRaw(local, codigo, a.id) + (a.gh ? '' : `?t=${Date.now()}`), {}],
    [`${urlApi(local, codigo, a.id)}?ref=${encodeURIComponent(local.ramo)}`, { headers: { Accept: 'application/vnd.github.raw+json' } }]];
  if (a.url) fontes.push([a.url, {}]);
  let bytes = null;
  for (const [u, op] of fontes) {
    try { const r = await fetch(u, { cache: 'no-store', ...op }); if (r.ok) { bytes = await r.arrayBuffer(); break; } } catch { }
  }
  if (!bytes) {
    throw new Error(a.gh ? 'Não foi possível descarregar o anexo. Sem ligação à internet?'
      : 'Este anexo já não está disponível: o serviço de notificações só o guarda 3 horas e o Revit não estava aberto para o guardar.');
  }
  let claro;
  try { claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.de(a.iv) }, chave, bytes); }
  catch { throw new Error('Não foi possível abrir o anexo com a senha deste projeto.'); }
  return new Blob([claro], { type: a.tipo });
}
