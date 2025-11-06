import { google } from 'googleapis';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TMP_DIR = path.resolve(__dirname, '..', 'tmp');

const REQUIRED_ENV_VARS = [
  'GMAIL_CLIENT_ID',
  'GMAIL_CLIENT_SECRET',
  'GMAIL_REDIRECT_URI',
  'GMAIL_REFRESH_TOKEN',
];

function assertEnv() {
  const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(
      `Variáveis de ambiente ausentes para Gmail: ${missing
        .map((key) => key)
        .join(', ')}`
    );
  }
}

let gmailClient;

function getGmailClient() {
  if (gmailClient) {
    return gmailClient;
  }

  assertEnv();

  const oauth2Client = new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    process.env.GMAIL_REDIRECT_URI
  );

  oauth2Client.setCredentials({
    refresh_token: process.env.GMAIL_REFRESH_TOKEN,
    access_token: process.env.GMAIL_ACCESS_TOKEN,
  });

  gmailClient = google.gmail({
    version: 'v1',
    auth: oauth2Client,
  });

  return gmailClient;
}

function buildQuery() {
  const terms = ['boleto', 'pagamento'];
  const extraQuery = process.env.GMAIL_EXTRA_QUERY;
  const searchTerms = terms.map((term) => `"${term}"`).join(' OR ');
  const baseQuery = `is:unread has:attachment (${searchTerms})`;
  return extraQuery ? `${baseQuery} ${extraQuery}` : baseQuery;
}

async function listUnreadMessages() {
  const gmail = getGmailClient();
  const query = buildQuery();
  const response = await gmail.users.messages.list({
    userId: 'me',
    q: query,
    maxResults: Number(process.env.GMAIL_MAX_RESULTS || 10),
  });

  return response.data.messages ?? [];
}

function extractHeaders(payload) {
  const headers = payload?.headers ?? [];
  const result = {};

  headers.forEach((header) => {
    result[header.name.toLowerCase()] = header.value;
  });

  return {
    subject: result['subject'] || '',
    from: result['from'] || '',
    date: result['date'] || '',
  };
}

function flattenParts(part, acc = []) {
  if (!part) {
    return acc;
  }

  if (part.parts?.length) {
    part.parts.forEach((child) => flattenParts(child, acc));
  }

  if (part.filename && part.body) {
    acc.push(part);
  }

  return acc;
}

async function downloadAttachment(gmail, messageId, part) {
  const attachmentId = part.body?.attachmentId;
  const data = part.body?.data;
  const mimeType = part.mimeType || 'application/octet-stream';

  if (!attachmentId && !data) {
    return null;
  }

  const buffer =
    data && part.body?.attachmentId === undefined
      ? Buffer.from(data, 'base64')
      : await fetchAttachment(gmail, messageId, attachmentId);

  const timestamp = Date.now();
  const safeName = part.filename
    ? part.filename.replace(/[^\w.-]+/g, '_')
    : `attachment_${timestamp}`;
  const filePath = path.join(TMP_DIR, `${timestamp}_${safeName}`);

  await fs.writeFile(filePath, buffer);

  return {
    filename: part.filename || safeName,
    mimeType,
    path: filePath,
    size: buffer.byteLength,
  };
}

async function fetchAttachment(gmail, messageId, attachmentId) {
  const response = await gmail.users.messages.attachments.get({
    userId: 'me',
    messageId,
    id: attachmentId,
  });

  const data = response.data?.data;
  if (!data) {
    throw new Error(`Não foi possível obter o anexo ${attachmentId}`);
  }

  return Buffer.from(data, 'base64');
}

export async function searchBoletoMessages() {
  const gmail = getGmailClient();
  const messages = await listUnreadMessages();

  const results = [];

  for (const message of messages) {
    const detail = await gmail.users.messages.get({
      userId: 'me',
      id: message.id,
      format: 'full',
    });

    const payload = detail.data.payload;
    const headers = extractHeaders(payload);
    const parts = flattenParts(payload);
    const attachments = parts.filter((part) => {
      const mimeType = part.mimeType || '';
      const isPdf = mimeType === 'application/pdf';
      const isImage =
        mimeType.startsWith('image/') ||
        (part.filename || '').toLowerCase().match(/\.(jpg|jpeg|png|tif|tiff)$/);
      return isPdf || isImage;
    });

    if (!attachments.length) {
      continue;
    }

    results.push({
      id: message.id,
      threadId: detail.data.threadId,
      subject: headers.subject,
      from: headers.from,
      date: headers.date,
      attachments: attachments.map((part) => ({
        mimeType: part.mimeType,
        filename: part.filename,
        part,
      })),
    });
  }

  return results;
}

export async function fetchAttachmentsForMessage(messageId, parts) {
  const gmail = getGmailClient();
  const downloaded = [];

  await fs.mkdir(TMP_DIR, { recursive: true });

  for (const part of parts) {
    try {
      const file = await downloadAttachment(gmail, messageId, part);
      if (file) {
        downloaded.push(file);
      }
    } catch (error) {
      console.error(
        `Erro ao baixar anexo ${part.filename || part.mimeType} da mensagem ${messageId}`,
        error
      );
    }
  }

  return downloaded;
}

export async function markMessageAsRead(messageId) {
  const gmail = getGmailClient();
  await gmail.users.messages.modify({
    userId: 'me',
    id: messageId,
    requestBody: {
      removeLabelIds: ['UNREAD'],
    },
  });
}
