import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HISTORY_PATH = path.resolve(__dirname, '..', 'data', 'history.json');

async function ensureHistoryFile() {
  try {
    await fs.access(HISTORY_PATH);
  } catch (_) {
    await fs.mkdir(path.dirname(HISTORY_PATH), { recursive: true });
    await fs.writeFile(HISTORY_PATH, '[]', 'utf-8');
  }
}

export async function readHistory() {
  await ensureHistoryFile();
  const content = await fs.readFile(HISTORY_PATH, 'utf-8');

  try {
    return JSON.parse(content);
  } catch (error) {
    console.warn('Histórico corrompido. Recriando arquivo.', error.message);
    await fs.writeFile(HISTORY_PATH, '[]', 'utf-8');
    return [];
  }
}

export async function appendHistory(entry) {
  if (!entry) {
    return;
  }

  const history = await readHistory();
  history.push(entry);

  await fs.writeFile(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf-8');
}
