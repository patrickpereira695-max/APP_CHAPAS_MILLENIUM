/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  Clock,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { formatDateTimeBr } from './lib/format.ts';
import {
  EMPTY_FILTERS,
  type AppUserDTO,
  type ChapaCadastroDTO,
  type FilterOptions,
  type GlobalFilters,
} from './shared/types.ts';
import { CargaDetalheView } from './components/CargaDetalheView.tsx';
import { CargasView } from './components/CargasView.tsx';
import { ConfiguracoesView } from './components/ConfiguracoesView.tsx';
import { ControleChapasView } from './components/ControleChapasView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { FilterBar } from './components/FilterBar.tsx';
import { HistoricoView } from './components/HistoricoView.tsx';
import { ImportacaoView } from './components/ImportacaoView.tsx';
import { PedidosView } from './components/PedidosView.tsx';
import { RelatoriosView } from './components/RelatoriosView.tsx';

type NavSection =
  | 'dashboard'
  | 'cargas'
  | 'pedidos'
  | 'chapas'
  | 'relatorios'
  | 'importacao'
  | 'historico'
  | 'configuracoes';

const MENU_OPERACAO: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'cargas', label: 'Cargas', icon: Truck },
  { id: 'pedidos', label: 'Pedidos', icon: Package },
  { id: 'chapas', label: 'Controle de Chapas', icon: Users },
  { id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
];

const MENU_SISTEMA: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'importacao', label: 'Importação de Planilhas', icon: Upload },
  { id: 'historico', label: 'Histórico de Importações', icon: History },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
];

const ALL_MENU_ITEMS = [...MENU_OPERACAO, ...MENU_SISTEMA];

const EMPTY_OPTIONS: FilterOptions = {
  anos: [],
  meses: [],
  semanas: [],
  motoristas: [],
  placas: [],
  cargas: [],
  cidades: [],
  ufs: [],
  chapasNomes: [],
};

export default function App() {
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [appUser, setAppUser] = useState<AppUserDTO | null>(null);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState<string | null>(null);
  const [ultimaPlanilha, setUltimaPlanilha] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('cargas');
  const [selectedCargaId, setSelectedCargaId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [filters, setFilters] = useState<GlobalFilters>(EMPTY_FILTERS);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>(EMPTY_OPTIONS);
  const [chapasCadastrados, setChapasCadastrados] = useState<ChapaCadastroDTO[]>([]);
  const [defaultValorPadrao, setDefaultValorPadrao] = useState(50);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loadWorkspaceBootstrap = useCallback(async () => {
    if (!fbUser) return;
    setRefreshing(true);
    try {
      const [meRes, filtrosRes, chapasRes, cfgRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/filtros'),
        authFetch('/api/chapas'),
        authFetch('/api/configuracoes'),
      ]);

      if (!meRes.ok) {
        const errJson = await meRes.json().catch(() => ({}));
        throw new Error(errJson.error || 'Erro ao autenticar sessão no servidor.');
      }

      const meJson = await meRes.json();
      setAppUser(meJson.user);
      setUltimaAtualizacao(meJson.meta?.ultimaAtualizacao ?? null);
      setUltimaPlanilha(meJson.meta?.ultimaPlanilha ?? null);

      if (filtrosRes.ok) {
        setFilterOptions(await filtrosRes.json());
      }
      if (chapasRes.ok) {
        const chJson = await chapasRes.json();
        setChapasCadastrados(chJson.items ?? []);
      }
      if (cfgRes.ok) {
        const cfgJson = await cfgRes.json();
        if (cfgJson.configuracoes?.valorPadraoChapa) {
          setDefaultValorPadrao(Number(cfgJson.configuracoes.valorPadraoChapa));
        }
      }
      setAuthError('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erro ao conectar ao servidor.');
    } finally {
      setRefreshing(false);
    }
  }, [fbUser]);

  useEffect(() => {
    if (authReady && fbUser) {
      loadWorkspaceBootstrap();
    } else if (authReady && !fbUser) {
      setAppUser(null);
    }
  }, [authReady, fbUser, loadWorkspaceBootstrap]);

  const handleTriggerRefresh = async () => {
    await loadWorkspaceBootstrap();
    setRefreshTrigger((n) => n + 1);
  };

  const handleOpenCarga = (cargaId: number) => {
    setSelectedCargaId(cargaId);
    setSection('cargas');
  };

  const handleLogin = async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Falha ao entrar com Google.');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f6f9]">
        <div className="text-xs font-medium text-slate-600">Inicializando sistema...</div>
      </div>
    );
  }

  if (!fbUser || !appUser) {
    return (
      <div className="min-h-screen bg-[#f4f6f9] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
          <div className="bg-[#0B1F3A] px-6 py-6 text-white">
            <div className="flex items-center gap-2.5">
              <Truck className="w-6 h-6 text-[#60a5fa]" />
              <h1 className="text-lg font-bold tracking-tight">CONTROLE DE CHAPAS</h1>
            </div>
            <p className="text-xs text-slate-300 mt-1.5">
              Gestão Operacional de Descarga, Custos por Carga e Conciliação Excel
            </p>
          </div>
          <div className="p-6 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Acesse com sua conta corporativa Google para gerenciar cargas importadas, lançar custos de chapas e auditar relatórios financeiros com persistência em PostgreSQL.
            </p>
            {authError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700">
                {authError}
              </div>
            )}
            <button
              type="button"
              onClick={handleLogin}
              className="w-full h-10 px-4 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors flex items-center justify-center gap-2"
            >
              Entrar com Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  const todayFormatted = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const currentMenuTitle =
    section === 'cargas' && selectedCargaId
      ? 'Detalhamento da Carga'
      : ALL_MENU_ITEMS.find((m) => m.id === section)?.label ?? 'Cargas';

  const supportsFilterBar =
    section === 'dashboard' ||
    (section === 'cargas' && !selectedCargaId) ||
    section === 'pedidos' ||
    section === 'chapas' ||
    section === 'relatorios';

  const renderNavButton = (item: (typeof ALL_MENU_ITEMS)[number]) => {
    const Icon = item.icon;
    const active = section === item.id;
    return (
      <button
        key={item.id}
        type="button"
        title={sidebarCollapsed ? item.label : undefined}
        onClick={() => {
          setSection(item.id);
          setSelectedCargaId(null);
          setSidebarOpen(false);
        }}
        className={`w-full flex items-center ${
          sidebarCollapsed ? 'lg:justify-center px-2.5' : 'gap-3 px-3'
        } py-2.5 rounded-md text-xs font-medium transition-colors text-left ${
          active
            ? 'bg-[#1D63DC] text-white font-semibold'
            : 'text-slate-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
      </button>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#f4f6f9] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      )}

      {/* Left Sidebar (Clean Navy ERP) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 bg-[#0B1F3A] text-white flex flex-col shrink-0 transition-all duration-200 border-r border-white/10 ${
          sidebarCollapsed ? 'lg:w-16 w-60' : 'w-60'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Truck className="w-5 h-5 text-[#60a5fa] shrink-0" />
            {!sidebarCollapsed && (
              <span className="font-display font-bold text-sm tracking-tight truncate">
                CONTROLE DE CHAPAS
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white p-1"
            aria-label="Fechar menu"
          >
            <X className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title={sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            className="hidden lg:inline-flex text-slate-400 hover:text-white p-1 transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 py-3 px-2 space-y-4 overflow-y-auto">
          <div className="space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[11px] font-medium text-slate-400">Operação</div>
            )}
            {MENU_OPERACAO.map(renderNavButton)}
          </div>

          <div className="space-y-1 pt-2 border-t border-white/10">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[11px] font-medium text-slate-400">
                Dados & Sistema
              </div>
            )}
            {MENU_SISTEMA.map(renderNavButton)}
          </div>
        </nav>

        <div className="p-2.5 border-t border-white/10 text-xs">
          {!sidebarCollapsed && (
            <div className="mb-2 px-1">
              <p className="font-semibold text-white truncate">{appUser.nome}</p>
              <p className="text-[11px] text-slate-400 truncate">{appUser.email}</p>
              <p className="text-[11px] text-[#60a5fa] mt-0.5 font-medium">{appUser.permissao}</p>
            </div>
          )}
          <button
            type="button"
            onClick={() => logOut()}
            title="Sair do Sistema"
            className="w-full flex items-center justify-center gap-2 py-2 px-2.5 bg-white/10 hover:bg-white/15 rounded text-xs font-medium text-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className={sidebarCollapsed ? 'lg:hidden' : ''}>Sair do Sistema</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Light Top Header matching SaaS ERP guidelines */}
        <header className="min-h-14 bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 text-slate-700 hover:bg-slate-100 rounded"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                <span className="font-semibold text-[#0B1F3A] whitespace-nowrap">
                  CONTROLE DE CHAPAS
                </span>
                <span aria-hidden="true">/</span>
                <span className="font-mono-num whitespace-nowrap">{todayFormatted}</span>
                {ultimaPlanilha && (
                  <>
                    <span className="hidden md:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden md:inline-flex items-center gap-1 truncate max-w-[220px]">
                      <FileSpreadsheet className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">{ultimaPlanilha}</span>
                    </span>
                  </>
                )}
                {ultimaAtualizacao && (
                  <>
                    <span className="hidden lg:inline" aria-hidden="true">
                      ·
                    </span>
                    <span className="hidden lg:inline-flex items-center gap-1 whitespace-nowrap">
                      <Clock className="w-3 h-3 text-slate-400" />
                      Atualizado em {formatDateTimeBr(ultimaAtualizacao)}
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-base font-bold text-[#0B1F3A] truncate">{currentMenuTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTriggerRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1F3A] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Atualizar Dados
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedCargaId(null);
                setSection('importacao');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1D63DC] hover:bg-[#1752ba] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Importar Excel
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1640px] w-full mx-auto">
          {supportsFilterBar && (
            <FilterBar filters={filters} options={filterOptions} onChange={setFilters} />
          )}

          {section === 'dashboard' && (
            <DashboardView
              filters={filters}
              refreshTrigger={refreshTrigger}
              onNavigateImport={() => setSection('importacao')}
              onNavigateCargas={() => {
                setSelectedCargaId(null);
                setSection('cargas');
              }}
            />
          )}

          {section === 'cargas' &&
            (selectedCargaId ? (
              <CargaDetalheView
                cargaId={selectedCargaId}
                currentUser={appUser}
                chapasCadastrados={chapasCadastrados}
                defaultValorPadrao={defaultValorPadrao}
                onBack={() => setSelectedCargaId(null)}
                onChanged={handleTriggerRefresh}
              />
            ) : (
              <CargasView
                filters={filters}
                currentUser={appUser}
                chapasCadastrados={chapasCadastrados}
                defaultValorPadrao={defaultValorPadrao}
                refreshTrigger={refreshTrigger}
                onChanged={handleTriggerRefresh}
                onOpenFullDetail={(id) => setSelectedCargaId(id)}
              />
            ))}

          {section === 'pedidos' && (
            <PedidosView
              filters={filters}
              refreshTrigger={refreshTrigger}
              onOpenCarga={handleOpenCarga}
            />
          )}

          {section === 'chapas' && (
            <ControleChapasView
              filters={filters}
              currentUser={appUser}
              chapasCadastrados={chapasCadastrados}
              refreshTrigger={refreshTrigger}
              onChanged={handleTriggerRefresh}
              onOpenCarga={handleOpenCarga}
            />
          )}

          {section === 'relatorios' && (
            <RelatoriosView
              filters={filters}
              refreshTrigger={refreshTrigger}
              onOpenCarga={handleOpenCarga}
            />
          )}

          {section === 'importacao' && (
            <ImportacaoView
              onImportSuccess={handleTriggerRefresh}
              onNavigateCargas={() => {
                setSelectedCargaId(null);
                setSection('cargas');
              }}
            />
          )}

          {section === 'historico' && <HistoricoView refreshTrigger={refreshTrigger} />}

          {section === 'configuracoes' && (
            <ConfiguracoesView currentUser={appUser} onChanged={handleTriggerRefresh} />
          )}
        </main>
      </div>
    </div>
  );
}
