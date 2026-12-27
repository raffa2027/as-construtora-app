import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso, interpretarData } from '@/domain/datas'
import { ANOS_DE_GARANTIA, definirEntregaDasChaves, definirHabiteSe, fimDaGarantia, garantiaVencida } from '@/domain/garantia'
import type { Resultado } from '@/domain/operacoes'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, CampoData, Faixa } from '@/ui/componentes'
import { ficha } from '@/ui/ficha'
import { Text } from '@/ui/texto'

/** "Garantia até 10/03/2032", ou o que falta para saber. */
export function textoDaGarantia(habiteSeEm: string | null | undefined): string {
  const fim = fimDaGarantia(habiteSeEm)
  if (!fim) return 'Informe o habite-se da obra para contar a garantia.'
  return `${garantiaVencida(fim, hojeLocal()) ? 'Garantia vencida em' : 'Garantia até'} ${formatarDataIso(fim)}`
}

/** Uma data que se informa, corrige ou apaga (campo vazio). */
function DataRegistrada({ rotulo, atual, salvar, testID }: { rotulo: string; atual: string | null | undefined; salvar: (data: string | null) => Resultado | null; testID: string }) {
  const formulario = useFormulario()
  const [texto, setTexto] = useState(formatarDataIso(atual))
  const [invalida, setInvalida] = useState(false)
  const data = interpretarData(texto)
  return (
    <View style={{ gap: 6 }}>
      <CampoData rotulo={rotulo} valor={texto} onChange={(valor) => { setTexto(valor); setInvalida(false) }} erro={invalida ? 'Data inválida.' : undefined} />
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {(data ?? '') !== (atual ?? '') ? (
        <Botao pequeno rotulo="Salvar a data" variante="secundario" testID={testID} desabilitado={formulario.salvando} onPress={() => {
          if (data === 'invalida') return setInvalida(true)
          const resultado = salvar(data)
          if (resultado) void formulario.executar(resultado, 'ficar')
        }} />
      ) : null}
    </View>
  )
}

export function HabiteSeDaObra({ obraId }: { obraId: string }) {
  const { base, usuario } = useFormulario()
  const obra = base?.obras.find((item) => item.id === obraId)
  if (!base || !usuario || !obra) return null
  return (
    <View style={[ficha.bloco, { gap: 6 }]}>
      {usuario.administradorGeral
        ? <DataRegistrada rotulo="Habite-se" atual={obra.habiteSeEm} testID="salvar-habite-se" salvar={(data) => definirHabiteSe(base, usuario.id, obraId, data, hojeLocal())} />
        : <Text style={ficha.texto}>{`Habite-se: ${formatarDataIso(obra.habiteSeEm) || 'não informado'}`}</Text>}
      <Text style={ficha.texto}>{textoDaGarantia(obra.habiteSeEm)}</Text>
      <Text style={ficha.detalhe}>{`${ANOS_DE_GARANTIA} anos de solidez e segurança, contados do habite-se.`}</Text>
    </View>
  )
}

export function EntregaDasChaves({ vendaId, podeLancar }: { vendaId: string; podeLancar: boolean }) {
  const { base, usuario } = useFormulario()
  const venda = base?.vendasUnidade.find((item) => item.id === vendaId)
  if (!base || !usuario || !venda) return null
  const obra = base.obras.find((item) => item.id === venda.obraId)
  return (
    <View style={{ gap: 6 }}>
      {podeLancar
        ? <DataRegistrada key={vendaId} rotulo="Entrega das chaves" atual={venda.chavesEm} testID="salvar-chaves" salvar={(data) => definirEntregaDasChaves(base, usuario.id, vendaId, data, hojeLocal())} />
        : <Text style={ficha.texto}>{`Entrega das chaves: ${formatarDataIso(venda.chavesEm) || 'não informada'}`}</Text>}
      <Text style={ficha.texto}>{textoDaGarantia(obra?.habiteSeEm)}</Text>
    </View>
  )
}
