// Verificações de normas organizadas como no 07 Modelo do painel do Revit (plugin 0.7.35 e seguintes):
// por resultado e, dentro de cada resultado, por tema. Sem interface.

export const GRUPOS = [['fail', 'Não cumpre'], ['warn', 'Inconclusiva'], ['ok', 'Cumpre'], ['skip', 'Não verificada']];

// tema, regras (id em data/regras.json) e, à falta do id, o que procurar no artigo ou no diploma.
// O ficheiro não traz o id da regra: encontra-se pelo título. Ficheiros de versões anteriores seguem pelo artigo.
const TEMAS = [
  ['Habitabilidade · RGEU', /^(pe-direito|areas-compartimentos|dimensoes|area-bruta-fogo|iluminacao|instalacoes-sanitarias)$/, /RGEU|38 ?382/],
  ['Acessibilidades · DL 163/2006', /^(portas|escadas-degraus|manobra-rotacao|percurso-acessivel|acesso-vertical)$/, /163\/2006/],
  ['Segurança contra incêndio', /^(scie-categoria|reacao-fogo)$/, /SCIE|220\/2008|1532\/2008/],
  ['Ruído e acústica', /^(acustica|ruido-fachada)$/, /RRAE|RGR|129\/2002|9\/2007/],
  ['Lote, PDM e servidões', /^(estacionamento|zep|aeronautica|implantacao-existente|frente-edificada|profundidade-empena|indice-edificabilidade|afastamentos|arqueologia|servidao-militar|inundacoes)$/, /PDM|11622\/2012|2078\/1955|servid/i],
  ['Térmica e energia', /^reh$/, /REH|SCE|101-D\/2020/],
  ['Estruturas e especialidades', /^(estrutura-materiais|redes-aguas|eletricidade|ited|gas|carregamento-ve)$/, /NP EN|Euroc|23\/95|96\/2017|123\/2009|97\/2017|93\/2025/],
];
const OUTRAS = 'Outras verificações';

export function temaDe(v, regras = []) {
  const r = regras.find(x => x.titulo === v.titulo);
  const t = (r && TEMAS.find(x => x[1].test(r.id))) || TEMAS.find(x => x[2].test(v.artigo)) || TEMAS.find(x => x[2].test(v.leg));
  return t ? t[0] : OUTRAS;
}

/** [{ estado, nome, total, temas: [{ tema, itens: [[verificação, índice no ficheiro]] }] }] — só os grupos com verificações. */
export function agruparVerificacoes(lista, regras = []) {
  return GRUPOS.map(([estado, nome]) => {
    const temas = [];
    lista.forEach((v, i) => {
      if (v.estado !== estado) return;
      const tema = temaDe(v, regras);
      let g = temas.find(x => x.tema === tema);
      if (!g) temas.push(g = { tema, itens: [] });
      g.itens.push([v, i]);
    });
    // nas falhas fica a ordem do Revit (a dos números das marcas no desenho); nas outras, a ordem dos temas
    const ord = t => { const i = TEMAS.findIndex(x => x[0] === t); return i < 0 ? 99 : i; };
    if (estado !== 'fail') temas.sort((a, b) => ord(a.tema) - ord(b.tema));
    return { estado, nome, total: temas.reduce((t, g) => t + g.itens.length, 0), temas };
  }).filter(g => g.total);
}

/** Primeira frase do texto da verificação, para a lista; «art. 66.º» não conta como fim de frase. */
export function resumo(v) {
  const d = String(v.detalhe || '').trim();
  const m = d.match(/^.*?[.!?](?=\s+[A-ZÀ-Ú«(]|$)/s);
  const s = m ? m[0] : d;
  return s.length > 180 ? s.slice(0, 177).trimEnd() + '…' : s;
}

/** Separa a nota que o plugin 0.7.44 junta no fim do texto (mínimos alternativos para edifícios existentes). */
export function separarNota(detalhe) {
  const d = String(detalhe || ''), i = d.lastIndexOf(' Nota: ');
  return i < 0 ? { texto: d, nota: '' } : { texto: d.slice(0, i).trim(), nota: d.slice(i + 7).trim() };
}
