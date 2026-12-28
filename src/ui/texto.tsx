import { createContext, useContext, type ComponentRef, type Ref } from 'react'
import { StyleSheet, Text as TextoNativo, TextInput as CampoNativo, type TextInputProps, type TextProps, type TextStyle } from 'react-native'
import { useEscalaDaLetra } from '@/estado/tamanhoDaLetra'
import { faceJost, fontes } from '@/ui/tema'

const familias = new Set<string>(Object.values(fontes))
/** O tamanho que o React Native usa quando o estilo não diz. */
const PADRAO = 14
const DentroDeTexto = createContext(false)

function comJost(style: TextProps['style']): TextStyle[] {
  const plano = StyleSheet.flatten(style) ?? {}
  if (plano.fontFamily && familias.has(plano.fontFamily)) {
    return [plano, { fontWeight: 'normal' as const, fontStyle: 'normal' as const }]
  }
  return [plano, faceJost(plano.fontWeight, plano.fontStyle)]
}

/** Aumenta a letra conforme a escolha da pessoa. Um trecho dentro de outro texto só muda se tiver tamanho próprio. */
function comTamanho(style: TextProps['style'], escala: number, herda: boolean): TextStyle[] {
  const estilo = comJost(style)
  if (escala === 1) return estilo
  const { fontSize, lineHeight } = estilo[0]
  const base = fontSize ?? (herda ? undefined : PADRAO)
  return [...estilo, { ...(base ? { fontSize: base * escala } : null), ...(lineHeight ? { lineHeight: lineHeight * escala } : null) }]
}

export function Text({ style, escalaMaxima = 2, ...resto }: TextProps & { /** Para lugares apertados, como a barra de baixo. */ escalaMaxima?: number }) {
  const escala = Math.min(useEscalaDaLetra(), escalaMaxima)
  const herda = useContext(DentroDeTexto)
  return (
    <DentroDeTexto.Provider value>
      <TextoNativo {...resto} style={comTamanho(style, escala, herda)} />
    </DentroDeTexto.Provider>
  )
}

export type InstanciaCampo = ComponentRef<typeof CampoNativo>

export function TextInput({ style, ref, ...resto }: TextInputProps & { ref?: Ref<InstanciaCampo> }) {
  return <CampoNativo {...resto} ref={ref} style={comTamanho(style, useEscalaDaLetra(), false)} />
}
