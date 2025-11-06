# Alert_IA

Alert_IA automatiza a detecção de boletos recebidos por e-mail e envia um resumo formatado via WhatsApp. O serviço consulta periodicamente a caixa de entrada do Gmail, aplica OCR em anexos PDF/imagem, extrai dados críticos (valor, vencimento, linha digitável, beneficiário) e dispara a notificação pelo Twilio.

## Principais recursos
- Polling a cada 60 segundos para e-mails não lidos que contenham boletos.
- Download automático de anexos em PDF ou imagem.
- OCR com Google Cloud Vision (fallback para Tesseract + pdf-parse).
- Parser da linha digitável com validação de dígito verificador, valor e vencimento.
- Envio de mensagem WhatsApp via Twilio Sandbox/produção.
- Histórico local em `data/history.json`.
- API Express (`/health`, `/history`) para monitoramento.

## Requisitos
- Node.js 18+
- Conta Google com API Gmail habilitada
- Projeto Google Cloud com Vision API habilitada
- Conta Twilio com sandbox WhatsApp (ou remetente aprovado)

## Configuração do Gmail API (OAuth2)
1. Acesse [Google Cloud Console](https://console.cloud.google.com/).
2. Crie um projeto (ou use um existente) e habilite a **Gmail API**.
3. Configure a tela de consentimento OAuth (externo ou interno).
4. Crie uma credencial **OAuth Client ID** do tipo **Desktop**.
5. Copie `client_id` e `client_secret`.
6. Gere um `refresh_token` utilizando o [OAuth 2.0 Playground](https://developers.google.com/oauthplayground):
   - No passo 1 selecione `https://mail.google.com/`.
   - Avance até obter o `authorization code`.
   - Troque pelo `refresh_token` e copie o valor.
7. Preencha `.env` com `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REDIRECT_URI` (se usar o Playground, utilize o valor padrão dele) e `GMAIL_REFRESH_TOKEN`.
8. Opcional: defina `GMAIL_EXTRA_QUERY` para filtrar etiquetas específicas (ex: `label:financeiro`).

## Configuração do Google Cloud Vision
1. No mesmo projeto, habilite a **Vision API**.
2. Crie uma credencial do tipo **Service Account** com papel `Cloud Vision API User`.
3. Baixe o JSON da chave e salve no projeto (ex: `google-credentials.json`).
4. Defina `GOOGLE_APPLICATION_CREDENTIALS=./google-credentials.json` no `.env`.

## Configuração do Twilio WhatsApp
1. Crie/selecione um projeto no [Twilio Console](https://www.twilio.com/console).
2. Ative o sandbox WhatsApp ou configure um remetente validado.
3. Copie `Account SID` e `Auth Token`.
4. Informe os números no `.env`:
   - `TWILIO_WHATSAPP_FROM` (ex: `whatsapp:+14155238886` para sandbox).
   - `TWILIO_WHATSAPP_TO` (ex: `whatsapp:+55DDDNUMERO`).
5. No sandbox, siga as instruções para inscrever o número destinatário.

## Configuração do projeto
```bash
cp .env.example .env
npm install
```

Edite `.env` com os valores reais e garanta que as credenciais do Google estejam acessíveis no caminho informado.

## Execução em desenvolvimento
```bash
npm run dev
```

O serviço inicia em `http://localhost:3000` com os endpoints:
- `GET /health`: status básico.
- `GET /history`: histórico dos boletos enviados.

O polling ocorre a cada `POLLING_INTERVAL_MS` (default `60000`). Ajuste conforme necessário.

## Execução em produção
```bash
npm start
```

### Docker
```bash
docker build -t alert-ia .
docker run --env-file .env -p 3000:3000 alert-ia
```

Certifique-se de montar o arquivo de credenciais do Google se estiver fora da imagem:
```bash
docker run --env-file .env -v $(pwd)/google-credentials.json:/usr/src/app/google-credentials.json -p 3000:3000 alert-ia
```

## Estrutura de pastas
```
services/
  gmail.js          # Integração com Gmail API (leitura e download de anexos)
  ocr.js            # OCR via Vision, Tesseract e fallback pdf-parse
  boletoParser.js   # Normalização e validação da linha digitável
  whatsapp.js       # Envio de mensagens via Twilio WhatsApp
utils/
  formatMessage.js  # Formatação do texto a ser enviado para o usuário
  historyStore.js   # Persistência simples em JSON
tmp/                # Armazenamento temporário de anexos (limpo após uso)
data/history.json   # Histórico de boletos notificados
index.js            # Entry point com Express + agendador
```

## Observações
- O arquivo `data/history.json` armazena todos os boletos notificadas com timestamp e metadados.
- Anexos são removidos após o processamento para evitar acúmulo de arquivos.
- O parser cobre boletos bancários padrão (44/47 dígitos). Boletos de concessionárias (48 dígitos) ainda não são suportados.
- Para logs mais verbosos do Tesseract, defina `DEBUG_OCR=true`.

## Próximos passos sugeridos
- Adicionar testes unitários para o parser de boletos e formatação da mensagem.
- Permitir múltiplos destinatários via configuração.
- Integrar com um banco de dados gerenciado (ex: PostgreSQL) caso o histórico cresça.