import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatBRL } from '../lib/format.ts';
import type { ChapaCadastroDTO, LancamentoChapaDTO } from '../shared/types.ts';

interface ChapaModalProps {
  open: boolean;
  cargaId: number;
  codigoCarga: string;
  defaultResponsavel: string;
  defaultValorPadrao?: number;
  editing?: LancamentoChapaDTO | null;
  chapasCadastrados: ChapaCadastroDTO[];
  onClose: () => void;
  onSaved: () => void;
}

export function ChapaModal({
  open,
  cargaId,
  codigoCarga,
  defaultResponsavel,
  defaultValorPadrao = 50,
  editing,
  chapasCadastrados,
  onClose,
  onSaved,
}: ChapaModalProps) {
  const [tipoChapa, setTipoChapa] = useState<'CADASTRADO' | 'EVENTUAL'>('CADASTRADO');
  const [chapaId, setChapaId] = useState<string>('');
  const [nomeChapa, setNomeChapa] = useState('');
  const [quantidade, setQuantidade] = useState(1);
  const [valorIndividual, setValorIndividual] = useState(defaultValorPadrao);
  const [dataServico, setDataServico] = useState(new Date().toISOString().slice(0, 10));
  const [observacao, setObservacao] = useState('');
  const [responsavel, setResponsavel] = useState(defaultResponsavel);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setTipoChapa(editing.tipoChapa);
      setChapaId(editing.chapaId ? String(editing.chapaId) : '');
      setNomeChapa(editing.nomeChapa);
      setQuantidade(editing.quantidade);
      setValorIndividual(editing.valorIndividual);
      setDataServico(editing.dataServico);
      setObservacao(editing.observacao);
      setResponsavel(editing.responsavel);
    } else {
      const ativos = chapasCadastrados.filter((c) => c.ativo);
      setTipoChapa(ativos.length > 0 ? 'CADASTRADO' : 'EVENTUAL');
      setChapaId('');
      setNomeChapa('');
      setQuantidade(1);
      setValorIndividual(defaultValorPadrao);
      setDataServico(new Date().toISOString().slice(0, 10));
      setObservacao('');
      setResponsavel(defaultResponsavel);
    }
  }, [open, editing, chapasCadastrados, defaultResponsavel, defaultValorPadrao]);

  if (!open) return null;

  const valorTotal = Math.round(Math.max(1, quantidade) * Math.max(0, valorIndividual) * 100) / 100;

  const handleSelectCadastrado = (selectedId: string) => {
    setChapaId(selectedId);
    const found = chapasCadastrados.find((c) => String(c.id) === selectedId);
    if (found) {
      setNomeChapa(found.nome);
      if (found.valorPadrao > 0 && !editing) {
        setValorIndividual(found.valorPadrao);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomeChapa.trim()) {
      setError('Informe o nome do chapa.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        cargaId,
        chapaId: tipoChapa === 'CADASTRADO' && chapaId ? Number(chapaId) : null,
        tipoChapa,
        nomeChapa: nomeChapa.trim().toUpperCase(),
        quantidade: Math.max(1, Math.trunc(quantidade)),
        valorIndividual: Math.max(0, Number(valorIndividual) || 0),
        dataServico,
        observacao: observacao.trim(),
        responsavel: responsavel.trim() || defaultResponsavel,
      };

      const res = await authFetch(
        editing ? `/api/lancamentos/${editing.id}` : '/api/lancamentos',
        {
          method: editing ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao salvar lançamento.');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar lançamento.');
    } finally {
      setSaving(false);
    }
  };

  const ativos = chapasCadastrados.filter((c) => c.ativo);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B1F3A] text-white">
          <div>
            <h3 className="text-sm font-semibold">
              {editing ? 'Editar Lançamento de Chapa' : 'Adicionar Chapa na Carga'}
            </h3>
            <p className="text-xs text-slate-300 font-mono-num">Carga {codigoCarga}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1"
            aria-label="Fechar janela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded">
              {error}
            </div>
          )}

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">Tipo de Chapa</span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setTipoChapa('CADASTRADO')}
                className={`py-1.5 text-xs font-medium rounded transition-colors ${
                  tipoChapa === 'CADASTRADO'
                    ? 'bg-white text-[#0B1F3A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chapa Cadastrado
              </button>
              <button
                type="button"
                onClick={() => {
                  setTipoChapa('EVENTUAL');
                  setChapaId('');
                }}
                className={`py-1.5 text-xs font-medium rounded transition-colors ${
                  tipoChapa === 'EVENTUAL'
                    ? 'bg-white text-[#0B1F3A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chapa Eventual
              </button>
            </div>
          </div>

          {tipoChapa === 'CADASTRADO' && ativos.length > 0 ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Selecionar Chapa Cadastrado
              </label>
              <select
                value={chapaId}
                onChange={(e) => handleSelectCadastrado(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
              >
                <option value="">Selecione um chapa...</option>
                {ativos.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nome} {c.apelido ? `(${c.apelido})` : ''} — Padrão {formatBRL(c.valorPadrao)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={nomeChapa}
                onChange={(e) => setNomeChapa(e.target.value)}
                placeholder="Ou digite o nome diretamente"
                className="mt-2 w-full h-9 px-3 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D63DC]"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome do Chapa *
              </label>
              <input
                type="text"
                required
                value={nomeChapa}
                onChange={(e) => setNomeChapa(e.target.value)}
                placeholder="Ex.: JOÃO SILVA"
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Quantidade *
              </label>
              <input
                type="number"
                min={1}
                step={1}
                required
                value={quantidade}
                onChange={(e) => setQuantidade(Math.max(1, Number(e.target.value) || 1))}
                className="w-full h-9 px-3 text-sm font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Valor Individual (R$) *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={valorIndividual}
                onChange={(e) => setValorIndividual(Math.max(0, Number(e.target.value) || 0))}
                className="w-full h-9 px-3 text-sm font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Valor Total
              </label>
              <div className="h-9 px-3 flex items-center bg-blue-50 border border-blue-200 rounded-md text-sm font-bold text-[#0B1F3A] font-mono-num">
                {formatBRL(valorTotal)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Data do Serviço *
              </label>
              <input
                type="date"
                required
                value={dataServico}
                onChange={(e) => setDataServico(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Responsável pelo Lançamento
              </label>
              <input
                type="text"
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Observação</label>
            <textarea
              rows={2}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Detalhes da descarga, recibo, horário ou ocorrência..."
              className="w-full p-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] disabled:opacity-60 rounded-md transition-colors"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Confirmar Lançamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
