export interface PedidoExcelRow {
  mes: string;
  semana: string;
  motorista: string;
  placa: string;
  sequencia: string;
  tipoOrdem: string;
  nroOrdem: string;
  cliente: string;
  razaoSocial: string;
  volumes: number;
  praca: string;
  total: number;
  rota: string;
  endereco: string;
  cidade: string;
  uf: string;
  tipo1: string;
  tipo2: string;
  entregas: number;
  roteiro: string;
  roteiro2: string;
  populacao: string;
  carga: string;
  cidadesUf: string;
  agendado: string;
  ano: number;
  peso: number;
  dados: string;
  entregue: string;
  data: string;
  hora: string;
  faturado: string;
  dataEm: string;
  horaEm: string;
  dig: string;
  ent: string;
}

export interface GlobalFilters {
  ano: string;
  mes: string;
  semana: string;
  motorista: string;
  placa: string;
  carga: string;
  cidade: string;
  uf: string;
}

export interface FilterOptions {
  anos: number[];
  meses: string[];
  semanas: string[];
  motoristas: string[];
  placas: string[];
  cargas: string[];
  cidades: string[];
  ufs: string[];
  chapasNomes: string[];
}

export interface AppUserDTO {
  id: number;
  uid: string;
  email: string;
  nome: string;
  permissao: string;
  ativo: boolean;
  ultimoAcesso?: string | null;
}

export interface CargaResumo {
  id: number;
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
  qtdPedidos: number;
  qtdClientes: number;
  totalVolumes: number;
  pesoTotal: number;
  valorTotal: number;
  qtdChapas: number;
  valorTotalChapas: number;
  percentualChapas: number;
  valorAposChapas: number;
  nomesChapas?: string;
  conferenciaPendente: boolean;
  ausenteUltimaImportacao: boolean;
  observacoes: string;
  status: 'SEM CHAPA' | 'COM CHAPA' | 'CONFERÊNCIA PENDENTE';
}

export interface LancamentoChapaDTO {
  id: number;
  cargaId: number;
  codigoCarga?: string;
  motorista?: string;
  placa?: string;
  cidadePrincipal?: string;
  ufPrincipal?: string;
  mes?: string;
  semana?: string;
  valorCarga?: number;
  percentualCarga?: number;
  chapaId: number | null;
  tipoChapa: 'CADASTRADO' | 'EVENTUAL';
  nomeChapa: string;
  quantidade: number;
  valorIndividual: number;
  valorTotal: number;
  dataServico: string;
  observacao: string;
  responsavel: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ChapaCadastroDTO {
  id: number;
  nome: string;
  apelido: string;
  telefone: string;
  documento: string;
  cidade: string;
  valorPadrao: number;
  observacao: string;
  ativo: boolean;
}

export interface ImportPreviewItem {
  linha: number;
  chaveUnica: string;
  chaveCarga: string;
  status: 'NOVO' | 'ATUALIZADO' | 'SEM_ALTERACAO' | 'DUPLICADO' | 'ERRO';
  motivo?: string;
  dados: PedidoExcelRow;
}

export interface ImportPreviewResponse {
  nomeArquivo: string;
  totalLinhas: number;
  inseridos: number;
  atualizados: number;
  semAlteracao: number;
  ausentesNaPlanilha: number;
  inconsistencias: number;
  cargasNovas: number;
  cargasExistentes: number;
  detalhesInconsistencias: Array<{ linha: number; motivo: string; chave?: string }>;
  amostra: ImportPreviewItem[];
  colunasReconhecidas: string[];
  colunasIgnoradas: string[];
}

export const EMPTY_FILTERS: GlobalFilters = {
  ano: '',
  mes: '',
  semana: '',
  motorista: '',
  placa: '',
  carga: '',
  cidade: '',
  uf: '',
};
