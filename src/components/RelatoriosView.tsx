import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { exportRowsToExcel } from '../lib/excelClient.ts';
import { formatBRL, formatNumber, formatPercent } from '../lib/format.ts';
import type { GlobalFilters } from '../shared/types.ts';

interface RelatoriosViewProps {
  filters: GlobalFilters;
  refreshTrigger: number;
  onOpenCarga: (cargaId: number) => void;
}

interface AggRow {
  chave: string;
  qtdCargas: number;
  cargasComChapa: number;
  qtdChapas: number;
  valorCargas: number;
  custoChapas: number;
  percentual: number;
}

interface CargaRelRow {
  id: number;
  codigoCarga: string;
  ano: number;
  mes: string;
  semana: string;
  motorista: string;
  placa: string;
  cidade: string;
  uf: string;
  qtdPedidos: number;
  qtdChapas: number;
  valorCargas: number;
  custoChapas: number;
  percentual: number;
  valorAposChapas: number;
}

type ReportKey =
  | 'porMes'
  | 'porMotorista'
  | 'porPlaca'
  | 'porCidade'
  | 'porCarga'
  | 'percentualSobreCargas'
  | 'cargasSemChapa'
  | 'rankingMaiorPercentual'
  | 'rankingMotoristas';

const REPORT_TABS: Array<{ key: ReportKey; label: string }> = [
  { key: 'porMes', label: '1. Custo por Mês' },
  { key: 'porMotorista', label: '2. Custo por Motorista' },
  { key: 'porPlaca', label: '3. Custo por Placa' },
  { key: 'porCidade', label: '4. Custo por Cidade' },
  { key: 'porCarga', label: '5. Custo por Carga' },
  { key: 'percentualSobreCargas', label: '6. % sobre Valor das Cargas' },
  { key: 'cargasSemChapa', label: '7. Cargas sem Chapas' },
  { key: 'rankingMaiorPercentual', label: '8. Ranking Maior % Custo' },
  { key: 'rankingMotoristas', label: '9. Ranking Motoristas' },
];

export function RelatoriosView({
  filters,
  refreshTrigger,
  onOpenCarga,
}: RelatoriosViewProps) {
  const [activeReport, setActiveReport] = useState<ReportKey>('porMes');
  const [data, setData] = useState<{
    porMes: AggRow[];
    porMotorista: AggRow[];
    porPlaca: AggRow[];
    porCidade: AggRow[];
    porCarga: CargaRelRow[];
    cargasSemChapa: CargaRelRow[];
    rankingMaiorPercentual: CargaRelRow[];
    rankingMotoristas: AggRow[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
          if (v) params.set(k, v);
        });
        const res = await authFetch(`/api/relatorios?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erro ao gerar relatórios.');
        if (active) setData(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao gerar relatórios.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, refreshTrigger]);

  const isCargaReport =
    activeReport === 'porCarga' ||
    activeReport === 'cargasSemChapa' ||
    activeReport === 'rankingMaiorPercentual';

  const getActiveAggRows = (): AggRow[] => {
    if (!data) return [];
    if (activeReport === 'porMes' || activeReport === 'percentualSobreCargas') return data.porMes;
    if (activeReport === 'porMotorista') return data.porMotorista;
    if (activeReport === 'porPlaca') return data.porPlaca;
    if (activeReport === 'porCidade') return data.porCidade;
    if (activeReport === 'rankingMotoristas') return data.rankingMotoristas;
    return [];
  };

  const getActiveCargaRows = (): CargaRelRow[] => {
    if (!data) return [];
    if (activeReport === 'porCarga') return data.porCarga;
    if (activeReport === 'cargasSemChapa') return data.cargasSemChapa;
    if (activeReport === 'rankingMaiorPercentual') return data.rankingMaiorPercentual;
    return [];
  };

  const handleExport = () => {
    if (!data) return;
    if (isCargaReport) {
      const rows = getActiveCargaRows().map((c) => ({
        Carga: c.codigoCarga,
        Ano: c.ano,
        Mês: c.mes,
        Semana: c.semana,
        Motorista: c.motorista,
        Placa: c.placa,
        Cidade: c.cidade,
        UF: c.uf,
        Pedidos: c.qtdPedidos,
        'Qtd. Chapas': c.qtdChapas,
        'Valor Carga': c.valorCargas,
        'Custo Chapas': c.custoChapas,
        '% Custo': c.percentual,
        'Valor Após Chapas': c.valorAposChapas,
      }));
      exportRowsToExcel(rows, `relatorio_${activeReport}`, activeReport);
    } else {
      const rows = getActiveAggRows().map((r) => ({
        Agrupamento: r.chave,
        'Qtd. Cargas': r.qtdCargas,
        'Cargas com Chapa': r.cargasComChapa,
        'Qtd. Chapas': r.qtdChapas,
        'Valor Total Cargas': r.valorCargas,
        'Custo Total Chapas': r.custoChapas,
        '% Custo': r.percentual,
      }));
      exportRowsToExcel(rows, `relatorio_${activeReport}`, activeReport);
    }
  };

  return (
    <div>
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {REPORT_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveReport(t.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeReport === t.key
                    ? 'bg-[#0B1F3A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExport}
            disabled={loading || !data}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Relatório (.xlsx)
          </button>
        </div>

        {error && (
          <div className="m-4 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto max-h-[600px]">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Gerando relatório...</div>
          ) : isCargaReport ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#0B1F3A] text-white sticky top-0">
                <tr>
                  <th className="py-3 px-3 font-semibold">Carga</th>
                  <th className="py-3 px-3 font-semibold">Mês/Ano</th>
                  <th className="py-3 px-3 font-semibold">Motorista</th>
                  <th className="py-3 px-3 font-semibold">Placa</th>
                  <th className="py-3 px-3 font-semibold">Cidade/UF</th>
                  <th className="py-3 px-3 font-semibold text-right">Qtd. Chapas</th>
                  <th className="py-3 px-3 font-semibold text-right">Valor Carga</th>
                  <th className="py-3 px-3 font-semibold text-right">Custo Chapas</th>
                  <th className="py-3 px-3 font-semibold text-right">% Custo</th>
                  <th className="py-3 px-3 font-semibold text-right">Após Chapas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {getActiveCargaRows().length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500">
                      Nenhum registro encontrado para este relatório.
                    </td>
                  </tr>
                ) : (
                  getActiveCargaRows().map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => onOpenCarga(c.id)}
                      className="hover:bg-blue-50/50 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#1D63DC]">
                        {c.codigoCarga}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {c.mes} {c.ano || ''}
                      </td>
                      <td className="py-2.5 px-3 font-medium">{c.motorista || '—'}</td>
                      <td className="py-2.5 px-3 font-mono-num">{c.placa || '—'}</td>
                      <td className="py-2.5 px-3">
                        {c.cidade ? `${c.cidade}/${c.uf}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatNumber(c.qtdChapas)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatBRL(c.valorCargas)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-amber-800">
                        {formatBRL(c.custoChapas)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#1D63DC]">
                        {formatPercent(c.percentual)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatBRL(c.valorAposChapas)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#0B1F3A] text-white sticky top-0">
                <tr>
                  <th className="py-3 px-4 font-semibold">Agrupamento</th>
                  <th className="py-3 px-4 font-semibold text-right">Qtd. Cargas</th>
                  <th className="py-3 px-4 font-semibold text-right">Cargas c/ Chapa</th>
                  <th className="py-3 px-4 font-semibold text-right">Qtd. Chapas</th>
                  <th className="py-3 px-4 font-semibold text-right">Valor das Cargas</th>
                  <th className="py-3 px-4 font-semibold text-right">Custo dos Chapas</th>
                  <th className="py-3 px-4 font-semibold text-right">% sobre Cargas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {getActiveAggRows().length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500">
                      Nenhum registro encontrado para este relatório.
                    </td>
                  </tr>
                ) : (
                  getActiveAggRows().map((r) => (
                    <tr key={r.chave} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-[#0B1F3A]">{r.chave}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatNumber(r.qtdCargas)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatNumber(r.cargasComChapa)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatNumber(r.qtdChapas)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatBRL(r.valorCargas)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-amber-800">
                        {formatBRL(r.custoChapas)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#1D63DC]">
                        {formatPercent(r.percentual)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
