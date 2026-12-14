import { useState } from 'react';
import { formatBRL, formatNumber, formatPercent } from '../lib/format.ts';

interface MonthChartPoint {
  mes: string;
  valorCargas: number;
  custoChapas: number;
  percentualCusto: number;
  qtdCargas: number;
}

interface DriverChartPoint {
  motorista: string;
  custoChapas: number;
  valorCargas: number;
  percentualCusto: number;
}

interface CityChartPoint {
  cidade: string;
  custoChapas: number;
  valorCargas: number;
  percentualCusto: number;
}

export function CustoPorMesChart({ data }: { data: MonthChartPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const maxVal = Math.max(...data.map((d) => d.custoChapas), 1);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0B1F3A]">1. Custo com Chapas por Mês</h3>
          <p className="text-xs text-slate-500">Total pago aos chapas em cada período</p>
        </div>
      </div>
      {data.length === 0 ? (
        <EmptyChartState />
      ) : (
        <div className="h-56 flex items-end gap-2 pt-6 pb-2 px-1 overflow-x-auto">
          {data.map((item, idx) => {
            const pct = Math.max(4, (item.custoChapas / maxVal) * 100);
            const active = hoverIdx === idx;
            return (
              <div
                key={item.mes}
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                className="flex-1 min-w-[44px] flex flex-col items-center h-full justify-end relative group"
              >
                {active && (
                  <div className="absolute -top-2 z-10 bg-[#0B1F3A] text-white text-[11px] px-2 py-1 rounded shadow-sm whitespace-nowrap font-mono-num">
                    {item.mes}: {formatBRL(item.custoChapas)}
                  </div>
                )}
                <div className="w-full max-w-[40px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t transition-colors ${
                      active ? 'bg-[#1D63DC]' : 'bg-[#0B1F3A]/85'
                    }`}
                    style={{ height: `${item.custoChapas === 0 ? 2 : pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-medium text-slate-600 mt-1.5 truncate max-w-full">
                  {item.mes.slice(0, 3)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PercentualPorMesChart({ data }: { data: MonthChartPoint[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const maxPct = Math.max(...data.map((d) => d.percentualCusto), 1);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-[#0B1F3A]">2. Percentual de Custo por Mês</h3>
          <p className="text-xs text-slate-500">Relação custo chapas / valor das cargas</p>
        </div>
      </div>
      {data.length === 0 ? (
        <EmptyChartState />
      ) : (
        <div className="h-56 relative pt-4">
          <svg viewBox="0 0 500 180" className="w-full h-44 overflow-visible">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = 160 - t * 140;
              return (
                <g key={t}>
                  <line x1="36" y1={y} x2="490" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                  <text x="0" y={y + 3} fontSize="10" fill="#64748b" className="font-mono-num">
                    {formatPercent(maxPct * t)}
                  </text>
                </g>
              );
            })}
            {data.length > 1 && (
              <polyline
                fill="none"
                stroke="#1D63DC"
                strokeWidth="2.5"
                strokeLinejoin="round"
                points={data
                  .map((d, idx) => {
                    const x = 50 + (idx / Math.max(1, data.length - 1)) * 425;
                    const y = 160 - (d.percentualCusto / maxPct) * 140;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
            )}
            {data.map((d, idx) => {
              const x = data.length === 1 ? 260 : 50 + (idx / (data.length - 1)) * 425;
              const y = 160 - (d.percentualCusto / maxPct) * 140;
              const active = hoverIdx === idx;
              return (
                <g
                  key={d.mes}
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={active ? 6 : 4}
                    fill={active ? '#0B1F3A' : '#1D63DC'}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <text x={x} y={176} textAnchor="middle" fontSize="10" fill="#475569">
                    {d.mes.slice(0, 3)}
                  </text>
                </g>
              );
            })}
          </svg>
          {hoverIdx !== null && data[hoverIdx] && (
            <div className="text-xs text-[#0B1F3A] font-mono-num text-right mt-1">
              {data[hoverIdx].mes}: {formatPercent(data[hoverIdx].percentualCusto)} ({formatBRL(data[hoverIdx].custoChapas)} / {formatBRL(data[hoverIdx].valorCargas)})
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function CargasVsChapasChart({ data }: { data: MonthChartPoint[] }) {
  const maxCarga = Math.max(...data.map((d) => d.valorCargas), 1);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#0B1F3A]">3. Valor das Cargas × Valor dos Chapas</h3>
          <p className="text-xs text-slate-500">Comparativo financeiro mensal</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#0B1F3A] rounded-xs inline-block" /> Cargas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-[#D97706] rounded-xs inline-block" /> Chapas
          </span>
        </div>
      </div>
      {data.length === 0 ? (
        <EmptyChartState />
      ) : (
        <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
          {data.map((d) => {
            const wCarga = Math.max(2, (d.valorCargas / maxCarga) * 100);
            const wChapa = d.valorCargas > 0 ? Math.max(1, (d.custoChapas / maxCarga) * 100) : 0;
            return (
              <div key={d.mes} className="text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-slate-700">{d.mes}</span>
                  <span className="font-mono-num text-slate-600">
                    {formatBRL(d.valorCargas)} · <span className="text-amber-700 font-semibold">{formatBRL(d.custoChapas)}</span> ({formatPercent(d.percentualCusto)})
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded overflow-hidden flex flex-col gap-0.5">
                  <div className="h-1.5 bg-[#0B1F3A] rounded-r" style={{ width: `${wCarga}%` }} />
                  <div className="h-1 bg-[#D97706] rounded-r" style={{ width: `${Math.min(100, wChapa * 8)}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DistribuicaoCargasChart({
  comChapas,
  semChapas,
  conferenciaPendente,
}: {
  comChapas: number;
  semChapas: number;
  conferenciaPendente: number;
}) {
  const total = comChapas + semChapas;
  const pctCom = total > 0 ? (comChapas / total) * 100 : 0;
  const pctSem = total > 0 ? (semChapas / total) * 100 : 0;

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const strokeCom = (pctCom / 100) * circumference;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-[#0B1F3A]">4. Cargas Com e Sem Chapas</h3>
        <p className="text-xs text-slate-500">Distribuição operacional do período</p>
      </div>
      {total === 0 ? (
        <EmptyChartState />
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
          <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 140 140" className="w-36 h-36 -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="16"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#1D63DC"
                strokeWidth="16"
                strokeDasharray={`${strokeCom} ${circumference}`}
                strokeLinecap="butt"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-[#0B1F3A] font-mono-num">{formatNumber(total)}</span>
              <span className="text-[11px] text-slate-500">Cargas</span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="flex items-center gap-2 font-medium text-slate-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#1D63DC]" />
                Com Chapas
              </span>
              <span className="font-mono-num font-semibold text-[#0B1F3A]">
                {formatNumber(comChapas)} ({formatPercent(pctCom)})
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="flex items-center gap-2 font-medium text-slate-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-300" />
                Sem Chapas
              </span>
              <span className="font-mono-num font-semibold text-slate-700">
                {formatNumber(semChapas)} ({formatPercent(pctSem)})
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium text-amber-700">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                Conferência Pendente
              </span>
              <span className="font-mono-num font-semibold text-amber-700">
                {formatNumber(conferenciaPendente)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function RankingHorizontalChart({
  title,
  subtitle,
  items,
  accentClass = 'bg-[#1D63DC]',
}: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; custoChapas: number; percentualCusto: number }>;
  accentClass?: string;
}) {
  const maxVal = Math.max(...items.map((i) => i.custoChapas), 1);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-[#0B1F3A]">{title}</h3>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      {items.length === 0 ? (
        <EmptyChartState />
      ) : (
        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
          {items.map((item) => {
            const width = item.custoChapas > 0 ? Math.max(4, (item.custoChapas / maxVal) * 100) : 0;
            return (
              <div key={item.label} className="text-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-medium text-slate-800 truncate">{item.label}</span>
                  <span className="font-mono-num text-slate-700 shrink-0">
                    {formatBRL(item.custoChapas)} · {formatPercent(item.percentualCusto)}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded overflow-hidden">
                  <div className={`h-full ${accentClass} rounded`} style={{ width: `${width}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CustoPorMotoristaChart({ data }: { data: DriverChartPoint[] }) {
  return (
    <RankingHorizontalChart
      title="5. Custo com Chapas por Motorista"
      subtitle="Top 10 motoristas por custo total de descarga"
      items={data.map((d) => ({
        label: d.motorista,
        custoChapas: d.custoChapas,
        percentualCusto: d.percentualCusto,
      }))}
      accentClass="bg-[#0B1F3A]"
    />
  );
}

export function CustoPorCidadeChart({ data }: { data: CityChartPoint[] }) {
  return (
    <RankingHorizontalChart
      title="6. Custo com Chapas por Cidade"
      subtitle="Top 10 cidades por custo total de descarga"
      items={data.map((c) => ({
        label: c.cidade,
        custoChapas: c.custoChapas,
        percentualCusto: c.percentualCusto,
      }))}
      accentClass="bg-[#1D63DC]"
    />
  );
}

function EmptyChartState() {
  return (
    <div className="h-44 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-md">
      Nenhum dado disponível para os filtros selecionados.
    </div>
  );
}
