import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { relogioReal } from '@/domain/operacoes'
import { aprovarPedidos, devolverPedido, nomeDaPessoa, pedidosParaAprovar, podeAprovarPedido, resumoDosDestinos, tituloDoPedido, totaisDoPedido } from '@/domain/pedidos'
import type { PedidoCompra } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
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
    <Tela titulo="Pedidos a aprovar" subtitulo={fila.length === 0 ? undefined : `${fila.length} aguardando sua decisão`} rodape={rodape}>
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {fila.length === 0 ? <Vazio titulo="Nada para aprovar" texto="Quando o engenheiro enviar um pedido de compra, ele aparece aqui." /> : (
          <Pressable accessibilityRole="button" onPress={() => setMarcados(validos.length === fila.length ? [] : fila.map((item) => item.id))} style={estilos.todos}>
            <Text style={estilos.todosTexto}>{validos.length === fila.length ? 'Limpar a seleção' : 'Marcar todos'}</Text>
          </Pressable>
        )}
        {porObra.map((obraId) => (
          <View key={obraId} style={{ gap: 8 }}>
            <Text style={estilos.obra}>{base.obras.find((obra) => obra.id === obraId)?.nome ?? 'Obra'}</Text>
            {fila.filter((item) => item.obraId === obraId).map((pedido) => {
              const fornecedor = base.pessoas.find((pessoa) => pessoa.id === pedido.fornecedorId)
              const marcado = validos.includes(pedido.id)
              return (
                <View key={pedido.id} style={[estilos.cartao, marcado && { borderColor: tema.primaria }]}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marcado }} accessibilityLabel={`Marcar ${tituloDoPedido(pedido.numero)}`} onPress={() => alternar(pedido.id)} style={estilos.linha}>
                    <View style={[estilos.caixa, marcado && estilos.caixaMarcada]}>{marcado ? <Text style={estilos.visto}>✓</Text> : null}</View>
                    <View style={{ flex: 1 }}>
                      <Text style={estilos.nome}>{tituloDoPedido(pedido.numero)} · {fornecedor ? nomeDaPessoa(fornecedor) : 'Fornecedor'}</Text>
                      <Text style={estilos.detalhe}>
                        {[resumoDosDestinos(base, pedido.itens), pedido.revisao > 1 ? `revisão ${pedido.revisao}` : '', pedido.enviadoPorNome ? `enviado por ${pedido.enviadoPorNome}` : '', pedido.enviadoEm ? formatarDataIso(pedido.enviadoEm.slice(0, 10)) : ''].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Text style={estilos.nome}>{formatarMoeda(totaisDoPedido(pedido).total)}</Text>
                  </Pressable>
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
                  <View style={estilos.linha}>
                    <View style={{ flex: 1 }}><Botao rotulo="Ver os itens" variante="secundario" onPress={() => router.push(`/andamento/${pedido.obraId}/compras/${pedido.id}`)} /></View>
                    <View style={{ flex: 1 }}><Botao rotulo={devolvendo === pedido.id ? 'Cancelar' : 'Devolver'} variante="fantasma" onPress={() => { setDevolvendo(devolvendo === pedido.id ? null : pedido.id); setMotivo('') }} /></View>
                  </View>
                  {devolvendo === pedido.id ? (
                    <View style={{ gap: 8 }}>
                      <Campo rotulo="Motivo da devolução" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} dica="O engenheiro vê este motivo ao abrir o pedido." />
                      <Botao rotulo="Devolver ao engenheiro" variante="perigo" onPress={() => void devolver(pedido)} desabilitado={formulario.salvando} />
                    </View>
                  ) : null}
                </View>
              )
            })}
          </View>
        ))}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  obra: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  pagamento: { gap: 2, backgroundColor: tema.fundo, borderRadius: 8, padding: 8 },
  parcela: { flexDirection: 'row', gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  caixa: { width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: tema.primaria, alignItems: 'center', justifyContent: 'center', backgroundColor: tema.branco },
  caixaMarcada: { backgroundColor: tema.primaria },
  visto: { color: tema.sobrePrimaria, fontSize: 16, lineHeight: 18 },
  todos: { alignSelf: 'flex-start', paddingVertical: 6 },
  todosTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
}))
