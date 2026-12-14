import { useState } from 'react';
import { Filter, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { EMPTY_FILTERS, type FilterOptions, type GlobalFilters } from '../shared/types.ts';

interface FilterBarProps {
  filters: GlobalFilters;
  options: FilterOptions;
  onChange: (next: GlobalFilters) => void;
}

const FILTER_LABELS: Record<keyof GlobalFilters, string> = {
  ano: 'Ano',
  mes: 'Mês',
  semana: 'Semana',
  motorista: 'Motorista',
  placa: 'Placa',
  carga: 'Carga',
  cidade: 'Cidade',
  uf: 'UF',
};

export function FilterBar({ filters, options, onChange }: FilterBarProps) {
  const hasSecondaryActive = Boolean(filters.placa || filters.cidade || filters.uf);
  const [showMore, setShowMore] = useState(hasSecondaryActive);

  const activeEntries = (Object.entries(filters) as Array<[keyof GlobalFilters, string]>).filter(
    ([, v]) => Boolean(v),
  );

  const update = (key: keyof GlobalFilters, value: string) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-3 mb-4 space-y-2.5">
      {/* Primary single-row filter controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1F3A] pr-1 whitespace-nowrap">
          <Filter className="w-3.5 h-3.5 text-[#1D63DC]" />
          <span>Filtros</span>
        </div>

        <select
          aria-label="Ano"
          value={filters.ano}
          onChange={(e) => update('ano', e.target.value)}
          className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC] min-w-[100px]"
        >
          <option value="">Ano (Todos)</option>
          {options.anos.map((a) => (
            <option key={a} value={String(a)}>
              {a}
            </option>
          ))}
        </select>

        <select
          aria-label="Mês"
          value={filters.mes}
          onChange={(e) => update('mes', e.target.value)}
          className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC] min-w-[130px]"
        >
          <option value="">Mês (Todos)</option>
          {options.meses.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <select
          aria-label="Semana"
          value={filters.semana}
          onChange={(e) => update('semana', e.target.value)}
          className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC] min-w-[140px]"
        >
          <option value="">Semana (Todas)</option>
          {options.semanas.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Motorista"
          value={filters.motorista}
          onChange={(e) => update('motorista', e.target.value)}
          className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC] flex-1 min-w-[180px] max-w-[260px]"
        >
          <option value="">Motorista (Todos)</option>
          {options.motoristas.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <div className="relative min-w-[140px] max-w-[180px]">
          <input
            type="text"
            list="global-cargas-list"
            aria-label="Filtrar por Carga"
            value={filters.carga}
            onChange={(e) => update('carga', e.target.value.toUpperCase())}
            placeholder="Nº Carga..."
            className="w-full h-9 px-2.5 text-xs font-mono-num bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC]"
          />
          <datalist id="global-cargas-list">
            {options.cargas.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className={`inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
            showMore || hasSecondaryActive
              ? 'bg-blue-50 border-blue-200 text-[#1D63DC]'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Mais filtros
        </button>

        {activeEntries.length > 0 && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTERS)}
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors whitespace-nowrap shrink-0 ml-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpar ({activeEntries.length})
          </button>
        )}
      </div>

      {/* Optional secondary filters: Placa, Cidade, UF */}
      {showMore && (
        <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select
            aria-label="Placa"
            value={filters.placa}
            onChange={(e) => update('placa', e.target.value)}
            className="h-9 px-2.5 text-xs font-mono-num bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC]"
          >
            <option value="">Placa (Todas)</option>
            {options.placas.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Cidade"
            value={filters.cidade}
            onChange={(e) => update('cidade', e.target.value)}
            className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC]"
          >
            <option value="">Cidade (Todas)</option>
            {options.cidades.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="UF"
            value={filters.uf}
            onChange={(e) => update('uf', e.target.value)}
            className="h-9 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC]"
          >
            <option value="">UF (Todas)</option>
            {options.ufs.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Active removable filter buttons */}
      {activeEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] text-slate-500 mr-1">Ativos:</span>
          {activeEntries.map(([key, value]) => (
            <button
              key={key}
              type="button"
              onClick={() => update(key, '')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-[#0B1F3A] rounded-md transition-colors"
            >
              <span className="text-slate-500">{FILTER_LABELS[key]}:</span>
              <span className="font-semibold">{value}</span>
              <X className="w-3 h-3 text-slate-500" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
