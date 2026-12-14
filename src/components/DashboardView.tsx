import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  DollarSign,
  Package,
  Percent,
  Truck,
  Users,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatBRL, formatNumber, formatPercent } from '../lib/format.ts';
import type { GlobalFilters } from '../shared/types.ts';
import {
  CargasVsChapasChart,
  CustoPorCidadeChart,
  CustoPorMesChart,
  CustoPorMotoristaChart,
  DistribuicaoCargasChart,
  PercentualPorMesChart,
} from './Charts.tsx';

interface DashboardPayload {
  kpis: {
    totalCargas: number;
    totalPedidos: number;
    valorTotalCargas: number;
    cargasComChapas: number;
    cargasSemChapas: number;
    cargasPendentes: number;
    totalChapasUtilizados: number;
    valorTotalPagoChapas: number;
    percentualGeralCusto: number;
  };
  charts: {
    porMes: Array<{
      mes: string;
      valorCargas: number;
      custoChapas: number;
      percentualCusto: number;
      qtdCargas: number;
    }>;
    porMotorista: Array<{
      motorista: string;
      custoChapas: number;
      valorCargas: number;
      percentualCusto: number;
    }>;
    porCidade: Array<{
      cidade: string;
      custoChapas: number;
      valorCargas: number;
      percentualCusto: number;
    }>;
    distribuicaoCargas: {
      comChapas: number;
      semChapas: number;
      conferenciaPendente: number;
    };
  };
}

interface DashboardViewProps {
  filters: GlobalFilters;
  refreshTrigger: number;
  onNavigateImport: () => void;
  onNavigateCargas: () => void;
}

export function DashboardView({
  filters,
  refreshTrigger,
  onNavigateImport,
  onNavigateCargas,
}: DashboardViewProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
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
        const res = await authFetch(`/api/dashboard?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erro ao carregar painel.');
        if (active) setData(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar painel.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, refreshTrigger]);

  const kpis = data?.kpis;

  return (
    <div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Empty onboarding banner when DB has 0 loads */}
          {kpis && kpis.totalCargas === 0 && !Object.values(filters).some(Boolean) && (
            <div className="mb-4 bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">
                  Nenhuma carga importada até o momento
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Importe sua planilha Excel de entregas para gerar automaticamente cargas, pedidos e habilitar o lançamento de chapas.
                </p>
              </div>
              <button
                type="button"
                onClick={onNavigateImport}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Importar Primeira Planilha
              </button>
            </div>
          )}

          {/* 8 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <KpiCard
              label="Total de Cargas"
              value={formatNumber(kpis?.totalCargas ?? 0)}
              sub="Cargas agrupadas no período"
              icon={<Truck className="w-4 h-4 text-[#1D63DC]" />}
              onClick={onNavigateCargas}
            />
            <KpiCard
              label="Total de Pedidos"
              value={formatNumber(kpis?.totalPedidos ?? 0)}
              sub="Registros conciliados"
              icon={<Package className="w-4 h-4 text-[#0B1F3A]" />}
            />
            <KpiCard
              label="Valor Total das Cargas"
              value={formatBRL(kpis?.valorTotalCargas ?? 0)}
              sub="Soma da coluna Total"
              icon={<DollarSign className="w-4 h-4 text-[#0B1F3A]" />}
            />
            <KpiCard
              label="Percentual Geral de Custo"
              value={formatPercent(kpis?.percentualGeralCusto ?? 0)}
              sub="Chapas ÷ Valor das Cargas"
              icon={<Percent className="w-4 h-4 text-[#1D63DC]" />}
              highlight
            />
            <KpiCard
              label="Cargas com Chapas"
              value={formatNumber(kpis?.cargasComChapas ?? 0)}
              sub="Com descarga registrada"
              icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            />
            <KpiCard
              label="Cargas sem Chapas"
              value={formatNumber(kpis?.cargasSemChapas ?? 0)}
              sub="Sem lançamento de chapa"
              icon={<XCircle className="w-4 h-4 text-slate-500" />}
            />
            <KpiCard
              label="Total de Chapas Utilizados"
              value={formatNumber(kpis?.totalChapasUtilizados ?? 0)}
              sub="Quantidade de ajudantes"
              icon={<Users className="w-4 h-4 text-[#1D63DC]" />}
            />
            <KpiCard
              label="Valor Total Pago aos Chapas"
              value={formatBRL(kpis?.valorTotalPagoChapas ?? 0)}
              sub="Custo operacional acumulado"
              icon={<DollarSign className="w-4 h-4 text-amber-600" />}
            />
          </div>

          {/* 6 Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <CustoPorMesChart data={data?.charts.porMes ?? []} />
            <PercentualPorMesChart data={data?.charts.porMes ?? []} />
            <CargasVsChapasChart data={data?.charts.porMes ?? []} />
            <DistribuicaoCargasChart
              comChapas={data?.charts.distribuicaoCargas.comChapas ?? 0}
              semChapas={data?.charts.distribuicaoCargas.semChapas ?? 0}
              conferenciaPendente={data?.charts.distribuicaoCargas.conferenciaPendente ?? 0}
            />
            <CustoPorMotoristaChart data={data?.charts.porMotorista ?? []} />
            <CustoPorCidadeChart data={data?.charts.porCidade ?? []} />
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
  highlight = false,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  highlight?: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`bg-white border rounded-lg p-4 ${
        highlight ? 'border-blue-200 bg-blue-50/30' : 'border-slate-200'
      } ${onClick ? 'cursor-pointer hover:border-[#1D63DC] transition-colors' : ''}`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-xs font-medium text-slate-600">{label}</span>
        {icon}
      </div>
      <div className="text-xl font-bold text-[#0B1F3A] font-mono-num tracking-tight">{value}</div>
      <div className="text-[11px] text-slate-500 mt-1">{sub}</div>
    </div>
  );
}
