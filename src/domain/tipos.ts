export const ACOES = ['ver', 'lancar', 'aprovar', 'excluir'] as const
export type Acao = (typeof ACOES)[number]

export const MODULOS = [
  'usuarios',
  'obras',
  'unidades',
  'documentos_empresa',
  'documentos_obra',
  'tipos_documento',
  'equipes',
  'fornecedores',
  'dados_bancarios',
  'contratos',
  'etapas',
  'avanco',
  'diario',
  'orcamento',
  'cotacoes',
  'pedidos',
  'nf_compra',
  'recebimento',
  'estoque',
  'empreitadas',
  'pagamento_compra',
  'despesas',
  'indicadores_m2',
  'fechamento',
  'ranking',
  'vendas',
  'repasse',
  'comissao',
  'pagamento_avulso',
  'prestacao_terceiro',
  'publicidade',
  'itbi',
  'avisos',
  'configuracao_empresa',
  'contas_pagar',
  'contas_receber',
  'obra_concluida',
  'empreendimento_finalizado',
  'contas_empresa',
  'notas_pedidos',
] as const
export type Modulo = (typeof MODULOS)[number]

export type PermissaoModulo = Record<Acao, boolean>
export type Permissoes = Record<Modulo, PermissaoModulo>

export type CodigoPerfilSistema = 'admin' | 'financeiro' | 'engenheiro' | 'encarregado'

export type Perfil = {
  id: string
  nome: string
  codigo: CodigoPerfilSistema | null
  sistema: boolean
  acessoTotal: boolean
  permissoes: Permissoes
}

export type Usuario = {
  id: string
  nome: string
  email: string
  senhaHash: string
  perfilId: string
  ativo: boolean
  administradorGeral: boolean
  /** Só para o administrador geral: ele também vai à obra, e o diário dele conta como visita. */
  fazVisitas?: boolean
  obraIds: string[]
  fornecedorId: string | null
  foto: ImagemGuardada | null
  apagarFoto: boolean
  trocaSenhaObrigatoria: boolean
  bloqueado: boolean
  tentativasFalhas: number
  bloqueioAte: string | null
  sessaoVersao: number
}

export const STATUS_EMPREENDIMENTO = [
  'EM PLANEJAMENTO',
  'EM EXECUÇÃO',
  'PARALISADA',
  'OBRA CONCLUÍDA',
  'EMPREENDIMENTO FINALIZADO',
] as const
export type StatusEmpreendimento = (typeof STATUS_EMPREENDIMENTO)[number]

/** Status que a ficha da etapa 1 pode gravar. Os outros dois só pelos botões da etapa 6. */
export const STATUS_EDITAVEIS_ETAPA1 = ['EM PLANEJAMENTO', 'EM EXECUÇÃO', 'PARALISADA'] as const

export type Obra = {
  id: string
  nome: string
  /** Logradouro (rua, avenida). Número, quadra, lote, bairro e CEP vêm nos campos abaixo e entram no contrato. */
  endereco: string
  numero?: string
  quadra?: string
  lote?: string
  bairro?: string
  cep?: string
  /** Foro do contrato de venda. Vazio: vale a comarca padrão das configurações de vendas, ou a cidade da obra. */
  comarca?: string
  cidade: string
  uf: string
  status: StatusEmpreendimento
  inicio: string | null
  previsaoTermino: string | null
  dataRealTermino: string | null
  dataFinalizacaoEmpreendimento: string | null
  /** Data do habite-se (aaaa-mm-dd): dela contam os 5 anos de garantia. */
  habiteSeEm?: string | null
  /** Data da baixa da SPE (aaaa-mm-dd). Dali em diante o pós-obra é pago pela matriz. */
  speBaixadaEm?: string | null
  dataInicioVendas: string | null
  areaTotal: number | null
  capitalInvestido: number | null
  engenheiroId: string | null
  observacoes: string
  dataPesosDefinidos: string | null
  /** Dia esperado do avanço: 1 = segunda … 7 = domingo. Sem valor, sexta. */
  diaAvanco?: number
  /** Visitas do engenheiro esperadas por semana. Sem valor, duas. */
  metaVisitas?: number
  /** Quem pode ver as contas a pagar da obra além do administrador: o engenheiro vê todas ('todas', o padrão) ou só as que ele lançou ('lancadas'). */
  contasAPagarDoEngenheiro?: 'todas' | 'lancadas'
  /** Quanto cada engenheiro pode pagar por conta própria, por mês, nesta obra (despesa "paga pelo engenheiro"). Sem valor, zero: nada até o administrador liberar. */
  limiteMensalEngenheiro?: number
  campos: DefinicaoCampo[]
  estrutura: EstruturaObra
  /** Empresa que vende e recebe as vendas desta obra (a construtora ou a SPE). Vem como credor padrão do valor extra do cliente. Só o administrador define. */
  empresaDeVendasId?: string | null
  /** Só na filial do RET com mais de uma construtora cadastrada: qual é a matriz que compra e recebe. */
  matrizId?: string | null
}

/** Matrícula do imóvel no cartório (id = id da unidade). Só o administrador registra; vai para o contrato. */
export type MatriculaDaUnidade = {
  id: string
  obraId: string
  unidadeId: string
  numero: string
  cartorio: string
  anexos: AnexoRecebimento[]
  atualizadoEm: string
  atualizadoPorNome: string
}

/**
 * Vistoria e laudo da Caixa de uma unidade (id = id da unidade). Existe antes e fora da venda: sem laudo válido o apartamento não vai aos corretores.
 * As datas são aaaa-mm-dd.
 */
export type LaudoDaUnidade = {
  id: string
  obraId: string
  unidadeId: string
  vistoriaSolicitadaEm: string | null
  guiaPagaEm: string | null
  vistoriaEm: string | null
  /** Quem da empresa acompanhou a vistoria. */
  acompanhouNome: string
  laudoEm: string | null
  /** Último dia em que o laudo vale. */
  validadeAte: string | null
  /** Quanto a Caixa avaliou o apartamento. Só informação. */
  valor?: number | null
  observacao: string
  /** Guia de pagamento, laudo e o que mais for da vistoria. */
  anexos: AnexoRecebimento[]
  atualizadoEm: string
  atualizadoPorNome: string
}

/** Etapas da venda, na ordem do processo. A Caixa pode devolver o processo: isso é um registro à parte ('pendencia'), que se repete. */
export const ETAPAS_DA_VENDA = ['documentos', 'conformidade', 'conforme', 'minuta', 'itbi', 'cartorio', 'reenvio', 'conforme_final', 'ordem_pagamento', 'recebido'] as const
export type ChaveEtapaVenda = (typeof ETAPAS_DA_VENDA)[number]

export type EtapaDaVenda = {
  id: string
  chave: ChaveEtapaVenda | 'pendencia'
  /** aaaa-mm-dd */
  data: string
  porId: string
  porNome: string
  observacao: string
}

export const ESTADOS_CIVIS = ['solteiro(a)', 'casado(a)', 'união estável', 'divorciado(a)', 'viúvo(a)'] as const

/** Comprador da venda. Os dados de qualificação (nacionalidade em diante) entram no contrato e podem ser preenchidos depois. */
export type ClienteDaVenda = {
  nome: string
  cpf: string
  telefone: string
  email: string
  nacionalidade?: string
  estadoCivil?: string
  profissao?: string
  /** Número da identidade com o órgão emissor: "1.521.945 SSP/DF". */
  identidade?: string
  /** Endereço onde mora, completo. */
  endereco?: string
}

/** Empresas que vendem e recebem: a construtora, as SPEs e as filiais criadas para o RET. */
export const TIPOS_DE_EMPRESA = ['CONSTRUTORA', 'SPE', 'FILIAL_RET'] as const
export type TipoDeEmpresa = (typeof TIPOS_DE_EMPRESA)[number]
export const ROTULO_TIPO_DE_EMPRESA: Record<TipoDeEmpresa, string> = { CONSTRUTORA: 'Construtora', SPE: 'SPE', FILIAL_RET: 'Filial do RET' }

export const TIPOS_DE_CONTA_DA_EMPRESA = ['CORRENTE', 'POUPANCA', 'PAGAMENTO'] as const
export type TipoDeContaDaEmpresa = (typeof TIPOS_DE_CONTA_DA_EMPRESA)[number]
export const ROTULO_TIPO_DE_CONTA: Record<TipoDeContaDaEmpresa, string> = { CORRENTE: 'Conta corrente', POUPANCA: 'Poupança', PAGAMENTO: 'Conta de pagamento' }

/** Conta bancária de uma empresa, onde caem os recebimentos (por exemplo, as parcelas do cliente). */
export type ContaDaEmpresa = {
  id: string
  /** Nome para reconhecer a conta na escolha: "Conta SPE Tabata". */
  apelido: string
  /** Nome do banco: "Caixa Econômica Federal". Nas contas antigas pode ter só o número. */
  banco: string
  /** Código do banco, só números: 104, 001, 341. */
  codigoBanco?: string
  agencia: string
  conta: string
  tipoConta: TipoDeContaDaEmpresa
  pix: string
}

export type Empresa = {
  id: string
  tipo: TipoDeEmpresa
  razaoSocial: string
  /** Como a empresa aparece no botão da tela inicial. Até 16 caracteres. */
  nomeAbreviado?: string
  /** Só os 14 dígitos. */
  cnpj: string
  /** Endereço da sede, para os contratos. */
  logradouro?: string
  numero?: string
  bairro?: string
  cidade?: string
  uf?: string
  cep?: string
  contas: ContaDaEmpresa[]
  inativa?: boolean
}

/** Valores padrão das vendas, para não digitar a cada venda. Um registro só (id 'padrao'). */
export type ConfiguracaoDeVendas = {
  id: string
  jurosMensalPercentual: number | null
  multaPercentual: number | null
  /** Etapas do processo que a empresa não usa. Contrato assinado e Dinheiro recebido nunca saem. */
  etapasDesligadas?: ChaveEtapaVenda[]
  /** Honorários de advogado no contrato de confissão de dívida, em % do valor cobrado. Vazio: 20. */
  honorariosPercentual?: number | null
  /** Foro padrão dos contratos. Cada obra pode ter o seu. */
  comarcaPadrao?: string
  /** Texto do contrato de confissão de dívida, com marcadores {{ASSIM}}. Vazio: vale o modelo padrão do app. */
  modeloDoContrato?: string
  /** Texto da nota promissória, com marcadores {{ASSIM}}. Vazio: vale o modelo padrão do app. */
  modeloDaPromissoria?: string
}

export type ParcelaDoExtra = {
  id: string
  numero: number
  /** aaaa-mm-dd */
  vencimento: string
  valor: number
  /** aaaa-mm-dd. Preenchido quando a parcela foi recebida. */
  recebidaEm?: string
  /** Baixa sem pagamento: a parcela deixou de ser cobrada, com o motivo. */
  baixa?: { em: string; motivo: string; porNome: string }
}

export type AvalistaDoExtra = { nome: string; cpf: string; telefone: string; endereco: string }

/**
 * Valor combinado com o cliente além do que a Caixa paga, em parcelas. Dá origem ao contrato de confissão de dívida e às promissórias.
 * Não entra no cálculo do RET. Juros e multa por atraso, credor e avalista ainda dependem de definição do advogado ou do contador: ficam em aberto.
 */
export type ExtraDoCliente = {
  valor: number
  parcelas: ParcelaDoExtra[]
  /** Empresa que recebe (a construtora ou a SPE) e a conta dela onde as parcelas caem. */
  credorId?: string | null
  contaId?: string | null
  /** Texto guardado no dia: razão social e CNPJ do credor, e a conta. Fica fixo mesmo se o cadastro mudar depois. */
  credor: string
  contaDeDestino: string
  jurosMensalPercentual: number | null
  multaPercentual: number | null
  avalista: AvalistaDoExtra | null
  atualizadoEm: string
  atualizadoPorNome: string
}

/**
 * A venda de uma unidade (um apartamento, um comprador, um corretor). A situação (reservada, em andamento, concluída) sai das etapas.
 * Uma unidade tem no máximo uma venda ativa; a que o cliente desistiu fica no histórico, com a desistência preenchida.
 */
export type VendaUnidade = {
  id: string
  obraId: string
  unidadeId: string
  corretorId: string | null
  /** Quem reservou (pré-reserva) ou o comprador, antes de haver contrato e cadastro completo do cliente. Pode ficar em branco quando a venda começa sem reserva. */
  interessado: string
  /** Dia em que a unidade foi reservada ou a venda começou. */
  reservadaEm: string
  /** A reserva é só uma informação. Quando é feita, fica aqui; a venda pode começar sem ela. */
  reservada?: boolean
  /** Dia em que o fluxo da venda começou. Sem ele (e sem etapas), a unidade está só reservada. */
  iniciadaEm?: string
  observacao: string
  /** Só depois da minuta (contrato). É o comprador principal. */
  cliente: ClienteDaVenda | null
  /** Segundo comprador (cônjuge ou sócio), se houver. No máximo dois compradores por venda. */
  segundoComprador?: ClienteDaVenda | null
  etapas: EtapaDaVenda[]
  /** Valor extra do cliente, em parcelas, além do que a Caixa paga. */
  extraDoCliente?: ExtraDoCliente
  /** O que a Caixa vai pagar por esta unidade. */
  valorCaixa: number | null
  recebidoEm: string | null
  /** Dia em que o comprador recebeu as chaves (aaaa-mm-dd). */
  chavesEm?: string | null
  /** Conta da empresa onde o dinheiro da Caixa caiu, e o texto dela no dia (a conta pode mudar depois). */
  recebidoContaId?: string | null
  recebidoConta?: string
  /** Comissão: percentual (padrão do corretor, ajustável aqui) e o extra combinado, sempre um acréscimo. */
  comissaoPercentual: number | null
  comissaoExtra: number
  motivoDoExtra: string
  anexos: AnexoRecebimento[]
  /** Conta a pagar da comissão, quando gerada. A venda concluída libera; antes disso só o administrador, como adiantamento. */
  comissaoDespesaId?: string
  /** Alíquota do RET desta venda, 1% ou 4% conforme a renda do comprador. Sem valor, 1%. Só vale em obra RET. */
  aliquotaRet?: 1 | 4
  comissaoAdiantada?: boolean
  /** Etapas que o administrador desfez (hoje, o recebimento marcado por engano), com o motivo e o que foi feito com a comissão. */
  etapasDesfeitas?: { chave: string; em: string; porNome: string; motivo: string; comissao?: 'cancelada' | 'adiantamento' }[]
  desistiuEm?: string
  motivoDaDesistencia?: string
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
}

/** Dado fiscal da obra, numa tabela só do administrador (o engenheiro não lê). O id é o da obra. */
export type DadosFiscaisObra = {
  id: string
  obraId: string
  /** Como a obra é vendida e tributada. */
  regime: RegimeDaObra
  /** CNPJ próprio da obra (filial do RET ou SPE). Só existe nesses dois regimes. */
  cnpjDaObra?: CnpjDaObra
  /** Imposto sobre o valor da Caixa nas obras que não são RET (venda convencional e SPE), em %. Sem valor, vale o padrão de 6%. */
  impostoPercentual?: number
}

export type RegimeDaObra = 'convencional' | 'ret' | 'spe'
export type SituacaoCnpjDaObra = 'em_abertura' | 'ativo' | 'encerrado'
export type CnpjDaObra = {
  cnpj: string
  razaoSocial: string
  situacao: SituacaoCnpjDaObra
  /** aaaa-mm-dd */
  abertoEm: string | null
  /** aaaa-mm-dd: quando a filial foi encerrada ou a SPE, baixada. */
  encerradoEm: string | null
}

/** Blocos e andares da obra. Dela saem as listas de escolha do bloco e do andar nas unidades. */
export type EstruturaObra = {
  blocos: string[]
  subsolos: number
  andares: number
  cobertura: boolean
  andaresExtras: string[]
}

export type DefinicaoCampo = {
  id: string
  nome: string
}

export type ValorCampo = {
  campoId: string
  valor: string
}

export type Unidade = {
  id: string
  obraId: string
  bloco: string
  andar: string
  numero: string
  caracteristicas: string
  /** Espelho de bloco e andar, para leituras antigas. */
  andarOuBloco: string
  /** Espelho de características, para leituras antigas. */
  tipologia: string
  area: number | null
  valorPedido: number | null
  dataDisponibilidade: string | null
  valoresCampos: ValorCampo[]
}

export const PAPEIS_PESSOA = ['MATERIAL', 'EMPREITEIRO', 'PRESTADOR', 'ENGENHEIRO', 'ENCARREGADO', 'CORRETOR', 'CORRESPONDENTE'] as const
export type PapelPessoa = (typeof PAPEIS_PESSOA)[number]

export const TIPOS_PESSOA = ['PF', 'MEI', 'EMPRESA'] as const
export type TipoPessoa = (typeof TIPOS_PESSOA)[number]

export type Pessoa = {
  id: string
  papeis: PapelPessoa[]
  tipoPessoa: TipoPessoa
  nome: string
  cpf: string
  razaoSocial: string
  nomeFantasia: string
  cnpj: string
  inscricao: string
  contato: string
  pix: string
  banco: string
  agencia: string
  conta: string
  servicosOuMateriais: string
  /** Só empreiteiro e prestador: atividades do banco que executa. */
  atividadeIds?: string[]
  /** Última vez que o cadastro foi modificado depois de gravado, e por quem. */
  modificadoEm?: string
  modificadoPorNome?: string
  emiteNf: boolean
  usuarioId: string | null
  /** Corretor e correspondente da Caixa. */
  email?: string
  /** Só corretor: registro no CRECI, se tiver. */
  creci?: string
  /** Só corretor: percentual de comissão combinado (padrão dele; a venda pode ajustar). */
  comissaoPercentual?: number | null
}

export const AMBITOS_DOCUMENTO = ['EMPRESA', 'OBRA'] as const
export type AmbitoDocumento = (typeof AMBITOS_DOCUMENTO)[number]

export type TipoDocumento = {
  id: string
  ambito: AmbitoDocumento
  nome: string
  temValidade: boolean
  antecedenciaDias: number | null
  ativo: boolean
  /** Um documento por unidade (apartamento) da obra, como a vistoria da Caixa. Só vale para o âmbito Obra. */
  porUnidade: boolean
}

export type Documento = {
  id: string
  ambito: AmbitoDocumento
  obraId: string | null
  /** Só no documento da empresa: a construtora ou a SPE dona dele. Sem ele, é da construtora principal. */
  empresaId?: string
  /** Vazio nos documentos sem tipo: o nome já diz o que é. Só os antigos têm tipo. */
  tipoDocumentoId: string
  titulo: string
  validade: string | null
  /** Dias de aviso antes de vencer, informados no próprio documento. */
  antecedenciaDias?: number | null
  /** Preenchido só nos documentos de tipos por unidade. */
  unidadeId: string | null
}

export type RevisaoDocumento = {
  id: string
  documentoId: string
  numero: number
  nomeArquivo: string
  mime: string
  tamanho: number | null
  uri: string
  conteudoBase64: string | null
  /** Caminho do arquivo no Storage da nuvem, quando já foi enviado. */
  caminhoRemoto?: string | null
  criadaEm: string
  autorId: string
  autorNome: string
  vigente: boolean
  excluida: boolean
  excluidaEm: string | null
  excluidaPorId: string | null
  excluidaPorNome: string | null
  motivoExclusao: string | null
}

export type TipoEventoAcesso = 'login' | 'login_falho' | 'troca_senha' | 'redefinicao_senha' | 'bloqueio' | 'desbloqueio' | 'encerrar_sessoes'

export type EventoAcesso = {
  id: string
  usuarioId: string
  tipo: TipoEventoAcesso
  quando: string
  autorId: string | null
}

export type RecuperacaoEmail = {
  id: string
  usuarioId: string
  expiraEm: string
  usadoEm: string | null
}

export type ConfiguracaoApp = {
  recuperacaoEmailLigada: boolean
  doisFatoresMasterAtivo: boolean
}

export const ESCOPOS_REVOGACAO = ['geral', 'obra', 'tipo'] as const
export type EscopoRevogacao = (typeof ESCOPOS_REVOGACAO)[number]

export type RevogacaoDocumento = {
  id: string
  alvoTipo: 'perfil' | 'usuario'
  alvoId: string
  escopo: EscopoRevogacao
  obraId: string | null
  tipoDocumentoId: string | null
  podeVer: boolean
  podeIncluir: boolean
}

export type EfeitoOverride = 'conceder' | 'revogar'

export type OverridePermissao = {
  id: string
  usuarioId: string
  modulo: Modulo
  acao: Acao
  efeito: EfeitoOverride
}

export type MimeLogo = 'image/png' | 'image/svg+xml'
export type MimeFoto = 'image/png' | 'image/jpeg'
export type MimeImagem = MimeLogo | MimeFoto

export type ImagemGuardada = {
  nomeArquivo: string
  mime: MimeImagem
  base64: string
  largura: number | null
  altura: number | null
  atualizadaEm: string
  sincronizadaEm: string | null
}

export type ImagemPronta = {
  nomeArquivo: string
  mime: MimeImagem
  base64: string
  largura: number | null
  altura: number | null
}

/** Horizontal no cabeçalho; quadrada no login. As versões escuras são opcionais: sem elas, vale a clara. */
export type LogoEmpresa = {
  horizontal: ImagemGuardada | null
  quadrada: ImagemGuardada | null
  horizontalEscura: ImagemGuardada | null
  quadradaEscura: ImagemGuardada | null
  apagarHorizontal: boolean
  apagarQuadrada: boolean
  apagarHorizontalEscura: boolean
  apagarQuadradaEscura: boolean
}

export type LogoVersoes = Partial<Record<'horizontal' | 'quadrada' | 'horizontalEscura' | 'quadradaEscura', string>>

export function logoVazia(): LogoEmpresa {
  return {
    horizontal: null,
    quadrada: null,
    horizontalEscura: null,
    quadradaEscura: null,
    apagarHorizontal: false,
    apagarQuadrada: false,
    apagarHorizontalEscura: false,
    apagarQuadradaEscura: false,
  }
}

/** Parte de uma etapa (furar o tubulão, armação, concretagem…). Todas pesam igual dentro da etapa. */
export type SubEtapa = {
  id: string
  nome: string
}

export type Etapa = {
  id: string
  obraId: string
  nome: string
  /** Bloco da etapa. Vazio vale para a obra inteira. */
  bloco: string
  ordem: number
  /** Percentual da obra, de 0 a 100. Nulo enquanto não definido. */
  peso: number | null
  inicio: string | null
  previsaoTermino: string | null
  dataConclusao: string | null
  responsavelId: string | null
  /** Sub-etapas, em ordem. Com elas, o percentual da etapa é a média das sub-etapas. */
  subetapas?: SubEtapa[]
}

/** Etapa do modelo da empresa. Obra nova puxa estas etapas, com as sub-etapas e o peso sugerido. */
export type ModeloEtapa = {
  id: string
  nome: string
  ordem: number
  peso: number | null
  subetapas: string[]
}

export type LancamentoAvanco = {
  id: string
  obraId: string
  /** Segunda-feira da semana, em aaaa-mm-dd. Há um lançamento por semana. */
  semana: string
  /** Percentual executado acumulado de cada etapa, de 0 a 100. */
  percentuais: Record<string, number>
  total: number
  previsto: number | null
  observacao: string
  justificativa: string
  /** Anotação por etapa nesta semana (o que aconteceu, o motivo de um atraso…), pelo id da etapa. */
  anotacoes?: Record<string, string>
  autorId: string
  autorNome: string
  criadoEm: string
  atualizadoEm: string
  comAtraso: boolean
}

export const CLIMAS = ['SOL', 'NUBLADO', 'CHUVA'] as const
export type Clima = (typeof CLIMAS)[number]

export type FuncaoEquipe = { id: string; nome: string; ativa: boolean }

export type ItemEquipe = { funcao: string; quantidade: number }

export type FotoDiario = ArquivoRevisao & { id: string; legenda: string }

export type SituacaoDoAtendimento = 'aberto' | 'em_andamento' | 'resolvido'

/** Um atendimento depois da obra concluída: reparo, retrabalho ou visita. Como o diário de obra, com fotos e data. */
export type AtendimentoPosObra = {
  id: string
  obraId: string
  /** aaaa-mm-dd. */
  data: string
  /** Texto livre: "Apto 101", "Área comum · portaria". */
  local: string
  /** O que foi pedido: a reclamação ou o motivo da visita. */
  pedido: string
  /** O que foi feito. */
  feito: string
  quemFez: string
  situacao: SituacaoDoAtendimento
  fotos: FotoDiario[]
  autorId: string
  autorNome: string
  criadoEm: string
  corrigidoEm?: string
}

export type DiarioDeObra = {
  id: string
  obraId: string
  /** Dia a que o diário se refere, em aaaa-mm-dd. Há um por obra por dia. */
  data: string
  climaManha: Clima
  climaTarde: Clima
  equipe: ItemEquipe[]
  etapaIds: string[]
  atividades: string
  ocorrencias: string
  fotos: FotoDiario[]
  autorId: string
  autorNome: string
  /** Verdadeiro quando conta como visita do engenheiro. */
  visita: boolean
  comAtraso: boolean
  /** Dia, no aparelho, em que foi lançado. Só nele o diário aceita correção. */
  lancadoNoDia: string
  criadoEm: string
  atualizadoEm: string
}

export const CHAVES_AVISO = ['nenhumaVisita', 'faltamVisitas', 'abaixoDaMeta', 'avanco', 'etapaPrazo', 'etapaAtrasada', 'posObra'] as const
export type ChaveAviso = (typeof CHAVES_AVISO)[number]

/** Dia: 1 = segunda … 7 = domingo. Hora em hh:mm. */
export type RegraAviso = { ligado: boolean; dia: number; hora: string }

export type ConfiguracaoAvisos = {
  regras: Record<ChaveAviso, RegraAviso>
  horasPorUsuario: Record<string, Partial<Record<ChaveAviso, string>>>
}

/** Situação de uma revisão do orçamento de uma etapa. Etapa sem nenhuma revisão está "sem orçamento". */
export type SituacaoOrcamento = 'em_elaboracao' | 'aguardando' | 'aprovado' | 'devolvido' | 'substituido'
export type OrigemItemOrcamento = 'insumo' | 'composicao' | 'proprio'
/** Como a composição da SINAPI entra: só a parte de material (padrão) ou a composição inteira, com a mão de obra. */
export type ModoComposicao = 'sem_mao_de_obra' | 'com_mao_de_obra'
export type TipoCustoProprio = 'material' | 'mao_de_obra' | 'equipamento' | 'outros'

/** Como o preço de um item da SINAPI se divide. Fica guardado para trocar o modo sem consultar a tabela de novo. */
export type PartesDoPreco = { material: number; maoDeObra: number; equipamento: number; outros: number }

export type ItemOrcamento = {
  id: string
  origem: OrigemItemOrcamento
  /** Código na SINAPI. Nulo no item próprio. */
  codigo: string | null
  descricao: string
  unidade: string
  quantidade: number
  /** Mês da tabela SINAPI de onde veio o preço (aaaa-mm). O preço fica congelado nele. */
  mes: string | null
  modo: ModoComposicao | null
  /** Preço oficial da SINAPI (composição inteira ou insumo). Nulo no item próprio. */
  precoSinapi: number | null
  partes: PartesDoPreco | null
  /** Preço digitado do item próprio. */
  precoProprio: number | null
  /** Só no item próprio: que tipo de custo ele é. */
  tipoCusto: TipoCustoProprio | null
}

/** Empreitada de mão de obra dentro de um orçamento: uma atividade combinada com um empreiteiro. */
export type EmpreitadaOrcamento = {
  id: string
  /** Nome da atividade no cadastro de atividades. Orçamentos antigos podem ter um texto livre. */
  atividade: string
  /** Complemento opcional, como "bloco B". */
  detalhe?: string
  valor: number
  /** Empreiteiro do Cadastro de parceiros. Opcional. */
  empreiteiroId: string | null
}

/** Registro de uma edição feita por engenheiro em um parceiro: vira alerta para o administrador até ser marcado como visto. */
export type AlteracaoParceiro = {
  id: string
  pessoaId: string
  pessoaNome: string
  porId: string
  porNome: string
  em: string
  /** O que mudou, em frases curtas. Dados de pagamento aparecem só como "dados de pagamento alterados". */
  mudancas: string[]
  vistoEm: string | null
  vistoPorNome: string | null
}

/** Onde um grupo de despesa vale: nas obras, na empresa ou nos dois. */
export type UsoGrupoDespesa = 'obra' | 'empresa' | 'ambos'

/** Grupo de despesa (Terreno, Concessionárias…). Cadastro do aplicativo, igual para todas as obras. Só o administrador mexe. */
export type GrupoDespesa = { id: string; nome: string; uso: UsoGrupoDespesa; inativo?: boolean }

/** Categoria de despesa, dentro de um grupo. As automáticas (pedidos de compra, empreitadas…) vêm dos módulos e não se editam. */
export type CategoriaDespesa = { id: string; grupoId: string; nome: string; inativo?: boolean; automatica?: boolean }

/**
 * Despesa lançada à mão (terreno, cartório, projetos, concessionárias, taxas, vendas, diaristas…). Toda despesa tem categoria.
 * `obraId` nulo é despesa da empresa. Mão de obra por contrato e material por pedido não passam por aqui: entram sozinhos no resumo.
 */
/** A conta bancária que pagou, com o nome guardado como era no dia. */
export type ContaPagadora = { contaPagaId?: string; contaPaga?: string }

export type Despesa = ContaPagadora & {
  /** Só na despesa administrativa (sem obra): a construtora ou a SPE dona dela. Sem ele, é da construtora principal. */
  empresaId?: string
  /** Só na categoria Material avulso: o que foi comprado. O valor da despesa é a soma. */
  materiais?: MaterialAvulso[]
  id: string
  obraId: string | null
  /** Custo de venda de um apartamento: a conta fica ligada à unidade. */
  unidadeId?: string
  /** Lançada depois que a obra foi concluída (retrabalho, garantia): marcada sozinha ao lançar. */
  posObra?: boolean
  /** Lançada depois da baixa da SPE da obra: quem paga é a construtora (matriz). */
  daMatriz?: boolean
  /** Atendimento de pós-obra a que o gasto pertence (para saber o custo de cada reparo). */
  atendimentoId?: string
  categoriaId: string
  /** Texto final: "Categoria · mês de ano" mais o detalhe, se houver. Montado ao salvar, para sair sempre igual. */
  descricao: string
  /** O que a pessoa escreveu a mais (opcional). Despesas antigas não têm. */
  detalhe?: string
  valor: number
  /** aaaa-mm-dd. Data do pagamento. Pode ser anterior ao início da obra. */
  data: string
  /** aaaa-mm: o mês a que a despesa se refere (o aluguel de novembro pago em dezembro). Despesas antigas usam o mês da data. */
  mesReferencia?: string
  /** Conta a pagar: ainda não foi paga. Sem este campo (ou `paga`), a despesa já foi paga. Só o administrador lança e vê contas a pagar. */
  situacao?: 'a_pagar' | 'paga'
  /** aaaa-mm-dd. Vencimento da conta. Enquanto a conta está a pagar, `data` repete o vencimento; na baixa, `data` vira a data do pagamento. */
  vencimento?: string
  /** Valor combinado, guardado quando o valor pago na baixa foi outro (juros, multa, desconto). */
  valorOriginal?: number
  /** Criada sozinha por uma conta recorrente. */
  recorrenciaId?: string
  /** Boleto parcelado: "2 de 3". */
  parcelaNumero?: number
  parcelaTotal?: number
  baixaEm?: string
  baixaPorNome?: string
  /** Quem recebeu, em texto livre. Na diária é obrigatório. */
  recebedor: string
  /** Pagamento de diária: sempre com etapa, para comparar com as diárias previstas no orçamento. Não exige cadastro de quem recebeu. */
  diaria?: true
  etapaId: string | null
  observacao: string
  /** Notas, boletos, recibos e comprovantes (foto ou PDF). Sem nenhum, o administrador é avisado, a menos que dispense. */
  anexos: AnexoRecebimento[]
  /** O administrador marcou que esta despesa não tem comprovante e está tudo certo. */
  dispensaComprovanteEm?: string
  dispensaComprovantePorNome?: string
  /** O engenheiro pagou do bolso (conta pequena da obra). A empresa lhe deve o valor até o administrador dar a baixa do reembolso. */
  pagoPorEngenheiro?: { id: string; nome: string }
  reembolso?: ContaPagadora & { situacao: 'a_reembolsar' | 'reembolsada'; data?: string; porNome?: string; anexos?: AnexoRecebimento[] }
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
  corrigidoEm?: string
  corrigidoPorNome?: string
}

/** Pagamento de um contrato de equipe técnica (engenheiro ou encarregado). Só o administrador lança, vê e exclui. */
export type PagamentoServico = ContaPagadora & {
  id: string
  data: string
  valor: number
  /** Parcela do contrato que este pagamento quita. Nulo: pagamento avulso. */
  parcelaId: string | null
  observacao: string
  anexos: AnexoRecebimento[]
  criadoEm: string
  criadoPorNome: string
}

/** Bônus dado no fim da obra (ou quando o administrador quiser). Fica fora do valor contratado. */
export type GratificacaoServico = ContaPagadora & {
  id: string
  data: string
  valor: number
  motivo: string
  anexos: AnexoRecebimento[]
  criadoEm: string
  criadoPorNome: string
}

export type FuncaoServico = 'engenheiro' | 'encarregado'

/**
 * Contrato de prestação de serviço da equipe técnica (engenheiro e encarregado), por obra. Só o administrador vê: o engenheiro nem recebe
 * estes dados do banco. Os pagamentos e as gratificações ficam dentro do contrato de quem os recebeu.
 */
export type ContratoServico = {
  id: string
  obraId: string
  /** Número dentro da obra. */
  numero: number
  pessoaId: string
  funcao: FuncaoServico
  valorMensal: number
  /** Valor combinado: a soma das parcelas. */
  valor: number
  inicio: string
  fim: string
  observacao: string
  /** O contrato assinado (foto ou PDF). Sem ele, o administrador recebe um alerta. */
  anexos: AnexoRecebimento[]
  parcelas: ParcelaContrato[]
  pagamentos: PagamentoServico[]
  gratificacoes: GratificacaoServico[]
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
}

/** Atividade de empreitada do banco geral da empresa (alvenaria, reboco, pintura…). Usada nos contratos e no cadastro dos empreiteiros. */
export type AtividadeEmpreitada = {
  id: string
  nome: string
  /** Saiu de uso (ou foi cadastrada por erro): não entra em contrato novo. */
  inativo?: boolean
}

export type SituacaoContrato = 'aguardando' | 'aprovado' | 'devolvido'

/**
 * Contrato de empreitada de mão de obra: o que foi combinado com o empreiteiro. É o compromisso, como o pedido de compra é para o material:
 * o orçamento só prevê. O engenheiro propõe, o administrador aprova (ou devolve). O contrato assinado vai em anexo.
 */
export type ContratoEmpreitada = {
  id: string
  obraId: string
  etapaId: string
  /** Número do contrato dentro da obra. */
  numero: number
  /** Nome da atividade no banco, guardado no contrato. */
  atividade: string
  /** Atividade do banco. Nulo nos contratos feitos antes do banco de atividades. */
  atividadeId: string | null
  /** Detalhe livre do que foi contratado ("alvenaria do bloco B"). */
  detalhe: string
  empreiteiroId: string
  /** Valor combinado. */
  valor: number
  /** Data do contrato, aaaa-mm-dd. */
  data: string
  observacao: string
  /** Empreitada do orçamento usada só como referência do orçado. */
  orcamentoEmpreitadaId: string | null
  anexos: AnexoRecebimento[]
  situacao: SituacaoContrato
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
  atualizadoEm: string
  decididoEm: string | null
  decididoPorId: string | null
  decididoPorNome: string | null
  motivoDevolucao: string | null
  /** Previsão de término, aaaa-mm-dd. Nulo nos contratos feitos antes desta data existir. */
  dataFim: string | null
  /** Quando a empreitada foi concluída (aaaa-mm-dd), e por quem. Concluída não quer dizer paga. */
  concluidaEm: string | null
  concluidaPorNome: string | null
  /** Mudanças de prazo, conclusões e reaberturas. As feitas pelo engenheiro avisam o administrador até ele marcar como visto. */
  avisos: AvisoContrato[]
  /** Combinado de pagamento: sinal e parcelas. Vazio quando não há combinado. A soma é sempre o valor do contrato. */
  parcelas: ParcelaContrato[]
}

/** Uma parcela do combinado (o sinal é a primeira, quando existe). Quanto foi pago vem dos pagamentos ligados a ela. */
export type ParcelaContrato = { id: string; rotulo: string; valor: number; /** Data prevista, aaaa-mm-dd. */ data: string }

export type AvisoContrato = {
  id: string
  tipo: 'prazo' | 'cronograma' | 'conclusao' | 'reabertura'
  texto: string
  porId: string
  porNome: string
  em: string
  vistoEm: string | null
  vistoPorNome: string | null
}

/** Pagamento feito a um contrato de empreitada: registro do que foi pago fora do app. Só o administrador lança e exclui. */
export type PagamentoEmpreitada = ContaPagadora & {
  id: string
  obraId: string
  etapaId: string
  contratoId: string
  /** aaaa-mm-dd */
  data: string
  valor: number
  observacao: string
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
  /** Parcela do combinado que este pagamento quita. Nulo: pagamento avulso. */
  parcelaId?: string | null
  /** Comprovante do pagamento (foto ou PDF). Sem comprovante, o administrador é avisado até anexar. */
  anexos: AnexoRecebimento[]
}

/**
 * Uma revisão de um orçamento de uma etapa. A etapa pode ter vários orçamentos: o 1 é o original e os seguintes são
 * complementos, que só acrescentam. Cada orçamento tem revisões: mudar um aprovado abre a revisão seguinte.
 */
export type OrcamentoEtapa = {
  id: string
  obraId: string
  etapaId: string
  /** Número do orçamento dentro da etapa: 1 é o original, 2 em diante são complementos. */
  numero: number
  revisao: number
  situacao: SituacaoOrcamento
  itens: ItemOrcamento[]
  /** Empreitadas de mão de obra, digitadas pelo engenheiro. Uma etapa pode ter várias, com empreiteiros diferentes. */
  empreitadas: EmpreitadaOrcamento[]
  criadoEm: string
  criadoPorId: string
  atualizadoEm: string
  atualizadoPorId: string
  enviadoEm: string | null
  enviadoPorId: string | null
  enviadoPorNome: string | null
  decididoEm: string | null
  decididoPorId: string | null
  decididoPorNome: string | null
  motivoDevolucao: string | null
  /** Revisão de que esta partiu, quando é uma revisão de orçamento já aprovado. */
  baseadoNaRevisao: number | null
}

/** Material da lista de compras da empresa. O engenheiro cadastra no uso; o código SINAPI é opcional. */
export type TipoMaterial = { id: string; nome: string }

export type Material = {
  id: string
  nome: string
  /** Código da unidade (SC, KG, M3…), o mesmo do item próprio do orçamento. */
  unidade: string
  codigoSinapi: string | null
  /** Tipo do material (cimento, areia…), do cadastro de tipos. */
  tipoId?: string | null
  /** Material que saiu de linha (ou foi cadastrado por erro): não entra em pedido que ainda vai seguir. */
  inativo?: boolean
}

export type ItemPedido = {
  id: string
  materialId: string
  /** Nome e unidade do material no momento do pedido. */
  nome: string
  unidade: string
  quantidade: number
  precoUnitario: number
  /** Para onde vai este item. Cada item do mesmo pedido pode ir para um lugar diferente. */
  destino: DestinoPedido | null
}

/** Para onde vai o material: gasto direto de uma etapa, o estoque da obra ou, em obra concluída, o pós-obra (sem etapa e sem estoque). */
/** Um material da despesa de material avulso: entra no estoque ou numa etapa, como o da compra. */
export type MaterialAvulso = { id: string; materialId: string; nome: string; unidade: string; quantidade: number; valor: number; destino: DestinoPedido }

export type DestinoPedido = { tipo: 'etapa'; etapaId: string } | { tipo: 'estoque' } | { tipo: 'pos_obra' }

/**
 * Pedido de compra de uma obra: uma linha por revisão, como o orçamento. O engenheiro monta e envia, o administrador aprova
 * ou devolve, e o aprovado trava; mudar abre a revisão seguinte. O desconto é em reais e é rateado entre os itens.
 */
export type PedidoCompra = {
  /** Pedido feito depois da baixa da SPE da obra: compra e paga a construtora (matriz). */
  daMatriz?: boolean
  id: string
  obraId: string
  /** Atendimento de pós-obra a que o material pertence. */
  atendimentoId?: string
  /** Condição e parcelas de pagamento previstas. Pedidos antigos não têm. */
  pagamento?: PagamentoPrevisto
  /** Número do pedido dentro da obra. */
  numero: number
  revisao: number
  situacao: SituacaoOrcamento
  fornecedorId: string | null
  itens: ItemPedido[]
  desconto: number
  observacao: string
  criadoEm: string
  criadoPorId: string
  atualizadoEm: string
  atualizadoPorId: string
  enviadoEm: string | null
  enviadoPorId: string | null
  enviadoPorNome: string | null
  decididoEm: string | null
  decididoPorId: string | null
  decididoPorNome: string | null
  motivoDevolucao: string | null
  baseadoNaRevisao: number | null
}

export type TipoPagamentoCompra = 'sinal' | 'contra_entrega' | 'a_vista' | 'parcela'

/** Quando vence uma parcela da condição de pagamento: na aprovação do pedido (sinal ou à vista), na entrega, ou X dias depois da aprovação. */
export type VencimentoDaParcelaCompra = { tipo: 'aprovacao' | 'entrega' | 'dias'; dias: number }

/** Mensagem de uma conversa da obra: no grupo da obra ou direta entre duas pessoas. Apagada, perde o texto e os anexos; o original fica em `MensagemApagada`, que só o administrador lê. */
export type MensagemConversa = {
  id: string
  obraId: string
  /** `obraId:grupo` ou `obraId:dm:idMenor:idMaior`. */
  conversaId: string
  tipo: 'grupo' | 'direta'
  /** Só na conversa direta: os dois usuários. */
  participantes: string[]
  remetenteId: string
  remetenteNome: string
  texto: string
  anexos: AnexoRecebimento[]
  criadaEm: string
  apagada?: { em: string; porId: string; porNome: string }
}

/** O conteúdo original de uma mensagem apagada. Só o administrador (e quem a escreveu) lê. */
export type MensagemApagada = { id: string; obraId: string; remetenteId: string; texto: string; anexos: AnexoRecebimento[] }

/** Até quando uma pessoa já leu uma conversa. */
export type LeituraConversa = { id: string; conversaId: string; obraId: string; usuarioId: string; ate: string }

/** Conta que se repete todo mês (contabilidade, aluguel): o app cria a conta a pagar de cada mês. `obraId` nulo é despesa da empresa. */
export type ContaRecorrente = {
  id: string
  obraId: string | null
  /** Só sem obra: a empresa dona da conta. */
  empresaId?: string
  categoriaId: string
  detalhe: string
  valor: number
  /** Dia do vencimento (1 a 31); em mês mais curto vale o último dia. */
  dia: number
  /** aaaa-mm do primeiro vencimento. */
  inicio: string
  ativa: boolean
  /** aaaa-mm do último mês cuja conta já foi criada. */
  geradaAte?: string
  criadaEm: string
  criadaPorId: string
  criadaPorNome: string
}

/** Modelo de condição de pagamento ao fornecedor (cadastro da empresa, só o administrador cria). */
export type CondicaoPagamento = { id: string; nome: string; parcelas: VencimentoDaParcelaCompra[] }

/** Parcela do combinado de um pedido. Sem data = na entrega (vence quando o material chega). */
export type ParcelaDeCompra = { id: string; rotulo: string; valor: number; data: string; naEntrega: boolean }

/** O pagamento combinado no pedido, informado por quem o monta (já negociado com o fornecedor). Ao aprovar, vira o combinado do pedido. */
export type PagamentoPrevisto = { condicaoNome: string; parcelas: ParcelaDeCompra[] }

/** Combinado de pagamento de um pedido de compra: a condição escolhida já dividida em parcelas, que o administrador ajusta. */
export type PlanoPagamentoCompra = { id: string; obraId: string; numeroPedido: number; condicaoNome: string; parcelas: ParcelaDeCompra[] }

/** Pagamento feito ao fornecedor de um pedido de compra, registrado pelo administrador (o pagamento acontece fora do app). */
export type PagamentoCompra = ContaPagadora & {
  id: string
  obraId: string
  /** Pedido da obra a que o pagamento pertence. */
  numeroPedido: number
  tipo: TipoPagamentoCompra
  /** Parcela do combinado do pedido que este pagamento quita. Sem ela, é pagamento avulso. */
  parcelaId?: string
  /** aaaa-mm-dd */
  data: string
  valor: number
  observacao: string
  anexos: AnexoRecebimento[]
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
}

export type DocumentoDoRecebimento = 'nota_fiscal' | 'pedido_venda'

/**
 * O que chegou de um pedido aprovado. O pedido nunca é alterado: cada entrega é um registro com o documento do fornecedor
 * (nota fiscal ou pedido de venda), e o encerramento é um registro que fecha o pedido com o que chegou.
 * Liga-se ao pedido pelo número dentro da obra e ao item pelo id do item (que se mantém nas revisões).
 */
export type RecebimentoCompra = {
  id: string
  obraId: string
  numeroPedido: number
  tipo: 'entrega' | 'encerramento'
  documento: DocumentoDoRecebimento | null
  numeroDocumento: string
  /** Valor impresso na nota ou no pedido de venda (opcional), para conferir com o que o pedido manda cobrar pelo que chegou. */
  valorDocumento?: number
  /** O administrador viu a diferença entre o valor da nota e o do pedido e aceitou. Sai quando a entrega é corrigida. */
  diferencaConferida?: { em: string; porNome: string }
  /** O administrador pediu ao engenheiro da obra que corrija a entrega. Some quando a entrega é corrigida ou o pedido é cancelado. */
  correcaoPedida?: { em: string; porNome: string; recado: string; /** O engenheiro respondeu que não há erro. */ semErro?: { em: string; porNome: string; texto: string } }
  /** Data do documento, aaaa-mm-dd. */
  data: string
  itens: LinhaRecebida[]
  observacao: string
  /** Foto ou PDF da nota fiscal ou do pedido de venda. Sem anexo, o app avisa até alguém anexar. */
  anexos: AnexoRecebimento[]
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
  /** Quando a entrega foi corrigida depois de registrada, e por quem. */
  corrigidoEm?: string
  corrigidoPorNome?: string
  /** Cada correção guarda o que a entrega era antes. O administrador confere as feitas por outras pessoas. */
  correcoes?: CorrecaoDeEntrega[]
}

export type CorrecaoDeEntrega = {
  em: string
  porId: string
  porNome: string
  antes: { documento: DocumentoDoRecebimento | null; numeroDocumento: string; valorDocumento?: number; data: string; itens: LinhaRecebida[]; observacao: string }
  /** Quando o administrador conferiu. Já nasce conferida se foi ele quem corrigiu. */
  conferidaEm?: string
}

export type AnexoRecebimento = ArquivoRevisao & { id: string; criadoEm: string; criadoPorId: string; criadoPorNome: string }

/**
 * Uma linha de entrega. O que o item era no momento do recebimento (material, destino e preço já com o desconto do pedido) fica
 * guardado aqui, para uma revisão posterior do pedido não mudar o estoque. Registros antigos podem não ter esses campos.
 */
export type LinhaRecebida = {
  itemId: string
  quantidade: number
  materialId?: string
  nome?: string
  unidade?: string
  destino?: DestinoPedido | null
  precoLiquido?: number
}

/** O engenheiro usou material do estoque da obra numa etapa. Vale o preço médio do momento. */
export type SaidaEstoque = {
  id: string
  obraId: string
  materialId: string
  nome: string
  unidade: string
  quantidade: number
  etapaId: string
  /** aaaa-mm-dd */
  data: string
  observacao: string
  criadoEm: string
  criadoPorId: string
  criadoPorNome: string
}

export type SituacaoDaEntradaDeEstoque = 'pendente' | 'aprovada' | 'devolvida' | 'cancelada'

/** A conversa entre quem decide e quem pediu: a devolução (pergunta) e a resposta no reenvio. */
export type PassoDaTransferencia = { tipo: 'devolvida' | 'reenviada'; em: string; porNome: string; texto: string }

/** Transferência de estoque: sobra de outra obra que entra no saldo desta e já conta como custo de material dela. A origem não recebe baixa. */
export type EntradaDeEstoque = {
  id: string
  obraId: string
  materialId: string
  nome: string
  unidade: string
  quantidade: number
  /** Valor médio por unidade. Nulo enquanto o administrador não define ("valor a definir"). */
  valorUnitario: number | null
  /** aaaa-mm-dd */
  data: string
  /** Nome da obra de onde veio, só informativo. */
  origem: string
  /** Ausente quando a obra de origem foi digitada (a pessoa não tem acesso a ela). */
  obraOrigemId?: string
  situacao: SituacaoDaEntradaDeEstoque
  pedidoPorId: string
  pedidoPorNome: string
  criadoEm: string
  decididoPorId?: string
  decididoPorNome?: string
  decididoEm?: string
  /** Motivo, quando devolvida. */
  motivo?: string
  reenviadoEm?: string
  historico?: PassoDaTransferencia[]
}

export type IdTema = 'preto' | 'marinho' | 'verde' | 'vinho' | 'grafite' | 'azul'

/** Como o app aparece para a empresa: o tema de cores e o nome. A logo fica à parte. */
export type Aparencia = { tema: IdTema; nomeEmpresa: string }

export type BaseDados = {
  versao: 1
  usuarios: Usuario[]
  perfis: Perfil[]
  obras: Obra[]
  unidades: Unidade[]
  etapas: Etapa[]
  avancos: LancamentoAvanco[]
  diarios: DiarioDeObra[]
  atendimentosPosObra: AtendimentoPosObra[]
  entradasEstoque: EntradaDeEstoque[]
  avisos: ConfiguracaoAvisos
  pessoas: Pessoa[]
  tiposDocumento: TipoDocumento[]
  /** Cadastro das funções (pedreiro, servente…) que o engenheiro escolhe na equipe do diário. */
  funcoesEquipe: FuncaoEquipe[]
  /** Modelo de etapas da empresa: base do cronograma de toda obra nova. */
  modeloEtapas: ModeloEtapa[]
  /** Orçamento por etapa: uma linha por revisão. */
  orcamentos: OrcamentoEtapa[]
  /** Lista de materiais para compra, da empresa toda. */
  materiais: Material[]
  tiposMaterial: TipoMaterial[]
  recebimentos: RecebimentoCompra[]
  saidasEstoque: SaidaEstoque[]
  alteracoesParceiro: AlteracaoParceiro[]
  gruposDespesa: GrupoDespesa[]
  categoriasDespesa: CategoriaDespesa[]
  despesas: Despesa[]
  atividadesEmpreitada: AtividadeEmpreitada[]
  contratosEmpreitada: ContratoEmpreitada[]
  pagamentosEmpreitada: PagamentoEmpreitada[]
  contratosServico: ContratoServico[]
  pagamentosCompra: PagamentoCompra[]
  condicoesPagamento: CondicaoPagamento[]
  contasRecorrentes: ContaRecorrente[]
  dadosFiscaisObra: DadosFiscaisObra[]
  empresas: Empresa[]
  matriculasUnidade: MatriculaDaUnidade[]
  configuracoesVendas: ConfiguracaoDeVendas[]
  laudosUnidade: LaudoDaUnidade[]
  vendasUnidade: VendaUnidade[]
  mensagens: MensagemConversa[]
  mensagensApagadas: MensagemApagada[]
  leiturasConversa: LeituraConversa[]
  planosPagamentoCompra: PlanoPagamentoCompra[]
  /** Pedidos de compra: uma linha por revisão. */
  pedidos: PedidoCompra[]
  documentos: Documento[]
  revisoes: RevisaoDocumento[]
  revogacoesDocumento: RevogacaoDocumento[]
  overridesPermissao: OverridePermissao[]
  logo: LogoEmpresa
  /** Quando cada posição da logomarca mudou pela última vez. */
  logoVersoes?: LogoVersoes
  aparencia?: Aparencia
  eventosAcesso: EventoAcesso[]
  recuperacoesEmail: RecuperacaoEmail[]
  configuracao: ConfiguracaoApp
}

export type ArquivoRevisao = {
  nomeArquivo: string
  mime: string
  tamanho: number | null
  uri: string
  conteudoBase64: string | null
  /** Caminho do arquivo no Storage da nuvem, quando já foi enviado. */
  caminhoRemoto?: string | null
  /** Só nos áudios das conversas: a duração, para mostrar antes de tocar. */
  duracaoSegundos?: number | null
  /** Nas vendas: o que é o documento (guia, comprovante de pagamento, contrato assinado…). */
  tipoDoc?: string
}

export type Relogio = {
  novoId: () => string
  agora: () => string
}

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

export const ROTULO_MODULO: Record<Modulo, string> = {
  usuarios: 'Usuários e perfis',
  obras: 'Cadastro da obra',
  unidades: 'Unidades',
  documentos_empresa: 'Documentos da empresa',
  documentos_obra: 'Documentos da obra',
  tipos_documento: 'Tipos de documento',
  equipes: 'Equipes e profissionais',
  fornecedores: 'Parceiros',
  dados_bancarios: 'Pix e dados bancários',
  contratos: 'Central de contratos',
  etapas: 'Etapas da obra',
  avanco: 'Avanço semanal e peso',
  diario: 'Diário de obra',
  orcamento: 'Orçamento e orçado x realizado',
  cotacoes: 'Cotações',
  pedidos: 'Pedidos',
  nf_compra: 'NF de compra',
  recebimento: 'Recebimento de material',
  estoque: 'Estoque',
  empreitadas: 'Empreitadas',
  pagamento_compra: 'Pagamento de compra',
  despesas: 'Despesas e desembolso',
  indicadores_m2: 'Indicadores por m²',
  fechamento: 'Fechamento e comparativo',
  ranking: 'Ranking de parceiros',
  vendas: 'Vendas e funil',
  repasse: 'Repasse da Caixa',
  comissao: 'Comissão',
  pagamento_avulso: 'Pagamento avulso',
  prestacao_terceiro: 'Parcelas de engenheiro e encarregado',
  publicidade: 'Verba e despesas de publicidade',
  itbi: 'ITBI e despesas por unidade',
  avisos: 'Avisos',
  configuracao_empresa: 'Configurações de tela',
  contas_pagar: 'Contas a pagar',
  contas_receber: 'Contas a receber',
  obra_concluida: 'Botão Obra concluída',
  empreendimento_finalizado: 'Botão Empreendimento finalizado',
  contas_empresa: 'Contas bancárias da empresa',
  notas_pedidos: 'Notas e pedidos recebidos',
}

/** Nome da ação em um módulo. Em etapas, aprovar é confirmar os pesos; em usuários, ativar e inativar. */
export function rotuloAcao(modulo: Modulo, acao: Acao): string {
  if (modulo === 'etapas' && acao === 'aprovar') return 'Confirmar pesos'
  if (modulo === 'usuarios' && acao === 'aprovar') return 'Ativar e inativar'
  if (modulo === 'dados_bancarios' && acao === 'ver') return 'Ver e alterar'
  return ROTULO_ACAO[acao]
}

export const ROTULO_ACAO: Record<Acao, string> = {
  ver: 'Ver',
  lancar: 'Lançar',
  aprovar: 'Aprovar',
  excluir: 'Excluir',
}

export const ROTULO_PAPEL: Record<PapelPessoa, string> = {
  MATERIAL: 'Fornecedor de material',
  EMPREITEIRO: 'Empreiteiro',
  PRESTADOR: 'Prestador',
  ENGENHEIRO: 'Engenheiro',
  ENCARREGADO: 'Encarregado',
  CORRETOR: 'Corretor',
  CORRESPONDENTE: 'Correspondente da Caixa',
}

export const ROTULO_TIPO_PESSOA: Record<TipoPessoa, string> = {
  PF: 'Pessoa física',
  MEI: 'Pessoa jurídica · MEI',
  EMPRESA: 'Pessoa jurídica',
}

export const GRUPOS_MODULO: { titulo: string; detalhe: string; modulos: Modulo[] }[] = [
  {
    titulo: 'Base',
    detalhe: 'Etapa 1',
    modulos: ['usuarios', 'obras', 'unidades', 'fornecedores', 'dados_bancarios', 'contas_empresa', 'tipos_documento', 'equipes', 'configuracao_empresa', 'obra_concluida', 'empreendimento_finalizado', 'contas_pagar', 'contas_receber', 'avisos'],
  },
  {
    titulo: 'Documentos',
    detalhe: 'Etapa 1',
    modulos: ['documentos_empresa', 'documentos_obra'],
  },
  {
    titulo: 'Obra e canteiro',
    detalhe: 'Etapa 2',
    modulos: ['etapas', 'avanco', 'diario', 'orcamento'],
  },
  {
    titulo: 'Compras e estoque',
    detalhe: 'Etapa 3',
    modulos: ['cotacoes', 'pedidos', 'nf_compra', 'recebimento', 'notas_pedidos', 'estoque'],
  },
  {
    titulo: 'Contratos e desembolso',
    detalhe: 'Etapa 4',
    modulos: ['contratos', 'empreitadas', 'pagamento_compra', 'despesas', 'prestacao_terceiro'],
  },
  {
    titulo: 'Vendas',
    detalhe: 'Etapa 5',
    modulos: ['vendas', 'repasse', 'comissao', 'pagamento_avulso', 'publicidade', 'itbi'],
  },
  {
    titulo: 'Relatórios',
    detalhe: 'Etapa 6',
    modulos: ['indicadores_m2', 'fechamento', 'ranking'],
  },
]

/** Obra já concluída ou finalizada: é quando valem o diário de pós-obra e o destino Pós-obra nos pedidos. */
export function obraConcluida(obra: Pick<Obra, 'status'>): boolean {
  return obra.status === 'OBRA CONCLUÍDA' || obra.status === 'EMPREENDIMENTO FINALIZADO'
}
