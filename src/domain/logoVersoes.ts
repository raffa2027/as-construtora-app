import type { BaseDados, LogoEmpresa, LogoVersoes } from '@/domain/tipos'

const APAGAR = {
  horizontal: 'apagarHorizontal',
  quadrada: 'apagarQuadrada',
  horizontalEscura: 'apagarHorizontalEscura',
  quadradaEscura: 'apagarQuadradaEscura',
} as const

type Versao = keyof typeof APAGAR
const VERSOES = Object.keys(APAGAR) as Versao[]

/** Marca a data em cada posição da logomarca que mudou: é por ela que os outros aparelhos ficam sabendo. */
export function marcarTrocas(antes: BaseDados, logo: LogoEmpresa, agora: string): LogoVersoes | undefined {
  const mudadas = VERSOES.filter((versao) => logo[versao] !== antes.logo[versao])
  if (mudadas.length === 0) return antes.logoVersoes
  return { ...antes.logoVersoes, ...Object.fromEntries(mudadas.map((versao) => [versao, agora])) }
}

/**
 * Tira deste aparelho as imagens trocadas ou removidas em outro, para serem baixadas de novo.
 * A que foi escolhida aqui e ainda não subiu fica: ela é a mais nova.
 */
export function semAsTrocadas(logo: LogoEmpresa, daqui: LogoVersoes | undefined, daNuvem: LogoVersoes | undefined): LogoEmpresa {
  const resultado = { ...logo }
  for (const versao of VERSOES) {
    const imagem = logo[versao]
    if (daqui?.[versao] === daNuvem?.[versao] || (imagem && !imagem.sincronizadaEm) || logo[APAGAR[versao]]) continue
    resultado[versao] = null
  }
  return resultado
}
