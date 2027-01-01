# Conforme · app para iPhone

Web app que leva para o telemóvel o que o plugin **Conforme para Revit** recolhe num projeto, e que consulta, a partir de uma morada de Lisboa, condicionantes, requisitos e legislação aplicável.

**Abrir no iPhone:** https://joanaaferraz.github.io/Conforme/ → no Safari, Partilhar › **Adicionar ao ecrã principal**.

## O que faz

| Separador | O quê | De onde vêm os dados |
| --- | --- | --- |
| Projetos | Resumo, lote, verificação de normas, medições e documentos de cada projeto; atualizam-se sozinhos | Projetos cifrados que o plugin envia para o ramo `dados` (ligados por QR Code + senha), ou ficheiros `.conforme.json` em `OneDrive\Conforme\Telemóvel` |
| Avisos | Notificações de todos os projetos ligados: o que há de novo e urgente em cada um, «Reportar uma situação» e «Marcar como resolvida». Chegam a todos os que têm o QR Code e a senha, no iPhone e no painel do Revit | ntfy.sh (mensagens cifradas com a chave do projeto) + campo `avisos` do ficheiro do projeto. Ver `schema/conforme-avisos.md` |
| Morada | Morada → coordenadas → camadas da CML no ponto → requisitos e legislação | ArcGIS World Geocoder / Nominatim, dados abertos da CML (incl. riscos do PDM), `regras.json` e tabela de legislação do plugin |
| Legislação | Tabela de legislação do Conforme, com pesquisa e ligações ao DR | `app/data/legislacao.json` (da tabela de legislação do plugin 0.7.46) |
| Ficheiros | Abrir ou atualizar projetos | App Ficheiros do iPhone (OneDrive) |

## Estrutura

```
app/                  a web app (sem passo de compilação)
  js/core/            lógica sem interface: formato do ficheiro, consulta por morada, legislação, planta, armazenamento
  js/main.js          interface
  js/config.js        servidores externos e camadas consultadas
  data/               legislação e regras (cópias dos ficheiros do plugin) e um projeto de exemplo
schema/               formato do ficheiro .conforme.json (versão 1) e do projeto cifrado
vendor/ (em app/)     jsQR 1.4.0 (Apache-2.0), para ler QR Codes
docs/                 como passar a app nativa e notas sobre a consulta por morada
capacitor.config.json para gerar o projeto iOS nativo (ver docs/NATIVO.md)
```

O código do plugin não está neste repositório (o repositório é público).

## Acompanhar uma versão nova do plugin

As medições, as verificações e o lote vêm no ficheiro de cada projeto: a app mostra o que o plugin calculou. A legislação e as regras da consulta por morada são cópias, e atualizam-se a partir do plugin descompactado:

```
node ferramentas/atualizar-dados.js <pasta ui do plugin>
```

Depois, mudar `PLUGIN_DADOS` e `VERSAO_APP` em `app/js/config.js` e `VERSAO` em `app/sw.js`. Se um projeto vier de um plugin mais recente do que `PLUGIN_DADOS`, a app avisa no Resumo.

## Testar no computador

```
npm run servir        # abre em http://localhost:8080
```
