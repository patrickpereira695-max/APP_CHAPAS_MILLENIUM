import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { desc, eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  cargas,
  chapas,
  configuracoes,
  historicoAlteracoes,
  importacoes,
  lancamentosChapas,
  pedidos,
  usuarios,
} from './src/db/schema.ts';
import { invalidateUserCache, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { registrarHistorico } from './src/server/audit.ts';
import {
  adicionarLoteImportacao,
  confirmarImportacao,
  finalizarImportacao,
  gerarPreviewLote,
  iniciarImportacao,
} from './src/server/importService.ts';
import {
  exportarBackupCompleto,
  getCargaDetalhe,
  getCargasPaginadas,
  getDashboardData,
  getFilterOptions,
  getLancamentosControle,
  getPedidosPaginados,
  getRelatoriosGerenciais,
  getSystemMeta,
  invalidateFilterOptionsCache,
  listarUsuarios,
} from './src/server/queries.ts';
import type { GlobalFilters } from './src/shared/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '50mb' }));

function extractFilters(query: Record<string, unknown>): Partial<GlobalFilters> {
  return {
    ano: typeof query['ano'] === 'string' ? query['ano'] : '',
    mes: typeof query['mes'] === 'string' ? query['mes'] : '',
    semana: typeof query['semana'] === 'string' ? query['semana'] : '',
    motorista: typeof query['motorista'] === 'string' ? query['motorista'] : '',
    placa: typeof query['placa'] === 'string' ? query['placa'] : '',
    carga: typeof query['carga'] === 'string' ? query['carga'] : '',
    cidade: typeof query['cidade'] === 'string' ? query['cidade'] : '',
    uf: typeof query['uf'] === 'string' ? query['uf'] : '',
  };
}

function handleError(res: Response, error: unknown, fallback = 'Erro interno no servidor.') {
  console.error(fallback, error);
  const message = error instanceof Error ? error.message : fallback;
  res.status(500).json({ error: message });
}

function requireWriteRole(req: AuthRequest, res: Response): boolean {
  if (!req.appUser) {
    res.status(401).json({ error: 'Não autorizado.' });
    return false;
  }
  if (req.appUser.permissao === 'VISUALIZADOR') {
    res.status(403).json({ error: 'Perfil somente leitura não possui permissão para alterar dados.' });
    return false;
  }
  return true;
}

// 1. User & System Meta
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const meta = await getSystemMeta();
    res.json({ user: req.appUser, meta });
  } catch (error) {
    handleError(res, error, 'Falha ao carregar dados do usuário.');
  }
});

// 2. Global filter options
app.get('/api/filtros', requireAuth, async (_req, res) => {
  try {
    const options = await getFilterOptions();
    res.json(options);
  } catch (error) {
    handleError(res, error, 'Falha ao carregar filtros.');
  }
});

// 3. Dashboard
app.get('/api/dashboard', requireAuth, async (req, res) => {
  try {
    const filters = extractFilters(req.query as Record<string, unknown>);
    const data = await getDashboardData(filters);
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Falha ao carregar indicadores do painel.');
  }
});

// 4. Cargas
app.get('/api/cargas', requireAuth, async (req, res) => {
  try {
    const q = req.query as Record<string, unknown>;
    const filters = extractFilters(q);
    const data = await getCargasPaginadas({
      filters,
      search: typeof q['search'] === 'string' ? q['search'] : undefined,
      status: typeof q['status'] === 'string' ? q['status'] : undefined,
      page: q['page'] ? Number(q['page']) : 1,
      limit: q['limit'] ? Number(q['limit']) : 25,
      sortBy: typeof q['sortBy'] === 'string' ? q['sortBy'] : undefined,
      sortDir: q['sortDir'] === 'asc' ? 'asc' : 'desc',
      exportAll: q['export'] === 'true',
    });
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Falha ao listar cargas.');
  }
});

app.get('/api/cargas/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de carga inválido.' });
      return;
    }
    const detail = await getCargaDetalhe(id);
    if (!detail) {
      res.status(404).json({ error: 'Carga não encontrada.' });
      return;
    }
    res.json(detail);
  } catch (error) {
    handleError(res, error, 'Falha ao carregar detalhes da carga.');
  }
});

app.patch('/api/cargas/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de carga inválido.' });
      return;
    }
    const [existing] = await db.select().from(cargas).where(eq(cargas.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Carga não encontrada.' });
      return;
    }

    const body = req.body as { conferenciaPendente?: boolean; observacoes?: string };
    const updates: Partial<typeof cargas.$inferInsert> = { atualizadoEm: new Date() };
    if (typeof body.conferenciaPendente === 'boolean') {
      updates.conferenciaPendente = body.conferenciaPendente;
    }
    if (typeof body.observacoes === 'string') {
      updates.observacoes = body.observacoes;
    }

    const [updated] = await db.update(cargas).set(updates).where(eq(cargas.id, id)).returning();

    await registrarHistorico({
      entidade: 'CARGA',
      entidadeId: id,
      acao: typeof body.conferenciaPendente === 'boolean' ? 'CONFERENCIA' : 'EDICAO',
      descricao: `Atualização na carga ${existing.codigoCarga}`,
      dadosAnteriores: {
        conferenciaPendente: existing.conferenciaPendente,
        observacoes: existing.observacoes,
      },
      dadosNovos: {
        conferenciaPendente: updated.conferenciaPendente,
        observacoes: updated.observacoes,
      },
      user: req.appUser!,
    });

    res.json({ carga: updated });
  } catch (error) {
    handleError(res, error, 'Falha ao atualizar carga.');
  }
});

// 5. Pedidos
app.get('/api/pedidos', requireAuth, async (req, res) => {
  try {
    const q = req.query as Record<string, unknown>;
    const filters = extractFilters(q);
    const data = await getPedidosPaginados({
      filters,
      search: typeof q['search'] === 'string' ? q['search'] : undefined,
      entregue: typeof q['entregue'] === 'string' ? q['entregue'] : undefined,
      page: q['page'] ? Number(q['page']) : 1,
      limit: q['limit'] ? Number(q['limit']) : 30,
      exportAll: q['export'] === 'true',
    });
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Falha ao listar pedidos.');
  }
});

app.get('/api/pedidos/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de pedido inválido.' });
      return;
    }
    const [pedido] = await db.select().from(pedidos).where(eq(pedidos.id, id)).limit(1);
    if (!pedido) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    const cargaDetail = await getCargaDetalhe(pedido.cargaId);
    res.json({
      pedido: {
        ...pedido,
        volumes: Number(pedido.volumes || 0),
        total: Number(pedido.total || 0),
        entregas: Number(pedido.entregas || 0),
        peso: Number(pedido.peso || 0),
      },
      cargaResumo: cargaDetail?.carga ?? null,
      lancamentosCarga: cargaDetail?.lancamentos ?? [],
    });
  } catch (error) {
    handleError(res, error, 'Falha ao carregar detalhes do pedido.');
  }
});

// 6. Cadastro de Chapas
app.get('/api/chapas', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(chapas).orderBy(chapas.nome);
    res.json({
      items: rows.map((c) => ({
        ...c,
        valorPadrao: Number(c.valorPadrao || 0),
      })),
    });
  } catch (error) {
    handleError(res, error, 'Falha ao listar chapas cadastrados.');
  }
});

app.post('/api/chapas', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as {
      nome?: string;
      apelido?: string;
      telefone?: string;
      documento?: string;
      cidade?: string;
      valorPadrao?: number;
      observacao?: string;
    };
    const nome = String(body.nome ?? '').trim();
    if (!nome) {
      res.status(400).json({ error: 'O nome do chapa é obrigatório.' });
      return;
    }

    const valorPadrao = Math.max(0, Number(body.valorPadrao ?? 0) || 0);
    const [created] = await db
      .insert(chapas)
      .values({
        nome: nome.toUpperCase(),
        apelido: String(body.apelido ?? '').trim(),
        telefone: String(body.telefone ?? '').trim(),
        documento: String(body.documento ?? '').trim(),
        cidade: String(body.cidade ?? '').trim().toUpperCase(),
        valorPadrao: valorPadrao.toFixed(2),
        observacao: String(body.observacao ?? '').trim(),
        ativo: true,
      })
      .returning();

    await registrarHistorico({
      entidade: 'CHAPA',
      entidadeId: created.id,
      acao: 'CRIACAO',
      descricao: `Cadastro de chapa: ${created.nome}`,
      dadosNovos: created,
      user: req.appUser!,
    });

    invalidateFilterOptionsCache();
    res.status(201).json({ chapa: { ...created, valorPadrao: Number(created.valorPadrao) } });
  } catch (error) {
    handleError(res, error, 'Falha ao cadastrar chapa.');
  }
});

app.patch('/api/chapas/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const id = Number(req.params['id']);
    const [existing] = await db.select().from(chapas).where(eq(chapas.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Chapa não encontrado.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const valorPadrao =
      body['valorPadrao'] !== undefined
        ? Math.max(0, Number(body['valorPadrao']) || 0).toFixed(2)
        : existing.valorPadrao;

    const [updated] = await db
      .update(chapas)
      .set({
        nome: typeof body['nome'] === 'string' && body['nome'].trim() ? body['nome'].trim().toUpperCase() : existing.nome,
        apelido: typeof body['apelido'] === 'string' ? body['apelido'].trim() : existing.apelido,
        telefone: typeof body['telefone'] === 'string' ? body['telefone'].trim() : existing.telefone,
        documento: typeof body['documento'] === 'string' ? body['documento'].trim() : existing.documento,
        cidade: typeof body['cidade'] === 'string' ? body['cidade'].trim().toUpperCase() : existing.cidade,
        valorPadrao,
        observacao: typeof body['observacao'] === 'string' ? body['observacao'].trim() : existing.observacao,
        ativo: typeof body['ativo'] === 'boolean' ? body['ativo'] : existing.ativo,
        atualizadoEm: new Date(),
      })
      .where(eq(chapas.id, id))
      .returning();

    await registrarHistorico({
      entidade: 'CHAPA',
      entidadeId: id,
      acao: 'EDICAO',
      descricao: `Edição de chapa cadastrado: ${updated.nome}`,
      dadosAnteriores: existing,
      dadosNovos: updated,
      user: req.appUser!,
    });

    invalidateFilterOptionsCache();
    res.json({ chapa: { ...updated, valorPadrao: Number(updated.valorPadrao) } });
  } catch (error) {
    handleError(res, error, 'Falha ao atualizar chapa.');
  }
});

app.delete('/api/chapas/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const id = Number(req.params['id']);
    const [existing] = await db.select().from(chapas).where(eq(chapas.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Chapa não encontrado.' });
      return;
    }
    const [updated] = await db
      .update(chapas)
      .set({ ativo: false, atualizadoEm: new Date() })
      .where(eq(chapas.id, id))
      .returning();

    await registrarHistorico({
      entidade: 'CHAPA',
      entidadeId: id,
      acao: 'EXCLUSAO',
      descricao: `Chapa desativado do cadastro: ${existing.nome}`,
      dadosAnteriores: existing,
      dadosNovos: updated,
      user: req.appUser!,
    });
    invalidateFilterOptionsCache();
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Falha ao desativar chapa.');
  }
});

// 7. Lançamentos de Chapas
app.get('/api/lancamentos', requireAuth, async (req, res) => {
  try {
    const q = req.query as Record<string, unknown>;
    const filters = extractFilters(q);
    const data = await getLancamentosControle({
      filters,
      nomeChapa: typeof q['nomeChapa'] === 'string' ? q['nomeChapa'] : undefined,
      dataInicio: typeof q['dataInicio'] === 'string' ? q['dataInicio'] : undefined,
      dataFim: typeof q['dataFim'] === 'string' ? q['dataFim'] : undefined,
      page: q['page'] ? Number(q['page']) : 1,
      limit: q['limit'] ? Number(q['limit']) : 30,
      exportAll: q['export'] === 'true',
    });
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Falha ao listar lançamentos de chapas.');
  }
});

app.post('/api/lancamentos', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as {
      cargaId?: number;
      chapaId?: number | null;
      tipoChapa?: 'CADASTRADO' | 'EVENTUAL';
      nomeChapa?: string;
      quantidade?: number;
      valorIndividual?: number;
      dataServico?: string;
      observacao?: string;
      responsavel?: string;
    };

    const cargaId = Number(body.cargaId);
    if (!Number.isInteger(cargaId) || cargaId <= 0) {
      res.status(400).json({ error: 'Carga inválida.' });
      return;
    }

    const [carga] = await db.select().from(cargas).where(eq(cargas.id, cargaId)).limit(1);
    if (!carga) {
      res.status(404).json({ error: 'Carga não encontrada.' });
      return;
    }

    const nomeChapa = String(body.nomeChapa ?? '').trim().toUpperCase();
    if (!nomeChapa) {
      res.status(400).json({ error: 'Informe o nome do chapa.' });
      return;
    }

    const quantidade = Math.max(1, Math.trunc(Number(body.quantidade ?? 1)));
    const valorIndividual = Math.max(0, Number(body.valorIndividual ?? 0));
    if (!Number.isFinite(valorIndividual)) {
      res.status(400).json({ error: 'Valor individual inválido.' });
      return;
    }
    const valorTotal = Math.round(quantidade * valorIndividual * 100) / 100;
    const dataServico = String(body.dataServico ?? '').trim() || new Date().toISOString().slice(0, 10);
    const tipoChapa = body.tipoChapa === 'EVENTUAL' ? 'EVENTUAL' : 'CADASTRADO';
    const responsavel = String(body.responsavel ?? '').trim() || req.appUser!.nome;

    const [created] = await db
      .insert(lancamentosChapas)
      .values({
        cargaId,
        chapaId: body.chapaId ? Number(body.chapaId) : null,
        tipoChapa,
        nomeChapa,
        quantidade,
        valorIndividual: valorIndividual.toFixed(2),
        valorTotal: valorTotal.toFixed(2),
        dataServico,
        observacao: String(body.observacao ?? '').trim(),
        responsavel,
        usuarioId: req.appUser!.id,
      })
      .returning();

    await registrarHistorico({
      entidade: 'LANCAMENTO_CHAPA',
      entidadeId: created.id,
      acao: 'CRIACAO',
      descricao: `Lançamento de ${quantidade}x chapa "${nomeChapa}" na carga ${carga.codigoCarga} — R$ ${valorTotal.toFixed(2)}`,
      dadosNovos: created,
      user: req.appUser!,
    });

    res.status(201).json({
      lancamento: {
        ...created,
        valorIndividual: Number(created.valorIndividual),
        valorTotal: Number(created.valorTotal),
      },
    });
  } catch (error) {
    handleError(res, error, 'Falha ao registrar lançamento de chapa.');
  }
});

app.patch('/api/lancamentos/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const id = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(lancamentosChapas)
      .where(eq(lancamentosChapas.id, id))
      .limit(1);
    if (!existing || existing.excluido) {
      res.status(404).json({ error: 'Lançamento não encontrado.' });
      return;
    }

    const body = req.body as {
      chapaId?: number | null;
      tipoChapa?: 'CADASTRADO' | 'EVENTUAL';
      nomeChapa?: string;
      quantidade?: number;
      valorIndividual?: number;
      dataServico?: string;
      observacao?: string;
      responsavel?: string;
    };

    const nomeChapa =
      typeof body.nomeChapa === 'string' && body.nomeChapa.trim()
        ? body.nomeChapa.trim().toUpperCase()
        : existing.nomeChapa;
    const quantidade =
      body.quantidade !== undefined ? Math.max(1, Math.trunc(Number(body.quantidade))) : existing.quantidade;
    const valorIndividual =
      body.valorIndividual !== undefined
        ? Math.max(0, Number(body.valorIndividual))
        : Number(existing.valorIndividual);
    const valorTotal = Math.round(quantidade * valorIndividual * 100) / 100;

    const [updated] = await db
      .update(lancamentosChapas)
      .set({
        chapaId: body.chapaId !== undefined ? (body.chapaId ? Number(body.chapaId) : null) : existing.chapaId,
        tipoChapa: body.tipoChapa ?? existing.tipoChapa,
        nomeChapa,
        quantidade,
        valorIndividual: valorIndividual.toFixed(2),
        valorTotal: valorTotal.toFixed(2),
        dataServico: body.dataServico ? body.dataServico.trim() : existing.dataServico,
        observacao: body.observacao !== undefined ? body.observacao.trim() : existing.observacao,
        responsavel: body.responsavel ? body.responsavel.trim() : existing.responsavel,
        atualizadoEm: new Date(),
      })
      .where(eq(lancamentosChapas.id, id))
      .returning();

    await registrarHistorico({
      entidade: 'LANCAMENTO_CHAPA',
      entidadeId: id,
      acao: 'EDICAO',
      descricao: `Edição de lançamento de chapa "${updated.nomeChapa}" — R$ ${valorTotal.toFixed(2)}`,
      dadosAnteriores: existing,
      dadosNovos: updated,
      user: req.appUser!,
    });

    res.json({
      lancamento: {
        ...updated,
        valorIndividual: Number(updated.valorIndividual),
        valorTotal: Number(updated.valorTotal),
      },
    });
  } catch (error) {
    handleError(res, error, 'Falha ao editar lançamento de chapa.');
  }
});

app.delete('/api/lancamentos/:id', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const id = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(lancamentosChapas)
      .where(eq(lancamentosChapas.id, id))
      .limit(1);
    if (!existing || existing.excluido) {
      res.status(404).json({ error: 'Lançamento não encontrado.' });
      return;
    }

    const [deleted] = await db
      .update(lancamentosChapas)
      .set({ excluido: true, atualizadoEm: new Date() })
      .where(eq(lancamentosChapas.id, id))
      .returning();

    await registrarHistorico({
      entidade: 'LANCAMENTO_CHAPA',
      entidadeId: id,
      acao: 'EXCLUSAO',
      descricao: `Exclusão de lançamento "${existing.nomeChapa}" (R$ ${Number(existing.valorTotal).toFixed(2)})`,
      dadosAnteriores: existing,
      dadosNovos: deleted,
      user: req.appUser!,
    });

    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Falha ao excluir lançamento de chapa.');
  }
});

// 8. Importações Excel
app.get('/api/importacoes', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(importacoes).orderBy(desc(importacoes.criadoEm)).limit(100);
    res.json({ items: rows });
  } catch (error) {
    handleError(res, error, 'Falha ao listar histórico de importações.');
  }
});

app.post('/api/importacoes/preview-lote', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as {
      rows?: unknown[];
      offsetLinha?: number;
      includeTotalAtivos?: boolean;
    };
    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      res.status(400).json({ error: 'Lote vazio para pré-visualização.' });
      return;
    }
    const preview = await gerarPreviewLote({
      rows: body.rows as Record<string, unknown>[],
      offsetLinha: Number(body.offsetLinha ?? 2),
      includeTotalAtivos: Boolean(body.includeTotalAtivos),
    });
    res.json(preview);
  } catch (error) {
    handleError(res, error, 'Falha ao analisar lote da planilha.');
  }
});

app.post('/api/importacoes/iniciar', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as { nomeArquivo?: string; totalLinhas?: number };
    const imp = await iniciarImportacao({
      nomeArquivo: String(body.nomeArquivo ?? 'planilha.xlsx'),
      totalLinhas: Math.max(0, Number(body.totalLinhas ?? 0)),
      user: req.appUser!,
    });
    res.json({ importacaoId: imp.id });
  } catch (error) {
    handleError(res, error, 'Falha ao iniciar sessão de importação.');
  }
});

app.post('/api/importacoes/lote', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as { importacaoId?: number; loteIndex?: number; rows?: unknown[] };
    const importacaoId = Number(body.importacaoId);
    if (!Number.isInteger(importacaoId) || importacaoId <= 0 || !Array.isArray(body.rows)) {
      res.status(400).json({ error: 'Dados de lote inválidos.' });
      return;
    }
    await adicionarLoteImportacao({
      importacaoId,
      loteIndex: Number(body.loteIndex ?? 0),
      rows: body.rows as Record<string, unknown>[],
      userId: req.appUser!.id,
    });
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Falha ao enviar lote da planilha.');
  }
});

app.post('/api/importacoes/finalizar', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as { importacaoId?: number; marcarAusentes?: boolean };
    const importacaoId = Number(body.importacaoId);
    if (!Number.isInteger(importacaoId) || importacaoId <= 0) {
      res.status(400).json({ error: 'Sessão de importação inválida.' });
      return;
    }
    const resultado = await finalizarImportacao({
      importacaoId,
      marcarAusentes: body.marcarAusentes !== false,
      user: req.appUser!,
    });
    invalidateFilterOptionsCache();
    res.json({ importacao: resultado });
  } catch (error) {
    handleError(res, error, 'Falha ao concluir importação transacional.');
  }
});

app.post('/api/importacoes/confirmar', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as {
      nomeArquivo?: string;
      rows?: unknown[];
      marcarAusentes?: boolean;
    };
    if (!Array.isArray(body.rows) || body.rows.length === 0) {
      res.status(400).json({ error: 'Nenhum registro informado para importação.' });
      return;
    }
    const resultado = await confirmarImportacao({
      nomeArquivo: String(body.nomeArquivo ?? 'planilha.xlsx'),
      rows: body.rows as Record<string, unknown>[],
      marcarAusentes: body.marcarAusentes !== false,
      user: req.appUser!,
    });
    invalidateFilterOptionsCache();
    res.json({ importacao: resultado });
  } catch (error) {
    handleError(res, error, 'Falha na importação transacional da planilha.');
  }
});

// 9. Relatórios
app.get('/api/relatorios', requireAuth, async (req, res) => {
  try {
    const filters = extractFilters(req.query as Record<string, unknown>);
    const data = await getRelatoriosGerenciais(filters);
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Falha ao gerar relatórios gerenciais.');
  }
});

// 10. Histórico de alterações
app.get('/api/historico', requireAuth, async (req, res) => {
  try {
    const q = req.query as Record<string, unknown>;
    const limit = Math.min(200, Math.max(1, Number(q['limit'] ?? 50)));
    const page = Math.max(1, Number(q['page'] ?? 1));
    const offset = (page - 1) * limit;
    const entidade = typeof q['entidade'] === 'string' && q['entidade'] ? q['entidade'] : null;

    const rows = await db
      .select()
      .from(historicoAlteracoes)
      .where(entidade ? eq(historicoAlteracoes.entidade, entidade) : undefined)
      .orderBy(desc(historicoAlteracoes.criadoEm))
      .limit(limit)
      .offset(offset);

    res.json({ items: rows, page, limit });
  } catch (error) {
    handleError(res, error, 'Falha ao carregar histórico de alterações.');
  }
});

// 11. Usuários e Configurações
app.get('/api/usuarios', requireAuth, async (_req, res) => {
  try {
    const rows = await listarUsuarios();
    res.json({ items: rows });
  } catch (error) {
    handleError(res, error, 'Falha ao listar usuários.');
  }
});

app.patch('/api/usuarios/:id', requireAuth, async (req: AuthRequest, res) => {
  if (req.appUser?.permissao !== 'ADMIN') {
    res.status(403).json({ error: 'Apenas administradores podem alterar permissões.' });
    return;
  }
  try {
    const id = Number(req.params['id']);
    const [existing] = await db.select().from(usuarios).where(eq(usuarios.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const body = req.body as { permissao?: string; ativo?: boolean; nome?: string };
    const allowedRoles = ['ADMIN', 'GESTOR', 'OPERADOR', 'VISUALIZADOR'];
    const permissao =
      body.permissao && allowedRoles.includes(body.permissao) ? body.permissao : existing.permissao;

    const [updated] = await db
      .update(usuarios)
      .set({
        permissao,
        ativo: typeof body.ativo === 'boolean' ? body.ativo : existing.ativo,
        nome: typeof body.nome === 'string' && body.nome.trim() ? body.nome.trim() : existing.nome,
      })
      .where(eq(usuarios.id, id))
      .returning();

    invalidateUserCache(updated.uid);

    await registrarHistorico({
      entidade: 'USUARIO',
      entidadeId: id,
      acao: 'EDICAO',
      descricao: `Permissão/status atualizado para ${updated.email}: ${updated.permissao} (${updated.ativo ? 'Ativo' : 'Inativo'})`,
      dadosAnteriores: existing,
      dadosNovos: updated,
      user: req.appUser!,
    });

    res.json({ usuario: updated });
  } catch (error) {
    handleError(res, error, 'Falha ao atualizar usuário.');
  }
});

app.get('/api/configuracoes', requireAuth, async (_req, res) => {
  try {
    const rows = await db.select().from(configuracoes);
    const map: Record<string, unknown> = {
      nomeEmpresa: 'Operação Logística',
      valorPadraoChapa: 50,
      alertaPercentualMaximo: 3.0,
    };
    for (const r of rows) {
      map[r.chave] = r.valor;
    }
    res.json({ configuracoes: map });
  } catch (error) {
    handleError(res, error, 'Falha ao carregar configurações.');
  }
});

app.put('/api/configuracoes', requireAuth, async (req: AuthRequest, res) => {
  if (!requireWriteRole(req, res)) return;
  try {
    const body = req.body as Record<string, unknown>;
    const allowedKeys = ['nomeEmpresa', 'valorPadraoChapa', 'alertaPercentualMaximo'];
    for (const k of allowedKeys) {
      if (body[k] !== undefined) {
        await db
          .insert(configuracoes)
          .values({ chave: k, valor: body[k] as never, atualizadoEm: new Date() })
          .onConflictDoUpdate({
            target: configuracoes.chave,
            set: { valor: body[k] as never, atualizadoEm: new Date() },
          });
      }
    }
    await registrarHistorico({
      entidade: 'CONFIGURACAO',
      acao: 'EDICAO',
      descricao: 'Configurações do sistema atualizadas.',
      dadosNovos: body,
      user: req.appUser!,
    });
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Falha ao salvar configurações.');
  }
});

// 12. Backup e Recuperação
app.get('/api/backup', requireAuth, async (req: AuthRequest, res) => {
  try {
    const snapshot = await exportarBackupCompleto();
    await registrarHistorico({
      entidade: 'BACKUP',
      acao: 'RESTAURACAO',
      descricao: 'Exportação completa de backup JSON realizada.',
      user: req.appUser!,
    });
    res.json(snapshot);
  } catch (error) {
    handleError(res, error, 'Falha ao exportar backup do banco de dados.');
  }
});

app.post('/api/backup/restore', requireAuth, async (req: AuthRequest, res) => {
  if (req.appUser?.permissao !== 'ADMIN') {
    res.status(403).json({ error: 'Apenas administradores podem restaurar backups.' });
    return;
  }
  try {
    const body = req.body as {
      tabelas?: {
        chapas?: Array<typeof chapas.$inferInsert>;
        cargas?: Array<typeof cargas.$inferInsert>;
        lancamentos_chapas?: Array<typeof lancamentosChapas.$inferInsert>;
      };
    };
    if (!body.tabelas) {
      res.status(400).json({ error: 'Arquivo de backup inválido.' });
      return;
    }

    let chapasRestaurados = 0;
    let lancamentosRestaurados = 0;

    await db.transaction(async (tx) => {
      if (Array.isArray(body.tabelas?.chapas)) {
        for (const ch of body.tabelas.chapas) {
          if (!ch.nome) continue;
          await tx
            .insert(chapas)
            .values({
              nome: ch.nome,
              apelido: ch.apelido ?? '',
              telefone: ch.telefone ?? '',
              documento: ch.documento ?? '',
              cidade: ch.cidade ?? '',
              valorPadrao: String(ch.valorPadrao ?? '0'),
              observacao: ch.observacao ?? '',
              ativo: ch.ativo ?? true,
            })
            .onConflictDoNothing();
          chapasRestaurados++;
        }
      }

      if (Array.isArray(body.tabelas?.lancamentos_chapas) && Array.isArray(body.tabelas?.cargas)) {
        const cargaKeyByOldId = new Map<number, string>();
        for (const c of body.tabelas.cargas) {
          if (c.id && c.chaveCarga) cargaKeyByOldId.set(c.id, c.chaveCarga);
        }
        const currentCargas = await tx.select({ id: cargas.id, chaveCarga: cargas.chaveCarga }).from(cargas);
        const currentIdByKey = new Map(currentCargas.map((c) => [c.chaveCarga, c.id]));

        for (const lc of body.tabelas.lancamentos_chapas) {
          if (lc.excluido) continue;
          const key = cargaKeyByOldId.get(lc.cargaId);
          const targetCargaId = key ? currentIdByKey.get(key) : undefined;
          if (!targetCargaId) continue;

          await tx.insert(lancamentosChapas).values({
            cargaId: targetCargaId,
            tipoChapa: lc.tipoChapa ?? 'EVENTUAL',
            nomeChapa: lc.nomeChapa,
            quantidade: lc.quantidade ?? 1,
            valorIndividual: String(lc.valorIndividual ?? '0'),
            valorTotal: String(lc.valorTotal ?? '0'),
            dataServico: lc.dataServico ?? new Date().toISOString().slice(0, 10),
            observacao: lc.observacao ?? '',
            responsavel: lc.responsavel ?? req.appUser!.nome,
            usuarioId: req.appUser!.id,
            excluido: false,
          });
          lancamentosRestaurados++;
        }
      }

      await registrarHistorico(
        {
          entidade: 'BACKUP',
          acao: 'RESTAURACAO',
          descricao: `Restauração de backup: ${chapasRestaurados} chapas e ${lancamentosRestaurados} lançamentos restaurados.`,
          user: req.appUser!,
        },
        tx,
      );
    });

    res.json({ ok: true, chapasRestaurados, lancamentosRestaurados });
  } catch (error) {
    handleError(res, error, 'Falha ao restaurar backup.');
  }
});

// Ensure /api/* always returns JSON errors (never HTML)
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Erro na API:', err);
  const status =
    typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;
  const message =
    err instanceof Error ? err.message : 'Erro interno ao processar requisição da API.';
  res.status(status).json({ error: message });
});

// Vite / Static serving
async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`CONTROLE DE CHAPAS server running on http://0.0.0.0:${PORT}`);
  });
  server.requestTimeout = 300000;
}

startServer();
