import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Edit2,
  Plus,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { exportRowsToExcel } from '../lib/excelClient.ts';
import {
  formatBRL,
  formatDateIsoToBr,
  formatNumber,
  formatPercent,
} from '../lib/format.ts';
import type {
  AppUserDTO,
  ChapaCadastroDTO,
  GlobalFilters,
  LancamentoChapaDTO,
} from '../shared/types.ts';
import { ChapaModal } from './ChapaModal.tsx';

interface ControleChapasViewProps {
  filters: GlobalFilters;
  currentUser: AppUserDTO;
  chapasCadastrados: ChapaCadastroDTO[];
  refreshTrigger: number;
  onChanged: () => void;
  onOpenCarga: (cargaId: number) => void;
}

interface ResumoChapa {
  nomeChapa: string;
  qtdServicos: number;
  totalChapas: number;
  totalRecebido: number;
  qtdCargas: number;
  mediaPorServico: number;
}

export function ControleChapasView({
  filters,
  currentUser,
  chapasCadastrados,
  refreshTrigger,
  onChanged,
  onOpenCarga,
}: ControleChapasViewProps) {
  const [tab, setTab] = useState<'lancamentos' | 'resumo' | 'cadastro'>('lancamentos');
  const [nomeChapaFilter, setNomeChapaFilter] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<LancamentoChapaDTO[]>([]);
  const [resumoPorChapa, setResumoPorChapa] = useState<ResumoChapa[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingLanc, setEditingLanc] = useState<LancamentoChapaDTO | null>(null);
  const [confirmDeleteLancId, setConfirmDeleteLancId] = useState<number | null>(null);

  // Cadastro de Chapa form
  const [newChapaNome, setNewChapaNome] = useState('');
  const [newChapaApelido, setNewChapaApelido] = useState('');
  const [newChapaTelefone, setNewChapaTelefone] = useState('');
  const [newChapaCidade, setNewChapaCidade] = useState('');
  const [newChapaValor, setNewChapaValor] = useState(50);
  const [savingChapa, setSavingChapa] = useState(false);

  const canWrite = currentUser.permissao !== 'VISUALIZADOR';

  useEffect(() => {
    setPage(1);
  }, [filters, nomeChapaFilter, dataInicio, dataFim]);

  const buildQuery = (exportAll = false) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    if (nomeChapaFilter) params.set('nomeChapa', nomeChapaFilter);
    if (dataInicio) params.set('dataInicio', dataInicio);
    if (dataFim) params.set('dataFim', dataFim);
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
        const res = await authFetch(`/api/lancamentos?${buildQuery(false)}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erro ao carregar controle de chapas.');
        if (active) {
          setItems(json.items ?? []);
          setResumoPorChapa(json.resumoPorChapa ?? []);
          setTotal(json.total ?? 0);
          setTotalPages(json.totalPages ?? 1);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar dados.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filters, nomeChapaFilter, dataInicio, dataFim, page, refreshTrigger]);

  const handleExport = async () => {
    try {
      const res = await authFetch(`/api/lancamentos?${buildQuery(true)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro na exportação.');
      const rows = (json.items ?? []).map((l: LancamentoChapaDTO) => ({
        Data: l.dataServico,
        Carga: l.codigoCarga,
        Motorista: l.motorista,
        Placa: l.placa,
        'Nome do Chapa': l.nomeChapa,
        Tipo: l.tipoChapa,
        Quantidade: l.quantidade,
        'Valor Individual': l.valorIndividual,
        'Valor Total': l.valorTotal,
        'Valor da Carga': l.valorCarga,
        '% na Carga': l.percentualCarga,
        Observação: l.observacao,
        Responsável: l.responsavel,
      }));
      exportRowsToExcel(rows, 'controle_chapas_lancamentos', 'Lancamentos');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao exportar Excel.');
    }
  };

  const handleDeleteLancamento = async (id: number) => {
    try {
      const res = await authFetch(`/api/lancamentos/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao excluir.');
      setConfirmDeleteLancId(null);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir lançamento.');
    }
  };

  const handleCreateChapa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChapaNome.trim()) return;
    setSavingChapa(true);
    setError('');
    try {
      const res = await authFetch('/api/chapas', {
        method: 'POST',
        body: JSON.stringify({
          nome: newChapaNome.trim(),
          apelido: newChapaApelido.trim(),
          telefone: newChapaTelefone.trim(),
          cidade: newChapaCidade.trim(),
          valorPadrao: newChapaValor,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao cadastrar chapa.');
      setNewChapaNome('');
      setNewChapaApelido('');
      setNewChapaTelefone('');
      setNewChapaCidade('');
      setNewChapaValor(50);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar chapa.');
    } finally {
      setSavingChapa(false);
    }
  };

  const handleToggleChapaAtivo = async (chapa: ChapaCadastroDTO) => {
    try {
      const res = await authFetch(`/api/chapas/${chapa.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ativo: !chapa.ativo }),
      });
      if (!res.ok) throw new Error('Falha ao atualizar status.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar chapa.');
    }
  };

  return (
    <div>
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setTab('lancamentos')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                tab === 'lancamentos'
                  ? 'bg-white text-[#0B1F3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lançamentos de Chapas
            </button>
            <button
              type="button"
              onClick={() => setTab('resumo')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                tab === 'resumo'
                  ? 'bg-white text-[#0B1F3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Resumo por Chapa ({resumoPorChapa.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('cadastro')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                tab === 'cadastro'
                  ? 'bg-white text-[#0B1F3A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cadastro de Chapas ({chapasCadastrados.length})
            </button>
          </div>

          {tab === 'lancamentos' && (
            <button
              type="button"
              onClick={handleExport}
              disabled={total === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar Excel
            </button>
          )}
        </div>

        {error && (
          <div className="m-4 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
            {error}
          </div>
        )}

        {tab === 'lancamentos' && (
          <>
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={nomeChapaFilter}
                  onChange={(e) => setNomeChapaFilter(e.target.value)}
                  placeholder="Filtrar por nome do chapa..."
                  className="w-full h-8 pl-8 pr-3 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:border-[#1D63DC]"
                />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Período:</span>
                <input
                  type="date"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                  className="h-8 px-2 bg-white border border-slate-200 rounded font-mono-num"
                />
                <span className="text-slate-400">até</span>
                <input
                  type="date"
                  value={dataFim}
                  onChange={(e) => setDataFim(e.target.value)}
                  className="h-8 px-2 bg-white border border-slate-200 rounded font-mono-num"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[560px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#0B1F3A] text-white sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Data</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Carga</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Motorista</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Placa</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Nome do Chapa</th>
                    <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Qtd.</th>
                    <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Valor Unit.</th>
                    <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Valor Total</th>
                    <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">Valor Carga</th>
                    <th className="py-3 px-3 font-semibold text-right whitespace-nowrap">%</th>
                    <th className="py-3 px-3 font-semibold whitespace-nowrap">Observação</th>
                    {canWrite && <th className="py-3 px-3 font-semibold text-right">Ações</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && items.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-slate-500">
                        Carregando lançamentos...
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-10 text-center text-slate-500">
                        Nenhum lançamento de chapa encontrado.
                      </td>
                    </tr>
                  ) : (
                    items.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">
                          {formatDateIsoToBr(l.dataServico)}
                        </td>
                        <td
                          onClick={() => onOpenCarga(l.cargaId)}
                          className="py-2.5 px-3 font-mono-num font-bold text-[#1D63DC] cursor-pointer hover:underline whitespace-nowrap"
                        >
                          {l.codigoCarga}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{l.motorista || '—'}</td>
                        <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{l.placa || '—'}</td>
                        <td className="py-2.5 px-3 font-semibold text-[#0B1F3A] whitespace-nowrap">
                          {l.nomeChapa}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{l.quantidade}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num whitespace-nowrap">
                          {formatBRL(l.valorIndividual)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-amber-800 whitespace-nowrap">
                          {formatBRL(l.valorTotal)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num whitespace-nowrap">
                          {formatBRL(l.valorCarga)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-[#1D63DC]">
                          {formatPercent(l.percentualCarga)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-[180px] truncate">
                          {l.observacao || '—'}
                        </td>
                        {canWrite && (
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {confirmDeleteLancId === l.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLancamento(l.id)}
                                  className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteLancId(null)}
                                  className="px-2 py-1 text-[11px] bg-slate-200 text-slate-700 rounded"
                                >
                                  Cancelar
                                </button>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingLanc(l)}
                                  className="p-1 text-slate-600 hover:text-[#1D63DC]"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteLancId(l.id)}
                                  className="p-1 text-slate-600 hover:text-red-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span className="font-mono-num">
                Total: {formatNumber(total)} lançamentos · Página {page} de {totalPages}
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
          </>
        )}

        {tab === 'resumo' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#0B1F3A] text-white">
                <tr>
                  <th className="py-3 px-4 font-semibold">Nome do Chapa</th>
                  <th className="py-3 px-4 font-semibold text-right">Qtd. Serviços</th>
                  <th className="py-3 px-4 font-semibold text-right">Cargas Trabalhadas</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Chapas (Unid.)</th>
                  <th className="py-3 px-4 font-semibold text-right">Média por Serviço</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Recebido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resumoPorChapa.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      Nenhum dado de resumo disponível.
                    </td>
                  </tr>
                ) : (
                  resumoPorChapa.map((r) => (
                    <tr key={r.nomeChapa} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-[#0B1F3A]">{r.nomeChapa}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatNumber(r.qtdServicos)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatNumber(r.qtdCargas)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatNumber(r.totalChapas)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num">{formatBRL(r.mediaPorServico)}</td>
                      <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#0B1F3A]">
                        {formatBRL(r.totalRecebido)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'cadastro' && (
          <div className="p-4 space-y-4">
            {canWrite && (
              <form
                onSubmit={handleCreateChapa}
                className="p-4 bg-slate-50 border border-slate-200 rounded-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
              >
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    required
                    value={newChapaNome}
                    onChange={(e) => setNewChapaNome(e.target.value)}
                    placeholder="Ex.: CARLOS ALBERTO"
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-[#1D63DC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Apelido</label>
                  <input
                    type="text"
                    value={newChapaApelido}
                    onChange={(e) => setNewChapaApelido(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-[#1D63DC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Telefone</label>
                  <input
                    type="text"
                    value={newChapaTelefone}
                    onChange={(e) => setNewChapaTelefone(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-[#1D63DC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Valor Padrão (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={newChapaValor}
                    onChange={(e) => setNewChapaValor(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-slate-300 rounded focus:outline-none focus:border-[#1D63DC]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingChapa}
                  className="h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {savingChapa ? 'Salvando...' : 'Cadastrar'}
                </button>
              </form>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Nome</th>
                    <th className="py-2.5 px-3 font-semibold">Apelido</th>
                    <th className="py-2.5 px-3 font-semibold">Telefone</th>
                    <th className="py-2.5 px-3 font-semibold">Cidade</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Valor Padrão</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    {canWrite && <th className="py-2.5 px-3 font-semibold text-right">Ação</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {chapasCadastrados.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Nenhum chapa cadastrado ainda.
                      </td>
                    </tr>
                  ) : (
                    chapasCadastrados.map((ch) => (
                      <tr key={ch.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-semibold text-[#0B1F3A]">{ch.nome}</td>
                        <td className="py-2.5 px-3">{ch.apelido || '—'}</td>
                        <td className="py-2.5 px-3 font-mono-num">{ch.telefone || '—'}</td>
                        <td className="py-2.5 px-3">{ch.cidade || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                          {formatBRL(ch.valorPadrao)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold">
                          <span className={ch.ativo ? 'text-emerald-700' : 'text-slate-400'}>
                            {ch.ativo ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        {canWrite && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleChapaAtivo(ch)}
                              className="text-xs font-medium text-[#1D63DC] hover:underline"
                            >
                              {ch.ativo ? 'Desativar' : 'Reativar'}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {editingLanc && (
        <ChapaModal
          open={true}
          cargaId={editingLanc.cargaId}
          codigoCarga={editingLanc.codigoCarga || String(editingLanc.cargaId)}
          defaultResponsavel={currentUser.nome}
          editing={editingLanc}
          chapasCadastrados={chapasCadastrados}
          onClose={() => setEditingLanc(null)}
          onSaved={onChanged}
        />
      )}
    </div>
  );
}
