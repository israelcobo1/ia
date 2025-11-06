import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

import {
  searchBoletoMessages,
  fetchAttachmentsForMessage,
  markMessageAsRead,
} from './services/gmail.js';
import { extractTextFromFile } from './services/ocr.js';
import { detectBoletoData } from './services/boletoParser.js';
import { sendWhatsAppMessage } from './services/whatsapp.js';
import { formatBoletoMessage } from './utils/formatMessage.js';
import { appendHistory, readHistory } from './utils/historyStore.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TMP_DIR = path.resolve(__dirname, 'tmp');

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', name: 'Alert_IA', timestamp: new Date().toISOString() });
});

app.get('/history', async (_req, res) => {
  try {
    const history = await readHistory();
    res.json(history);
  } catch (error) {
    res.status(500).json({ error: 'Não foi possível ler o histórico.' });
  }
});

const PORT = Number(process.env.PORT || 3000);
const POLLING_INTERVAL_MS = Number(process.env.POLLING_INTERVAL_MS || 60_000);

let isProcessing = false;

async function ensureTmpDir() {
  await fs.mkdir(TMP_DIR, { recursive: true });
}

async function cleanupFile(filePath) {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch (_) {
    // Ignora se falhar
  }
}

async function processEmailMessage(message) {
  const attachments = await fetchAttachmentsForMessage(
    message.id,
    message.attachments.map((attachment) => attachment.part)
  );

  const boletoDataList = [];

  for (const attachment of attachments) {
    try {
      const text = await extractTextFromFile(attachment.path);
      const boleto = detectBoletoData(text);
      if (boleto) {
        boletoDataList.push({ boleto, attachment });
      }
    } catch (error) {
      console.error(
        `Falha ao processar anexo ${attachment.filename}:`,
        error.message
      );
    } finally {
      await cleanupFile(attachment.path);
    }
  }

  if (!boletoDataList.length) {
    return;
  }

  for (const { boleto } of boletoDataList) {
    const messageText = formatBoletoMessage({
      ...boleto,
      subject: message.subject,
      from: message.from,
    });

    await sendWhatsAppMessage(messageText);
    await appendHistory({
      messageId: message.id,
      subject: message.subject,
      from: message.from,
      sentAt: new Date().toISOString(),
      ...boleto,
    });
  }

  await markMessageAsRead(message.id);
}

async function processEmails() {
  if (isProcessing) {
    return;
  }

  isProcessing = true;

  try {
    await ensureTmpDir();
    const messages = await searchBoletoMessages();

    if (!messages.length && process.env.NODE_ENV !== 'production') {
      console.log('Nenhum email de boleto encontrado nesta verificação.');
    }

    for (const message of messages) {
      await processEmailMessage(message);
    }
  } catch (error) {
    console.error('Erro ao processar emails:', error);
  } finally {
    isProcessing = false;
  }
}

setInterval(() => {
  processEmails().catch((error) =>
    console.error('Erro inesperado no polling de emails:', error)
  );
}, POLLING_INTERVAL_MS);

processEmails().catch((error) =>
  console.error('Erro inicial ao processar emails:', error)
);

app.listen(PORT, () => {
  console.log(`Alert_IA rodando na porta ${PORT}`);
});
