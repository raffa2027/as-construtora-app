import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { identificacaoDaCompra } from '@/domain/empresaEscolhida'
import { relogioReal } from '@/domain/operacoes'
import { aprovarPedidos, devolverPedido, nomeDaPessoa, pedidosParaAprovar, podeAprovarPedido, resumoDosDestinos, tituloDoPedido, totaisDoPedido } from '@/domain/pedidos'
import type { PedidoCompra } from '@/domain/tipos'
import { semGritar } from '@/domain/nomes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { AcoesDaFila, GrupoDaObra, ItemDaFila } from '@/ui/filaDeAprovacao'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Pedidos de compra esperando decisão: aprova um ou vários de uma vez, ou devolve um com o motivo. */
export function AprovacaoDePedidos() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const [marcados, setMarcados] = useState<string[]>([])
  const [devolvendo, setDevolvendo] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  if (!base || !usuario) return null
  if (!base.obras.some((obra) => podeAprovarPedido(base, usuario.id, obra.id))) return <SemPermissao texto="Seu perfil não aprova pedidos de compra." />
  const fila = pedidosParaAprovar(base, usuario.id)
  const validos = marcados.filter((id) => fila.some((item) => item.id === id))
  const porObra = [...new Set(fila.map((item) => item.obraId))]

  // Na SPE baixada a fila pode ter pedido da SPE e da matriz: a matriz aparece se algum for dela.
  const empresaDoGrupo = (obraId: string) => identificacaoDaCompra(base, base.obras.find((obra) => obra.id === obraId), fila.some((item) => item.obraId === obraId && item.daMatriz))

  function alternar(id: string) {
    setMarcados((atual) => (atual.includes(id) ? atual.filter((outro) => outro !== id) : [...atual, id]))
  }

  async function aprovar() {
    const total = fila.filter((item) => validos.includes(item.id)).reduce((soma, item) => soma + totaisDoPedido(item).total, 0)
    const sim = await confirmar(
      validos.length === 1 ? 'Aprovar este pedido?' : `Aprovar ${validos.length} pedidos?`,
      `Total: ${formatarMoeda(total)}. Depois de aprovado, o pedido trava. Para mudar, o engenheiro abre uma revisão.`,
      'Aprovar',
      'Cancelar',
    )
    if (!sim) return
    if (await formulario.executar(aprovarPedidos(base!, usuario!.id, validos, relogio), 'ficar')) setMarcados([])
  }

  async function devolver(pedido: PedidoCompra) {
    const resultado = devolverPedido(base!, usuario!.id, pedido.id, motivo, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) {
      setDevolvendo(null)
      setMotivo('')
    }
  }

  const rodape = fila.length > 0 ? (
    <Botao rotulo={validos.length === 0 ? 'Marque os pedidos para aprovar' : `Aprovar ${validos.length} ${validos.length === 1 ? 'selecionado' : 'selecionados'}`} onPress={() => void aprovar()} desabilitado={validos.length === 0 || formulario.salvando} testID="aprovar-pedidos-selecionados" />
  ) : undefined

  return (
    <Tela titulo="Pedidos a aprovar" subtitulo={fila.length === 0 ? undefined : `${fila.length} aguardando sua decisão`} rodape={rodape} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {fila.length === 0 ? <Vazio titulo="Nada para aprovar" texto="Quando o engenheiro enviar um pedido de compra, ele aparece aqui." /> : (
          <Pressable accessibilityRole="button" onPress={() => setMarcados(validos.length === fila.length ? [] : fila.map((item) => item.id))} style={estilos.todos}>
            <Text style={estilos.todosTexto}>{validos.length === fila.length ? 'Limpar a seleção' : 'Marcar todos'}</Text>
          </Pressable>
        )}
        {porObra.map((obraId) => (
          <GrupoDaObra key={obraId} nome={semGritar(base.obras.find((obra) => obra.id === obraId)?.nome ?? 'Obra')} empresa={empresaDoGrupo(obraId)}>
            {fila.filter((item) => item.obraId === obraId).map((pedido, indice) => {
              const fornecedor = base.pessoas.find((pessoa) => pessoa.id === pedido.fornecedorId)
              const marcado = validos.includes(pedido.id)
              return (
                <ItemDaFila key={pedido.id} marcado={marcado} zebra={indice % 2 === 1} rotulo={`Marcar ${tituloDoPedido(pedido.numero)}`} aoMarcar={() => alternar(pedido.id)}
                  titulo={`${tituloDoPedido(pedido.numero)} · ${fornecedor ? nomeDaPessoa(fornecedor) : 'Fornecedor'}`}
                  detalhe={[resumoDosDestinos(base, pedido.itens), pedido.revisao > 1 ? `revisão ${pedido.revisao}` : '', pedido.enviadoPorNome ? `enviado por ${pedido.enviadoPorNome}` : '', pedido.enviadoEm ? formatarDataIso(pedido.enviadoEm.slice(0, 10)) : ''].filter(Boolean).join(' · ')}
                  valor={formatarMoeda(totaisDoPedido(pedido).total)}
                >
                  <Text style={estilos.detalhe}>{pedido.itens.length} {pedido.itens.length === 1 ? 'item' : 'itens'}{pedido.desconto > 0 ? ` · desconto de ${formatarMoeda(pedido.desconto)}` : ''}</Text>
                  {pedido.pagamento ? (
                    <View style={estilos.pagamento}>
                      <Text style={estilos.nome}>Pagamento: {pedido.pagamento.condicaoNome}</Text>
                      {pedido.pagamento.parcelas.map((parcela) => (
                        <View key={parcela.id} style={estilos.parcela}>
                          <Text style={[estilos.detalhe, { flex: 1 }]}>{parcela.naEntrega || !parcela.data ? parcela.rotulo : `${parcela.rotulo} · ${formatarDataIso(parcela.data)}`}</Text>
                          <Text style={estilos.detalhe}>{formatarMoeda(parcela.valor)}</Text>
                        </View>
                      ))}
                    </View>
                  ) : <Faixa tom="alerta" texto="Pedido sem condição de pagamento (anterior à regra nova)." />}
                  <AcoesDaFila devolvendo={devolvendo === pedido.id} aoVer={() => router.push(`/andamento/${pedido.obraId}/compras/${pedido.id}`)} aoDevolver={() => { setDevolvendo(devolvendo === pedido.id ? null : pedido.id); setMotivo('') }} />
                  {devolvendo === pedido.id ? (
                    <View style={{ gap: 8 }}>
                      <Campo rotulo="Motivo da devolução" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} dica="O engenheiro vê este motivo ao abrir o pedido." />
                      <Botao rotulo="Devolver ao engenheiro" variante="perigo" onPress={() => void devolver(pedido)} desabilitado={formulario.salvando} />
                    </View>
                  ) : null}
                </ItemDaFila>
              )
            })}
          </GrupoDaObra>
        ))}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 11, lineHeight: 16 },
  todos: { alignSelf: 'flex-start', paddingVertical: 4 },
  todosTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  pagamento: { gap: 1 },
  parcela: { flexDirection: 'row', gap: 8 },
}))
