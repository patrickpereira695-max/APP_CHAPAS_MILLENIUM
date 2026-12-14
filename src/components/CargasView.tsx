import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { exportRowsToExcel } from '../lib/excelClient.ts';
import { authFetch } from '../lib/firebase.ts';
import { formatBRL, formatNumber, formatPercent } from '../lib/format.ts';
import type {
  AppUserDTO,
  CargaResumo,
  ChapaCadastroDTO,
  GlobalFilters,
} from '../shared/types.ts';
import { CargaQuickPanel } from './CargaQuickPanel.tsx';

interface CargasResumoTotals {
  totalCargas: number;
  cargasComChapa: number;
  cargasSemChapa: number;
  cargasPendentes: number;
  totalPedidos: number;
  totalVolumes: number;
  valorTotalCargas: number;
  totalChapas: number;
  valorTotalChapas: number;
  percentualGeral: number;
}

interface CargasViewProps {
  filters: GlobalFilters;
  currentUser: AppUserDTO;
  chapasCadastrados: ChapaCadastroDTO[];
  defaultValorPadrao: number;
  refreshTrigger: number;
  onChanged: () => void;
  onOpenFullDetail: (cargaId: number) => void;
}

export function CargasView({
  filters,
  currentUser,
  chapasCadastrados,
  defaultValorPadrao,
  refreshTrigger,
  onChanged,
  onOpenFullDetail,
}: CargasViewProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('TODOS');
  const [sortBy, setSortBy] = useState('atualizadoEm');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<CargaResumo[]>([]);
  const [resumo, setResumo] = useState<CargasResumoTotals>({
    totalCargas: 0,
    cargasComChapa: 0,
    cargasSemChapa: 0,
    cargasPendentes: 0,
    totalPedidos: 0,
    totalVolumes: 0,
    valorTotalCargas: 0,
    totalChapas: 0,
    valorTotalChapas: 0,
    percentualGeral: 0,
  });
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [activeCargaId, setActiveCargaId] = useState<number | null>(null);

  const canWrite = currentUser.permissao !== 'VISUALIZADOR';

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [filters, status]);

  const buildQuery = (exportAll = false) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (status !== 'TODOS') params.set('status', status);
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);
    params.set('page', String(page));
    params.set('limit', '25');
    if (exportAll) params.set('export', 'true');
    return params.toString();
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await authFetch(`/api/cargas?${buildQuery(false)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erro ao carregar cargas.');
        if (active) {
          setItems(json.items ?? []);
          if (json.resumo) setResumo(json.resumo);
          setTotal(json.total ?? 0);
          setTotalPages(json.totalPages ?? 1);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar cargas.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, debouncedSearch, status, sortBy, sortDir, page, refreshTrigger]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await authFetch(`/api/cargas?${buildQuery(true)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao exportar cargas.');
      const rows = (json.items ?? []).map((c: CargaResumo) => ({
        Carga: c.codigoCarga,
        Ano: c.ano,
        Mês: c.mes,
        Semana: c.semana,
        Data: c.dataReferencia,
        Motorista: c.motorista,
        Placa: c.placa,
        Cidade: c.cidadePrincipal,
        UF: c.ufPrincipal,
        Pedidos: c.qtdPedidos,
        Clientes: c.qtdClientes,
        Volumes: c.totalVolumes,
        'Valor Carga': c.valorTotal,
        Chapas: c.nomesChapas || '',
        'Qtd. Chapas': c.qtdChapas,
        'Custo Chapas': c.valorTotalChapas,
        '% Custo': c.percentualChapas,
        'Valor Após Chapas': c.valorAposChapas,
        Status: c.status,
      }));
      exportRowsToExcel(rows, 'cargas_controle_chapas', 'Cargas');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na exportação.');
    } finally {
      setExporting(false);
    }
  };

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const renderSortIcon = (col: string) => {
    if (sortBy !== col) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1" />
    );
  };

  return (
    <div className="space-y-4">
      {/* Clean Single-Elevation 4-Metric Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Cargas no Filtro</div>
          <div className="text-xl font-bold text-[#0B1F3A] font-mono-num mt-0.5">
            {formatNumber(resumo.totalCargas)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
            {formatNumber(resumo.cargasComChapa)} c/ chapa · {formatNumber(resumo.cargasSemChapa)}{' '}
            sem chapa
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Valor Total das Cargas</div>
          <div className="text-xl font-bold text-[#0B1F3A] font-mono-num mt-0.5">
            {formatBRL(resumo.valorTotalCargas)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
            {formatNumber(resumo.totalPedidos)} pedidos · {formatNumber(resumo.totalVolumes, 0)} vol.
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Total Pago aos Chapas</div>
          <div className="text-xl font-bold text-amber-800 font-mono-num mt-0.5">
            {formatBRL(resumo.valorTotalChapas)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
            {formatNumber(resumo.totalChapas)} chapas lançados
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">% Custo de Descarga</div>
          <div className="text-xl font-bold text-[#1D63DC] font-mono-num mt-0.5">
            {formatPercent(resumo.percentualGeral)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Clique em qualquer carga para lançar chapas
          </div>
        </div>
      </div>

      {/* Master-Detail Workspace: Table on Left + Quick Chapa Panel on Right */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        <div className="flex-1 min-w-0 w-full bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Toolbar */}
          <div className="p-3.5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar carga, motorista, placa ou cliente..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D63DC]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
                {[
                  { key: 'TODOS', label: 'Todas' },
                  { key: 'SEM CHAPA', label: 'Sem Chapa' },
                  { key: 'COM CHAPA', label: 'Com Chapa' },
                  { key: 'CONFERÊNCIA PENDENTE', label: 'Conf. Pendente' },
                ].map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setStatus(st.key)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                      status === st.key
                        ? 'bg-white text-[#0B1F3A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleExport}
              disabled={exporting || total === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? 'Exportando...' : 'Exportar Excel'}
            </button>
          </div>

          {error && (
            <div className="m-4 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Loads Table */}
          <div className="overflow-x-auto max-h-[640px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#0B1F3A] text-white sticky top-0 z-10">
                <tr>
                  <th
                    onClick={() => toggleSort('codigoCarga')}
                    className="py-3 px-3 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Carga / Destino {renderSortIcon('codigoCarga')}
                  </th>
                  <th
                    onClick={() => toggleSort('motorista')}
                    className="py-3 px-3 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Motorista / Placa {renderSortIcon('motorista')}
                  </th>
                  <th className="py-3 px-3 font-semibold whitespace-nowrap">Período</th>
                  <th
                    onClick={() => toggleSort('totalVolumes')}
                    className="py-3 px-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                  >
                    Ped. / Vol. {renderSortIcon('totalVolumes')}
                  </th>
                  <th
                    onClick={() => toggleSort('valorTotal')}
                    className="py-3 px-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                  >
                    Valor Carga {renderSortIcon('valorTotal')}
                  </th>
                  <th
                    onClick={() => toggleSort('qtdChapas')}
                    className="py-3 px-3 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Chapas na Carga {renderSortIcon('qtdChapas')}
                  </th>
                  <th
                    onClick={() => toggleSort('valorTotalChapas')}
                    className="py-3 px-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                  >
                    Custo / % {renderSortIcon('valorTotalChapas')}
                  </th>
                  <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">
                    {canWrite ? 'Lançar' : 'Abrir'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Carregando cargas...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Nenhuma carga encontrada com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  items.map((c) => {
                    const isSelected = activeCargaId === c.id;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setActiveCargaId(c.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/90' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono-num font-bold text-[#1D63DC]">
                            {c.codigoCarga}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                            {c.cidadePrincipal
                              ? `${c.cidadePrincipal}${c.ufPrincipal ? `/${c.ufPrincipal}` : ''}`
                              : 'Destino N/I'}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-medium text-slate-900 truncate max-w-[180px]">
                            {c.motorista || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-num">
                            {c.placa || 'Sem placa'}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-mono-num text-slate-800">
                            {c.dataReferencia || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.semana || c.mes || '—'}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-right font-mono-num whitespace-nowrap">
                          <div className="font-medium text-slate-800">
                            {formatNumber(c.qtdPedidos)} ped.
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatNumber(c.totalVolumes, 0)} vol.
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#0B1F3A] whitespace-nowrap">
                          {formatBRL(c.valorTotal)}
                        </td>

                        <td className="py-2.5 px-3 max-w-[200px]">
                          {c.conferenciaPendente ? (
                            <div>
                              <span className="font-semibold text-amber-700">
                                Conf. Pendente
                              </span>
                              {c.nomesChapas && (
                                <div className="text-[11px] text-slate-600 truncate">
                                  {c.nomesChapas}
                                </div>
                              )}
                            </div>
                          ) : c.qtdChapas > 0 ? (
                            <div>
                              <div className="font-semibold text-emerald-700 font-mono-num">
                                {c.qtdChapas} {c.qtdChapas === 1 ? 'chapa' : 'chapas'}
                              </div>
                              <div className="text-[11px] text-slate-600 truncate">
                                {c.nomesChapas || 'Lançado'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Sem chapa</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right font-mono-num whitespace-nowrap">
                          <div
                            className={`font-semibold ${
                              c.valorTotalChapas > 0 ? 'text-amber-800' : 'text-slate-400'
                            }`}
                          >
                            {formatBRL(c.valorTotalChapas)}
                          </div>
                          <div className="text-[11px] font-semibold text-[#1D63DC]">
                            {formatPercent(c.percentualChapas)}
                          </div>
                        </td>

                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCargaId(c.id);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                              c.qtdChapas > 0
                                ? 'bg-slate-100 text-[#0B1F3A] hover:bg-slate-200'
                                : 'bg-[#1D63DC] text-white hover:bg-[#1752ba]'
                            }`}
                          >
                            {c.qtdChapas > 0 ? (
                              <>
                                <Users className="w-3 h-3" />
                                Gerenciar
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                Chapa
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-4 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-mono-num">
              Total: {formatNumber(total)} {total === 1 ? 'carga' : 'cargas'} · Página {page} de{' '}
              {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Anterior
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                Próxima
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Split Quick-Launch Panel for Selected Load */}
        {activeCargaId && (
          <>
            <div
              onClick={() => setActiveCargaId(null)}
              className="fixed inset-0 z-30 bg-slate-900/40 xl:hidden"
            />
            <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-md p-3 bg-[#f4f6f9] xl:p-0 xl:bg-transparent xl:static xl:z-auto xl:w-[430px] shrink-0 xl:sticky xl:top-18 overflow-y-auto">
              <CargaQuickPanel
                cargaId={activeCargaId}
                currentUser={currentUser}
                chapasCadastrados={chapasCadastrados}
                defaultValorPadrao={defaultValorPadrao}
                onClose={() => setActiveCargaId(null)}
                onChanged={onChanged}
                onOpenFullDetail={(id) => {
                  setActiveCargaId(null);
                  onOpenFullDetail(id);
                }}
              />
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
