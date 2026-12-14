import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatBRL, formatNumber, formatPercent } from '../lib/format.ts';
import type { CargaResumo, LancamentoChapaDTO } from '../shared/types.ts';

interface PedidoModalProps {
  pedidoId: number | null;
  onClose: () => void;
  onOpenCarga?: (cargaId: number) => void;
}

export function PedidoModal({ pedidoId, onClose, onOpenCarga }: PedidoModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pedido, setPedido] = useState<Record<string, unknown> | null>(null);
  const [cargaResumo, setCargaResumo] = useState<CargaResumo | null>(null);
  const [lancamentos, setLancamentos] = useState<LancamentoChapaDTO[]>([]);

  useEffect(() => {
    if (!pedidoId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await authFetch(`/api/pedidos/${pedidoId}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erro ao carregar pedido.');
        if (active) {
          setPedido(json.pedido);
          setCargaResumo(json.cargaResumo);
          setLancamentos(json.lancamentosCarga ?? []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar pedido.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [pedidoId]);

  if (!pedidoId) return null;

  const campos: Array<{ label: string; value: string }> = pedido
    ? [
        { label: 'Mês', value: String(pedido['mes'] || '—') },
        { label: 'SEMANA', value: String(pedido['semana'] || '—') },
        { label: 'Ano', value: String(pedido['ano'] || '—') },
        { label: 'CARGA', value: String(pedido['carga'] || '—') },
        { label: 'Motorista', value: String(pedido['motorista'] || '—') },
        { label: 'Placa', value: String(pedido['placa'] || '—') },
        { label: 'Sequência', value: String(pedido['sequencia'] || '—') },
        { label: 'Tipo Ordem', value: String(pedido['tipoOrdem'] || '—') },
        { label: 'Nro Ordem', value: String(pedido['nroOrdem'] || '—') },
        { label: 'Cliente', value: String(pedido['cliente'] || '—') },
        { label: 'Razão Social', value: String(pedido['razaoSocial'] || '—') },
        { label: 'Volumes', value: formatNumber(Number(pedido['volumes'] || 0), 2) },
        { label: 'Praça', value: String(pedido['praca'] || '—') },
        { label: 'Total', value: formatBRL(Number(pedido['total'] || 0)) },
        { label: 'Rota', value: String(pedido['rota'] || '—') },
        { label: 'ENDEREÇO', value: String(pedido['endereco'] || '—') },
        { label: 'Cidade', value: String(pedido['cidade'] || '—') },
        { label: 'UF', value: String(pedido['uf'] || '—') },
        { label: 'Tipo 1', value: String(pedido['tipo1'] || '—') },
        { label: 'Tipo 2', value: String(pedido['tipo2'] || '—') },
        { label: 'Entregas', value: formatNumber(Number(pedido['entregas'] || 0), 0) },
        { label: 'Roteiro', value: String(pedido['roteiro'] || '—') },
        { label: 'Roteiro 2', value: String(pedido['roteiro2'] || '—') },
        { label: 'População', value: String(pedido['populacao'] || '—') },
        { label: 'Cidades /Uf', value: String(pedido['cidadesUf'] || '—') },
        { label: 'Agendado', value: String(pedido['agendado'] || '—') },
        { label: 'Peso', value: formatNumber(Number(pedido['peso'] || 0), 3) },
        { label: 'Dados', value: String(pedido['dados'] || '—') },
        { label: 'ENTREGUE', value: String(pedido['entregue'] || '—') },
        { label: 'DATA', value: String(pedido['data'] || '—') },
        { label: 'HORA', value: String(pedido['hora'] || '—') },
        { label: 'Faturado', value: String(pedido['faturado'] || '—') },
        { label: 'Data em', value: String(pedido['dataEm'] || '—') },
        { label: 'Hora em', value: String(pedido['horaEm'] || '—') },
        { label: 'Dig', value: String(pedido['dig'] || '—') },
        { label: 'Ent', value: String(pedido['ent'] || '—') },
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B1F3A] text-white shrink-0">
          <div>
            <h3 className="text-sm font-semibold">
              Detalhes do Pedido {pedido ? `· Ordem ${String(pedido['nroOrdem'] || '')}` : ''}
            </h3>
            {pedido && (
              <p className="text-xs text-slate-300">
                {String(pedido['cliente'] || '')} — {String(pedido['razaoSocial'] || '')}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {loading && <div className="text-xs text-slate-500">Carregando dados do pedido...</div>}
          {error && <div className="text-xs text-red-700 bg-red-50 p-3 rounded">{error}</div>}

          {!loading && pedido && (
            <>
              {cargaResumo && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                        Carga Vinculada
                      </span>
                      <h4 className="text-sm font-bold text-[#0B1F3A] font-mono-num">
                        {cargaResumo.codigoCarga} · {cargaResumo.motorista} ({cargaResumo.placa})
                      </h4>
                    </div>
                    {onOpenCarga && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCarga(cargaResumo.id);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors"
                      >
                        Abrir Carga Completa
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">Valor da Carga</span>
                      <span className="font-bold text-[#0B1F3A] font-mono-num">
                        {formatBRL(cargaResumo.valorTotal)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Chapas Utilizados</span>
                      <span className="font-bold text-[#0B1F3A] font-mono-num">
                        {formatNumber(cargaResumo.qtdChapas)} ({lancamentos.length} lanç.)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Custo dos Chapas</span>
                      <span className="font-bold text-amber-700 font-mono-num">
                        {formatBRL(cargaResumo.valorTotalChapas)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">% Custo na Carga</span>
                      <span className="font-bold text-[#1D63DC] font-mono-num">
                        {formatPercent(cargaResumo.percentualChapas)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold text-[#0B1F3A] mb-2.5">
                  Todos os Campos Originais da Planilha (36 colunas)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {campos.map((c) => (
                    <div key={c.label} className="p-2.5 bg-white border border-slate-200 rounded">
                      <span className="block text-[10px] text-slate-500 font-medium">{c.label}</span>
                      <span className="block text-xs font-semibold text-slate-900 mt-0.5 break-words">
                        {c.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
