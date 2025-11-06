import Twilio from 'twilio';

const REQUIRED_ENV_VARS = [
  'TWILIO_ACCOUNT_SID',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_WHATSAPP_FROM',
  'TWILIO_WHATSAPP_TO',
];

function assertEnv() {
  const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(
      `Variáveis de ambiente ausentes para Twilio: ${missing.join(', ')}`
    );
  }
}

let client;

function getClient() {
  if (client) {
    return client;
  }

  assertEnv();

  client = Twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  return client;
}

export async function sendWhatsAppMessage(body) {
  if (!body) {
    throw new Error('Mensagem vazia enviada para o serviço de WhatsApp.');
  }

  const twilioClient = getClient();

  const response = await twilioClient.messages.create({
    from: process.env.TWILIO_WHATSAPP_FROM,
    to: process.env.TWILIO_WHATSAPP_TO,
    body,
  });

  if (process.env.NODE_ENV !== 'production') {
    console.log('Mensagem enviada via WhatsApp:', response.sid);
  }

  return response;
}
