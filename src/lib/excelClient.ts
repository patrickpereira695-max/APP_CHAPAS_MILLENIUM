import * as XLSX from 'xlsx';
import {
  ALLOWED_EXCEL_COLUMNS,
  formatExcelDate,
  matchExcelColumn,
  normalizeCellString,
  parsePtBrNumber,
} from '../shared/excel.ts';
import type { PedidoExcelRow } from '../shared/types.ts';

export interface ParsedExcelResult {
  nomeArquivo: string;
  rows: PedidoExcelRow[];
  colunasReconhecidas: string[];
  colunasIgnoradas: string[];
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedExcelResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('A planilha não contém abas legíveis.');
  }
  const worksheet = workbook.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: true,
  });

  if (rawMatrix.length < 2) {
    throw new Error('A planilha precisa ter cabeçalho e pelo menos uma linha de dados.');
  }

  const headerRow = (rawMatrix[0] ?? []).map((cell) => String(cell ?? '').trim());
  const columnMapping: Array<{
    index: number;
    spec: (typeof ALLOWED_EXCEL_COLUMNS)[number];
    originalHeader: string;
  }> = [];
  const colunasReconhecidas: string[] = [];
  const colunasIgnoradas: string[] = [];

  headerRow.forEach((h, idx) => {
    if (!h) return;
    const matched = matchExcelColumn(h);
    if (matched) {
      columnMapping.push({ index: idx, spec: matched, originalHeader: h });
      colunasReconhecidas.push(matched.label);
    } else {
      colunasIgnoradas.push(h);
    }
  });

  if (columnMapping.length === 0) {
    throw new Error(
      'Nenhuma das 36 colunas esperadas foi encontrada. Verifique o cabeçalho da planilha.',
    );
  }

  const rows: PedidoExcelRow[] = [];

  for (let r = 1; r < rawMatrix.length; r++) {
    const rawRow = rawMatrix[r];
    if (!Array.isArray(rawRow)) continue;
    const hasAnyValue = rawRow.some((cell) => cell !== '' && cell !== null && cell !== undefined);
    if (!hasAnyValue) continue;

    const record: PedidoExcelRow = {
      mes: '',
      semana: '',
      motorista: '',
      placa: '',
      sequencia: '',
      tipoOrdem: '',
      nroOrdem: '',
      cliente: '',
      razaoSocial: '',
      volumes: 0,
      praca: '',
      total: 0,
      rota: '',
      endereco: '',
      cidade: '',
      uf: '',
      tipo1: '',
      tipo2: '',
      entregas: 0,
      roteiro: '',
      roteiro2: '',
      populacao: '',
      carga: '',
      cidadesUf: '',
      agendado: '',
      ano: 0,
      peso: 0,
      dados: '',
      entregue: '',
      data: '',
      hora: '',
      faturado: '',
      dataEm: '',
      horaEm: '',
      dig: '',
      ent: '',
    };

    for (const col of columnMapping) {
      const val = rawRow[col.index];
      switch (col.spec.type) {
        case 'number':
          (record[col.spec.key] as number) = parsePtBrNumber(val);
          break;
        case 'integer':
          (record[col.spec.key] as number) = Math.trunc(parsePtBrNumber(val));
          break;
        case 'date':
          (record[col.spec.key] as string) = formatExcelDate(val);
          break;
        default:
          (record[col.spec.key] as string) = normalizeCellString(val);
          break;
      }
    }

    rows.push(record);
  }

  return {
    nomeArquivo: file.name,
    rows,
    colunasReconhecidas: Array.from(new Set(colunasReconhecidas)),
    colunasIgnoradas,
  };
}

export function exportRowsToExcel(
  rows: Array<Record<string, unknown>>,
  fileName: string,
  sheetName = 'Dados',
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  XLSX.writeFile(wb, safeName);
}

export function downloadModeloPlanilha() {
  const headers = ALLOWED_EXCEL_COLUMNS.map((c) => c.label);
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Modelo_Pedidos');
  XLSX.writeFile(wb, 'modelo_planilha_controle_chapas.xlsx');
}
