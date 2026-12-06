// Notificações («avisos») de um projeto: quem tem o QR Code e a senha pode reportar uma situação
// e todos os outros recebem-na, no iPhone e no painel do Revit. Sem interface.
//
// Transporte: ntfy.sh (serviço público de mensagens, sem conta). Cada projeto tem um tópico «cf-<código>».
// O conteúdo vai sempre CIFRADO com a chave do projeto (a mesma senha do QR Code), por isso o ntfy só vê
// letras sem sentido, e uma mensagem que não abra com a chave é ignorada (ninguém sem a senha consegue
// publicar um aviso válido). O ntfy guarda as mensagens 12 horas; o plugin junta-as ao ficheiro do projeto
// (campo «avisos»), que fica no GitHub, e a app guarda-as no telemóvel. Ver schema/conforme-avisos.md.
import { AVISOS, APP_URL } from '../config.js';
import { limparLista as limparAnexos } from './anexos.js';

const b64 = {
  de: s => Uint8Array.from(atob(s), c => c.charCodeAt(0)),
  para: u => { let s = ''; const a = new Uint8Array(u); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); },
};
export const NIVEIS = [['urgente', 'Urgente'], ['importante', 'Importante'], ['info', 'Informação']];
export const nivelValido = n => NIVEIS.some(([k]) => k === n) ? n : 'info';
export const topico = codigo => 'cf-' + codigo;
// tópico do alerta genérico para a app ntfy do iPhone (o telemóvel toca mesmo com a Conforme fechada)
export const topicoTelemovel = codigo => 'cf-' + codigo + '-iphone';
const ALERTA = { urgente: [5, 'URGENTE', 'rotating_light'], importante: [4, 'importante', 'warning'], info: [3, 'informativa', 'information_source'] };
export const novoId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghijklmnopqrstuvwxyz234567'[b & 31]).join('');

const txt = (v, max) => String(v == null ? '' : v).slice(0, max);

/** Limpa um aviso (de um ficheiro ou de uma mensagem decifrada). Devolve null se não servir. */
export function limpar(a, codigo) {
  if (!a || typeof a !== 'object' || !a.id || (a.projeto && codigo && a.projeto !== codigo)) return null;
  const tipo = a.tipo === 'resolvida' ? 'resolvida' : 'aviso';
  const d = new Date(a.data); if (isNaN(d)) return null;
  return {
    id: txt(a.id, 40), projeto: txt(a.projeto || codigo, 40), tipo, ref: tipo === 'resolvida' ? txt(a.ref, 40) : '',
    nivel: nivelValido(a.nivel), titulo: txt(a.titulo, 140), texto: txt(a.texto, 2000),
    autor: txt(a.autor, 60), origem: a.origem === 'revit' ? 'revit' : 'iphone', data: d.toISOString(),
    anexos: tipo === 'aviso' ? limparAnexos(a.anexos) : [],
  };
}

/** Junta listas de avisos (sem repetidos) e aplica as marcações «resolvida». Mais recentes primeiro. */
export function juntar(...listas) {
  const porId = new Map();
  for (const l of listas) for (const a of (l || [])) if (a && a.id && !porId.has(a.id)) porId.set(a.id, a);
  const todos = [...porId.values()];
  const resol = new Map();
  for (const r of todos) if (r.tipo === 'resolvida' && r.ref) resol.set(r.ref, r);
  return todos.filter(a => a.tipo === 'aviso')
    .map(a => ({ ...a, resolvida: resol.has(a.id) ? { autor: resol.get(a.id).autor, data: resol.get(a.id).data } : null }))
    .sort((x, y) => y.data.localeCompare(x.data));
}
/** Lista «em bruto» (avisos + marcações), para guardar e voltar a juntar mais tarde. */
export function bruto(...listas) {
  const porId = new Map();
  for (const l of listas) for (const a of (l || [])) if (a && a.id && !porId.has(a.id)) porId.set(a.id, a);
  return [...porId.values()].sort((x, y) => y.data.localeCompare(x.data)).slice(0, AVISOS.maximo);
}

/* ---------- cifra (mesma chave do projeto) ---------- */
export async function cifrarAviso(aviso, chave, sal) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(JSON.stringify(aviso)));
  return { formato: 'conforme-aviso', versao: 1, sal, iv: b64.para(iv), dados: b64.para(dados) };
}
export async function decifrarAviso(env, chave, codigo) {
  try {
    if (!env || env.formato !== 'conforme-aviso' || env.versao !== 1) return null;
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.de(env.iv) }, chave, b64.de(env.dados));
    return limpar(JSON.parse(new TextDecoder().decode(claro)), codigo);
  } catch { return null; } // mensagem de quem não tem a senha, ou de uma senha antiga: ignora
}

/* ---------- ntfy ---------- */
/** Publica um aviso cifrado no tópico do projeto. */
export async function publicar(codigo, env) {
  // corpo em texto simples: o pedido não precisa de autorização prévia do navegador (CORS)
  const r = await fetch(`${AVISOS.servidor}/${topico(codigo)}`, { method: 'POST', body: JSON.stringify(env) });
  if (!r.ok) throw new Error(r.status === 429 ? 'demasiados envios seguidos; tenta daqui a um minuto' : `o serviço de notificações respondeu ${r.status}`);
}

/**
 * Alerta genérico para quem subscreveu o tópico na app ntfy do iPhone. Não leva o nome do projeto nem o texto
 * (esses só se leem cifrados, na Conforme); tocar no alerta abre a app. Se falhar, não faz mal.
 */
export function alertarTelemovel(codigo, nivel) {
  const [prioridade, nome, tag] = ALERTA[nivel] || ALERTA.info;
  return fetch(`${AVISOS.servidor}/`, { method: 'POST', body: JSON.stringify({ topic: topicoTelemovel(codigo), title: 'Conforme', message: `Notificação ${nome} nova num projeto. Toca para abrir a app Conforme.`, priority: prioridade, tags: [tag], click: APP_URL }) }).catch(() => {});
}

/**
 * Ligação contínua ao ntfy: chama aoChegar() logo que chega uma mensagem a um dos tópicos.
 * Devolve uma função para fechar a ligação.
 */
export function ouvir(codigos, aoChegar) {
  if (typeof EventSource === 'undefined' || !codigos.length) return () => {};
  const fontes = [];
  for (let i = 0; i < codigos.length; i += 30) {
    try { const f = new EventSource(`${AVISOS.servidor}/${codigos.slice(i, i + 30).map(topico).join(',')}/sse`); f.onmessage = () => aoChegar(); fontes.push(f); } catch { }
  }
  return () => fontes.forEach(f => { try { f.close(); } catch { } });
}

/**
 * Vai buscar as mensagens das últimas 12 horas de vários projetos num só pedido.
 * Devolve Map codigo → [envelopes].
 */
export async function buscar(codigos) {
  const res = new Map();
  if (!codigos.length) return res;
  // o ntfy aceita vários tópicos separados por vírgulas; em grupos de 30 para o endereço não ficar enorme
  for (let i = 0; i < codigos.length; i += 30) {
    const grupo = codigos.slice(i, i + 30);
    const r = await fetch(`${AVISOS.servidor}/${grupo.map(topico).join(',')}/json?poll=1&since=${AVISOS.desde}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`o serviço de notificações respondeu ${r.status}`);
    for (const linha of (await r.text()).split('\n')) {
      if (!linha.trim()) continue;
      let m; try { m = JSON.parse(linha); } catch { continue; }
      if (m.event !== 'message' || !m.topic || !m.message) continue;
      const cod = m.topic.replace(/^cf-/, '');
      let env; try { env = JSON.parse(m.message); } catch { continue; }
      if (!res.has(cod)) res.set(cod, []);
      res.get(cod).push(env);
    }
  }
  return res;
}
