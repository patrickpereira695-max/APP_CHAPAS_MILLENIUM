import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { exportRowsToExcel } from '../lib/excelClient.ts';
import { formatBRL, formatNumber } from '../lib/format.ts';
import type { GlobalFilters } from '../shared/types.ts';
import { PedidoModal } from './PedidoModal.tsx';

interface PedidosViewProps {
  filters: GlobalFilters;
  refreshTrigger: number;
  onOpenCarga: (cargaId: number) => void;
}

interface PedidoItem {
  id: number;
  cargaId: number;
  mes: string;
  semana: string;
  carga: string;
  motorista: string;
  placa: string;
  sequencia: string;
  tipoOrdem: string;
  nroOrdem: string;
  cliente: string;
  razaoSocial: string;
  volumes: number;
  total: number;
  cidade: string;
  uf: string;
  entregue: string;
  faturado: string;
  ano: number;
  presenteUltimaImportacao: boolean;
}

export function PedidosView({
  filters,
  refreshTrigger,
  onOpenCarga,
}: PedidosViewProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [entregue, setEntregue] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<PedidoItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [selectedPedidoId, setSelectedPedidoId] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [filters, entregue]);

  const buildQuery = (exportAll = false) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (entregue) params.set('entregue', entregue);
    params.set('page', String(page));
    params.set('limit', '30');
    if (exportAll) params.set('export', 'true');
    return params.toString();
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await authFetch(`/api/pedidos?${buildQuery(false)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erro ao listar pedidos.');
        if (active) {
          setItems(json.items ?? []);
          setTotal(json.total ?? 0);
          setTotalPages(json.totalPages ?? 1);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao listar pedidos.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, debouncedSearch, entregue, page, refreshTrigger]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await authFetch(`/api/pedidos?${buildQuery(true)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao exportar pedidos.');
      const exportData = (json.items ?? []).map((p: Record<string, unknown>) => ({
        Mês: p['mes'],
        SEMANA: p['semana'],
        CARGA: p['carga'],
        Motorista: p['motorista'],
        Placa: p['placa'],
        Sequência: p['sequencia'],
        'Tipo Ordem': p['tipoOrdem'],
        'Nro Ordem': p['nroOrdem'],
        Cliente: p['cliente'],
        'Razão Social': p['razaoSocial'],
        Volumes: p['volumes'],
        Total: p['total'],
        Cidade: p['cidade'],
        UF: p['uf'],
        ENTREGUE: p['entregue'],
        DATA: p['data'],
        Faturado: p['faturado'],
        Ano: p['ano'],
      }));
      exportRowsToExcel(exportData, 'pedidos_controle_chapas', 'Pedidos');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na exportação.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nro ordem, cliente, razão social, cidade ou carga..."
                className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D63DC]"
              />
            </div>

            <select
              aria-label="Filtrar por entrega"
              value={entregue}
              onChange={(e) => setEntregue(e.target.value)}
              className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:border-[#1D63DC]"
            >
              <option value="">Entrega (Todos)</option>
              <option value="SIM">Entregue: SIM / FEITO</option>
              <option value="NÃO">Entregue: NÃO / PENDENTE</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || total === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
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

        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0B1F3A] text-white sticky top-0 z-10">
              <tr>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Mês</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Semana</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Carga</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Motorista</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Placa</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Seq.</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Tipo Ordem</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Nro Ordem</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Cliente</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Razão Social</th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Volumes</th>
                <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Total</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Cidade</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">UF</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Faturado</th>
                <th className="py-3 px-3 font-semibold whitespace-nowrap">Entrega</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={16} className="py-10 text-center text-slate-500">
                    Carregando pedidos...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={16} className="py-10 text-center text-slate-500">
                    Nenhum pedido encontrado.
                  </td>
                </tr>
              ) : (
                items.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedPedidoId(p.id)}
                    className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">{p.mes || '—'}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{p.semana || '—'}</td>
                    <td className="py-2.5 px-3 font-mono-num font-semibold text-[#1D63DC] whitespace-nowrap">
                      {p.carga || '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{p.motorista || '—'}</td>
                    <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{p.placa || '—'}</td>
                    <td className="py-2.5 px-3 font-mono-num">{p.sequencia || '—'}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{p.tipoOrdem || '—'}</td>
                    <td className="py-2.5 px-3 font-mono-num font-semibold">{p.nroOrdem || '—'}</td>
                    <td className="py-2.5 px-3 font-mono-num">{p.cliente || '—'}</td>
                    <td className="py-2.5 px-3 max-w-[220px] truncate font-medium text-slate-900">
                      {p.razaoSocial || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{formatNumber(p.volumes, 0)}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#0B1F3A] whitespace-nowrap">
                      {formatBRL(p.total)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{p.cidade || '—'}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{p.uf || '—'}</td>
                    <td className="py-2.5 px-3 font-mono-num whitespace-nowrap text-slate-700">
                      {p.faturado || '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-semibold">
                      <span
                        className={
                          p.entregue === 'SIM' || p.entregue === 'FEITO'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {p.entregue || '—'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="font-mono-num">
            Total: {formatNumber(total)} {total === 1 ? 'pedido' : 'pedidos'} · Página {page} de {totalPages}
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

      <PedidoModal
        pedidoId={selectedPedidoId}
        onClose={() => setSelectedPedidoId(null)}
        onOpenCarga={onOpenCarga}
      />
    </div>
  );
}
