import crypto from 'crypto';
import { asc, inArray, sql, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { cargas, importacoes, importacoesLotes, lancamentosChapas, pedidos } from '../db/schema.ts';
import type { AppUser } from '../middleware/auth.ts';
import {
  buildChaveCarga,
  buildChaveUnica,
  formatExcelDate,
  normalizeCellString,
  parsePtBrNumber,
  resolveBillingYear,
} from '../shared/excel.ts';
import type { ImportPreviewItem, PedidoExcelRow } from '../shared/types.ts';
import { registrarHistorico } from './audit.ts';

function sanitizeRow(raw: Partial<PedidoExcelRow>): PedidoExcelRow {
  const anoRaw = Number(raw.ano ?? 0);
  const ano = Number.isFinite(anoRaw) ? Math.trunc(anoRaw) : 0;
  const faturado = formatExcelDate(raw.faturado);
  const data = formatExcelDate(raw.data);
  const dataEm = formatExcelDate(raw.dataEm);
  return {
    mes: normalizeCellString(raw.mes).toUpperCase(),
    semana: normalizeCellString(raw.semana),
    motorista: normalizeCellString(raw.motorista).toUpperCase(),
    placa: normalizeCellString(raw.placa).toUpperCase(),
    sequencia: normalizeCellString(raw.sequencia),
    tipoOrdem: normalizeCellString(raw.tipoOrdem).toUpperCase(),
    nroOrdem: normalizeCellString(raw.nroOrdem),
    cliente: normalizeCellString(raw.cliente),
    razaoSocial: normalizeCellString(raw.razaoSocial),
    volumes: Math.round(parsePtBrNumber(raw.volumes) * 100) / 100,
    praca: normalizeCellString(raw.praca),
    total: Math.round(parsePtBrNumber(raw.total) * 100) / 100,
    rota: normalizeCellString(raw.rota),
    endereco: normalizeCellString(raw.endereco),
    cidade: normalizeCellString(raw.cidade).toUpperCase(),
    uf: normalizeCellString(raw.uf).toUpperCase(),
    tipo1: normalizeCellString(raw.tipo1),
    tipo2: normalizeCellString(raw.tipo2),
    entregas: Math.round(parsePtBrNumber(raw.entregas) * 100) / 100,
    roteiro: normalizeCellString(raw.roteiro),
    roteiro2: normalizeCellString(raw.roteiro2),
    populacao: normalizeCellString(raw.populacao),
    carga: normalizeCellString(raw.carga).toUpperCase(),
    cidadesUf: normalizeCellString(raw.cidadesUf),
    agendado: normalizeCellString(raw.agendado),
    ano,
    peso: Math.round(parsePtBrNumber(raw.peso) * 1000) / 1000,
    dados: normalizeCellString(raw.dados),
    entregue: normalizeCellString(raw.entregue).toUpperCase(),
    data,
    hora: normalizeCellString(raw.hora),
    faturado,
    dataEm,
    horaEm: normalizeCellString(raw.horaEm),
    dig: normalizeCellString(raw.dig),
    ent: normalizeCellString(raw.ent),
  };
}

function computeRowHash(r: PedidoExcelRow): string {
  const canonical = [
    r.mes,
    r.semana,
    r.motorista,
    r.placa,
    r.sequencia,
    r.tipoOrdem,
    r.nroOrdem,
    r.cliente,
    r.razaoSocial,
    r.volumes.toFixed(2),
    r.praca,
    r.total.toFixed(2),
    r.rota,
    r.endereco,
    r.cidade,
    r.uf,
    r.tipo1,
    r.tipo2,
    r.entregas.toFixed(2),
    r.roteiro,
    r.roteiro2,
    r.populacao,
    r.carga,
    r.cidadesUf,
    r.agendado,
    String(r.ano),
    r.peso.toFixed(3),
    r.dados,
    r.entregue,
    r.data,
    r.hora,
    r.faturado,
    r.dataEm,
    r.horaEm,
    r.dig,
    r.ent,
  ].join('|');

  return crypto.createHash('sha256').update(canonical).digest('hex');
}

interface PreparedRow {
  linha: number;
  chaveUnica: string;
  chaveCarga: string;
  hashConteudo: string;
  dados: PedidoExcelRow;
}

function prepareRows(rawRows: Partial<PedidoExcelRow>[], startLinha = 2) {
  const validRows: PreparedRow[] = [];
  const seenKeys = new Set<string>();
  const detalhesInconsistencias: Array<{ linha: number; motivo: string; chave?: string }> = [];
  const previewInvalid: ImportPreviewItem[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const linha = i + startLinha; // Excel row index (1 = header)
    const dados = sanitizeRow(rawRows[i]);

    if (!dados.nroOrdem && !dados.carga) {
      const motivo = 'Linha ignorada: Nro Ordem e CARGA vazios.';
      detalhesInconsistencias.push({ linha, motivo });
      if (previewInvalid.length < 30) {
        previewInvalid.push({
          linha,
          chaveUnica: '',
          chaveCarga: '',
          status: 'ERRO',
          motivo,
          dados,
        });
      }
      continue;
    }

    if (!dados.carga) {
      const motivo = 'Coluna CARGA vazia — agrupamento usará placa/ordem.';
      detalhesInconsistencias.push({ linha, motivo, chave: dados.nroOrdem });
    }

    const chaveUnica = buildChaveUnica(dados);
    const chaveCarga = buildChaveCarga(dados);

    // Derive display/filter year from Faturado (billing date) when available,
    // keeping reconciliation keys anchored to the spreadsheet's raw ano column.
    dados.ano = resolveBillingYear({
      faturado: dados.faturado,
      data: dados.data,
      dataEm: dados.dataEm,
      fallbackAno: dados.ano,
    });

    if (seenKeys.has(chaveUnica)) {
      const motivo = 'Registro duplicado na mesma planilha (chave ANO + Nro Ordem + Cliente + Tipo Ordem + Sequência já existente).';
      detalhesInconsistencias.push({ linha, motivo, chave: chaveUnica });
      if (previewInvalid.length < 30) {
        previewInvalid.push({
          linha,
          chaveUnica,
          chaveCarga,
          status: 'DUPLICADO',
          motivo,
          dados,
        });
      }
      continue;
    }

    seenKeys.add(chaveUnica);
    validRows.push({
      linha,
      chaveUnica,
      chaveCarga,
      hashConteudo: computeRowHash(dados),
      dados,
    });
  }

  return { validRows, seenKeys, detalhesInconsistencias, previewInvalid };
}

async function fetchExistingHashes(keys: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const chunkSize = 1500;
  for (let i = 0; i < keys.length; i += chunkSize) {
    const chunk = keys.slice(i, i + chunkSize);
    const existing = await db
      .select({
        chaveUnica: pedidos.chaveUnica,
        hashConteudo: pedidos.hashConteudo,
      })
      .from(pedidos)
      .where(inArray(pedidos.chaveUnica, chunk));
    for (const row of existing) {
      map.set(row.chaveUnica, row.hashConteudo);
    }
  }
  return map;
}

export async function gerarPreviewLote(params: {
  rows: Partial<PedidoExcelRow>[];
  offsetLinha?: number;
  includeTotalAtivos?: boolean;
}) {
  const startLinha = Math.max(2, params.offsetLinha ?? 2);
  const { validRows, detalhesInconsistencias, previewInvalid } = prepareRows(params.rows, startLinha);
  const allKeys = validRows.map((r) => r.chaveUnica);
  const existingHashes = await fetchExistingHashes(allKeys);

  const uniqueCargas = Array.from(new Set(validRows.map((r) => r.chaveCarga)));
  const existingCargasKeys: string[] = [];
  for (let i = 0; i < uniqueCargas.length; i += 1500) {
    const chunk = uniqueCargas.slice(i, i + 1500);
    const found = await db
      .select({ chaveCarga: cargas.chaveCarga })
      .from(cargas)
      .where(inArray(cargas.chaveCarga, chunk));
    for (const c of found) existingCargasKeys.push(c.chaveCarga);
  }
  const existingCargasSet = new Set(existingCargasKeys);
  const novasCargasKeys = uniqueCargas.filter((k) => !existingCargasSet.has(k));

  let inseridos = 0;
  let atualizados = 0;
  let semAlteracao = 0;
  const amostra: ImportPreviewItem[] = [...previewInvalid];

  for (const row of validRows) {
    const prevHash = existingHashes.get(row.chaveUnica);
    let status: ImportPreviewItem['status'];
    if (!prevHash) {
      status = 'NOVO';
      inseridos++;
    } else if (prevHash !== row.hashConteudo) {
      status = 'ATUALIZADO';
      atualizados++;
    } else {
      status = 'SEM_ALTERACAO';
      semAlteracao++;
    }
    if (amostra.length < 100) {
      amostra.push({
        linha: row.linha,
        chaveUnica: row.chaveUnica,
        chaveCarga: row.chaveCarga,
        status,
        dados: row.dados,
      });
    }
  }

  let totalAtivosDb: number | undefined;
  if (params.includeTotalAtivos) {
    const totalAtivosRes = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(pedidos)
      .where(eq(pedidos.presenteUltimaImportacao, true));
    totalAtivosDb = totalAtivosRes[0]?.total ?? 0;
  }

  return {
    inseridos,
    atualizados,
    semAlteracao,
    inconsistencias: detalhesInconsistencias.length,
    detalhesInconsistencias: detalhesInconsistencias.slice(0, 100),
    amostra: amostra.slice(0, 100),
    novasCargasKeys,
    existingCargasKeys,
    totalAtivosDb,
  };
}

export async function iniciarImportacao(params: {
  nomeArquivo: string;
  totalLinhas: number;
  user: AppUser;
}) {
  const [imp] = await db
    .insert(importacoes)
    .values({
      nomeArquivo: params.nomeArquivo,
      usuarioId: params.user.id,
      usuarioNome: params.user.nome,
      usuarioEmail: params.user.email,
      totalLinhas: params.totalLinhas,
      status: 'ENVIANDO_LOTES',
      detalhesInconsistencias: [],
      inconsistencias: 0,
    })
    .returning();

  return imp;
}

export async function adicionarLoteImportacao(params: {
  importacaoId: number;
  loteIndex: number;
  rows: Partial<PedidoExcelRow>[];
  userId: number;
}) {
  const [imp] = await db
    .select()
    .from(importacoes)
    .where(eq(importacoes.id, params.importacaoId))
    .limit(1);

  if (!imp || imp.usuarioId !== params.userId || imp.status !== 'ENVIANDO_LOTES') {
    throw new Error('Sessão de importação inválida ou expirada.');
  }

  const sanitized = params.rows.map((r) => sanitizeRow(r));
  await db.insert(importacoesLotes).values({
    importacaoId: params.importacaoId,
    loteIndex: params.loteIndex,
    rows: sanitized,
  });
}

export async function finalizarImportacao(params: {
  importacaoId: number;
  marcarAusentes: boolean;
  user: AppUser;
}) {
  const [imp] = await db
    .select()
    .from(importacoes)
    .where(eq(importacoes.id, params.importacaoId))
    .limit(1);

  if (!imp || imp.usuarioId !== params.user.id || imp.status !== 'ENVIANDO_LOTES') {
    throw new Error('Sessão de importação inválida ou já processada.');
  }

  try {
    const lotes = await db
      .select()
      .from(importacoesLotes)
      .where(eq(importacoesLotes.importacaoId, params.importacaoId))
      .orderBy(asc(importacoesLotes.loteIndex));

    const allRows: PedidoExcelRow[] = [];
    for (const lote of lotes) {
      if (Array.isArray(lote.rows)) {
        allRows.push(...lote.rows);
      }
    }

    const result = await confirmarImportacao({
      nomeArquivo: imp.nomeArquivo,
      rows: allRows,
      marcarAusentes: params.marcarAusentes,
      user: params.user,
      existingImportacaoId: imp.id,
    });

    await db
      .delete(importacoesLotes)
      .where(eq(importacoesLotes.importacaoId, params.importacaoId));

    return result;
  } catch (error) {
    await db
      .update(importacoes)
      .set({ status: 'ERRO' })
      .where(eq(importacoes.id, params.importacaoId))
      .catch(() => {});
    await db
      .delete(importacoesLotes)
      .where(eq(importacoesLotes.importacaoId, params.importacaoId))
      .catch(() => {});
    throw error;
  }
}

export async function confirmarImportacao(params: {
  nomeArquivo: string;
  rows: Partial<PedidoExcelRow>[];
  marcarAusentes: boolean;
  user: AppUser;
  existingImportacaoId?: number;
}) {
  const { validRows, detalhesInconsistencias } = prepareRows(params.rows);

  if (validRows.length === 0) {
    throw new Error('Nenhum registro válido encontrado para importar.');
  }

  return await db.transaction(async (tx) => {
    // 1. Create or reuse import log record to get importacaoId
    let imp: typeof importacoes.$inferSelect;
    if (params.existingImportacaoId) {
      const [updatedImp] = await tx
        .update(importacoes)
        .set({
          totalLinhas: params.rows.length,
          status: 'EM_PROCESSAMENTO',
          detalhesInconsistencias: detalhesInconsistencias.slice(0, 200),
          inconsistencias: detalhesInconsistencias.length,
        })
        .where(eq(importacoes.id, params.existingImportacaoId))
        .returning();
      imp = updatedImp;
    } else {
      const [insertedImp] = await tx
        .insert(importacoes)
        .values({
          nomeArquivo: params.nomeArquivo,
          usuarioId: params.user.id,
          usuarioNome: params.user.nome,
          usuarioEmail: params.user.email,
          totalLinhas: params.rows.length,
          status: 'EM_PROCESSAMENTO',
          detalhesInconsistencias: detalhesInconsistencias.slice(0, 200),
          inconsistencias: detalhesInconsistencias.length,
        })
        .returning();
      imp = insertedImp;
    }

    // 2. Resolve all cargas (insert missing, preserve existing manual data & chapas!)
    const cargaMetaMap = new Map<
      string,
      {
        chaveCarga: string;
        codigoCarga: string;
        ano: number;
        mes: string;
        semana: string;
        motorista: string;
        placa: string;
        dataReferencia: string;
        cidadePrincipal: string;
        ufPrincipal: string;
      }
    >();

    for (const r of validRows) {
      if (!cargaMetaMap.has(r.chaveCarga)) {
        cargaMetaMap.set(r.chaveCarga, {
          chaveCarga: r.chaveCarga,
          codigoCarga: r.dados.carga || r.dados.nroOrdem || 'SEM_CARGA',
          ano: r.dados.ano,
          mes: r.dados.mes,
          semana: r.dados.semana,
          motorista: r.dados.motorista,
          placa: r.dados.placa,
          dataReferencia: r.dados.faturado || r.dados.data || r.dados.dataEm || '',
          cidadePrincipal: r.dados.cidade,
          ufPrincipal: r.dados.uf,
        });
      }
    }

    const uniqueCargaKeys = Array.from(cargaMetaMap.keys());
    const existingCargasMap = new Map<string, { id: number; valorTotal: number }>();

    for (let i = 0; i < uniqueCargaKeys.length; i += 1000) {
      const chunk = uniqueCargaKeys.slice(i, i + 1000);
      const found = await tx
        .select({
          id: cargas.id,
          chaveCarga: cargas.chaveCarga,
          valorTotal: cargas.valorTotal,
        })
        .from(cargas)
        .where(inArray(cargas.chaveCarga, chunk));
      for (const c of found) {
        existingCargasMap.set(c.chaveCarga, { id: c.id, valorTotal: Number(c.valorTotal) });
      }
    }

    const missingCargas = uniqueCargaKeys
      .filter((k) => !existingCargasMap.has(k))
      .map((k) => cargaMetaMap.get(k)!);

    let cargasCriadas = 0;
    for (let i = 0; i < missingCargas.length; i += 400) {
      const chunk = missingCargas.slice(i, i + 400);
      const inserted = await tx
        .insert(cargas)
        .values(
          chunk.map((c) => ({
            chaveCarga: c.chaveCarga,
            codigoCarga: c.codigoCarga,
            ano: c.ano,
            mes: c.mes,
            semana: c.semana,
            motorista: c.motorista,
            placa: c.placa,
            dataReferencia: c.dataReferencia,
            cidadePrincipal: c.cidadePrincipal,
            ufPrincipal: c.ufPrincipal,
          })),
        )
        .onConflictDoNothing({ target: cargas.chaveCarga })
        .returning({ id: cargas.id, chaveCarga: cargas.chaveCarga, valorTotal: cargas.valorTotal });

      for (const c of inserted) {
        existingCargasMap.set(c.chaveCarga, { id: c.id, valorTotal: Number(c.valorTotal) });
        cargasCriadas++;
      }
    }

    // Re-fetch any cargas in case of conflict do nothing
    if (existingCargasMap.size < uniqueCargaKeys.length) {
      for (let i = 0; i < uniqueCargaKeys.length; i += 1000) {
        const chunk = uniqueCargaKeys.slice(i, i + 1000);
        const found = await tx
          .select({ id: cargas.id, chaveCarga: cargas.chaveCarga, valorTotal: cargas.valorTotal })
          .from(cargas)
          .where(inArray(cargas.chaveCarga, chunk));
        for (const c of found) {
          existingCargasMap.set(c.chaveCarga, { id: c.id, valorTotal: Number(c.valorTotal) });
        }
      }
    }

    // 3. Compare existing pedidos hashes inside transaction
    const allOrderKeys = validRows.map((r) => r.chaveUnica);
    const existingOrdersMap = new Map<string, string>();
    for (let i = 0; i < allOrderKeys.length; i += 1500) {
      const chunk = allOrderKeys.slice(i, i + 1500);
      const found = await tx
        .select({ chaveUnica: pedidos.chaveUnica, hashConteudo: pedidos.hashConteudo })
        .from(pedidos)
        .where(inArray(pedidos.chaveUnica, chunk));
      for (const p of found) {
        existingOrdersMap.set(p.chaveUnica, p.hashConteudo);
      }
    }

    let inseridos = 0;
    let atualizados = 0;
    let semAlteracao = 0;
    const toUpsert: PreparedRow[] = [];
    const unchangedKeys: string[] = [];

    for (const row of validRows) {
      const prevHash = existingOrdersMap.get(row.chaveUnica);
      if (!prevHash) {
        inseridos++;
        toUpsert.push(row);
      } else if (prevHash !== row.hashConteudo) {
        atualizados++;
        toUpsert.push(row);
      } else {
        semAlteracao++;
        unchangedKeys.push(row.chaveUnica);
      }
    }

    // Touch unchanged orders so importacaoId & presenteUltimaImportacao stay accurate
    for (let i = 0; i < unchangedKeys.length; i += 1000) {
      const chunk = unchangedKeys.slice(i, i + 1000);
      await tx
        .update(pedidos)
        .set({
          importacaoId: imp.id,
          presenteUltimaImportacao: true,
        })
        .where(inArray(pedidos.chaveUnica, chunk));
    }

    // Bulk upsert NEW and UPDATED orders (batches of 250 to stay well under 65k PG params)
    for (let i = 0; i < toUpsert.length; i += 250) {
      const chunk = toUpsert.slice(i, i + 250);
      await tx
        .insert(pedidos)
        .values(
          chunk.map((r) => {
            const cargaId = existingCargasMap.get(r.chaveCarga)!.id;
            return {
              chaveUnica: r.chaveUnica,
              cargaId,
              importacaoId: imp.id,
              hashConteudo: r.hashConteudo,
              presenteUltimaImportacao: true,
              mes: r.dados.mes,
              semana: r.dados.semana,
              motorista: r.dados.motorista,
              placa: r.dados.placa,
              sequencia: r.dados.sequencia,
              tipoOrdem: r.dados.tipoOrdem,
              nroOrdem: r.dados.nroOrdem,
              cliente: r.dados.cliente,
              razaoSocial: r.dados.razaoSocial,
              volumes: r.dados.volumes.toFixed(2),
              praca: r.dados.praca,
              total: r.dados.total.toFixed(2),
              rota: r.dados.rota,
              endereco: r.dados.endereco,
              cidade: r.dados.cidade,
              uf: r.dados.uf,
              tipo1: r.dados.tipo1,
              tipo2: r.dados.tipo2,
              entregas: r.dados.entregas.toFixed(2),
              roteiro: r.dados.roteiro,
              roteiro2: r.dados.roteiro2,
              populacao: r.dados.populacao,
              carga: r.dados.carga,
              cidadesUf: r.dados.cidadesUf,
              agendado: r.dados.agendado,
              ano: r.dados.ano,
              peso: r.dados.peso.toFixed(3),
              dados: r.dados.dados,
              entregue: r.dados.entregue,
              data: r.dados.data,
              hora: r.dados.hora,
              faturado: r.dados.faturado,
              dataEm: r.dados.dataEm,
              horaEm: r.dados.horaEm,
              dig: r.dados.dig,
              ent: r.dados.ent,
              atualizadoEm: new Date(),
            };
          }),
        )
        .onConflictDoUpdate({
          target: pedidos.chaveUnica,
          set: {
            cargaId: sql`excluded.carga_id`,
            importacaoId: sql`excluded.importacao_id`,
            hashConteudo: sql`excluded.hash_conteudo`,
            presenteUltimaImportacao: true,
            mes: sql`excluded.mes`,
            semana: sql`excluded.semana`,
            motorista: sql`excluded.motorista`,
            placa: sql`excluded.placa`,
            sequencia: sql`excluded.sequencia`,
            tipoOrdem: sql`excluded.tipo_ordem`,
            nroOrdem: sql`excluded.nro_ordem`,
            cliente: sql`excluded.cliente`,
            razaoSocial: sql`excluded.razao_social`,
            volumes: sql`excluded.volumes`,
            praca: sql`excluded.praca`,
            total: sql`excluded.total`,
            rota: sql`excluded.rota`,
            endereco: sql`excluded.endereco`,
            cidade: sql`excluded.cidade`,
            uf: sql`excluded.uf`,
            tipo1: sql`excluded.tipo_1`,
            tipo2: sql`excluded.tipo_2`,
            entregas: sql`excluded.entregas`,
            roteiro: sql`excluded.roteiro`,
            roteiro2: sql`excluded.roteiro_2`,
            populacao: sql`excluded.populacao`,
            carga: sql`excluded.carga`,
            cidadesUf: sql`excluded.cidades_uf`,
            agendado: sql`excluded.agendado`,
            ano: sql`excluded.ano`,
            peso: sql`excluded.peso`,
            dados: sql`excluded.dados`,
            entregue: sql`excluded.entregue`,
            data: sql`excluded.data`,
            hora: sql`excluded.hora`,
            faturado: sql`excluded.faturado`,
            dataEm: sql`excluded.data_em`,
            horaEm: sql`excluded.hora_em`,
            dig: sql`excluded.dig`,
            ent: sql`excluded.ent`,
            atualizadoEm: new Date(),
          },
        });
    }

    // 4. Identify orders absent from this spreadsheet (without deleting!)
    let ausentesNaPlanilha = 0;
    if (params.marcarAusentes) {
      const updatedAbsent = await tx.execute(sql`
        UPDATE pedidos
        SET presente_ultima_importacao = false
        WHERE importacao_id IS DISTINCT FROM ${imp.id}
          AND presente_ultima_importacao = true
      `);
      ausentesNaPlanilha = Number(updatedAbsent.rowCount ?? 0);
    }

    // 5. Recompute load aggregates for all touched loads using SQL
    const affectedCargaIds = Array.from(new Set(Array.from(existingCargasMap.values()).map((c) => c.id)));
    for (let i = 0; i < affectedCargaIds.length; i += 500) {
      const chunkIds = affectedCargaIds.slice(i, i + 500);
      await tx.execute(sql`
        UPDATE cargas c
        SET
          qtd_pedidos = agg.qtd_pedidos,
          qtd_clientes = agg.qtd_clientes,
          total_volumes = agg.total_volumes,
          peso_total = agg.peso_total,
          valor_total = agg.valor_total,
          ano = CASE WHEN agg.ano > 0 THEN agg.ano ELSE c.ano END,
          motorista = COALESCE(NULLIF(agg.motorista, ''), c.motorista),
          placa = COALESCE(NULLIF(agg.placa, ''), c.placa),
          mes = COALESCE(NULLIF(agg.mes, ''), c.mes),
          semana = COALESCE(NULLIF(agg.semana, ''), c.semana),
          cidade_principal = COALESCE(NULLIF(agg.cidade, ''), c.cidade_principal),
          uf_principal = COALESCE(NULLIF(agg.uf, ''), c.uf_principal),
          data_referencia = COALESCE(NULLIF(agg.data_ref, ''), c.data_referencia),
          ausente_ultima_importacao = false,
          conferencia_pendente = CASE
            WHEN c.conferencia_pendente THEN true
            WHEN ABS(c.valor_total - agg.valor_total) > 0.01 AND EXISTS (
              SELECT 1 FROM lancamentos_chapas lc WHERE lc.carga_id = c.id AND lc.excluido = false
            ) THEN true
            ELSE false
          END,
          atualizado_em = NOW()
        FROM (
          SELECT
            p.carga_id,
            COUNT(*)::int AS qtd_pedidos,
            COUNT(DISTINCT NULLIF(p.cliente, ''))::int AS qtd_clientes,
            COALESCE(SUM(p.volumes), 0) AS total_volumes,
            COALESCE(SUM(p.peso), 0) AS peso_total,
            COALESCE(SUM(p.total), 0) AS valor_total,
            COALESCE(
              MAX(CASE WHEN p.faturado ~ '(19|20)[0-9]{2}' THEN NULLIF(p.ano, 0) ELSE NULL END),
              MAX(NULLIF(p.ano, 0)),
              0
            )::int AS ano,
            MAX(NULLIF(p.motorista, '')) AS motorista,
            MAX(NULLIF(p.placa, '')) AS placa,
            MAX(NULLIF(p.mes, '')) AS mes,
            MAX(NULLIF(p.semana, '')) AS semana,
            MAX(NULLIF(p.cidade, '')) AS cidade,
            MAX(NULLIF(p.uf, '')) AS uf,
            MAX(COALESCE(NULLIF(p.faturado, ''), NULLIF(p.data, ''), NULLIF(p.data_em, ''))) AS data_ref
          FROM pedidos p
          WHERE p.carga_id IN (${sql.join(
            chunkIds.map((id) => sql`${id}`),
            sql`, `,
          )})
          GROUP BY p.carga_id
        ) agg
        WHERE c.id = agg.carga_id
      `);
    }

    // Also update ausente_ultima_importacao on cargas that no longer have any present orders
    if (params.marcarAusentes) {
      await tx.execute(sql`
        UPDATE cargas c
        SET ausente_ultima_importacao = NOT EXISTS (
          SELECT 1 FROM pedidos p WHERE p.carga_id = c.id AND p.presente_ultima_importacao = true
        )
      `);
    }

    const cargasAtualizadas = existingCargasMap.size - cargasCriadas;

    // 6. Finalize import record
    const [finalImp] = await tx
      .update(importacoes)
      .set({
        inseridos,
        atualizados,
        semAlteracao,
        ausentesNaPlanilha,
        cargasCriadas,
        cargasAtualizadas,
        status: 'CONCLUIDA',
      })
      .where(eq(importacoes.id, imp.id))
      .returning();

    // 7. Audit log
    await registrarHistorico(
      {
        entidade: 'IMPORTACAO',
        entidadeId: imp.id,
        acao: 'IMPORTACAO',
        descricao: `Importação "${params.nomeArquivo}": ${inseridos} novos, ${atualizados} atualizados, ${semAlteracao} sem alteração, ${ausentesNaPlanilha} ausentes. Lançamentos de chapas preservados.`,
        dadosNovos: {
          importacaoId: imp.id,
          inseridos,
          atualizados,
          semAlteracao,
          ausentesNaPlanilha,
          cargasCriadas,
          cargasAtualizadas,
        },
        user: params.user,
      },
      tx,
    );

    return finalImp;
  });
}
