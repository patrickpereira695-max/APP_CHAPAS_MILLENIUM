import { db } from '../db/index.ts';
import { historicoAlteracoes } from '../db/schema.ts';
import type { AppUser } from '../middleware/auth.ts';

type DbLike = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function registrarHistorico(
  params: {
    entidade: 'LANCAMENTO_CHAPA' | 'CARGA' | 'CHAPA' | 'USUARIO' | 'IMPORTACAO' | 'BACKUP' | 'CONFIGURACAO';
    entidadeId?: number | null;
    acao: 'CRIACAO' | 'EDICAO' | 'EXCLUSAO' | 'CONFERENCIA' | 'IMPORTACAO' | 'RESTAURACAO';
    descricao: string;
    dadosAnteriores?: unknown;
    dadosNovos?: unknown;
    user: AppUser;
  },
  tx?: DbLike,
) {
  const executor = tx ?? db;
  await executor.insert(historicoAlteracoes).values({
    entidade: params.entidade,
    entidadeId: params.entidadeId ?? null,
    acao: params.acao,
    descricao: params.descricao,
    dadosAnteriores: params.dadosAnteriores ?? null,
    dadosNovos: params.dadosNovos ?? null,
    usuarioId: params.user.id,
    usuarioEmail: params.user.email,
    usuarioNome: params.user.nome,
  });
}
