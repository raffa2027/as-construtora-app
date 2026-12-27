import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useRef } from 'react'
import { Pressable, View } from 'react-native'
import { empresasAtivas, nomeDaEmpresa, obraDaSpe } from '@/domain/empresas'
import { regimeDaEmpresa, ROTULO_REGIME } from '@/domain/regimeObra'
import { ROTULO_TIPO_DE_EMPRESA, type BaseDados, type Empresa, type TipoDeEmpresa } from '@/domain/tipos'
import { Seletor } from '@/ui/componentes'
import { ficha } from '@/ui/ficha'
import { Text } from '@/ui/texto'

/**
 * A empresa responsável pela obra, buscada em Empresas e contas ou incluída na hora. O tipo dela já diz o regime
 * (construtora: convencional; filial: RET; SPE: SPE), por isso ele não é perguntado. Só o administrador usa.
 */
export function EscolherEmpresa({ base, obraId, valor, onEscolher, erro, somente, tipoDaNova = 'FILIAL_RET' }: {
  base: BaseDados
  /** A obra que está sendo alterada; a nova não tem. */
  obraId?: string
  valor: string | null
  onEscolher: (empresa: Empresa | null) => void
  erro?: string
  /** Restringe a lista às empresas que fazem sentido onde se está trabalhando. */
  somente?: (empresa: Empresa) => boolean
  /** O tipo que já vem marcado ao incluir uma empresa daqui. */
  tipoDaNova?: TipoDeEmpresa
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
  const lista = empresasAtivas(base).filter((item) => (!somente || somente(item)) && !obraDaSpe(base, item.id, obraId))
  const atual = base.empresas.find((item) => item.id === valor)
  const opcoes = atual && !lista.includes(atual) ? [...lista, atual] : lista
  return (
    <View style={{ gap: 6 }}>
      <Seletor
        rotulo="Empresa responsável pela obra" valor={valor} permitirVazio rotuloVazio="Definir depois" erro={erro}
        opcoes={opcoes.map((item) => ({ valor: item.id, rotulo: `${ROTULO_TIPO_DE_EMPRESA[item.tipo]} · ${nomeDaEmpresa(item)}` }))}
        onChange={(escolhida) => onEscolher(base.empresas.find((item) => item.id === escolhida) ?? null)}
      />
      {atual ? <Text style={ficha.detalhe}>{`Regime: ${ROTULO_REGIME[regimeDaEmpresa(atual)]}`}</Text> : null}
      <Pressable accessibilityRole="button" hitSlop={8} testID="incluir-empresa" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
        onPress={() => { antesDoCadastro.current = base.empresas.map((item) => item.id); router.push(`/cadastros/empresas?nova=${tipoDaNova}`) }}>
        <Text style={[ficha.forte, { textDecorationLine: 'underline' }]}>+ Incluir nova empresa</Text>
      </Pressable>
    </View>
  )
}
