import { useState, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { authFetch, readJsonSafe } from '../lib/firebase.ts';
import {
  downloadModeloPlanilha,
  parseSpreadsheetFile,
  type ParsedExcelResult,
} from '../lib/excelClient.ts';
import { formatBRL, formatNumber } from '../lib/format.ts';
import { buildChaveUnica } from '../shared/excel.ts';
import type { ImportPreviewItem, ImportPreviewResponse, PedidoExcelRow } from '../shared/types.ts';

interface ImportacaoViewProps {
  onImportSuccess: () => void;
  onNavigateCargas: () => void;
}

const CHUNK_SIZE = 1500;

export function ImportacaoView({ onImportSuccess, onNavigateCargas }: ImportacaoViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedExcelResult | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [marcarAusentes, setMarcarAusentes] = useState(true);
  const [loadingStep, setLoadingStep] = useState<'idle' | 'parsing' | 'confirming'>('idle');
  const [progressText, setProgressText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState<{
    id: number;
    nomeArquivo: string;
    totalLinhas: number;
    inseridos: number;
    atualizados: number;
    semAlteracao: number;
    ausentesNaPlanilha: number;
    inconsistencias: number;
    cargasCriadas: number;
    cargasAtualizadas: number;
  } | null>(null);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setResultado(null);
    setPreview(null);
    setLoadingStep('parsing');
    setProgressPct(5);
    setProgressText('Lendo arquivo Excel no navegador...');

    try {
      const result = await parseSpreadsheetFile(file);
      setParsed(result);

      // Deduplicate locally for accurate cross-batch preview counts
      const seenKeys = new Set<string>();
      const uniqueRows: Array<{ row: PedidoExcelRow; linha: number }> = [];
      const localInconsistencias: Array<{ linha: number; motivo: string; chave?: string }> = [];
      const localInvalidPreview: ImportPreviewItem[] = [];

      result.rows.forEach((row, idx) => {
        const linha = idx + 2;
        if (!row.nroOrdem && !row.carga) {
          const motivo = 'Linha ignorada: Nro Ordem e CARGA vazios.';
          localInconsistencias.push({ linha, motivo });
          if (localInvalidPreview.length < 30) {
            localInvalidPreview.push({
              linha,
              chaveUnica: '',
              chaveCarga: '',
              status: 'ERRO',
              motivo,
              dados: row,
            });
          }
          return;
        }
        const chave = buildChaveUnica({
          ...row,
          tipoOrdem: row.tipoOrdem.toUpperCase(),
        });
        if (seenKeys.has(chave)) {
          const motivo =
            'Registro duplicado na mesma planilha (chave ANO + Nro Ordem + Cliente + Tipo Ordem + Sequência já existente).';
          localInconsistencias.push({ linha, motivo, chave });
          if (localInvalidPreview.length < 30) {
            localInvalidPreview.push({
              linha,
              chaveUnica: chave,
              chaveCarga: '',
              status: 'DUPLICADO',
              motivo,
              dados: row,
            });
          }
          return;
        }
        seenKeys.add(chave);
        uniqueRows.push({ row, linha });
      });

      let inseridos = 0;
      let atualizados = 0;
      let semAlteracao = 0;
      let totalAtivosDb = 0;
      const novasCargasSet = new Set<string>();
      const existingCargasSet = new Set<string>();
      const serverInconsistencias: Array<{ linha: number; motivo: string; chave?: string }> = [];
      const amostra: ImportPreviewItem[] = [...localInvalidPreview];

      const totalChunks = Math.max(1, Math.ceil(uniqueRows.length / CHUNK_SIZE));

      for (let c = 0; c < totalChunks; c++) {
        const slice = uniqueRows.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
        if (slice.length === 0) continue;

        setProgressPct(Math.round(10 + ((c + 1) / totalChunks) * 88));
        setProgressText(
          `Conciliando lote ${c + 1} de ${totalChunks} (${formatNumber(Math.min((c + 1) * CHUNK_SIZE, uniqueRows.length))} / ${formatNumber(uniqueRows.length)} registros)...`,
        );

        const res = await authFetch('/api/importacoes/preview-lote', {
          method: 'POST',
          body: JSON.stringify({
            rows: slice.map((s) => s.row),
            offsetLinha: slice[0].linha,
            includeTotalAtivos: c === 0,
          }),
        });
        const data = await readJsonSafe<{
          error?: string;
          inseridos: number;
          atualizados: number;
          semAlteracao: number;
          inconsistencias: number;
          detalhesInconsistencias: Array<{ linha: number; motivo: string; chave?: string }>;
          amostra: ImportPreviewItem[];
          novasCargasKeys: string[];
          existingCargasKeys: string[];
          totalAtivosDb?: number;
        }>(res);

        if (!res.ok) {
          throw new Error(data.error || 'Falha ao validar lote da planilha.');
        }

        inseridos += data.inseridos;
        atualizados += data.atualizados;
        semAlteracao += data.semAlteracao;
        if (typeof data.totalAtivosDb === 'number') {
          totalAtivosDb = data.totalAtivosDb;
        }
        data.novasCargasKeys.forEach((k) => novasCargasSet.add(k));
        data.existingCargasKeys.forEach((k) => {
          existingCargasSet.add(k);
          novasCargasSet.delete(k);
        });
        if (serverInconsistencias.length < 200) {
          serverInconsistencias.push(...data.detalhesInconsistencias);
        }
        if (amostra.length < 100) {
          for (const item of data.amostra) {
            if (amostra.length >= 100) break;
            amostra.push(item);
          }
        }
      }

      const allInc = [...localInconsistencias, ...serverInconsistencias];
      const existentesEncontrados = atualizados + semAlteracao;
      const ausentesNaPlanilha = Math.max(0, totalAtivosDb - existentesEncontrados);

      setPreview({
        nomeArquivo: result.nomeArquivo,
        totalLinhas: result.rows.length,
        inseridos,
        atualizados,
        semAlteracao,
        ausentesNaPlanilha,
        inconsistencias: allInc.length,
        cargasNovas: novasCargasSet.size,
        cargasExistentes: existingCargasSet.size,
        detalhesInconsistencias: allInc.slice(0, 200),
        amostra: amostra.slice(0, 100),
        colunasReconhecidas: result.colunasReconhecidas,
        colunasIgnoradas: result.colunasIgnoradas,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar arquivo.');
      setParsed(null);
    } finally {
      setLoadingStep('idle');
      setProgressPct(0);
      setProgressText('');
    }
  };

  const handleConfirmImport = async () => {
    if (!parsed) return;
    setError('');
    setLoadingStep('confirming');
    setProgressPct(5);
    setProgressText('Iniciando sessão transacional de importação...');

    try {
      const initRes = await authFetch('/api/importacoes/iniciar', {
        method: 'POST',
        body: JSON.stringify({
          nomeArquivo: parsed.nomeArquivo,
          totalLinhas: parsed.rows.length,
        }),
      });
      const initData = await readJsonSafe<{ error?: string; importacaoId: number }>(initRes);
      if (!initRes.ok) {
        throw new Error(initData.error || 'Erro ao iniciar sessão de importação.');
      }

      const importacaoId = initData.importacaoId;
      const totalChunks = Math.max(1, Math.ceil(parsed.rows.length / CHUNK_SIZE));

      for (let c = 0; c < totalChunks; c++) {
        const chunk = parsed.rows.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
        setProgressPct(Math.round(10 + ((c + 1) / totalChunks) * 70));
        setProgressText(
          `Enviando lote ${c + 1} de ${totalChunks} (${formatNumber(Math.min((c + 1) * CHUNK_SIZE, parsed.rows.length))} / ${formatNumber(parsed.rows.length)} linhas)...`,
        );

        const loteRes = await authFetch('/api/importacoes/lote', {
          method: 'POST',
          body: JSON.stringify({
            importacaoId,
            loteIndex: c,
            rows: chunk,
          }),
        });
        const loteData = await readJsonSafe<{ error?: string }>(loteRes);
        if (!loteRes.ok) {
          throw new Error(loteData.error || `Erro ao enviar lote ${c + 1}.`);
        }
      }

      setProgressPct(88);
      setProgressText('Gravando conciliação transacional no PostgreSQL e preservando chapas...');

      const finRes = await authFetch('/api/importacoes/finalizar', {
        method: 'POST',
        body: JSON.stringify({
          importacaoId,
          marcarAusentes,
        }),
      });
      const finData = await readJsonSafe<{
        error?: string;
        importacao: NonNullable<typeof resultado>;
      }>(finRes);

      if (!finRes.ok) {
        throw new Error(finData.error || 'Erro ao concluir importação no banco.');
      }

      setResultado(finData.importacao);
      setPreview(null);
      setParsed(null);
      onImportSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na importação.');
    } finally {
      setLoadingStep('idle');
      setProgressPct(0);
      setProgressText('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Rule Banner */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0B1F3A]">Importação e Conciliação de Planilhas</h2>
            <p className="text-xs text-slate-600 mt-1">
              Reconhecimento automático das 36 colunas operacionais (.xlsx, .xls, .xlsb ou .csv) com envio em lotes para grandes volumes.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={downloadModeloPlanilha}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar Modelo (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loadingStep !== 'idle'}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Selecionar Planilha
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.xlsb,.csv"
          onChange={(e) => {
            handleFileChange(e.target.files?.[0]);
            e.target.value = '';
          }}
          className="hidden"
        />

        <div className="mt-4 p-3 bg-blue-50/70 border border-blue-200 rounded-md flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-[#1D63DC] shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-[#0B1F3A]">Conciliação Segura e Transacional: </span>
            Reimportar uma planilha atualizada atualiza os pedidos pela chave única (Ano + Nro Ordem + Cliente + Tipo Ordem + Sequência), insere novos registros e{' '}
            <span className="font-semibold text-[#0B1F3A]">
              preserva 100% dos chapas cadastrados manualmente, valores pagos, observações e históricos
            </span>
            . Se ocorrer qualquer falha, nenhuma alteração parcial é aplicada.
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loadingStep !== 'idle' && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 flex flex-col items-center justify-center gap-3">
          <RefreshCw className="w-6 h-6 text-[#1D63DC] animate-spin" />
          <p className="text-sm font-semibold text-[#0B1F3A]">
            {progressText ||
              (loadingStep === 'parsing'
                ? 'Lendo planilha e conciliando chaves com o banco PostgreSQL...'
                : 'Gravando importação transacional no banco de dados...')}
          </p>
          <div className="w-full max-w-md h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1D63DC] transition-all duration-200"
              style={{ width: `${Math.max(5, progressPct)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 font-mono-num">
            {progressPct}% · Preservando vínculos de cargas e lançamentos de chapas.
          </p>
        </div>
      )}

      {/* Upload Dropzone when idle and no preview/result */}
      {loadingStep === 'idle' && !preview && !resultado && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileChange(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className="bg-white border-2 border-dashed border-slate-300 hover:border-[#1D63DC] rounded-lg p-12 text-center cursor-pointer transition-colors"
        >
          <FileSpreadsheet className="w-10 h-10 text-[#1D63DC] mx-auto mb-3" />
          <p className="text-sm font-semibold text-[#0B1F3A]">
            Clique para selecionar ou arraste a planilha Excel aqui
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Colunas suportadas: Mês, SEMANA, Motorista, Placa, Sequência, Tipo Ordem, Nro Ordem, Cliente, Razão Social, Volumes, Praça, Total, Rota, ENDEREÇO, Cidade, UF, Tipo 1, Tipo 2, Entregas, Roteiro, Roteiro 2, População, CARGA, Cidades /Uf, Agendado, ano, peso, Dados, ENTREGUE, DATA, HORA, Faturado, Data em, Hora em, Dig, Ent.
          </p>
        </div>
      )}

      {/* Preview & Confirmation Step */}
      {loadingStep === 'idle' && preview && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-slate-500">Prévia da Conciliação</p>
                <h3 className="text-base font-bold text-[#0B1F3A] mt-0.5">
                  {preview.nomeArquivo}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {preview.colunasReconhecidas.length} colunas reconhecidas
                  {preview.colunasIgnoradas.length > 0 &&
                    ` · ${preview.colunasIgnoradas.length} colunas extras ignoradas (${preview.colunasIgnoradas.join(', ')})`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    setParsed(null);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors"
                >
                  Confirmar Importação no Banco
                </button>
              </div>
            </div>

            {/* KPI summary of preview */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                <span className="text-[11px] text-slate-500 block">Linhas Lidas</span>
                <span className="text-lg font-bold text-[#0B1F3A] font-mono-num">
                  {formatNumber(preview.totalLinhas)}
                </span>
              </div>
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md">
                <span className="text-[11px] text-emerald-700 block">Registros Novos</span>
                <span className="text-lg font-bold text-emerald-800 font-mono-num">
                  {formatNumber(preview.inseridos)}
                </span>
              </div>
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-md">
                <span className="text-[11px] text-blue-700 block">Com Alteração</span>
                <span className="text-lg font-bold text-blue-800 font-mono-num">
                  {formatNumber(preview.atualizados)}
                </span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                <span className="text-[11px] text-slate-600 block">Sem Alteração</span>
                <span className="text-lg font-bold text-slate-700 font-mono-num">
                  {formatNumber(preview.semAlteracao)}
                </span>
              </div>
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                <span className="text-[11px] text-amber-800 block">Ausentes na Planilha</span>
                <span className="text-lg font-bold text-amber-900 font-mono-num">
                  {formatNumber(preview.ausentesNaPlanilha)}
                </span>
              </div>
              <div className="p-3 bg-red-50/70 border border-red-200 rounded-md">
                <span className="text-[11px] text-red-700 block">Inconsistências</span>
                <span className="text-lg font-bold text-red-800 font-mono-num">
                  {formatNumber(preview.inconsistencias)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marcarAusentes}
                  onChange={(e) => setMarcarAusentes(e.target.checked)}
                  className="rounded border-slate-300 text-[#1D63DC]"
                />
                <span>
                  Identificar registros ausentes (marcar pedidos que não vieram nesta planilha sem excluí-los)
                </span>
              </label>
              <span className="text-slate-500 font-mono-num">
                Cargas novas: {formatNumber(preview.cargasNovas)} · Cargas existentes preservadas: {formatNumber(preview.cargasExistentes)}
              </span>
            </div>
          </div>

          {preview.detalhesInconsistencias.length > 0 && (
            <div className="bg-white border border-amber-200 rounded-lg p-4">
              <h4 className="text-xs font-bold text-amber-900 mb-2">
                Inconsistências e Duplicidades Detectadas ({preview.inconsistencias})
              </h4>
              <div className="max-h-40 overflow-y-auto divide-y divide-amber-100 text-xs">
                {preview.detalhesInconsistencias.map((inc, idx) => (
                  <div key={idx} className="py-1.5 flex items-center justify-between gap-3">
                    <span className="font-mono-num text-amber-900 font-semibold shrink-0">
                      Linha {inc.linha}
                    </span>
                    <span className="text-slate-700 flex-1">{inc.motivo}</span>
                    {inc.chave && (
                      <span className="font-mono-num text-[11px] text-slate-500">{inc.chave}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sample table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#0B1F3A]">
                Prévia dos Registros (primeiras {preview.amostra.length} linhas)
              </h4>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2 px-3 font-semibold">Linha</th>
                    <th className="py-2 px-3 font-semibold">Conciliação</th>
                    <th className="py-2 px-3 font-semibold">Ano</th>
                    <th className="py-2 px-3 font-semibold">CARGA</th>
                    <th className="py-2 px-3 font-semibold">Nro Ordem</th>
                    <th className="py-2 px-3 font-semibold">Tipo Ordem</th>
                    <th className="py-2 px-3 font-semibold">Seq.</th>
                    <th className="py-2 px-3 font-semibold">Cliente / Razão Social</th>
                    <th className="py-2 px-3 font-semibold">Motorista</th>
                    <th className="py-2 px-3 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.amostra.map((item, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono-num text-slate-500">{item.linha}</td>
                      <td className="py-2 px-3 font-semibold whitespace-nowrap">
                        {item.status === 'NOVO' && (
                          <span className="text-emerald-700">Novo</span>
                        )}
                        {item.status === 'ATUALIZADO' && (
                          <span className="text-blue-700">Atualizado</span>
                        )}
                        {item.status === 'SEM_ALTERACAO' && (
                          <span className="text-slate-500">Sem alteração</span>
                        )}
                        {(item.status === 'DUPLICADO' || item.status === 'ERRO') && (
                          <span className="text-red-700">{item.status === 'DUPLICADO' ? 'Duplicado' : 'Erro'}</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono-num">{item.dados.ano || '—'}</td>
                      <td className="py-2 px-3 font-mono-num font-semibold text-[#0B1F3A]">{item.dados.carga || '—'}</td>
                      <td className="py-2 px-3 font-mono-num">{item.dados.nroOrdem || '—'}</td>
                      <td className="py-2 px-3">{item.dados.tipoOrdem || '—'}</td>
                      <td className="py-2 px-3 font-mono-num">{item.dados.sequencia || '—'}</td>
                      <td className="py-2 px-3 max-w-[220px] truncate">
                        {item.dados.cliente} · {item.dados.razaoSocial}
                      </td>
                      <td className="py-2 px-3">{item.dados.motorista || '—'}</td>
                      <td className="py-2 px-3 text-right font-mono-num font-medium">
                        {formatBRL(item.dados.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Import Result Summary */}
      {loadingStep === 'idle' && resultado && (
        <div className="bg-white border border-emerald-200 rounded-lg p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Importação Concluída com Sucesso
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Arquivo <span className="font-semibold">{resultado.nomeArquivo}</span> conciliado e salvo no banco PostgreSQL. Todos os lançamentos de chapas existentes foram mantidos intactos.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[11px] text-slate-500 block">Pedidos Inseridos</span>
                  <span className="text-base font-bold text-emerald-700 font-mono-num">
                    {formatNumber(resultado.inseridos)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[11px] text-slate-500 block">Pedidos Atualizados</span>
                  <span className="text-base font-bold text-blue-700 font-mono-num">
                    {formatNumber(resultado.atualizados)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[11px] text-slate-500 block">Sem Alteração</span>
                  <span className="text-base font-bold text-slate-700 font-mono-num">
                    {formatNumber(resultado.semAlteracao)}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                  <span className="text-[11px] text-slate-500 block">Cargas (Novas / Atual.)</span>
                  <span className="text-base font-bold text-[#0B1F3A] font-mono-num">
                    {formatNumber(resultado.cargasCriadas)} / {formatNumber(resultado.cargasAtualizadas)}
                  </span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onNavigateCargas}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors"
                >
                  Ir para Tela de Cargas
                </button>
                <button
                  type="button"
                  onClick={() => setResultado(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                >
                  Importar Outra Planilha
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
