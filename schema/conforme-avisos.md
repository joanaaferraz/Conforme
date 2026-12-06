# Notificações («avisos») de um projeto

Quem tem o QR Code e a senha de um projeto pode reportar uma situação, no iPhone (separador **Avisos**) ou no Revit
(separador **12 Notificações** do painel, plugin 0.7.22). Todos os outros recebem-na.

## Transporte

- [ntfy.sh](https://ntfy.sh), serviço público de mensagens, sem conta. Tópico do projeto: `cf-<código>` (o código do QR Code).
- Enviar: `POST https://ntfy.sh/cf-<código>` com o envelope abaixo como corpo (texto).
- Receber: `GET https://ntfy.sh/cf-<c1>,cf-<c2>,…/json?poll=1&since=12h` (vários projetos num só pedido, uma mensagem JSON por linha).
- O ntfy.sh guarda as mensagens **12 horas**. Para não se perderem:
  - a app guarda-as no telemóvel (IndexedDB, dentro do projeto);
  - o plugin guarda-as no PC e junta-as ao ficheiro do projeto aberto (campo `avisos`), que vai para o OneDrive e, cifrado, para o GitHub. Quem ler o QR Code mais tarde recebe-as daí.

## Envelope (o que passa no ntfy)

```json
{ "formato": "conforme-aviso", "versao": 1, "sal": "<o mesmo sal do projeto>", "iv": "<12 bytes, base64>", "dados": "<AES-GCM-256, base64>" }
```

A chave é a do projeto (PBKDF2-SHA256 da senha com o `sal`, ver `conforme-cifrado.md`). Uma mensagem que não abra com a chave
(lixo, ou de uma senha antiga) é ignorada; por isso só quem tem a senha consegue publicar um aviso válido.

## Conteúdo decifrado

```json
{ "id": "<12 caracteres aleatórios>", "projeto": "<código>", "tipo": "aviso", "nivel": "urgente | importante | info",
  "titulo": "…", "texto": "…", "autor": "Rita", "origem": "iphone | revit", "data": "2026-11-28T17:53:00.000Z" }
```

Marcar como resolvida é outra mensagem: `"tipo": "resolvida", "ref": "<id do aviso>"` (com `autor` e `data`).
O campo `avisos` do ficheiro do projeto é a lista destas mensagens já decifradas (avisos e marcações), as mais recentes primeiro (no máximo 300).

«Lida» é só de cada aparelho (não se partilha). Implementações: `app/js/core/avisos.js` (app) e `ui/notificacoes.js` (plugin, fora deste repositório).

## Tempo real e alertas no iPhone (app 0.3.1, plugin 0.7.25)

- Com a app (ou o painel do Revit) aberta, há uma ligação contínua a `https://ntfy.sh/<tópicos>/sse`. Quando chega uma mensagem, a app vai buscar as últimas 12 h como antes (`/json?poll=1`). O pedido de minuto a minuto continua, como reserva.
- Cada aviso novo (não as marcações «resolvida») manda também um alerta **em claro mas genérico** para o tópico `cf-<código>-iphone`, publicado em JSON na raiz do ntfy:
  `{topic, title:'Conforme', message:'Notificação URGENTE|importante|informativa nova num projeto…', priority:5|4|3, tags, click:<endereço da app>}`.
  Não leva o nome do projeto, o assunto nem o texto. Quem quiser que o iPhone toque subscreve esse tópico na app gratuita ntfy.

## Anexos: fotografias e PDF (app 0.5.0, plugin 0.7.29)

Um aviso pode levar até 4 anexos (fotografias, reduzidas a 2048 px em JPEG, ou PDF), até 10 MB cada. Cada ficheiro é cifrado com a chave do projeto (AES-GCM, `iv` próprio) antes de sair do aparelho. O aviso leva a descrição:

```json
"anexos": [{ "id": "<12 caracteres>", "nome": "IMG_0001.jpg", "tipo": "image/jpeg | application/pdf", "tamanho": 26962,
             "iv": "<12 bytes, base64>", "gh": true, "url": "https://ntfy.sh/file/… (só se foi pelo ntfy)" }]
```

Onde fica o ficheiro cifrado:

- **Com a chave do GitHub no aparelho** (`gh: true`): ramo do projeto (por omissão `dados`), em `<pasta>/<código>-anexos/<id>.bin`. Fica para sempre.
- **Sem chave**: `PUT https://ntfy.sh/cf-<código>-anexos?filename=<id>.bin` e o aviso leva o `url` devolvido. O ntfy.sh só guarda ficheiros **3 horas** (até 15 MB). O plugin (0.7.29), com o Revit aberto, copia-os nesse tempo para o mesmo caminho do GitHub.

Para abrir, tenta-se `raw.githubusercontent.com/<repo>/<ramo>/<caminho>`, depois a API do GitHub (para os acabados de enviar) e, por fim, o `url` do ntfy.
