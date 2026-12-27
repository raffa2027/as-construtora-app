import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useRef } from 'react'
import { Pressable, View } from 'react-native'
import { empresasAtivas, nomeDaEmpresa } from '@/domain/empresas'
import { temCnpjProprio } from '@/domain/regimeObra'
import type { BaseDados, Empresa, RegimeDaObra, TipoDeEmpresa } from '@/domain/tipos'
import { Seletor } from '@/ui/componentes'
import { ficha } from '@/ui/ficha'
import { Text } from '@/ui/texto'

const TIPO_DO_REGIME: Record<RegimeDaObra, TipoDeEmpresa> = { convencional: 'CONSTRUTORA', ret: 'FILIAL_RET', spe: 'SPE' }

/**
 * A empresa que vende a obra, buscada em Empresas e contas, ou incluída na hora. No RET e na SPE só aparecem
 * as do tipo certo, porque o CNPJ dela passa a ser o da obra. Só o administrador usa.
 */
export function EscolherEmpresa({ base, regime, valor, onEscolher, erro }: {
  base: BaseDados
  regime: RegimeDaObra
  valor: string | null
  onEscolher: (empresa: Empresa | null) => void
  erro?: string
}) {
  const router = useRouter()
  // Empresas que já existiam quando se abriu o cadastro: na volta, a nova é escolhida.
  const antesDoCadastro = useRef<string[] | null>(null)
  useFocusEffect(useCallback(() => {
    const antes = antesDoCadastro.current
    if (!antes) return
    antesDoCadastro.current = null
    const nova = base.empresas.find((item) => !antes.includes(item.id))
    if (nova) onEscolher(nova)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]))
  const tipo = TIPO_DO_REGIME[regime]
  const lista = empresasAtivas(base).filter((item) => !temCnpjProprio(regime) || item.tipo === tipo)
  const atual = base.empresas.find((item) => item.id === valor)
  const opcoes = atual && !lista.includes(atual) ? [...lista, atual] : lista
  return (
    <View style={{ gap: 6 }}>
      <Seletor
        rotulo="Empresa responsável pela obra" valor={valor} permitirVazio rotuloVazio="Definir depois" erro={erro}
        opcoes={opcoes.map((item) => ({ valor: item.id, rotulo: nomeDaEmpresa(item) }))}
        onChange={(escolhida) => onEscolher(base.empresas.find((item) => item.id === escolhida) ?? null)}
      />
      <Pressable accessibilityRole="button" hitSlop={8} testID="incluir-empresa" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
        onPress={() => { antesDoCadastro.current = base.empresas.map((item) => item.id); router.push(`/cadastros/empresas?nova=${tipo}`) }}>
        <Text style={[ficha.forte, { textDecorationLine: 'underline' }]}>+ Incluir nova empresa</Text>
      </Pressable>
    </View>
  )
}
