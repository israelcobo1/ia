const BASE_DATE = new Date(1997, 9, 7); // 1997-10-07

const BANK_CODES = {
  '001': 'Banco do Brasil',
  '033': 'Banco Santander',
  '104': 'Caixa Econômica Federal',
  '237': 'Bradesco',
  '341': 'Itaú',
  '356': 'Banco Real',
  '399': 'HSBC',
  '422': 'Banco Safra',
  '745': 'Citibank',
  '748': 'Sicredi',
  '756': 'Bancoob',
};

function sanitizeDigits(value) {
  return (value || '').replace(/\D/g, '');
}

function modulo11Boleto(number) {
  let factor = 2;
  let total = 0;

  for (let i = number.length - 1; i >= 0; i -= 1) {
    total += parseInt(number[i], 10) * factor;
    factor = factor === 9 ? 2 : factor + 1;
  }

  const remainder = total % 11;

  if (remainder === 0 || remainder === 1) {
    return 0;
  }
  if (remainder === 10) {
    return 1;
  }
  return 11 - remainder;
}

function linhaDigitavelToBarcode(linha) {
  const digits = sanitizeDigits(linha);

  if (digits.length === 44) {
    return digits;
  }

  if (digits.length !== 47) {
    return null;
  }

  const campo1 = digits.substring(0, 10);
  const campo2 = digits.substring(10, 21);
  const campo3 = digits.substring(21, 32);
  const campo4 = digits.substring(32, 33);
  const campo5 = digits.substring(33, 47);

  return (
    campo1.substring(0, 4) +
    campo4 +
    campo5 +
    campo1.substring(4, 9) +
    campo2.substring(0, 10) +
    campo3.substring(0, 10)
  );
}

function validateBarcode(barcode) {
  if (!barcode || barcode.length !== 44) {
    return false;
  }

  const expectedDV = barcode[4];
  const freeField = barcode.substring(0, 4) + barcode.substring(5);
  const calculatedDV = String(modulo11Boleto(freeField));

  return expectedDV === calculatedDV;
}

function calculateDueDate(factorStr) {
  const factor = Number(factorStr);
  if (!factor) {
    return null;
  }

  const date = new Date(BASE_DATE);
  date.setDate(BASE_DATE.getDate() + factor);
  return Number.isNaN(date.getTime()) ? null : date;
}

function calculateAmount(amountStr) {
  if (!amountStr) {
    return null;
  }

  const value = Number(amountStr) / 100;
  return Number.isNaN(value) ? null : value;
}

function formatCurrencyBRL(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function formatLinhaDigitavel(linha) {
  const digits = sanitizeDigits(linha);

  if (digits.length === 44) {
    return formatLinhaDigitavel(barcodeToLinhaDigitavel(digits));
  }

  if (digits.length !== 47) {
    return linha;
  }

  return (
    `${digits.substring(0, 5)}.${digits.substring(5, 10)} ` +
    `${digits.substring(10, 15)}.${digits.substring(15, 21)} ` +
    `${digits.substring(21, 26)}.${digits.substring(26, 32)} ` +
    `${digits.substring(32, 33)} ` +
    `${digits.substring(33)}`
  );
}

function barcodeToLinhaDigitavel(barcode) {
  const digits = sanitizeDigits(barcode);
  if (digits.length !== 44) {
    return barcode;
  }

  const banco = digits.substring(0, 3);
  const moeda = digits.substring(3, 4);
  const dv = digits.substring(4, 5);
  const fator = digits.substring(5, 9);
  const valor = digits.substring(9, 19);
  const campoLivre = digits.substring(19);

  const campo1 = `${banco}${moeda}${campoLivre.substring(0, 5)}`;
  const campo1DV = modulo10(campo1);
  const campo2 = `${campoLivre.substring(5, 15)}`;
  const campo2DV = modulo10(campo2);
  const campo3 = `${campoLivre.substring(15)}`;
  const campo3DV = modulo10(campo3);

  return (
    campo1 +
    String(campo1DV) +
    campo2 +
    String(campo2DV) +
    campo3 +
    String(campo3DV) +
    dv +
    fator +
    valor
  );
}

function modulo10(number) {
  let sum = 0;
  let weight = 2;

  for (let i = number.length - 1; i >= 0; i -= 1) {
    let calc = parseInt(number[i], 10) * weight;
    if (calc > 9) {
      calc = Math.floor(calc / 10) + (calc % 10);
    }
    sum += calc;
    weight = weight === 2 ? 1 : 2;
  }

  const dv = (10 - (sum % 10)) % 10;
  return dv;
}

function findLinhaDigitavel(text) {
  if (!text) {
    return null;
  }

  const candidates = text.match(/[\d\s.]{40,}/g) || [];

  for (const candidate of candidates) {
    const digits = sanitizeDigits(candidate);
    if (digits.length === 44 || digits.length === 47) {
      return digits;
    }
  }

  return null;
}

function detectBeneficiary(text) {
  if (!text) {
    return null;
  }

  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const patterns = [
    /Benefici[aá]rio[:\-]\s*(.+)/i,
    /Cedente[:\-]\s*(.+)/i,
    /Favorecid[oa][:\-]\s*(.+)/i,
  ];

  for (const line of lines) {
    for (const pattern of patterns) {
      const match = line.match(pattern);
      if (match?.[1]) {
        return sanitizeBeneficiary(match[1]);
      }
    }
  }

  return null;
}

function sanitizeBeneficiary(value) {
  return value
    .replace(/(CNPJ|CPF|Conta|Ag[eê]ncia).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectBoletoData(text) {
  const linha = findLinhaDigitavel(text);
  if (!linha) {
    return null;
  }

  const barcode = linhaDigitavelToBarcode(linha);
  if (!validateBarcode(barcode || '')) {
    return null;
  }

  const bankCode = barcode.substring(0, 3);
  const bankName = BANK_CODES[bankCode] || 'Banco não identificado';
  const dueDateFactor = barcode.substring(5, 9);
  const amountDigits = barcode.substring(9, 19);

  const dueDate = calculateDueDate(dueDateFactor);
  const amount = calculateAmount(amountDigits);

  const beneficiary = detectBeneficiary(text);

  return {
    linhaDigitavel: formatLinhaDigitavel(linha),
    barcode,
    bankCode,
    bankName,
    dueDate: dueDate ? dueDate.toISOString().split('T')[0] : null,
    amount,
    amountFormatted: amount ? formatCurrencyBRL(amount) : null,
    beneficiary,
  };
}
