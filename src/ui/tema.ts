/**
 * Tokens únicos da interface. A cor primária é preto/cinza escuro.
 * Sucesso, erro e aviso só entram onde o estado é semântico.
 * Contraste: branco sobre #1A1A1A e #1A1A1A sobre #F2F2F2 passam AA.
 */
import { temaPorId } from '@/domain/aparencia'

export type VarianteLogo = 'clara' | 'escura'

function luminancia(cor: string): number | null {
  const hex = cor.trim().replace('#', '')
  const cheio = hex.length === 3 ? hex.split('').map((parte) => parte + parte).join('') : hex
  if (!/^[0-9a-fA-F]{6}$/.test(cheio)) return null
  const canal = (inicio: number) => {
    const valor = parseInt(cheio.slice(inicio, inicio + 2), 16) / 255
    return valor <= 0.04045 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * canal(0) + 0.7152 * canal(2) + 0.0722 * canal(4)
}

/** Fundo escuro pede a marca branca. Fundo claro pede a marca cinza. */
export function varianteDoFundo(cor: string): VarianteLogo {
  const luz = luminancia(cor)
  if (luz === null) return 'clara'
  return luz < 0.4 ? 'escura' : 'clara'
}

export const tema = {
  fundo: '#F2F2F2',
  primaria: '#1A1A1A',
  primariaPress: '#000000',
  sobrePrimaria: '#FFFFFF',
  sobrePrimariaSuave: '#D4D4D4',
  perigoBorda: '#E2C4BE',
  velatura: 'rgba(26, 26, 26, 0.45)',
  tinta: '#1A1A1A',
  branco: '#FFFFFF',
  superficie: '#FFFFFF',
  borda: '#D0D0D0',
  apagado: '#4A4A4A',
  suave: '#E6E6E6',
  sucesso: '#1B5E20',
  sucessoFundo: '#E8F5E9',
  perigo: '#8C2F2F',
  perigoFundo: '#F8E8E4',
  alerta: '#8A5A12',
  alertaFundo: '#F8EFD9',
  /** Linha de conta a pagar perto do vencimento (amarelo claro) e já vencida (vermelho claro). */
  contaProximaFundo: '#FFF9DC',
  contaVencidaFundo: '#FCE9E7',
  /** Pedido de uma pessoa a outra (correção, conferência): etiqueta lilás, para não se confundir com atraso. */
  lilas: '#4B3B7A',
  lilasFundo: '#ECE6F7',
  /** Dourado da marca: o filete do cabeçalho e o item aberto numa lista em forma de ficha. */
  dourado: '#B9985A',
  douradoTexto: '#7D622B',
  douradoFundo: '#F3ECDC',
  destaqueForte: '#B9985A',
  /** Fundo e fio das listas em forma de ficha (estoque). */
  papel: '#FBFAF7',
  fio: '#E3DED3',
  /** Cores de andamento da obra. São de situação: o tema escolhido pela empresa não as muda (verde e vermelho são `sucesso` e `perigo`). */
  andamentoEmDia: '#1F6FB2',
  andamentoAtencao: '#E0A100',
  info: '#1E3A4C',
  infoFundo: '#E7EEF4',
}

let temaAplicado = 'preto'
let versao = 0

/** Muda a cada troca de tema; as folhas de estilo se refazem por ele. */
export function versaoDoTema(): number {
  return versao
}

/** Troca as cores da marca. As de pago, atraso e aviso ficam como estão. */
export function aplicarTema(id: string | undefined): void {
  const { id: novo, nome: _nome, ...cores } = temaPorId(id)
  if (novo === temaAplicado) return
  Object.assign(tema, cores)
  temaAplicado = novo
  versao += 1
}

/** Famílias estáticas da Jost. Cada arquivo é uma família, para o Android não engrossar a Bold. */
export const fontes = {
  regular: 'Jost-Regular',
  italico: 'Jost-Italic',
  negrito: 'Jost-Bold',
  negritoItalico: 'Jost-BoldItalic',
} as const

type Peso = string | number | undefined
type Estilo = string | undefined

function eNegrito(peso: Peso): boolean {
  if (peso === 'bold') return true
  if (typeof peso === 'number') return peso >= 600
  if (typeof peso === 'string' && peso !== 'normal') {
    const numero = Number(peso)
    return Number.isFinite(numero) && numero >= 600
  }
  return false
}

/**
 * Escolhe o arquivo da Jost pelo peso e pelo itálico.
 * fontWeight e fontStyle voltam a normal para o Android não aplicar negrito sintético sobre a Bold.
 */
export function faceJost(peso?: Peso, estilo?: Estilo): {
  fontFamily: string
  fontWeight: 'normal'
  fontStyle: 'normal'
} {
  const negrito = eNegrito(peso)
  const italico = estilo === 'italic'
  const fontFamily = negrito && italico ? fontes.negritoItalico : negrito ? fontes.negrito : italico ? fontes.italico : fontes.regular
  return { fontFamily, fontWeight: 'normal', fontStyle: 'normal' }
}

export const tipografia = {
  titulo: faceJost('700'),
  texto: faceJost('400'),
  textoNegrito: faceJost('700'),
  textoItalico: faceJost('400', 'italic'),
  textoNegritoItalico: faceJost('700', 'italic'),
}

export const sombra = {
  shadowColor: tema.primaria,
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
}
