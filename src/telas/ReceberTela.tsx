import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { contasAReceber, receberParcelaDoExtra } from '@/domain/vendas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, CampoData, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { Quadro } from '@/ui/quadro'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const relogio = relogioReal()

/** O recebimento de uma parcela do cliente, sem sair do Contas a receber. */
export function ReceberTela({ id }: { id: string }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const hoje = relogio.agora().slice(0, 10)
  const [data, setData] = useState(formatarDataIso(hoje))
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id) || !usuario.administradorGeral) return <SemPermissao />
  const conta = contasAReceber(base, hoje).find((item) => item.id === id && item.tipo === 'parcela')
  if (!conta || conta.situacao === 'recebida') return <Tela titulo="Dar baixa"><Faixa texto="Esta parcela não está mais em aberto." /></Tela>
  const parcelas = base.vendasUnidade.find((item) => item.id === conta.vendaId)?.extraDoCliente?.parcelas ?? []

  async function confirmarRecebimento() {
    const resultado = receberParcelaDoExtra(base!, usuario!.id, conta!.vendaId, conta!.id.slice(conta!.vendaId.length + 1), data)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) router.back()
  }

  return (
    <Tela titulo="Dar baixa" subtitulo="Contas a receber" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Quadro titulo={`${semGritar(conta.obra)} · ${conta.unidade}`}>
          <Text style={estilos.detalhe}>{`${conta.descricao} de ${parcelas.length}`}</Text>
          {conta.vencimento ? <Text style={estilos.detalhe}>{`${conta.situacao === 'atrasada' ? 'Venceu' : 'Vence'} ${formatarDataIso(conta.vencimento)}`}</Text> : null}
          <View>
            <Text style={estilos.detalhe}>Valor da parcela</Text>
            <Text style={estilos.valor}>{formatarMoeda(conta.valor)}</Text>
          </View>
        </Quadro>
        <Quadro titulo="Recebimento">
          <CampoData rotulo="Data do recebimento" valor={data} onChange={setData} erro={formulario.erros.recebidaEm} />
        </Quadro>
        <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Confirmar recebimento'} onPress={() => void confirmarRecebimento()} desabilitado={formulario.salvando} testID="confirmar-recebimento" />
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
}))
