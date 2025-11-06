import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

function formatDate(date) {
  if (!date) {
    return null;
  }

  try {
    const parsed =
      typeof date === 'string' ? parseISO(date) : new Date(date);
    return format(parsed, 'dd/MM/yyyy', { locale: ptBR });
  } catch (_) {
    return date;
  }
}

export function formatBoletoMessage(data) {
  if (!data) {
    throw new Error('Dados do boleto não informados para formatação.');
  }

  const lines = [];

  lines.push(`💳 Boleto detectado: ${data.bankName || 'Banco não identificado'}`);

  if (data.amountFormatted) {
    lines.push(`Valor: ${data.amountFormatted}`);
  } else if (data.amount) {
    lines.push(`Valor: R$ ${Number(data.amount).toFixed(2)}`);
  }

  if (data.dueDate) {
    lines.push(`Vencimento: ${formatDate(data.dueDate)}`);
  }

  if (data.beneficiary) {
    lines.push(`Beneficiário: ${data.beneficiary}`);
  }

  lines.push(`Código: ${data.linhaDigitavel || data.barcode}`);

  if (data.subject) {
    lines.push(`Assunto: ${data.subject}`);
  }

  if (data.from) {
    lines.push(`Remetente: ${data.from}`);
  }

  return lines.join('\n');
}
