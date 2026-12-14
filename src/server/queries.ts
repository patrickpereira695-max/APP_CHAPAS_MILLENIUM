import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  cargas,
  chapas,
  configuracoes,
  historicoAlteracoes,
  importacoes,
  lancamentosChapas,
  pedidos,
  usuarios,
} from '../db/schema.ts';
import type { GlobalFilters } from '../shared/types.ts';

export function buildCargasConditions(filters: Partial<GlobalFilters>): SQL[] {
  const conds: SQL[] = [];
  if (filters.ano && Number(filters.ano) > 0) {
    conds.push(eq(cargas.ano, Number(filters.ano)));
  }
  if (filters.mes) {
    conds.push(eq(cargas.mes, filters.mes.trim().toUpperCase()));
  }
  if (filters.semana) {
    conds.push(eq(cargas.semana, filters.semana.trim()));
  }
  if (filters.motorista) {
    conds.push(eq(cargas.motorista, filters.motorista.trim().toUpperCase()));
  }
  if (filters.placa) {
    conds.push(eq(cargas.placa, filters.placa.trim().toUpperCase()));
  }
  if (filters.carga) {
    conds.push(eq(cargas.codigoCarga, filters.carga.trim().toUpperCase()));
  }
  if (filters.cidade) {
    conds.push(eq(cargas.cidadePrincipal, filters.cidade.trim().toUpperCase()));
  }
  if (filters.uf) {
    conds.push(eq(cargas.ufPrincipal, filters.uf.trim().toUpperCase()));
  }
  return conds;
}

let filterOptionsCache: {
  data: Awaited<ReturnType<typeof fetchFilterOptionsFromDb>>;
  cachedAt: number;
} | null = null;

export function invalidateFilterOptionsCache() {
  filterOptionsCache = null;
}

async function fetchFilterOptionsFromDb() {
  const [anosR, mesesR, semanasR, motoristasR, placasR, cargasR, cidadesR, ufsR, chapasR] =
    await Promise.all([
      db.execute(sql`SELECT DISTINCT ano FROM cargas WHERE ano > 0 ORDER BY ano DESC`),
      db.execute(sql`SELECT DISTINCT mes FROM cargas WHERE mes <> '' ORDER BY mes ASC`),
      db.execute(sql`SELECT DISTINCT semana FROM cargas WHERE semana <> '' ORDER BY semana ASC`),
      db.execute(sql`SELECT DISTINCT motorista FROM cargas WHERE motorista <> '' ORDER BY motorista ASC`),
      db.execute(sql`SELECT DISTINCT placa FROM cargas WHERE placa <> '' ORDER BY placa ASC`),
      db.execute(sql`SELECT DISTINCT codigo_carga FROM cargas WHERE codigo_carga <> '' ORDER BY codigo_carga ASC LIMIT 500`),
      db.execute(sql`SELECT DISTINCT cidade_principal FROM cargas WHERE cidade_principal <> '' ORDER BY cidade_principal ASC`),
      db.execute(sql`SELECT DISTINCT uf_principal FROM cargas WHERE uf_principal <> '' ORDER BY uf_principal ASC`),
      db.execute(sql`SELECT DISTINCT nome FROM chapas WHERE ativo = true ORDER BY nome ASC`),
    ]);

  return {
    anos: anosR.rows.map((r) => Number(r['ano'])),
    meses: mesesR.rows.map((r) => String(r['mes'])),
    semanas: semanasR.rows.map((r) => String(r['semana'])),
    motoristas: motoristasR.rows.map((r) => String(r['motorista'])),
    placas: placasR.rows.map((r) => String(r['placa'])),
    cargas: cargasR.rows.map((r) => String(r['codigo_carga'])),
    cidades: cidadesR.rows.map((r) => String(r['cidade_principal'])),
    ufs: ufsR.rows.map((r) => String(r['uf_principal'])),
    chapasNomes: chapasR.rows.map((r) => String(r['nome'])),
  };
}

export async function getFilterOptions() {
  if (filterOptionsCache && Date.now() - filterOptionsCache.cachedAt < 60_000) {
    return filterOptionsCache.data;
  }
  const data = await fetchFilterOptionsFromDb();
  filterOptionsCache = { data, cachedAt: Date.now() };
  return data;
}

export async function getDashboardData(filters: Partial<GlobalFilters>) {
  const conds = buildCargasConditions(filters);
  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const baseQuery = db
    .select({
      id: cargas.id,
      codigoCarga: cargas.codigoCarga,
      ano: cargas.ano,
      mes: cargas.mes,
      motorista: cargas.motorista,
      cidadePrincipal: cargas.cidadePrincipal,
      ufPrincipal: cargas.ufPrincipal,
      qtdPedidos: cargas.qtdPedidos,
      valorTotal: cargas.valorTotal,
      conferenciaPendente: cargas.conferenciaPendente,
      qtdChapas: sql<number>`COALESCE(SUM(CASE WHEN ${lancamentosChapas.excluido} = false THEN ${lancamentosChapas.quantidade} ELSE 0 END), 0)::int`,
      valorChapas: sql<number>`COALESCE(SUM(CASE WHEN ${lancamentosChapas.excluido} = false THEN ${lancamentosChapas.valorTotal} ELSE 0 END), 0)::float8`,
    })
    .from(cargas)
    .leftJoin(lancamentosChapas, eq(cargas.id, lancamentosChapas.cargaId))
    .where(whereClause)
    .groupBy(cargas.id);

  const rows = await baseQuery;

  let totalCargas = 0;
  let totalPedidos = 0;
  let valorTotalCargas = 0;
  let cargasComChapas = 0;
  let cargasSemChapas = 0;
  let cargasPendentes = 0;
  let totalChapasUtilizados = 0;
  let valorTotalPagoChapas = 0;

  const monthMap = new Map<string, { mes: string; valorCargas: number; custoChapas: number; qtdCargas: number }>();
  const driverMap = new Map<string, { motorista: string; custoChapas: number; valorCargas: number; qtdCargas: number }>();
  const cityMap = new Map<string, { cidade: string; custoChapas: number; valorCargas: number; qtdCargas: number }>();

  for (const r of rows) {
    totalCargas++;
    totalPedidos += Number(r.qtdPedidos || 0);
    const vCarga = Number(r.valorTotal || 0);
    const vChapa = Number(r.valorChapas || 0);
    const qChapa = Number(r.qtdChapas || 0);

    valorTotalCargas += vCarga;
    totalChapasUtilizados += qChapa;
    valorTotalPagoChapas += vChapa;

    if (r.conferenciaPendente) {
      cargasPendentes++;
    }
    if (qChapa > 0) {
      cargasComChapas++;
    } else {
      cargasSemChapas++;
    }

    const mesKey = r.mes || 'SEM MÊS';
    const mEntry = monthMap.get(mesKey) ?? { mes: mesKey, valorCargas: 0, custoChapas: 0, qtdCargas: 0 };
    mEntry.valorCargas += vCarga;
    mEntry.custoChapas += vChapa;
    mEntry.qtdCargas += 1;
    monthMap.set(mesKey, mEntry);

    const drvKey = r.motorista || 'NÃO INFORMADO';
    const dEntry = driverMap.get(drvKey) ?? { motorista: drvKey, custoChapas: 0, valorCargas: 0, qtdCargas: 0 };
    dEntry.custoChapas += vChapa;
    dEntry.valorCargas += vCarga;
    dEntry.qtdCargas += 1;
    driverMap.set(drvKey, dEntry);

    const cityKey = r.cidadePrincipal ? `${r.cidadePrincipal}${r.ufPrincipal ? `/${r.ufPrincipal}` : ''}` : 'NÃO INFORMADA';
    const cEntry = cityMap.get(cityKey) ?? { cidade: cityKey, custoChapas: 0, valorCargas: 0, qtdCargas: 0 };
    cEntry.custoChapas += vChapa;
    cEntry.valorCargas += vCarga;
    cEntry.qtdCargas += 1;
    cityMap.set(cityKey, cEntry);
  }

  const MONTH_ORDER = [
    'JANEIRO',
    'FEVEREIRO',
    'MARÇO',
    'MARCO',
    'ABRIL',
    'MAIO',
    'JUNHO',
    'JULHO',
    'AGOSTO',
    'SETEMBRO',
    'OUTUBRO',
    'NOVEMBRO',
    'DEZEMBRO',
  ];

  const porMes = Array.from(monthMap.values())
    .sort((a, b) => {
      const ia = MONTH_ORDER.indexOf(a.mes.toUpperCase());
      const ib = MONTH_ORDER.indexOf(b.mes.toUpperCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.mes.localeCompare(b.mes);
    })
    .map((m) => ({
      mes: m.mes,
      valorCargas: Math.round(m.valorCargas * 100) / 100,
      custoChapas: Math.round(m.custoChapas * 100) / 100,
      percentualCusto: m.valorCargas > 0 ? Math.round((m.custoChapas / m.valorCargas) * 10000) / 100 : 0,
      qtdCargas: m.qtdCargas,
    }));

  const porMotorista = Array.from(driverMap.values())
    .filter((d) => d.custoChapas > 0 || d.valorCargas > 0)
    .sort((a, b) => b.custoChapas - a.custoChapas || b.valorCargas - a.valorCargas)
    .slice(0, 10)
    .map((d) => ({
      motorista: d.motorista,
      custoChapas: Math.round(d.custoChapas * 100) / 100,
      valorCargas: Math.round(d.valorCargas * 100) / 100,
      percentualCusto: d.valorCargas > 0 ? Math.round((d.custoChapas / d.valorCargas) * 10000) / 100 : 0,
    }));

  const porCidade = Array.from(cityMap.values())
    .filter((c) => c.custoChapas > 0 || c.valorCargas > 0)
    .sort((a, b) => b.custoChapas - a.custoChapas || b.valorCargas - a.valorCargas)
    .slice(0, 10)
    .map((c) => ({
      cidade: c.cidade,
      custoChapas: Math.round(c.custoChapas * 100) / 100,
      valorCargas: Math.round(c.valorCargas * 100) / 100,
      percentualCusto: c.valorCargas > 0 ? Math.round((c.custoChapas / c.valorCargas) * 10000) / 100 : 0,
    }));

  const percentualGeralCusto =
    valorTotalCargas > 0 ? Math.round((valorTotalPagoChapas / valorTotalCargas) * 10000) / 100 : 0;

  return {
    kpis: {
      totalCargas,
      totalPedidos,
      valorTotalCargas: Math.round(valorTotalCargas * 100) / 100,
      cargasComChapas,
      cargasSemChapas,
      cargasPendentes,
      totalChapasUtilizados,
      valorTotalPagoChapas: Math.round(valorTotalPagoChapas * 100) / 100,
      percentualGeralCusto,
    },
    charts: {
      porMes,
      porMotorista,
      porCidade,
      distribuicaoCargas: {
        comChapas: cargasComChapas,
        semChapas: cargasSemChapas,
        conferenciaPendente: cargasPendentes,
      },
    },
  };
}

export async function getCargasPaginadas(params: {
  filters: Partial<GlobalFilters>;
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  exportAll?: boolean;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = params.exportAll ? 25000 : Math.min(200, Math.max(1, params.limit ?? 25));
  const offset = params.exportAll ? 0 : (page - 1) * limit;

  const conds = buildCargasConditions(params.filters);

  if (params.search && params.search.trim()) {
    const term = `%${params.search.trim()}%`;
    conds.push(
      or(
        ilike(cargas.codigoCarga, term),
        ilike(cargas.motorista, term),
        ilike(cargas.placa, term),
        ilike(cargas.cidadePrincipal, term),
        sql`EXISTS (
          SELECT 1 FROM pedidos p
          WHERE p.carga_id = ${cargas.id}
            AND (p.cliente ILIKE ${term} OR p.razao_social ILIKE ${term} OR p.cidade ILIKE ${term} OR p.nro_ordem ILIKE ${term})
        )`,
      )!,
    );
  }

  const whereSql = conds.length > 0 ? and(...conds) : sql`true`;

  // Subquery aggregated view for clean sorting & status filtering
  const chapasAgg = db
    .select({
      cargaId: lancamentosChapas.cargaId,
      qtdChapas: sql<number>`COALESCE(SUM(${lancamentosChapas.quantidade}), 0)::int`.as('qtd_chapas'),
      valorTotalChapas: sql<number>`COALESCE(SUM(${lancamentosChapas.valorTotal}), 0)::float8`.as('valor_total_chapas'),
      nomesChapas: sql<string>`COALESCE(STRING_AGG(DISTINCT ${lancamentosChapas.nomeChapa}, ', '), '')`.as('nomes_chapas'),
    })
    .from(lancamentosChapas)
    .where(eq(lancamentosChapas.excluido, false))
    .groupBy(lancamentosChapas.cargaId)
    .as('chapas_agg');

  const statusConds: SQL[] = [];
  if (params.status === 'COM CHAPA') {
    statusConds.push(sql`COALESCE(${chapasAgg.qtdChapas}, 0) > 0 AND ${cargas.conferenciaPendente} = false`);
  } else if (params.status === 'SEM CHAPA') {
    statusConds.push(sql`COALESCE(${chapasAgg.qtdChapas}, 0) = 0 AND ${cargas.conferenciaPendente} = false`);
  } else if (params.status === 'CONFERÊNCIA PENDENTE') {
    statusConds.push(eq(cargas.conferenciaPendente, true));
  }

  const fullWhere = statusConds.length > 0 ? and(whereSql, ...statusConds) : whereSql;

  const aggRows = await db
    .select({
      total: sql<number>`count(*)::int`,
      cargasComChapa: sql<number>`COALESCE(SUM(CASE WHEN COALESCE(${chapasAgg.qtdChapas}, 0) > 0 AND ${cargas.conferenciaPendente} = false THEN 1 ELSE 0 END), 0)::int`,
      cargasSemChapa: sql<number>`COALESCE(SUM(CASE WHEN COALESCE(${chapasAgg.qtdChapas}, 0) = 0 AND ${cargas.conferenciaPendente} = false THEN 1 ELSE 0 END), 0)::int`,
      cargasPendentes: sql<number>`COALESCE(SUM(CASE WHEN ${cargas.conferenciaPendente} = true THEN 1 ELSE 0 END), 0)::int`,
      totalPedidos: sql<number>`COALESCE(SUM(${cargas.qtdPedidos}), 0)::int`,
      totalVolumes: sql<number>`COALESCE(SUM(${cargas.totalVolumes}), 0)::float8`,
      valorTotalCargas: sql<number>`COALESCE(SUM(${cargas.valorTotal}), 0)::float8`,
      totalChapas: sql<number>`COALESCE(SUM(COALESCE(${chapasAgg.qtdChapas}, 0)), 0)::int`,
      valorTotalChapas: sql<number>`COALESCE(SUM(COALESCE(${chapasAgg.valorTotalChapas}, 0)), 0)::float8`,
    })
    .from(cargas)
    .leftJoin(chapasAgg, eq(cargas.id, chapasAgg.cargaId))
    .where(fullWhere);

  const agg = aggRows[0];
  const total = agg?.total ?? 0;
  const valorTotalCargas = Math.round(Number(agg?.valorTotalCargas || 0) * 100) / 100;
  const valorTotalChapas = Math.round(Number(agg?.valorTotalChapas || 0) * 100) / 100;
  const percentualGeral =
    valorTotalCargas > 0 ? Math.round((valorTotalChapas / valorTotalCargas) * 10000) / 100 : 0;

  const dir = params.sortDir === 'asc' ? sql`ASC` : sql`DESC`;
  let orderExpr: SQL;
  switch (params.sortBy) {
    case 'codigoCarga':
      orderExpr = sql`${cargas.codigoCarga} ${dir}`;
      break;
    case 'motorista':
      orderExpr = sql`${cargas.motorista} ${dir}`;
      break;
    case 'qtdPedidos':
      orderExpr = sql`${cargas.qtdPedidos} ${dir}`;
      break;
    case 'totalVolumes':
      orderExpr = sql`${cargas.totalVolumes} ${dir}`;
      break;
    case 'valorTotal':
      orderExpr = sql`${cargas.valorTotal} ${dir}`;
      break;
    case 'qtdChapas':
      orderExpr = sql`COALESCE(${chapasAgg.qtdChapas}, 0) ${dir}`;
      break;
    case 'valorTotalChapas':
      orderExpr = sql`COALESCE(${chapasAgg.valorTotalChapas}, 0) ${dir}`;
      break;
    case 'percentualChapas':
      orderExpr = sql`CASE WHEN ${cargas.valorTotal} > 0 THEN COALESCE(${chapasAgg.valorTotalChapas}, 0) / ${cargas.valorTotal} ELSE 0 END ${dir}`;
      break;
    default:
      orderExpr = sql`${cargas.atualizadoEm} DESC, ${cargas.id} DESC`;
  }

  const rows = await db
    .select({
      id: cargas.id,
      chaveCarga: cargas.chaveCarga,
      codigoCarga: cargas.codigoCarga,
      ano: cargas.ano,
      mes: cargas.mes,
      semana: cargas.semana,
      motorista: cargas.motorista,
      placa: cargas.placa,
      dataReferencia: cargas.dataReferencia,
      cidadePrincipal: cargas.cidadePrincipal,
      ufPrincipal: cargas.ufPrincipal,
      qtdPedidos: cargas.qtdPedidos,
      qtdClientes: cargas.qtdClientes,
      totalVolumes: cargas.totalVolumes,
      pesoTotal: cargas.pesoTotal,
      valorTotal: cargas.valorTotal,
      conferenciaPendente: cargas.conferenciaPendente,
      ausenteUltimaImportacao: cargas.ausenteUltimaImportacao,
      observacoes: cargas.observacoes,
      qtdChapas: sql<number>`COALESCE(${chapasAgg.qtdChapas}, 0)::int`,
      valorTotalChapas: sql<number>`COALESCE(${chapasAgg.valorTotalChapas}, 0)::float8`,
      nomesChapas: sql<string>`COALESCE(${chapasAgg.nomesChapas}, '')`,
    })
    .from(cargas)
    .leftJoin(chapasAgg, eq(cargas.id, chapasAgg.cargaId))
    .where(fullWhere)
    .orderBy(orderExpr)
    .limit(limit)
    .offset(offset);

  const items = rows.map((r) => {
    const valorTotal = Number(r.valorTotal || 0);
    const vChapas = Number(r.valorTotalChapas || 0);
    const qtdChapas = Number(r.qtdChapas || 0);
    const percentualChapas =
      valorTotal > 0 ? Math.round((vChapas / valorTotal) * 10000) / 100 : 0;
    const valorAposChapas = Math.round((valorTotal - vChapas) * 100) / 100;
    const status = r.conferenciaPendente
      ? 'CONFERÊNCIA PENDENTE'
      : qtdChapas > 0
        ? 'COM CHAPA'
        : 'SEM CHAPA';
    return {
      ...r,
      totalVolumes: Number(r.totalVolumes || 0),
      pesoTotal: Number(r.pesoTotal || 0),
      valorTotal,
      qtdChapas,
      valorTotalChapas: vChapas,
      percentualChapas,
      valorAposChapas,
      nomesChapas: String(r.nomesChapas || ''),
      status,
    };
  });

  return {
    items,
    resumo: {
      totalCargas: total,
      cargasComChapa: agg?.cargasComChapa ?? 0,
      cargasSemChapa: agg?.cargasSemChapa ?? 0,
      cargasPendentes: agg?.cargasPendentes ?? 0,
      totalPedidos: agg?.totalPedidos ?? 0,
      totalVolumes: Math.round(Number(agg?.totalVolumes || 0) * 100) / 100,
      valorTotalCargas,
      totalChapas: agg?.totalChapas ?? 0,
      valorTotalChapas,
      percentualGeral,
    },
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getCargaDetalhe(cargaId: number) {
  const [carga] = await db.select().from(cargas).where(eq(cargas.id, cargaId)).limit(1);
  if (!carga) return null;

  const [pedidosList, lancamentosList, historicoList] = await Promise.all([
    db
      .select()
      .from(pedidos)
      .where(eq(pedidos.cargaId, cargaId))
      .orderBy(sql`NULLIF(regexp_replace(${pedidos.sequencia}, '[^0-9]', '', 'g'), '')::int NULLS LAST`, pedidos.id),
    db
      .select()
      .from(lancamentosChapas)
      .where(and(eq(lancamentosChapas.cargaId, cargaId), eq(lancamentosChapas.excluido, false)))
      .orderBy(desc(lancamentosChapas.dataServico), desc(lancamentosChapas.id)),
    db
      .select()
      .from(historicoAlteracoes)
      .where(
        or(
          and(eq(historicoAlteracoes.entidade, 'CARGA'), eq(historicoAlteracoes.entidadeId, cargaId)),
          sql`${historicoAlteracoes.entidade} = 'LANCAMENTO_CHAPA' AND (${historicoAlteracoes.dadosNovos}->>'cargaId' = ${String(cargaId)} OR ${historicoAlteracoes.dadosAnteriores}->>'cargaId' = ${String(cargaId)})`,
        ),
      )
      .orderBy(desc(historicoAlteracoes.criadoEm))
      .limit(50),
  ]);

  const valorTotal = Number(carga.valorTotal || 0);
  const qtdChapas = lancamentosList.reduce((acc, l) => acc + Number(l.quantidade || 0), 0);
  const valorTotalChapas =
    Math.round(lancamentosList.reduce((acc, l) => acc + Number(l.valorTotal || 0), 0) * 100) / 100;
  const percentualChapas =
    valorTotal > 0 ? Math.round((valorTotalChapas / valorTotal) * 10000) / 100 : 0;
  const valorAposChapas = Math.round((valorTotal - valorTotalChapas) * 100) / 100;
  const status = carga.conferenciaPendente
    ? 'CONFERÊNCIA PENDENTE'
    : qtdChapas > 0
      ? 'COM CHAPA'
      : 'SEM CHAPA';

  return {
    carga: {
      ...carga,
      totalVolumes: Number(carga.totalVolumes || 0),
      pesoTotal: Number(carga.pesoTotal || 0),
      valorTotal,
      qtdChapas,
      valorTotalChapas,
      percentualChapas,
      valorAposChapas,
      status,
    },
    pedidos: pedidosList.map((p) => ({
      ...p,
      volumes: Number(p.volumes || 0),
      total: Number(p.total || 0),
      entregas: Number(p.entregas || 0),
      peso: Number(p.peso || 0),
    })),
    lancamentos: lancamentosList.map((l) => ({
      ...l,
      valorIndividual: Number(l.valorIndividual),
      valorTotal: Number(l.valorTotal),
    })),
    historico: historicoList,
  };
}

export async function getPedidosPaginados(params: {
  filters: Partial<GlobalFilters>;
  search?: string;
  entregue?: string;
  page?: number;
  limit?: number;
  exportAll?: boolean;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = params.exportAll ? 25000 : Math.min(200, Math.max(1, params.limit ?? 30));
  const offset = params.exportAll ? 0 : (page - 1) * limit;

  const conds: SQL[] = [];
  if (params.filters.ano && Number(params.filters.ano) > 0) conds.push(eq(pedidos.ano, Number(params.filters.ano)));
  if (params.filters.mes) conds.push(eq(pedidos.mes, params.filters.mes.trim().toUpperCase()));
  if (params.filters.semana) conds.push(eq(pedidos.semana, params.filters.semana.trim()));
  if (params.filters.motorista) conds.push(eq(pedidos.motorista, params.filters.motorista.trim().toUpperCase()));
  if (params.filters.placa) conds.push(eq(pedidos.placa, params.filters.placa.trim().toUpperCase()));
  if (params.filters.carga) conds.push(eq(pedidos.carga, params.filters.carga.trim().toUpperCase()));
  if (params.filters.cidade) conds.push(eq(pedidos.cidade, params.filters.cidade.trim().toUpperCase()));
  if (params.filters.uf) conds.push(eq(pedidos.uf, params.filters.uf.trim().toUpperCase()));
  if (params.entregue) conds.push(ilike(pedidos.entregue, `%${params.entregue.trim()}%`));

  if (params.search && params.search.trim()) {
    const term = `%${params.search.trim()}%`;
    conds.push(
      or(
        ilike(pedidos.nroOrdem, term),
        ilike(pedidos.cliente, term),
        ilike(pedidos.razaoSocial, term),
        ilike(pedidos.cidade, term),
        ilike(pedidos.carga, term),
      )!,
    );
  }

  const whereSql = conds.length > 0 ? and(...conds) : undefined;
  const countRes = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(pedidos)
    .where(whereSql);
  const total = countRes[0]?.total ?? 0;

  const rows = await db
    .select()
    .from(pedidos)
    .where(whereSql)
    .orderBy(desc(pedidos.atualizadoEm), desc(pedidos.id))
    .limit(limit)
    .offset(offset);

  return {
    items: rows.map((p) => ({
      ...p,
      volumes: Number(p.volumes || 0),
      total: Number(p.total || 0),
      entregas: Number(p.entregas || 0),
      peso: Number(p.peso || 0),
    })),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getLancamentosControle(params: {
  filters: Partial<GlobalFilters>;
  nomeChapa?: string;
  dataInicio?: string;
  dataFim?: string;
  page?: number;
  limit?: number;
  exportAll?: boolean;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = params.exportAll ? 25000 : Math.min(200, Math.max(1, params.limit ?? 30));
  const offset = params.exportAll ? 0 : (page - 1) * limit;

  const conds: SQL[] = [eq(lancamentosChapas.excluido, false), ...buildCargasConditions(params.filters)];

  if (params.nomeChapa && params.nomeChapa.trim()) {
    conds.push(ilike(lancamentosChapas.nomeChapa, `%${params.nomeChapa.trim()}%`));
  }
  if (params.dataInicio) {
    conds.push(sql`${lancamentosChapas.dataServico} >= ${params.dataInicio}`);
  }
  if (params.dataFim) {
    conds.push(sql`${lancamentosChapas.dataServico} <= ${params.dataFim}`);
  }

  const whereSql = and(...conds);

  const [countRes, rows, resumoRows] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(lancamentosChapas)
      .innerJoin(cargas, eq(lancamentosChapas.cargaId, cargas.id))
      .where(whereSql),
    db
      .select({
        id: lancamentosChapas.id,
        cargaId: lancamentosChapas.cargaId,
        chapaId: lancamentosChapas.chapaId,
        tipoChapa: lancamentosChapas.tipoChapa,
        nomeChapa: lancamentosChapas.nomeChapa,
        quantidade: lancamentosChapas.quantidade,
        valorIndividual: lancamentosChapas.valorIndividual,
        valorTotal: lancamentosChapas.valorTotal,
        dataServico: lancamentosChapas.dataServico,
        observacao: lancamentosChapas.observacao,
        responsavel: lancamentosChapas.responsavel,
        criadoEm: lancamentosChapas.criadoEm,
        atualizadoEm: lancamentosChapas.atualizadoEm,
        codigoCarga: cargas.codigoCarga,
        motorista: cargas.motorista,
        placa: cargas.placa,
        cidadePrincipal: cargas.cidadePrincipal,
        ufPrincipal: cargas.ufPrincipal,
        mes: cargas.mes,
        semana: cargas.semana,
        valorCarga: cargas.valorTotal,
      })
      .from(lancamentosChapas)
      .innerJoin(cargas, eq(lancamentosChapas.cargaId, cargas.id))
      .where(whereSql)
      .orderBy(desc(lancamentosChapas.dataServico), desc(lancamentosChapas.id))
      .limit(limit)
      .offset(offset),
    db
      .select({
        nomeChapa: lancamentosChapas.nomeChapa,
        qtdServicos: sql<number>`COUNT(*)::int`,
        totalChapas: sql<number>`COALESCE(SUM(${lancamentosChapas.quantidade}), 0)::int`,
        totalRecebido: sql<number>`COALESCE(SUM(${lancamentosChapas.valorTotal}), 0)::float8`,
        qtdCargas: sql<number>`COUNT(DISTINCT ${lancamentosChapas.cargaId})::int`,
      })
      .from(lancamentosChapas)
      .innerJoin(cargas, eq(lancamentosChapas.cargaId, cargas.id))
      .where(whereSql)
      .groupBy(lancamentosChapas.nomeChapa)
      .orderBy(sql`COALESCE(SUM(${lancamentosChapas.valorTotal}), 0) DESC`),
  ]);

  const total = countRes[0]?.total ?? 0;

  return {
    items: rows.map((r) => {
      const valorTotal = Number(r.valorTotal);
      const valorCarga = Number(r.valorCarga || 0);
      const percentualCarga =
        valorCarga > 0 ? Math.round((valorTotal / valorCarga) * 10000) / 100 : 0;
      return {
        ...r,
        valorIndividual: Number(r.valorIndividual),
        valorTotal,
        valorCarga,
        percentualCarga,
      };
    }),
    resumoPorChapa: resumoRows.map((rs) => ({
      ...rs,
      totalRecebido: Math.round(Number(rs.totalRecebido) * 100) / 100,
      mediaPorServico:
        rs.qtdServicos > 0
          ? Math.round((Number(rs.totalRecebido) / rs.qtdServicos) * 100) / 100
          : 0,
    })),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getRelatoriosGerenciais(filters: Partial<GlobalFilters>) {
  const conds = buildCargasConditions(filters);
  const whereSql = conds.length > 0 ? and(...conds) : undefined;

  const cargasComCustos = await db
    .select({
      id: cargas.id,
      codigoCarga: cargas.codigoCarga,
      ano: cargas.ano,
      mes: cargas.mes,
      semana: cargas.semana,
      motorista: cargas.motorista,
      placa: cargas.placa,
      cidadePrincipal: cargas.cidadePrincipal,
      ufPrincipal: cargas.ufPrincipal,
      qtdPedidos: cargas.qtdPedidos,
      totalVolumes: cargas.totalVolumes,
      valorTotal: cargas.valorTotal,
      qtdChapas: sql<number>`COALESCE(SUM(CASE WHEN ${lancamentosChapas.excluido} = false THEN ${lancamentosChapas.quantidade} ELSE 0 END), 0)::int`,
      valorChapas: sql<number>`COALESCE(SUM(CASE WHEN ${lancamentosChapas.excluido} = false THEN ${lancamentosChapas.valorTotal} ELSE 0 END), 0)::float8`,
    })
    .from(cargas)
    .leftJoin(lancamentosChapas, eq(cargas.id, lancamentosChapas.cargaId))
    .where(whereSql)
    .groupBy(cargas.id);

  type AggBucket = {
    chave: string;
    qtdCargas: number;
    cargasComChapa: number;
    qtdChapas: number;
    valorCargas: number;
    custoChapas: number;
  };

  const aggMap = (extractor: (r: (typeof cargasComCustos)[number]) => string) => {
    const map = new Map<string, AggBucket>();
    for (const r of cargasComCustos) {
      const chave = extractor(r) || 'NÃO INFORMADO';
      const cur = map.get(chave) ?? {
        chave,
        qtdCargas: 0,
        cargasComChapa: 0,
        qtdChapas: 0,
        valorCargas: 0,
        custoChapas: 0,
      };
      const vc = Number(r.valorTotal || 0);
      const vch = Number(r.valorChapas || 0);
      const qch = Number(r.qtdChapas || 0);
      cur.qtdCargas += 1;
      if (qch > 0) cur.cargasComChapa += 1;
      cur.qtdChapas += qch;
      cur.valorCargas += vc;
      cur.custoChapas += vch;
      map.set(chave, cur);
    }
    return Array.from(map.values()).map((b) => ({
      ...b,
      valorCargas: Math.round(b.valorCargas * 100) / 100,
      custoChapas: Math.round(b.custoChapas * 100) / 100,
      percentual: b.valorCargas > 0 ? Math.round((b.custoChapas / b.valorCargas) * 10000) / 100 : 0,
    }));
  };

  const porMes = aggMap((r) => r.mes || 'SEM MÊS');
  const porMotorista = aggMap((r) => r.motorista || 'SEM MOTORISTA').sort((a, b) => b.custoChapas - a.custoChapas);
  const porPlaca = aggMap((r) => r.placa || 'SEM PLACA').sort((a, b) => b.custoChapas - a.custoChapas);
  const porCidade = aggMap((r) =>
    r.cidadePrincipal ? `${r.cidadePrincipal}${r.ufPrincipal ? `/${r.ufPrincipal}` : ''}` : 'SEM CIDADE',
  ).sort((a, b) => b.custoChapas - a.custoChapas);

  const porCarga = cargasComCustos
    .map((r) => {
      const valorCargas = Number(r.valorTotal || 0);
      const custoChapas = Number(r.valorChapas || 0);
      return {
        id: r.id,
        codigoCarga: r.codigoCarga,
        ano: r.ano,
        mes: r.mes,
        semana: r.semana,
        motorista: r.motorista,
        placa: r.placa,
        cidade: r.cidadePrincipal,
        uf: r.ufPrincipal,
        qtdPedidos: r.qtdPedidos,
        qtdChapas: Number(r.qtdChapas || 0),
        valorCargas: Math.round(valorCargas * 100) / 100,
        custoChapas: Math.round(custoChapas * 100) / 100,
        percentual: valorCargas > 0 ? Math.round((custoChapas / valorCargas) * 10000) / 100 : 0,
        valorAposChapas: Math.round((valorCargas - custoChapas) * 100) / 100,
      };
    })
    .sort((a, b) => b.custoChapas - a.custoChapas);

  const cargasSemChapa = porCarga.filter((c) => c.qtdChapas === 0);
  const rankingMaiorPercentual = [...porCarga]
    .filter((c) => c.custoChapas > 0)
    .sort((a, b) => b.percentual - a.percentual)
    .slice(0, 50);
  const rankingMotoristas = [...porMotorista].filter((m) => m.custoChapas > 0).slice(0, 50);

  return {
    porMes,
    porMotorista,
    porPlaca,
    porCidade,
    porCarga: porCarga.slice(0, 500),
    cargasSemChapa: cargasSemChapa.slice(0, 500),
    rankingMaiorPercentual,
    rankingMotoristas,
  };
}

export async function exportarBackupCompleto() {
  const [cargasData, pedidosData, chapasData, lancamentosData, configData, importacoesData] =
    await Promise.all([
      db.select().from(cargas),
      db.select().from(pedidos),
      db.select().from(chapas),
      db.select().from(lancamentosChapas),
      db.select().from(configuracoes),
      db.select().from(importacoes),
    ]);

  return {
    versao: 1,
    geradoEm: new Date().toISOString(),
    tabelas: {
      cargas: cargasData,
      pedidos: pedidosData,
      chapas: chapasData,
      lancamentos_chapas: lancamentosData,
      configuracoes: configData,
      importacoes: importacoesData,
    },
  };
}

export async function getSystemMeta() {
  const [lastImp] = await db
    .select({ criadoEm: importacoes.criadoEm, nomeArquivo: importacoes.nomeArquivo })
    .from(importacoes)
    .orderBy(desc(importacoes.criadoEm))
    .limit(1);

  const [lastAlt] = await db
    .select({ criadoEm: historicoAlteracoes.criadoEm })
    .from(historicoAlteracoes)
    .orderBy(desc(historicoAlteracoes.criadoEm))
    .limit(1);

  const ultimaAtualizacao =
    lastAlt?.criadoEm && lastImp?.criadoEm
      ? new Date(Math.max(lastAlt.criadoEm.getTime(), lastImp.criadoEm.getTime()))
      : lastAlt?.criadoEm ?? lastImp?.criadoEm ?? null;

  return {
    ultimaAtualizacao: ultimaAtualizacao ? ultimaAtualizacao.toISOString() : null,
    ultimaPlanilha: lastImp?.nomeArquivo ?? null,
  };
}

export async function listarUsuarios() {
  return db.select().from(usuarios).orderBy(usuarios.id);
}
