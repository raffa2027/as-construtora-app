import type { ComponentRef, Ref } from 'react'
import { StyleSheet, Text as TextoNativo, TextInput as CampoNativo, type TextInputProps, type TextProps } from 'react-native'
import { faceJost, fontes } from '@/ui/tema'

const familias = new Set<string>(Object.values(fontes))

function comJost(style: TextProps['style']) {
  const plano = StyleSheet.flatten(style) ?? {}
  if (plano.fontFamily && familias.has(plano.fontFamily)) {
    return [plano, { fontWeight: 'normal' as const, fontStyle: 'normal' as const }]
  }
  return [plano, faceJost(plano.fontWeight, plano.fontStyle)]
}

export function Text({ style, ...resto }: TextProps) {
  return <TextoNativo {...resto} style={comJost(style)} />
}

export type InstanciaCampo = ComponentRef<typeof CampoNativo>

export function TextInput({ style, ref, ...resto }: TextInputProps & { ref?: Ref<InstanciaCampo> }) {
  return <CampoNativo {...resto} ref={ref} style={comJost(style)} />
}
