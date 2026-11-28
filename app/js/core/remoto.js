// Projetos que o plugin envia cifrados para o GitHub (ramo «dados»). Sem interface.
import { REMOTO } from '../config.js';
import { eEnvelope, chaveDe, decifrar } from './cifra.js';

export const codigoValido = c => /^[a-z0-9]{16,40}$/.test(String(c || ''));

/** Código do projeto a partir do que o QR Code tem (endereço com #p=… ou só o código). */
export function codigoDe(texto) {
  const s = String(texto || '').trim();
  const m = s.match(/[#&?]p=([a-z0-9]+)/i);
  const c = (m ? m[1] : s).toLowerCase();
  return codigoValido(c) ? c : null;
}

const PADRAO = { repo: 'joanaaferraz/Conforme', ramo: REMOTO.ramo, pasta: 'p' };
const seguro = { repo: v => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(v), ramo: v => /^[A-Za-z0-9_./-]{1,100}$/.test(v) && !v.includes('..'), pasta: v => /^[A-Za-z0-9_./-]{0,200}$/.test(v) && !v.includes('..') };

/** Onde está o projeto no GitHub (o QR Code pode trazer r=dono/repositório, b=ramo, d=pasta; senão usa o padrão). */
export function localDe(texto) {
  const s = String(texto || ''), i = s.indexOf('#'), q = new URLSearchParams(i >= 0 ? s.slice(i + 1) : '');
  const l = { ...PADRAO };
  for (const [k, c] of [['r', 'repo'], ['b', 'ramo'], ['d', 'pasta']]) { const v = q.get(k); if (v != null && seguro[c](v)) l[c] = v.replace(/^\/+|\/+$/g, ''); }
  return l;
}
const urlApi = (l, c) => `https://api.github.com/repos/${l.repo}/contents/${l.pasta ? l.pasta + '/' : ''}${c}.json?ref=${encodeURIComponent(l.ramo)}`;
const urlRaw = (l, c) => `https://raw.githubusercontent.com/${l.repo}/${l.ramo}/${l.pasta ? l.pasta + '/' : ''}${c}.json`;

/**
 * Vai buscar o envelope cifrado. Com etag, devolve null se não mudou (304 — não gasta o limite de pedidos do GitHub).
 * Devolve { env, etag } ou null. Lança Error com .estado = 404 se o projeto não existe.
 */
export async function buscar(codigo, etag, local = PADRAO) {
  let r;
  try {
    r = await fetch(urlApi(local, codigo), {
      cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json', ...(etag ? { 'If-None-Match': etag } : {}) },
    });
  } catch { r = null; }
  if (r && r.status === 304) return null;
  if (r && r.ok) return { env: await r.json(), etag: r.headers.get('ETag') || '' };
  if (r && r.status === 404) { const e = new Error('Projeto não encontrado. Envia-o primeiro a partir do Revit.'); e.estado = 404; throw e; }
  // limite de pedidos da API ou sem resposta: tenta a cópia «raw» (pode ter até 5 minutos de atraso)
  const r2 = await fetch(`${urlRaw(local, codigo)}?t=${Date.now()}`, { cache: 'no-store' });
  if (r2.status === 404) { const e = new Error('Projeto não encontrado.'); e.estado = 404; throw e; }
  if (!r2.ok) throw new Error(`GitHub respondeu ${r2.status}`);
  return { env: await r2.json(), etag: etag || '' };
}

/** Abre um envelope: com a chave guardada, ou com a senha (e então devolve a chave nova para guardar). */
export async function abrir(env, { chave, senha }) {
  if (!eEnvelope(env)) throw new Error('O ficheiro no GitHub não é um projeto cifrado do Conforme.');
  if (!chave || (chave.sal && chave.sal !== env.sal)) {
    if (!senha) { const e = new Error('Precisa da senha'); e.senha = true; throw e; }
    chave = { sal: env.sal, chave: await chaveDe(senha, env) };
  }
  return { texto: await decifrar(env, chave.chave), chave };
}
