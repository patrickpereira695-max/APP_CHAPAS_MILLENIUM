import type { PedidoExcelRow } from './types.ts';

export const ALLOWED_EXCEL_COLUMNS: Array<{
  key: keyof PedidoExcelRow;
  label: string;
  aliases: string[];
  type: 'string' | 'number' | 'integer' | 'date';
}> = [
  { key: 'mes', label: 'Mês', aliases: ['mes', 'mês'], type: 'string' },
  { key: 'semana', label: 'SEMANA', aliases: ['semana'], type: 'string' },
  { key: 'motorista', label: 'Motorista', aliases: ['motorista'], type: 'string' },
  { key: 'placa', label: 'Placa', aliases: ['placa'], type: 'string' },
  { key: 'sequencia', label: 'Sequência', aliases: ['sequencia', 'sequência', 'seq'], type: 'string' },
  { key: 'tipoOrdem', label: 'Tipo Ordem', aliases: ['tipo ordem', 'tipo_ordem', 'tipoordem'], type: 'string' },
  { key: 'nroOrdem', label: 'Nro Ordem', aliases: ['nro ordem', 'nro_ordem', 'nroordem', 'numero ordem', 'número ordem'], type: 'string' },
  { key: 'cliente', label: 'Cliente', aliases: ['cliente'], type: 'string' },
  { key: 'razaoSocial', label: 'Razão Social', aliases: ['razao social', 'razão social', 'razao_social'], type: 'string' },
  { key: 'volumes', label: 'Volumes', aliases: ['volumes', 'volume'], type: 'number' },
  { key: 'praca', label: 'Praça', aliases: ['praca', 'praça'], type: 'string' },
  { key: 'total', label: 'Total', aliases: ['total'], type: 'number' },
  { key: 'rota', label: 'Rota', aliases: ['rota'], type: 'string' },
  { key: 'endereco', label: 'ENDEREÇO', aliases: ['endereco', 'endereço'], type: 'string' },
  { key: 'cidade', label: 'Cidade', aliases: ['cidade'], type: 'string' },
  { key: 'uf', label: 'UF', aliases: ['uf'], type: 'string' },
  { key: 'tipo1', label: 'Tipo 1', aliases: ['tipo 1', 'tipo1', 'tipo_1'], type: 'string' },
  { key: 'tipo2', label: 'Tipo 2', aliases: ['tipo 2', 'tipo2', 'tipo_2'], type: 'string' },
  { key: 'entregas', label: 'Entregas', aliases: ['entregas'], type: 'number' },
  { key: 'roteiro', label: 'Roteiro', aliases: ['roteiro'], type: 'string' },
  { key: 'roteiro2', label: 'Roteiro 2', aliases: ['roteiro 2', 'roteiro2', 'roteiro_2'], type: 'string' },
  { key: 'populacao', label: 'População', aliases: ['populacao', 'população'], type: 'string' },
  { key: 'carga', label: 'CARGA', aliases: ['carga'], type: 'string' },
  { key: 'cidadesUf', label: 'Cidades /Uf', aliases: ['cidades /uf', 'cidades/uf', 'cidades / uf', 'cidades_uf', 'cidades uf'], type: 'string' },
  { key: 'agendado', label: 'Agendado', aliases: ['agendado'], type: 'string' },
  { key: 'ano', label: 'ano', aliases: ['ano'], type: 'integer' },
  { key: 'peso', label: 'peso', aliases: ['peso'], type: 'number' },
  { key: 'dados', label: 'Dados', aliases: ['dados'], type: 'string' },
  { key: 'entregue', label: 'ENTREGUE', aliases: ['entregue'], type: 'string' },
  { key: 'data', label: 'DATA', aliases: ['data'], type: 'date' },
  { key: 'hora', label: 'HORA', aliases: ['hora'], type: 'string' },
  { key: 'faturado', label: 'Faturado', aliases: ['faturado'], type: 'date' },
  { key: 'dataEm', label: 'Data em', aliases: ['data em', 'data_em', 'dataem'], type: 'date' },
  { key: 'horaEm', label: 'Hora em', aliases: ['hora em', 'hora_em', 'horaem'], type: 'string' },
  { key: 'dig', label: 'Dig', aliases: ['dig'], type: 'string' },
  { key: 'ent', label: 'Ent', aliases: ['ent'], type: 'string' },
];

export function normalizeHeaderName(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

const ALIAS_MAP = new Map<string, (typeof ALLOWED_EXCEL_COLUMNS)[number]>();
for (const col of ALLOWED_EXCEL_COLUMNS) {
  for (const alias of col.aliases) {
    ALIAS_MAP.set(normalizeHeaderName(alias), col);
  }
}

export function matchExcelColumn(header: string) {
  return ALIAS_MAP.get(normalizeHeaderName(header)) ?? null;
}

export function parsePtBrNumber(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  const str = String(val ?? '').trim();
  if (!str) return 0;
  // Remove currency symbols and spaces
  let clean = str.replace(/[R$\s]/g, '');
  // If both comma and dot exist, determine decimal separator
  if (clean.includes(',') && clean.includes('.')) {
    if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
      clean = clean.replace(/\./g, '').replace(',', '.');
    } else {
      clean = clean.replace(/,/g, '');
    }
  } else if (clean.includes(',')) {
    clean = clean.replace(',', '.');
  }
  const num = Number(clean);
  return Number.isFinite(num) ? num : 0;
}

export function formatExcelDate(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const d = String(val.getUTCDate()).padStart(2, '0');
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const y = val.getUTCFullYear();
    return `${d}/${m}/${y}`;
  }
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    // Excel serial date
    const utcDays = Math.floor(val - 25569);
    const utcValue = utcDays * 86400 * 1000;
    const dateInfo = new Date(utcValue);
    const d = String(dateInfo.getUTCDate()).padStart(2, '0');
    const m = String(dateInfo.getUTCMonth() + 1).padStart(2, '0');
    const y = dateInfo.getUTCFullYear();
    return `${d}/${m}/${y}`;
  }
  const str = String(val).trim();
  if (!str) return '';
  // Handle ISO YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  // Handle JS Date.toString() strings like "Sat May 30 2026 00:00:00 GMT-0300..."
  if (/^[A-Za-z]{3}\s+[A-Za-z]{3}\s+\d{1,2}\s+\d{4}/.test(str)) {
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      const d = String(parsed.getDate()).padStart(2, '0');
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const y = parsed.getFullYear();
      return `${d}/${m}/${y}`;
    }
  }
  return str;
}

export function extractYearFromDateString(val: string | null | undefined): number {
  const str = String(val ?? '').trim();
  if (!str) return 0;
  // DD/MM/YYYY or D/M/YYYY
  const brMatch = str.match(/^\d{1,2}\/\d{1,2}\/((?:19|20)\d{2})/);
  if (brMatch) return Number(brMatch[1]);
  // YYYY-MM-DD
  const isoMatch = str.match(/^((?:19|20)\d{2})-\d{1,2}-\d{1,2}/);
  if (isoMatch) return Number(isoMatch[1]);
  // Any 4-digit year token like in JS Date string
  const anyYear = str.match(/\b((?:19|20)\d{2})\b/);
  if (anyYear) return Number(anyYear[1]);
  return 0;
}

export function resolveBillingYear(params: {
  faturado?: string;
  data?: string;
  dataEm?: string;
  fallbackAno?: number;
}): number {
  const fromFaturado = extractYearFromDateString(params.faturado);
  if (fromFaturado > 0) return fromFaturado;
  const fromData = extractYearFromDateString(params.data);
  if (fromData > 0) return fromData;
  const fromDataEm = extractYearFromDateString(params.dataEm);
  if (fromDataEm > 0) return fromDataEm;
  return params.fallbackAno && params.fallbackAno > 0 ? params.fallbackAno : 0;
}

export function buildChaveUnica(row: PedidoExcelRow): string {
  const ano = row.ano ? String(row.ano) : '0';
  const nroOrdem = row.nroOrdem.trim().toUpperCase();
  const cliente = row.cliente.trim().toUpperCase();
  const tipoOrdem = row.tipoOrdem.trim().toUpperCase();
  const sequencia = row.sequencia.trim().toUpperCase();
  return `${ano}::${nroOrdem}::${cliente}::${tipoOrdem}::${sequencia}`;
}

export function buildChaveCarga(row: PedidoExcelRow): string {
  const ano = row.ano ? String(row.ano) : '0';
  const carga = row.carga.trim().toUpperCase();
  if (carga) {
    return `${ano}::${carga}`;
  }
  const placa = row.placa.trim().toUpperCase() || 'SEM_PLACA';
  const mes = row.mes.trim().toUpperCase() || 'SEM_MES';
  return `${ano}::${mes}::${placa}::${row.nroOrdem.trim().toUpperCase()}`;
}

export function normalizeCellString(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}
