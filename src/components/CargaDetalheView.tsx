import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatBRL,
  formatDateIsoToBr,
  formatDateTimeBr,
  formatNumber,
  formatPercent,
} from '../lib/format.ts';
import type {
  AppUserDTO,
  CargaResumo,
  ChapaCadastroDTO,
  LancamentoChapaDTO,
} from '../shared/types.ts';
import { ChapaModal } from './ChapaModal.tsx';
import { PedidoModal } from './PedidoModal.tsx';

interface CargaDetalheViewProps {
  cargaId: number;
  currentUser: AppUserDTO;
  chapasCadastrados: ChapaCadastroDTO[];
  defaultValorPadrao?: number;
  onBack: () => void;
  onChanged: () => void;
}

interface PedidoRow {
  id: number;
  sequencia: string;
  nroOrdem: string;
  cliente: string;
  razaoSocial: string;
  cidade: string;
  uf: string;
  tipoOrdem: string;
  volumes: number;
  total: number;
  entregue: string;
  data: string;
  presenteUltimaImportacao: boolean;
}

interface HistoricoItem {
  id: number;
  acao: string;
  descricao: string;
  usuarioNome: string;
  criadoEm: string;
}

export function CargaDetalheView({
  cargaId,
  currentUser,
  chapasCadastrados,
  defaultValorPadrao = 50,
  onBack,
  onChanged,
}: CargaDetalheViewProps) {
  const [carga, setCarga] = useState<CargaResumo | null>(null);
  const [pedidos, setPedidos] = useState<PedidoRow[]>([]);
  const [lancamentos, setLancamentos] = useState<LancamentoChapaDTO[]>([]);
  const [historico, setHistorico] = useState<HistoricoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [observacoes, setObservacoes] = useState('');
  const [savingObs, setSavingObs] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLanc, setEditingLanc] = useState<LancamentoChapaDTO | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [selectedPedidoId, setSelectedPedidoId] = useState<number | null>(null);

  const canWrite = currentUser.permissao !== 'VISUALIZADOR';

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch(`/api/cargas/${cargaId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar detalhes da carga.');
      setCarga(json.carga);
      setObservacoes(json.carga.observacoes ?? '');
      setPedidos(json.pedidos ?? []);
      setLancamentos(json.lancamentos ?? []);
      setHistorico(json.historico ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar carga.');
    } finally {
      setLoading(false);
    }
  }, [cargaId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleToggleConferencia = async () => {
    if (!carga || !canWrite) return;
    try {
      const res = await authFetch(`/api/cargas/${carga.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ conferenciaPendente: !carga.conferenciaPendente }),
      });
      if (!res.ok) throw new Error('Falha ao atualizar conferência.');
      await loadDetail();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar status.');
    }
  };

  const handleSaveObservacoes = async () => {
    if (!carga || !canWrite) return;
    setSavingObs(true);
    try {
      const res = await authFetch(`/api/cargas/${carga.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ observacoes }),
      });
      if (!res.ok) throw new Error('Falha ao salvar observações.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar observações.');
    } finally {
      setSavingObs(false);
    }
  };

  const handleDeleteLancamento = async (id: number) => {
    try {
      const res = await authFetch(`/api/lancamentos/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir lançamento.');
      setConfirmDeleteId(null);
      await loadDetail();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir lançamento.');
    }
  };

  if (loading && !carga) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-8 text-xs text-slate-500">
        Carregando detalhamento da carga...
      </div>
    );
  }

  if (error && !carga) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D63DC] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Voltar para Cargas
        </button>
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      </div>
    );
  }

  if (!carga) return null;

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Voltar para Cargas
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <button
              type="button"
              onClick={handleToggleConferencia}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                carga.conferenciaPendente
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
              }`}
            >
              {carga.conferenciaPendente ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Concluir Conferência
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Marcar Conferência Pendente
                </>
              )}
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setEditingLanc(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors"
            >
              <Plus className="w-4 h-4" />
              + ADICIONAR CHAPA
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Load Header Summary */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Carga</span>
              <span>·</span>
              <span>{carga.mes || 'Mês N/I'} {carga.ano || ''}</span>
              <span>·</span>
              <span
                className={`font-semibold ${
                  carga.status === 'COM CHAPA'
                    ? 'text-emerald-700'
                    : carga.status === 'CONFERÊNCIA PENDENTE'
                      ? 'text-amber-700'
                      : 'text-slate-600'
                }`}
              >
                {carga.status}
              </span>
            </div>
            <h2 className="text-xl font-bold text-[#0B1F3A] font-mono-num mt-0.5">
              {carga.codigoCarga}
            </h2>
          </div>

          <div className="text-right">
            <span className="text-xs text-slate-500 block">Valor Total da Carga</span>
            <span className="text-2xl font-bold text-[#0B1F3A] font-mono-num">
              {formatBRL(carga.valorTotal)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 text-xs">
          <div>
            <span className="text-slate-500 block">Motorista</span>
            <span className="font-semibold text-slate-900">{carga.motorista || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Placa</span>
            <span className="font-semibold font-mono-num text-slate-900">{carga.placa || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Semana</span>
            <span className="font-semibold text-slate-900">{carga.semana || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Data Referência</span>
            <span className="font-semibold font-mono-num text-slate-900">{carga.dataReferencia || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500 block">Pedidos / Clientes</span>
            <span className="font-semibold font-mono-num text-slate-900">
              {formatNumber(carga.qtdPedidos)} / {formatNumber(carga.qtdClientes)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">Total Volumes</span>
            <span className="font-semibold font-mono-num text-slate-900">
              {formatNumber(carga.totalVolumes, 0)}
            </span>
          </div>
        </div>
      </div>

      {/* RESUMO DOS CHAPAS */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-[#0B1F3A]">RESUMO DOS CHAPAS</h3>
          <span className="text-[11px] text-slate-500">
            Cálculo gerencial automático — o valor restante não representa lucro líquido da operação
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
            <span className="text-xs text-slate-600 block">Quantidade de Chapas</span>
            <span className="text-xl font-bold text-[#0B1F3A] font-mono-num mt-1 block">
              {formatNumber(carga.qtdChapas)}
            </span>
          </div>

          <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-md">
            <span className="text-xs text-amber-800 block">Valor Total dos Chapas</span>
            <span className="text-xl font-bold text-amber-900 font-mono-num mt-1 block">
              {formatBRL(carga.valorTotalChapas)}
            </span>
          </div>

          <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-md">
            <span className="text-xs text-blue-800 block">Percentual de Custo</span>
            <span className="text-xl font-bold text-[#1D63DC] font-mono-num mt-1 block">
              {formatPercent(carga.percentualChapas)}
            </span>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
            <span className="text-xs text-slate-600 block">Valor Após Custo dos Chapas</span>
            <span className="text-xl font-bold text-[#0B1F3A] font-mono-num mt-1 block">
              {formatBRL(carga.valorAposChapas)}
            </span>
          </div>
        </div>

        {/* Chapas lançados nesta carga */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-bold text-[#0B1F3A]">
              Lançamentos de Chapas na Carga ({lancamentos.length})
            </h4>
          </div>

          {lancamentos.length === 0 ? (
            <div className="p-6 text-center border border-dashed border-slate-300 rounded-md text-xs text-slate-500">
              Nenhum chapa registrado para esta carga. Clique em{' '}
              <span className="font-semibold text-[#1D63DC]">+ ADICIONAR CHAPA</span> para lançar.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Data</th>
                    <th className="py-2.5 px-3 font-semibold">Tipo</th>
                    <th className="py-2.5 px-3 font-semibold">Nome do Chapa</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Qtd.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Valor Unit.</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Valor Total</th>
                    <th className="py-2.5 px-3 font-semibold">Responsável</th>
                    <th className="py-2.5 px-3 font-semibold">Observação</th>
                    {canWrite && <th className="py-2.5 px-3 font-semibold text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lancamentos.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono-num">{formatDateIsoToBr(l.dataServico)}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {l.tipoChapa === 'CADASTRADO' ? 'Cadastrado' : 'Eventual'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#0B1F3A]">{l.nomeChapa}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{l.quantidade}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{formatBRL(l.valorIndividual)}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#0B1F3A]">
                        {formatBRL(l.valorTotal)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{l.responsavel}</td>
                      <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate">
                        {l.observacao || '—'}
                      </td>
                      {canWrite && (
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {confirmDeleteId === l.id ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteLancamento(l.id)}
                                className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] bg-slate-200 text-slate-700 rounded"
                              >
                                Cancelar
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLanc(l);
                                  setModalOpen(true);
                                }}
                                className="p-1.5 text-slate-600 hover:text-[#1D63DC]"
                                title="Editar"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(l.id)}
                                className="p-1.5 text-slate-600 hover:text-red-600"
                                title="Excluir"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Observações da Carga */}
        <div className="mt-4 pt-4 border-t border-slate-100">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Observações Gerais da Carga (Preservadas em futuras importações)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={observacoes}
              disabled={!canWrite}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Anotações operacionais sobre a carga..."
              className="flex-1 h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D63DC]"
            />
            {canWrite && (
              <button
                type="button"
                onClick={handleSaveObservacoes}
                disabled={savingObs}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {savingObs ? 'Salvando...' : 'Salvar Observação'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Lista de Pedidos da Carga */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              Pedidos da Carga ({pedidos.length})
            </h3>
            <p className="text-xs text-slate-500">Clique em qualquer pedido para visualizar os 36 campos originais</p>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0B1F3A] text-white sticky top-0">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Seq.</th>
                <th className="py-2.5 px-3 font-semibold">Nro Ordem</th>
                <th className="py-2.5 px-3 font-semibold">Cliente</th>
                <th className="py-2.5 px-3 font-semibold">Razão Social</th>
                <th className="py-2.5 px-3 font-semibold">Cidade</th>
                <th className="py-2.5 px-3 font-semibold">UF</th>
                <th className="py-2.5 px-3 font-semibold">Tipo Ordem</th>
                <th className="py-2.5 px-3 font-semibold text-right">Volumes</th>
                <th className="py-2.5 px-3 font-semibold text-right">Valor</th>
                <th className="py-2.5 px-3 font-semibold">Entregue</th>
                <th className="py-2.5 px-3 font-semibold">Data Entrega</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pedidos.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => setSelectedPedidoId(p.id)}
                  className="hover:bg-blue-50/50 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-3 font-mono-num">{p.sequencia || '—'}</td>
                  <td className="py-2.5 px-3 font-mono-num font-semibold text-[#1D63DC]">{p.nroOrdem || '—'}</td>
                  <td className="py-2.5 px-3 font-mono-num">{p.cliente || '—'}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">
                    {p.razaoSocial || '—'}
                    {!p.presenteUltimaImportacao && (
                      <span className="ml-2 text-[10px] text-amber-700 font-semibold">(Ausente na última planilha)</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">{p.cidade || '—'}</td>
                  <td className="py-2.5 px-3">{p.uf || '—'}</td>
                  <td className="py-2.5 px-3">{p.tipoOrdem || '—'}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{formatNumber(p.volumes, 0)}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#0B1F3A]">
                    {formatBRL(p.total)}
                  </td>
                  <td className="py-2.5 px-3 font-semibold">
                    <span className={p.entregue === 'SIM' || p.entregue === 'FEITO' ? 'text-emerald-700' : 'text-amber-700'}>
                      {p.entregue || '—'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono-num">{p.data || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Histórico da Carga */}
      {historico.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h4 className="text-xs font-bold text-[#0B1F3A] mb-2.5">
            Histórico de Alterações desta Carga
          </h4>
          <div className="divide-y divide-slate-100 text-xs">
            {historico.map((h) => (
              <div key={h.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[#0B1F3A] mr-2">{h.acao}</span>
                  <span className="text-slate-700">{h.descricao}</span>
                </div>
                <div className="text-slate-500 text-[11px] font-mono-num">
                  {h.usuarioNome} · {formatDateTimeBr(h.criadoEm)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ChapaModal
        open={modalOpen}
        cargaId={carga.id}
        codigoCarga={carga.codigoCarga}
        defaultResponsavel={currentUser.nome}
        defaultValorPadrao={defaultValorPadrao}
        editing={editingLanc}
        chapasCadastrados={chapasCadastrados}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          loadDetail();
          onChanged();
        }}
      />

      <PedidoModal pedidoId={selectedPedidoId} onClose={() => setSelectedPedidoId(null)} />
    </div>
  );
}
