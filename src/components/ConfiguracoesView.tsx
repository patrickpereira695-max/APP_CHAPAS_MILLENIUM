import { useEffect, useRef, useState } from 'react';
import { Download, Save, Shield, Upload } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatDateTimeBr } from '../lib/format.ts';
import type { AppUserDTO } from '../shared/types.ts';

interface ConfiguracoesViewProps {
  currentUser: AppUserDTO;
  onChanged: () => void;
}

export function ConfiguracoesView({ currentUser, onChanged }: ConfiguracoesViewProps) {
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [nomeEmpresa, setNomeEmpresa] = useState('Operação Logística');
  const [valorPadraoChapa, setValorPadraoChapa] = useState(50);
  const [alertaPercentualMaximo, setAlertaPercentualMaximo] = useState(3);
  const [usuarios, setUsuarios] = useState<AppUserDTO[]>([]);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const isAdmin = currentUser.permissao === 'ADMIN';
  const canWrite = currentUser.permissao !== 'VISUALIZADOR';

  const loadData = async () => {
    try {
      const [cfgRes, usrRes] = await Promise.all([
        authFetch('/api/configuracoes'),
        authFetch('/api/usuarios'),
      ]);
      const cfgJson = await cfgRes.json();
      const usrJson = await usrRes.json();
      if (cfgRes.ok && cfgJson.configuracoes) {
        setNomeEmpresa(String(cfgJson.configuracoes.nomeEmpresa ?? 'Operação Logística'));
        setValorPadraoChapa(Number(cfgJson.configuracoes.valorPadraoChapa ?? 50));
        setAlertaPercentualMaximo(Number(cfgJson.configuracoes.alertaPercentualMaximo ?? 3));
      }
      if (usrRes.ok) {
        setUsuarios(usrJson.items ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar configurações.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const res = await authFetch('/api/configuracoes', {
        method: 'PUT',
        body: JSON.stringify({
          nomeEmpresa,
          valorPadraoChapa,
          alertaPercentualMaximo,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao salvar.');
      setMessage('Configurações salvas no banco de dados.');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateUser = async (id: number, permissao: string, ativo: boolean) => {
    setError('');
    setMessage('');
    try {
      const res = await authFetch(`/api/usuarios/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ permissao, ativo }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao atualizar usuário.');
      setMessage('Permissão de usuário atualizada.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar usuário.');
    }
  };

  const handleDownloadBackup = async () => {
    setError('');
    setMessage('');
    try {
      const res = await authFetch('/api/backup');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao gerar backup.');
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup_controle_chapas_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage('Backup completo exportado com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar backup.');
    }
  };

  const handleRestoreBackup = async (file: File | undefined) => {
    if (!file) return;
    setRestoring(true);
    setError('');
    setMessage('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await authFetch('/api/backup/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Falha ao restaurar backup.');
      setMessage(
        `Backup restaurado: ${json.chapasRestaurados} chapas e ${json.lancamentosRestaurados} lançamentos sincronizados.`,
      );
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Arquivo de backup inválido.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-4">
      {message && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Parâmetros Operacionais */}
      <form onSubmit={handleSaveConfig} className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-bold text-[#0B1F3A] mb-3">Parâmetros do Sistema</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome da Operação / Empresa
            </label>
            <input
              type="text"
              disabled={!canWrite}
              value={nomeEmpresa}
              onChange={(e) => setNomeEmpresa(e.target.value)}
              className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Valor Padrão Sugerido por Chapa (R$)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={!canWrite}
              value={valorPadraoChapa}
              onChange={(e) => setValorPadraoChapa(Number(e.target.value) || 0)}
              className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Referência de Alerta de Custo (%)
            </label>
            <input
              type="number"
              min={0}
              step="0.1"
              disabled={!canWrite}
              value={alertaPercentualMaximo}
              onChange={(e) => setAlertaPercentualMaximo(Number(e.target.value) || 0)}
              className="w-full h-9 px-3 text-xs font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#1D63DC]"
            />
          </div>
        </div>
        {canWrite && (
          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Salvando...' : 'Salvar Configurações'}
            </button>
          </div>
        )}
      </form>

      {/* Backup & Recuperação */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-bold text-[#0B1F3A] mb-1">Backup e Recuperação de Dados</h3>
        <p className="text-xs text-slate-600 mb-4">
          Exporte um arquivo JSON completo com cargas, pedidos, chapas cadastrados e todos os lançamentos manuais para segurança operacional.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Backup Completo (.json)
          </button>

          {isAdmin && (
            <>
              <input
                ref={backupInputRef}
                type="file"
                accept=".json"
                onChange={(e) => {
                  handleRestoreBackup(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={restoring}
                onClick={() => backupInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132e52] rounded-md transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                {restoring ? 'Restaurando...' : 'Restaurar Chapas e Lançamentos (.json)'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Usuários e Permissões */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#1D63DC]" />
            <h3 className="text-sm font-bold text-[#0B1F3A]">Usuários e Permissões</h3>
          </div>
          {!isAdmin && (
            <span className="text-[11px] text-slate-500">Somente administradores podem editar permissões</span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Nome</th>
                <th className="py-2.5 px-4 font-semibold">E-mail</th>
                <th className="py-2.5 px-4 font-semibold">Último Acesso</th>
                <th className="py-2.5 px-4 font-semibold">Perfil</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usuarios.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-semibold text-[#0B1F3A]">{u.nome}</td>
                  <td className="py-2.5 px-4 text-slate-600">{u.email}</td>
                  <td className="py-2.5 px-4 font-mono-num text-slate-500">
                    {formatDateTimeBr(u.ultimoAcesso)}
                  </td>
                  <td className="py-2.5 px-4">
                    {isAdmin && u.id !== currentUser.id ? (
                      <select
                        value={u.permissao}
                        onChange={(e) => handleUpdateUser(u.id, e.target.value, u.ativo)}
                        className="h-8 px-2 text-xs bg-white border border-slate-300 rounded"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="GESTOR">GESTOR</option>
                        <option value="OPERADOR">OPERADOR</option>
                        <option value="VISUALIZADOR">VISUALIZADOR</option>
                      </select>
                    ) : (
                      <span className="font-semibold text-slate-800">{u.permissao}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4">
                    {isAdmin && u.id !== currentUser.id ? (
                      <button
                        type="button"
                        onClick={() => handleUpdateUser(u.id, u.permissao, !u.ativo)}
                        className={`text-xs font-semibold ${
                          u.ativo ? 'text-emerald-700' : 'text-red-600'
                        } hover:underline`}
                      >
                        {u.ativo ? 'Ativo' : 'Desativado'}
                      </button>
                    ) : (
                      <span className="font-semibold text-emerald-700">
                        {u.ativo ? 'Ativo' : 'Desativado'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
