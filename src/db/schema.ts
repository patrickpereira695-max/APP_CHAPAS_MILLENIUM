import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type { PedidoExcelRow } from '../shared/types.ts';

export const usuarios = pgTable('usuarios', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  nome: text('nome').notNull().default(''),
  permissao: text('permissao').notNull().default('OPERADOR'), // 'ADMIN' | 'GESTOR' | 'OPERADOR' | 'VISUALIZADOR'
  ativo: boolean('ativo').notNull().default(true),
  ultimoAcesso: timestamp('ultimo_acesso').defaultNow(),
  criadoEm: timestamp('criado_em').defaultNow().notNull(),
});

export const cargas = pgTable(
  'cargas',
  {
    id: serial('id').primaryKey(),
    chaveCarga: text('chave_carga').notNull().unique(), // ANO::CARGA
    codigoCarga: text('codigo_carga').notNull(),
    ano: integer('ano').notNull().default(0),
    mes: text('mes').notNull().default(''),
    semana: text('semana').notNull().default(''),
    motorista: text('motorista').notNull().default(''),
    placa: text('placa').notNull().default(''),
    dataReferencia: text('data_referencia').notNull().default(''),
    cidadePrincipal: text('cidade_principal').notNull().default(''),
    ufPrincipal: text('uf_principal').notNull().default(''),
    qtdPedidos: integer('qtd_pedidos').notNull().default(0),
    qtdClientes: integer('qtd_clientes').notNull().default(0),
    totalVolumes: numeric('total_volumes', { precision: 14, scale: 2 }).notNull().default('0'),
    pesoTotal: numeric('peso_total', { precision: 14, scale: 3 }).notNull().default('0'),
    valorTotal: numeric('valor_total', { precision: 14, scale: 2 }).notNull().default('0'),
    conferenciaPendente: boolean('conferencia_pendente').notNull().default(false),
    ausenteUltimaImportacao: boolean('ausente_ultima_importacao').notNull().default(false),
    observacoes: text('observacoes').notNull().default(''),
    criadoEm: timestamp('criado_em').defaultNow().notNull(),
    atualizadoEm: timestamp('atualizado_em').defaultNow().notNull(),
  },
  (table) => [
    index('idx_cargas_codigo').on(table.codigoCarga),
    index('idx_cargas_ano_mes').on(table.ano, table.mes),
    index('idx_cargas_motorista').on(table.motorista),
    index('idx_cargas_placa').on(table.placa),
    index('idx_cargas_uf_cidade').on(table.ufPrincipal, table.cidadePrincipal),
  ],
);

export const importacoes = pgTable('importacoes', {
  id: serial('id').primaryKey(),
  nomeArquivo: text('nome_arquivo').notNull(),
  usuarioId: integer('usuario_id').references(() => usuarios.id),
  usuarioNome: text('usuario_nome').notNull(),
  usuarioEmail: text('usuario_email').notNull(),
  totalLinhas: integer('total_linhas').notNull().default(0),
  inseridos: integer('inseridos').notNull().default(0),
  atualizados: integer('atualizados').notNull().default(0),
  semAlteracao: integer('sem_alteracao').notNull().default(0),
  ausentesNaPlanilha: integer('ausentes_na_planilha').notNull().default(0),
  inconsistencias: integer('inconsistencias').notNull().default(0),
  detalhesInconsistencias: jsonb('detalhes_inconsistencias').$type<
    Array<{ linha: number; motivo: string; chave?: string }>
  >().default([]),
  cargasCriadas: integer('cargas_criadas').notNull().default(0),
  cargasAtualizadas: integer('cargas_atualizadas').notNull().default(0),
  status: text('status').notNull().default('CONCLUIDA'),
  criadoEm: timestamp('criado_em').defaultNow().notNull(),
});

export const importacoesLotes = pgTable(
  'importacoes_lotes',
  {
    id: serial('id').primaryKey(),
    importacaoId: integer('importacao_id')
      .references(() => importacoes.id, { onDelete: 'cascade' })
      .notNull(),
    loteIndex: integer('lote_index').notNull(),
    rows: jsonb('rows').$type<PedidoExcelRow[]>().notNull(),
    criadoEm: timestamp('criado_em').defaultNow().notNull(),
  },
  (table) => [index('idx_importacoes_lotes_imp').on(table.importacaoId)],
);

export const pedidos = pgTable(
  'pedidos',
  {
    id: serial('id').primaryKey(),
    chaveUnica: text('chave_unica').notNull().unique(), // ANO::NRO_ORDEM::CLIENTE::TIPO_ORDEM::SEQUENCIA
    cargaId: integer('carga_id')
      .references(() => cargas.id, { onDelete: 'restrict' })
      .notNull(),
    importacaoId: integer('importacao_id').references(() => importacoes.id),
    hashConteudo: text('hash_conteudo').notNull(),
    presenteUltimaImportacao: boolean('presente_ultima_importacao').notNull().default(true),
    // 36 exact columns from Excel specification
    mes: text('mes').notNull().default(''),
    semana: text('semana').notNull().default(''),
    motorista: text('motorista').notNull().default(''),
    placa: text('placa').notNull().default(''),
    sequencia: text('sequencia').notNull().default(''),
    tipoOrdem: text('tipo_ordem').notNull().default(''),
    nroOrdem: text('nro_ordem').notNull().default(''),
    cliente: text('cliente').notNull().default(''),
    razaoSocial: text('razao_social').notNull().default(''),
    volumes: numeric('volumes', { precision: 14, scale: 2 }).notNull().default('0'),
    praca: text('praca').notNull().default(''),
    total: numeric('total', { precision: 14, scale: 2 }).notNull().default('0'),
    rota: text('rota').notNull().default(''),
    endereco: text('endereco').notNull().default(''),
    cidade: text('cidade').notNull().default(''),
    uf: text('uf').notNull().default(''),
    tipo1: text('tipo_1').notNull().default(''),
    tipo2: text('tipo_2').notNull().default(''),
    entregas: numeric('entregas', { precision: 14, scale: 2 }).notNull().default('0'),
    roteiro: text('roteiro').notNull().default(''),
    roteiro2: text('roteiro_2').notNull().default(''),
    populacao: text('populacao').notNull().default(''),
    carga: text('carga').notNull().default(''),
    cidadesUf: text('cidades_uf').notNull().default(''),
    agendado: text('agendado').notNull().default(''),
    ano: integer('ano').notNull().default(0),
    peso: numeric('peso', { precision: 14, scale: 3 }).notNull().default('0'),
    dados: text('dados').notNull().default(''),
    entregue: text('entregue').notNull().default(''),
    data: text('data').notNull().default(''),
    hora: text('hora').notNull().default(''),
    faturado: text('faturado').notNull().default(''),
    dataEm: text('data_em').notNull().default(''),
    horaEm: text('hora_em').notNull().default(''),
    dig: text('dig').notNull().default(''),
    ent: text('ent').notNull().default(''),
    criadoEm: timestamp('criado_em').defaultNow().notNull(),
    atualizadoEm: timestamp('atualizado_em').defaultNow().notNull(),
  },
  (table) => [
    index('idx_pedidos_carga_id').on(table.cargaId),
    index('idx_pedidos_nro_ordem').on(table.nroOrdem),
    index('idx_pedidos_cliente').on(table.cliente),
    index('idx_pedidos_motorista').on(table.motorista),
    index('idx_pedidos_placa').on(table.placa),
    index('idx_pedidos_cidade_uf').on(table.cidade, table.uf),
    index('idx_pedidos_ano_mes_semana').on(table.ano, table.mes, table.semana),
  ],
);

export const chapas = pgTable(
  'chapas',
  {
    id: serial('id').primaryKey(),
    nome: text('nome').notNull(),
    apelido: text('apelido').notNull().default(''),
    telefone: text('telefone').notNull().default(''),
    documento: text('documento').notNull().default(''),
    cidade: text('cidade').notNull().default(''),
    valorPadrao: numeric('valor_padrao', { precision: 14, scale: 2 }).notNull().default('0'),
    observacao: text('observacao').notNull().default(''),
    ativo: boolean('ativo').notNull().default(true),
    criadoEm: timestamp('criado_em').defaultNow().notNull(),
    atualizadoEm: timestamp('atualizado_em').defaultNow().notNull(),
  },
  (table) => [index('idx_chapas_nome').on(table.nome)],
);

export const lancamentosChapas = pgTable(
  'lancamentos_chapas',
  {
    id: serial('id').primaryKey(),
    cargaId: integer('carga_id')
      .references(() => cargas.id, { onDelete: 'restrict' })
      .notNull(),
    chapaId: integer('chapa_id').references(() => chapas.id, { onDelete: 'set null' }),
    tipoChapa: text('tipo_chapa').notNull().default('CADASTRADO'), // 'CADASTRADO' | 'EVENTUAL'
    nomeChapa: text('nome_chapa').notNull(),
    quantidade: integer('quantidade').notNull().default(1),
    valorIndividual: numeric('valor_individual', { precision: 14, scale: 2 }).notNull(),
    valorTotal: numeric('valor_total', { precision: 14, scale: 2 }).notNull(),
    dataServico: text('data_servico').notNull(), // YYYY-MM-DD
    observacao: text('observacao').notNull().default(''),
    responsavel: text('responsavel').notNull(),
    usuarioId: integer('usuario_id').references(() => usuarios.id),
    excluido: boolean('excluido').notNull().default(false),
    criadoEm: timestamp('criado_em').defaultNow().notNull(),
    atualizadoEm: timestamp('atualizado_em').defaultNow().notNull(),
  },
  (table) => [
    index('idx_lancamentos_carga_id').on(table.cargaId),
    index('idx_lancamentos_chapa_id').on(table.chapaId),
    index('idx_lancamentos_data').on(table.dataServico),
    index('idx_lancamentos_excluido').on(table.excluido),
  ],
);

export const historicoAlteracoes = pgTable(
  'historico_alteracoes',
  {
    id: serial('id').primaryKey(),
    entidade: text('entidade').notNull(),
    entidadeId: integer('entidade_id'),
    acao: text('acao').notNull(),
    descricao: text('descricao').notNull(),
    dadosAnteriores: jsonb('dados_anteriores'),
    dadosNovos: jsonb('dados_novos'),
    usuarioId: integer('usuario_id').references(() => usuarios.id),
    usuarioEmail: text('usuario_email').notNull(),
    usuarioNome: text('usuario_nome').notNull(),
    criadoEm: timestamp('criado_em').defaultNow().notNull(),
  },
  (table) => [
    index('idx_historico_entidade').on(table.entidade, table.entidadeId),
    index('idx_historico_criado_em').on(table.criadoEm),
  ],
);

export const configuracoes = pgTable('configuracoes', {
  chave: text('chave').primaryKey(),
  valor: jsonb('valor').notNull(),
  atualizadoEm: timestamp('atualizado_em').defaultNow().notNull(),
});

// Relations
export const cargasRelations = relations(cargas, ({ many }) => ({
  pedidos: many(pedidos),
  lancamentos: many(lancamentosChapas),
}));

export const pedidosRelations = relations(pedidos, ({ one }) => ({
  cargaRef: one(cargas, {
    fields: [pedidos.cargaId],
    references: [cargas.id],
  }),
  importacao: one(importacoes, {
    fields: [pedidos.importacaoId],
    references: [importacoes.id],
  }),
}));

export const chapasRelations = relations(chapas, ({ many }) => ({
  lancamentos: many(lancamentosChapas),
}));

export const lancamentosChapasRelations = relations(lancamentosChapas, ({ one }) => ({
  carga: one(cargas, {
    fields: [lancamentosChapas.cargaId],
    references: [cargas.id],
  }),
  chapa: one(chapas, {
    fields: [lancamentosChapas.chapaId],
    references: [chapas.id],
  }),
  usuario: one(usuarios, {
    fields: [lancamentosChapas.usuarioId],
    references: [usuarios.id],
  }),
}));
