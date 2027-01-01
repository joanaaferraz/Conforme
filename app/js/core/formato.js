// Lê e valida um ficheiro .conforme.json gravado pelo plugin (ver schema/conforme.schema.json).
// Devolve sempre o mesmo modelo interno, para a interface não depender dos pormenores do ficheiro.
import { FORMATO } from '../config.js';
import { limpar as limparAviso } from './avisos.js';

export class FormatoInvalido extends Error {}

const txt = v => (v == null ? '' : String(v));
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
const lista = v => (Array.isArray(v) ? v : []);

// 01 Enquadramento (plugin 0.7.40): «-» é um campo por indicar; procedimento e pedido vêm em código
const indicado = v => (txt(v).trim() === '-' ? '' : txt(v));
const PROCEDIMENTO = { PIP1: 'Pedido de informação prévia I', PIP2: 'Pedido de informação prévia II', LIC: 'Licença', CP: 'Comunicação prévia', OUT: 'Comunicação prévia (legislação especial)', INI: 'Início de trabalhos', UTI: 'Utilização e alteração de uso' };
const PEDIDO = { ini: 'Pedido inicial', aperf: 'Aperfeiçoamento do pedido', alt27: 'Alteração à licença', alt83: 'Alteração ao projeto durante a obra', junc: 'Junção de elementos', parcial: 'Licença parcial para a estrutura',
  espec: 'Projetos de especialidade', averb: 'Averbamento ao processo', prorr: 'Prorrogação do prazo', renov: 'Renovação após caducidade', resp: 'Resposta em audiência prévia', outro: 'Outro',
  lic: 'Obra precedida de licença', cp: 'Obra precedida de comunicação prévia', pip: 'Obra isenta na sequência de PIP', '62A': 'Após obra (art. 62.º-A)', '62B': 'Sem obra prévia (art. 62.º-B)' };

export function lerProjeto(texto, nomeFicheiro = '') {
  let j;
  try { j = typeof texto === 'string' ? JSON.parse(texto) : texto; }
  catch { throw new FormatoInvalido('O ficheiro não é JSON. Escolhe um ficheiro .conforme.json gravado pelo plugin.'); }
  if (!j || j.formato !== FORMATO.nome) throw new FormatoInvalido('Este ficheiro não foi gravado pelo Conforme (falta "formato": "conforme").');
  if (!(j.versao >= 1)) throw new FormatoInvalido('Versão do ficheiro desconhecida.');
  if (j.versao > FORMATO.versaoMaxima) throw new FormatoInvalido(`O ficheiro é da versão ${j.versao} e esta app só lê até à ${FORMATO.versaoMaxima}. Actualiza a app.`);

  const e = j.enquadramento || {};
  const m = j.medicoes || null;
  const morada = txt(e.morada) || txt(m && m.moradaProjecto);
  return {
    id: txt(j.id) || (morada || txt(j.modelo) || nomeFicheiro).toLowerCase().replace(/[^a-z0-9à-ú]+/gi, '-'),
    nome: morada || txt(j.modelo) || nomeFicheiro,
    ficheiro: nomeFicheiro,
    exportado: txt(j.exportado),
    plugin: txt(j.plugin),
    modelo: txt(j.modelo),
    exemplo: !!j.exemplo,
    enquadramento: {
      morada, cp: txt(e.cp), localidade: txt(e.localidade), freguesia: txt(e.freguesia),
      uso: [indicado(e.uso), indicado(e.uso2)].filter(Boolean).join(' + '), intervencao: indicado(e.intervencao),
      procedimento: PROCEDIMENTO[e.proc] || indicado(e.proc || e.procedimento), pedido: PEDIDO[e.pedido] || indicado(e.pedido),
      natureza: indicado(e.natureza), tipoHab: indicado(e.tipoHab),
      // campos que no painel estão em «-»: o que depende deles fica a confirmar
      porIndicar: [['uso', 'tipo de utilização'], ['tipoInt', 'tipo de intervenção'], ['natureza', 'natureza da obra'], ['faseP', 'fase processual']].filter(([k]) => txt(e[k]).trim() === '-').map(x => x[1]),
    },
    lote: j.lote && typeof j.lote === 'object' ? j.lote : null,
    medicoes: m ? {
      data: txt(m.data), fase: txt(m.faseMedida),
      resultados: lista(m.resultados).map(r => ({ conceito: txt(r.conceito), valor: num(r.valor), unidade: txt(r.unidade), casas: num(r.casas) ?? 2, provisorio: !!r.provisorio, metodo: txt(r.metodo) })),
      niveis: lista(m.niveis).map(n => ({ nome: txt(n.nome), cota: num(n.cota), area: num(n.areaPavimentos), compartimentos: num(n.compartimentos) ?? 0, acima: !!n.acimaSoleira, conta: n.contaArea !== false })),
      fogos: lista(m.fogos).map(f => ({ fogo: txt(f.fogo), tipologia: txt(f.tipologia), bruta: num(f.areaBruta), util: num(f.areaUtil) })),
      avisos: lista(m.avisos).map(txt), erros: lista(m.erros).map(txt),
    } : null,
    verificacoes: lista(j.verificacoes).map(v => ({
      estado: ({ fail: 'fail', pass: 'ok', ok: 'ok', warn: 'warn', skip: 'skip' })[v.status] || 'skip',
      titulo: txt(v.titulo), meta: txt(v.meta), detalhe: txt(v.detalhe), artigo: txt(v.artigo), leg: txt(v.leg), falhas: lista(v.falhas).map(txt),
    })),
    // notificações juntadas pelo plugin (em bruto: avisos + marcações «resolvida»)
    avisos: lista(j.avisos).map(a => limparAviso(a, txt(j.id))).filter(Boolean),
    documentos: lista(j.documentos).map(d => ({ nome: txt(d.nome), estado: txt(d.estado), nota: txt(d.nota) })),
  };
}

/** Valor de uma medição pelo início do nome do conceito (como o painel do plugin faz). */
export function medicao(p, inicio) {
  const r = p.medicoes && p.medicoes.resultados.find(x => x.conceito.toLowerCase().startsWith(inicio.toLowerCase()));
  return r || null;
}

export function fmtNum(v, casas = 2) {
  return v == null ? '—' : Number(v).toLocaleString('pt-PT', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}
