import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatDateTimeBr, formatNumber } from '../lib/format.ts';

interface ImportacaoLog {
  id: number;
  nomeArquivo: string;
  usuarioNome: string;
  usuarioEmail: string;
  totalLinhas: number;
  inseridos: number;
  atualizados: number;
  semAlteracao: number;
  ausentesNaPlanilha: number;
  inconsistencias: number;
  detalhesInconsistencias: Array<{ linha: number; motivo: string; chave?: string }>;
  cargasCriadas: number;
  cargasAtualizadas: number;
  status: string;
  criadoEm: string;
}

interface HistoricoLog {
  id: number;
  entidade: string;
  entidadeId: number | null;
  acao: string;
  descricao: string;
  usuarioNome: string;
  usuarioEmail: string;
  criadoEm: string;
}

export function HistoricoView({ refreshTrigger }: { refreshTrigger: number }) {
  const [tab, setTab] = useState<'importacoes' | 'alteracoes'>('importacoes');
  const [importacoes, setImportacoes] = useState<ImportacaoLog[]>([]);
  const [alteracoes, setAlteracoes] = useState<HistoricoLog[]>([]);
  const [entidadeFilter, setEntidadeFilter] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [impRes, altRes] = await Promise.all([
          authFetch('/api/importacoes'),
          authFetch(`/api/historico?limit=100${entidadeFilter ? `&entidade=${entidadeFilter}` : ''}`),
        ]);
        const impJson = await impRes.json();
        const altJson = await altRes.json();
        if (!impRes.ok) throw new Error(impJson.error || 'Erro ao carregar importações.');
        if (!altRes.ok) throw new Error(altJson.error || 'Erro ao carregar histórico.');
        if (active) {
          setImportacoes(impJson.items ?? []);
          setAlteracoes(altJson.items ?? []);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Erro ao carregar histórico.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [refreshTrigger, entidadeFilter]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setTab('importacoes')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
              tab === 'importacoes'
                ? 'bg-white text-[#0B1F3A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Histórico de Importações ({importacoes.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('alteracoes')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
              tab === 'alteracoes'
                ? 'bg-white text-[#0B1F3A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Registro de Alterações ({alteracoes.length})
          </button>
        </div>

        {tab === 'alteracoes' && (
          <select
            aria-label="Filtrar entidade do histórico"
            value={entidadeFilter}
            onChange={(e) => setEntidadeFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded"
          >
            <option value="">Todas as entidades</option>
            <option value="LANCAMENTO_CHAPA">Lançamentos de Chapas</option>
            <option value="CARGA">Cargas</option>
            <option value="CHAPA">Cadastro de Chapas</option>
            <option value="IMPORTACAO">Importações</option>
            <option value="USUARIO">Usuários</option>
            <option value="CONFIGURACAO">Configurações</option>
            <option value="BACKUP">Backup e Restauração</option>
          </select>
        )}
      </div>

      {error && (
        <div className="m-4 p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
          {error}
        </div>
      )}

      {tab === 'importacoes' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0B1F3A] text-white">
              <tr>
                <th className="py-3 px-3 w-8" />
                <th className="py-3 px-3 font-semibold">Data e Hora</th>
                <th className="py-3 px-3 font-semibold">Arquivo</th>
                <th className="py-3 px-3 font-semibold">Responsável</th>
                <th className="py-3 px-3 font-semibold text-right">Linhas</th>
                <th className="py-3 px-3 font-semibold text-right">Inseridos</th>
                <th className="py-3 px-3 font-semibold text-right">Atualizados</th>
                <th className="py-3 px-3 font-semibold text-right">Sem Alteração</th>
                <th className="py-3 px-3 font-semibold text-right">Ausentes</th>
                <th className="py-3 px-3 font-semibold text-right">Inconsist.</th>
                <th className="py-3 px-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && importacoes.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-500">
                    Carregando histórico de importações...
                  </td>
                </tr>
              ) : importacoes.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-500">
                    Nenhuma importação realizada ainda.
                  </td>
                </tr>
              ) : (
                importacoes.map((imp) => {
                  const isOpen = expandedId === imp.id;
                  const hasInc = imp.detalhesInconsistencias && imp.detalhesInconsistencias.length > 0;
                  return (
                    <Fragment key={imp.id}>
                      <tr
                        onClick={() => hasInc && setExpandedId(isOpen ? null : imp.id)}
                        className={`hover:bg-slate-50 ${hasInc ? 'cursor-pointer' : ''}`}
                      >
                        <td className="py-2.5 px-3 text-slate-400">
                          {hasInc &&
                            (isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            ))}
                        </td>
                        <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">
                          {formatDateTimeBr(imp.criadoEm)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#0B1F3A]">{imp.nomeArquivo}</td>
                        <td className="py-2.5 px-3">
                          <span className="block font-medium text-slate-800">{imp.usuarioNome}</span>
                          <span className="block text-[11px] text-slate-500">{imp.usuarioEmail}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{formatNumber(imp.totalLinhas)}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-emerald-700 font-semibold">
                          {formatNumber(imp.inseridos)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-blue-700 font-semibold">
                          {formatNumber(imp.atualizados)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-slate-600">
                          {formatNumber(imp.semAlteracao)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-amber-700">
                          {formatNumber(imp.ausentesNaPlanilha)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-red-700 font-semibold">
                          {formatNumber(imp.inconsistencias)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-emerald-700">{imp.status}</td>
                      </tr>
                      {isOpen && hasInc && (
                        <tr key={`${imp.id}-inc`} className="bg-amber-50/40">
                          <td colSpan={11} className="p-3">
                            <p className="text-[11px] font-bold text-amber-900 mb-1.5">
                              Detalhes das Inconsistências:
                            </p>
                            <div className="max-h-36 overflow-y-auto space-y-1 text-[11px]">
                              {imp.detalhesInconsistencias.map((d, i) => (
                                <div key={i} className="flex items-center gap-3 text-slate-700">
                                  <span className="font-mono-num font-semibold text-amber-900">
                                    Linha {d.linha}
                                  </span>
                                  <span>{d.motivo}</span>
                                  {d.chave && (
                                    <span className="font-mono-num text-slate-500">{d.chave}</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[600px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0B1F3A] text-white sticky top-0">
              <tr>
                <th className="py-3 px-3 font-semibold">Data e Hora</th>
                <th className="py-3 px-3 font-semibold">Entidade</th>
                <th className="py-3 px-3 font-semibold">Ação</th>
                <th className="py-3 px-3 font-semibold">Descrição</th>
                <th className="py-3 px-3 font-semibold">Usuário</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alteracoes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Nenhum registro de auditoria encontrado.
                  </td>
                </tr>
              ) : (
                alteracoes.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">
                      {formatDateTimeBr(a.criadoEm)}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                      {a.entidade}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#1D63DC] whitespace-nowrap">
                      {a.acao}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800">{a.descricao}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {a.usuarioNome} · <span className="text-slate-500">{a.usuarioEmail}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
