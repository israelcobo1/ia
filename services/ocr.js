import fs from 'fs/promises';
import path from 'path';
import vision from '@google-cloud/vision';
import Tesseract from 'tesseract.js';
import pdfParse from 'pdf-parse';

const DEFAULT_LANGUAGE = process.env.OCR_LANGUAGE || 'por+eng';

let visionClient;

function getVisionClient() {
  if (visionClient) {
    return visionClient;
  }

  try {
    visionClient = new vision.ImageAnnotatorClient();
  } catch (error) {
    console.warn(
      'Google Cloud Vision não configurado corretamente. Fallback para Tesseract.',
      error.message
    );
  }

  return visionClient;
}

async function extractTextWithVision(filePath) {
  const client = getVisionClient();
  if (!client) {
    return null;
  }

  const fileBuffer = await fs.readFile(filePath);
  const mimeType = await detectMimeType(filePath);

  try {
    const [result] = await client.documentTextDetection({
      image: { content: fileBuffer },
    });

    return result.fullTextAnnotation?.text?.trim() || null;
  } catch (error) {
    console.warn('Falha ao utilizar Google Vision OCR:', error.message);
    return null;
  }
}

async function extractTextWithPdfParse(filePath) {
  try {
    const buffer = await fs.readFile(filePath);
    const data = await pdfParse(buffer);
    return data.text?.trim() || null;
  } catch (error) {
    console.warn('Falha ao extrair texto do PDF com pdf-parse:', error.message);
    return null;
  }
}

async function extractTextWithTesseract(filePath) {
  try {
    const { data } = await Tesseract.recognize(filePath, DEFAULT_LANGUAGE, {
      logger: (m) => {
        if (process.env.DEBUG_OCR) {
          console.debug('[Tesseract]', m);
        }
      },
    });
    return data.text?.trim() || null;
  } catch (error) {
    console.error('Falha ao executar Tesseract OCR:', error.message);
    return null;
  }
}

async function detectMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    return 'application/pdf';
  }

  if (['.jpg', '.jpeg'].includes(ext)) {
    return 'image/jpeg';
  }

  if (ext === '.png') {
    return 'image/png';
  }

  if (['.tif', '.tiff'].includes(ext)) {
    return 'image/tiff';
  }

  return 'application/octet-stream';
}

export async function extractTextFromFile(filePath) {
  const textFromVision = await extractTextWithVision(filePath);
  if (textFromVision) {
    return textFromVision;
  }

  const mimeType = await detectMimeType(filePath);
  if (mimeType === 'application/pdf') {
    const textFromPdf = await extractTextWithPdfParse(filePath);
    if (textFromPdf) {
      return textFromPdf;
    }
  }

  const textFromTesseract = await extractTextWithTesseract(filePath);
  if (textFromTesseract) {
    return textFromTesseract;
  }

  throw new Error('Nenhum mecanismo de OCR conseguiu extrair texto do arquivo.');
}
