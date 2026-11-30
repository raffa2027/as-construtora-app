/**
 * Tokens únicos da interface. A cor primária é preto/cinza escuro.
 * Sucesso, erro e aviso só entram onde o estado é semântico.
 * Contraste: branco sobre #1A1A1A e #1A1A1A sobre #F2F2F2 passam AA.
 */
export const tema = {
  fundo: '#F2F2F2',
  primaria: '#1A1A1A',
  primariaPress: '#000000',
  sobrePrimaria: '#FFFFFF',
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
  info: '#1E3A4C',
  infoFundo: '#E7EEF4',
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
  shadowColor: '#1C1915',
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
}
