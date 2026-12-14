import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Edit2,
  ExternalLink,
  MapPin,
  Plus,
  Trash2,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatBRL,
  formatDateIsoToBr,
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

interface CargaQuickPanelProps {
  cargaId: number;
  currentUser: AppUserDTO;
  chapasCadastrados: ChapaCadastroDTO[];
  defaultValorPadrao: number;
  onClose: () => void;
  onChanged: () => void;
  onOpenFullDetail: (cargaId: number) => void;
}

interface PedidoResumo {
  id: number;
  sequencia: string;
  nroOrdem: string;
  razaoSocial: string;
  cidade: string;
  uf: string;
  volumes: number;
  total: number;
}

export function CargaQuickPanel({
  cargaId,
  currentUser,
  chapasCadastrados,
  defaultValorPadrao,
  onClose,
  onChanged,
  onOpenFullDetail,
}: CargaQuickPanelProps) {
  const [carga, setCarga] = useState<CargaResumo | null>(null);
  const [lancamentos, setLancamentos] = useState<LancamentoChapaDTO[]>([]);
  const [pedidos, setPedidos] = useState<PedidoResumo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Inline fast launch form state
  const ativos = chapasCadastrados.filter((c) => c.ativo);
  const [tipoChapa, setTipoChapa] = useState<'CADASTRADO' | 'EVENTUAL'>(
    ativos.length > 0 ? 'CADASTRADO' : 'EVENTUAL',
  );
  const [selectedChapaId, setSelectedChapaId] = useState<string>('');
  const [nomeChapa, setNomeChapa] = useState('');
  const [quantidade, setQuantidade] = useState(1);
  const [valorIndividual, setValorIndividual] = useState(defaultValorPadrao);
  const [dataServico, setDataServico] = useState(new Date().toISOString().slice(0, 10));
  const [observacao, setObservacao] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editingLanc, setEditingLanc] = useState<LancamentoChapaDTO | null>(null);

  const canWrite = currentUser.permissao !== 'VISUALIZADOR';

  const loadCarga = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch(`/api/cargas/${cargaId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao carregar carga.');
      setCarga(json.carga);
      setLancamentos(json.lancamentos ?? []);
      setPedidos(json.pedidos ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar carga.');
    } finally {
      setLoading(false);
    }
  }, [cargaId]);

  useEffect(() => {
    setSuccessMsg('');
    setConfirmDeleteId(null);
    setTipoChapa(chapasCadastrados.some((c) => c.ativo) ? 'CADASTRADO' : 'EVENTUAL');
    setNomeChapa('');
    setSelectedChapaId('');
    setQuantidade(1);
    setValorIndividual(defaultValorPadrao);
    setObservacao('');
    loadCarga();
  }, [cargaId, defaultValorPadrao, chapasCadastrados, loadCarga]);

  const handlePickChapa = (ch: ChapaCadastroDTO) => {
    setTipoChapa('CADASTRADO');
    setSelectedChapaId(String(ch.id));
    setNomeChapa(ch.nome);
    if (ch.valorPadrao > 0) {
      setValorIndividual(ch.valorPadrao);
    } else {
      setValorIndividual(defaultValorPadrao);
    }
  };

  const handleSelectDropdown = (idStr: string) => {
    setSelectedChapaId(idStr);
    const found = ativos.find((c) => String(c.id) === idStr);
    if (found) {
      setTipoChapa('CADASTRADO');
      setNomeChapa(found.nome);
      if (found.valorPadrao > 0) setValorIndividual(found.valorPadrao);
    }
  };

  const valorTotalPreview =
    Math.round(Math.max(1, quantidade) * Math.max(0, valorIndividual) * 100) / 100;
  const impactoPercentual =
    carga && carga.valorTotal > 0
      ? Math.round((valorTotalPreview / carga.valorTotal) * 10000) / 100
      : 0;

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!carga || !canWrite) return;
    if (!nomeChapa.trim()) {
      setError('Selecione ou digite o nome do chapa.');
      return;
    }

    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await authFetch('/api/lancamentos', {
        method: 'POST',
        body: JSON.stringify({
          cargaId: carga.id,
          chapaId: tipoChapa === 'CADASTRADO' && selectedChapaId ? Number(selectedChapaId) : null,
          tipoChapa,
          nomeChapa: nomeChapa.trim().toUpperCase(),
          quantidade: Math.max(1, Math.trunc(quantidade)),
          valorIndividual: Math.max(0, Number(valorIndividual) || 0),
          dataServico,
          observacao: observacao.trim(),
          responsavel: currentUser.nome,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao salvar chapa.');

      setNomeChapa('');
      setSelectedChapaId('');
      setQuantidade(1);
      setObservacao('');
      setSuccessMsg('Chapa lançado na carga com sucesso.');
      await loadCarga();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar chapa.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/lancamentos/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao excluir lançamento.');
      setConfirmDeleteId(null);
      await loadCarga();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir.');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
      {/* Header */}
      <div className="bg-[#0B1F3A] text-white px-4 py-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-blue-200">
            <Truck className="w-3.5 h-3.5 shrink-0" />
            <span>Painel da Carga</span>
            {carga && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {carga.mes} {carga.ano || ''}
                </span>
              </>
            )}
          </div>
          <h3 className="text-base font-bold font-mono-num tracking-tight mt-0.5 truncate">
            {carga ? `Carga ${carga.codigoCarga}` : 'Carregando...'}
          </h3>
          {carga && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 mt-1">
              <span>{carga.motorista || 'Motorista N/I'}</span>
              {carga.placa && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{carga.placa}</span>
                </>
              )}
              {carga.cidadePrincipal && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {carga.cidadePrincipal}/{carga.ufPrincipal}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {carga && (
            <button
              type="button"
              onClick={() => onOpenFullDetail(carga.id)}
              title="Abrir ficha completa da carga"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-200 hover:text-white hover:bg-white/10 rounded transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              Completa
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="p-1 text-slate-300 hover:text-white hover:bg-white/10 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading && !carga ? (
        <div className="p-8 text-center text-xs text-slate-500">Carregando dados da carga...</div>
      ) : !carga ? (
        <div className="p-6 text-xs text-red-600">{error || 'Carga não encontrada.'}</div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-y-auto max-h-[calc(100vh-190px)]">
          {/* Live Financial Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/70">
            <div className="p-3">
              <span className="text-[11px] text-slate-500 block">Valor Carga</span>
              <span className="text-xs font-bold text-[#0B1F3A] font-mono-num">
                {formatBRL(carga.valorTotal)}
              </span>
            </div>
            <div className="p-3">
              <span className="text-[11px] text-slate-500 block">Qtd. Chapas</span>
              <span className="text-xs font-bold text-[#0B1F3A] font-mono-num">
                {formatNumber(carga.qtdChapas)}
              </span>
            </div>
            <div className="p-3">
              <span className="text-[11px] text-slate-500 block">Custo Chapas</span>
              <span className="text-xs font-bold text-amber-800 font-mono-num">
                {formatBRL(carga.valorTotalChapas)}
              </span>
            </div>
            <div className="p-3">
              <span className="text-[11px] text-slate-500 block">% Custo</span>
              <span className="text-xs font-bold text-[#1D63DC] font-mono-num">
                {formatPercent(carga.percentualChapas)}
              </span>
            </div>
          </div>

          {/* Fast Inline Chapa Form */}
          {canWrite && (
            <form onSubmit={handleQuickSubmit} className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[#0B1F3A] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[#1D63DC]" />
                  Lançar Chapa nesta Carga
                </h4>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTipoChapa('CADASTRADO')}
                    className={`px-2 py-1 rounded font-medium transition-colors ${
                      tipoChapa === 'CADASTRADO'
                        ? 'bg-white text-[#0B1F3A] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Cadastrado
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipoChapa('EVENTUAL');
                      setSelectedChapaId('');
                    }}
                    className={`px-2 py-1 rounded font-medium transition-colors ${
                      tipoChapa === 'EVENTUAL'
                        ? 'bg-white text-[#0B1F3A] shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Eventual
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {/* Quick pick chips for registered chapas */}
              {tipoChapa === 'CADASTRADO' && ativos.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    {ativos.slice(0, 6).map((ch) => {
                      const active = selectedChapaId === String(ch.id);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handlePickChapa(ch)}
                          className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors text-left ${
                            active
                              ? 'bg-[#1D63DC] border-[#1D63DC] text-white font-semibold'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-blue-50 hover:border-blue-200'
                          }`}
                        >
                          {ch.apelido || ch.nome}
                          {ch.valorPadrao > 0 && (
                            <span className={`ml-1 font-mono-num ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                              {formatBRL(ch.valorPadrao)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {ativos.length > 6 && (
                    <select
                      value={selectedChapaId}
                      onChange={(e) => handleSelectDropdown(e.target.value)}
                      className="w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D63DC]"
                    >
                      <option value="">Ou escolha outro chapa cadastrado...</option>
                      {ativos.map((ch) => (
                        <option key={ch.id} value={String(ch.id)}>
                          {ch.nome} {ch.valorPadrao > 0 ? `— ${formatBRL(ch.valorPadrao)}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Nome do Chapa *
                </label>
                <input
                  type="text"
                  required
                  value={nomeChapa}
                  onChange={(e) => setNomeChapa(e.target.value)}
                  placeholder="Ex.: CARLOS ALBERTO"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
                />
              </div>

              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Quantidade
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setQuantidade(n)}
                        className={`h-9 w-8 text-xs font-mono-num font-semibold rounded border transition-colors ${
                          quantidade === n
                            ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      value={quantidade}
                      onChange={(e) => setQuantidade(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full min-w-[44px] h-9 px-2 text-xs text-center font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
                    />
                  </div>
                </div>

                <div className="col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Valor Unit. (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    value={valorIndividual}
                    onChange={(e) => setValorIndividual(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full h-9 px-2.5 text-xs font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
                  />
                </div>

                <div className="col-span-3">
                  <span className="block text-[11px] font-semibold text-slate-700 mb-1">Total</span>
                  <div className="h-9 px-2 flex items-center justify-end bg-blue-50 border border-blue-200 rounded-md text-xs font-bold text-[#0B1F3A] font-mono-num">
                    {formatBRL(valorTotalPreview)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-2">
                <div className="col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Data Serviço
                  </label>
                  <input
                    type="date"
                    value={dataServico}
                    onChange={(e) => setDataServico(e.target.value)}
                    className="w-full h-8 px-2 text-xs font-mono-num bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D63DC]"
                  />
                </div>
                <div className="col-span-7">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Observação (opcional)
                  </label>
                  <input
                    type="text"
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value)}
                    placeholder="Recibo, horário, cliente..."
                    className="w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D63DC]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500 font-mono-num">
                  Impacto na carga: +{formatPercent(impactoPercentual)}
                </span>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {saving ? 'Salvando...' : 'Salvar Chapa'}
                </button>
              </div>
            </form>
          )}

          {/* Chapas already attached to this load */}
          <div className="p-4 space-y-2.5">
            <h4 className="text-xs font-bold text-[#0B1F3A]">
              Chapas Registrados nesta Carga ({lancamentos.length})
            </h4>

            {lancamentos.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-md">
                Nenhum chapa lançado ainda nesta carga.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {lancamentos.map((l) => (
                  <div key={l.id} className="p-2.5 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0B1F3A] truncate">{l.nomeChapa}</div>
                      <div className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                        {l.quantidade}x {formatBRL(l.valorIndividual)} ={' '}
                        <strong className="text-amber-800">{formatBRL(l.valorTotal)}</strong> ·{' '}
                        {formatDateIsoToBr(l.dataServico)}
                      </div>
                      {l.observacao && (
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {l.observacao}
                        </div>
                      )}
                    </div>

                    {canWrite && (
                      <div className="shrink-0 flex items-center gap-1">
                        {confirmDeleteId === l.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDelete(l.id)}
                              className="px-2 py-1 text-[10px] font-semibold bg-red-600 text-white rounded"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-[10px] bg-slate-200 text-slate-700 rounded"
                            >
                              Não
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingLanc(l)}
                              title="Editar lançamento"
                              className="p-1 text-slate-500 hover:text-[#1D63DC]"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(l.id)}
                              title="Remover lançamento"
                              className="p-1 text-slate-500 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Orders preview inside this load */}
          <div className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#0B1F3A]">
                Pedidos / Clientes na Carga ({pedidos.length})
              </h4>
              <span className="text-[11px] text-slate-500 font-mono-num">
                {formatNumber(carga.totalVolumes, 0)} vol.
              </span>
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-md">
              {pedidos.map((p) => (
                <div key={p.id} className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{p.razaoSocial || '—'}</div>
                    <div className="text-slate-500 font-mono-num">
                      Ord. {p.nroOrdem} · {p.cidade}/{p.uf}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono-num">
                    <div className="font-semibold text-[#0B1F3A]">{formatBRL(p.total)}</div>
                    <div className="text-slate-400">{formatNumber(p.volumes, 0)} vol.</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {editingLanc && carga && (
        <ChapaModal
          open={true}
          cargaId={carga.id}
          codigoCarga={carga.codigoCarga}
          defaultResponsavel={currentUser.nome}
          defaultValorPadrao={defaultValorPadrao}
          editing={editingLanc}
          chapasCadastrados={chapasCadastrados}
          onClose={() => setEditingLanc(null)}
          onSaved={() => {
            loadCarga();
            onChanged();
          }}
        />
      )}
    </div>
  );
}
