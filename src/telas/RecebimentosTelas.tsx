import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda, formatarNumero, interpretarData } from '@/domain/datas'
import { relogioReal } from '@/domain/operacoes'
import { gruposDePedidos, podeVerPedido, tituloDoPedido } from '@/domain/pedidos'
import {
  encerrarPedido, excluirRecebimento, OPCOES_DOCUMENTO, podeDesfazerRecebimento, podeReceber, recebimentosDoPedido, registrarRecebimento, ROTULO_DOCUMENTO,
  ROTULO_ESTADO, situacaoDoRecebimento, type EstadoDoRecebimento,
} from '@/domain/recebimentos'
import type { BaseDados, DocumentoDoRecebimento, PedidoCompra } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoQuantidade, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta, type Tom } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

export const TOM_DO_ESTADO: Record<EstadoDoRecebimento, Tom> = { aberto: 'atencao', parcial: 'info', fechado: 'bom', encerrado: 'neutro' }

function unidade(texto: string): string {
  return texto.toLowerCase()
}

/** Em um pedido aprovado: o que já chegou, o botão de registrar a entrega, o encerramento e as entregas feitas. */
export function QuadroDeRecebimento({ pedido }: { pedido: PedidoCompra }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  if (!base || !usuario) return null
  const situacao = situacaoDoRecebimento(base, pedido)
  const entregas = recebimentosDoPedido(base, pedido.obraId, pedido.numero).filter((item) => item.tipo === 'entrega')
  const podeLancar = podeReceber(base, usuario.id, pedido.obraId)
  const podeDesfazer = podeDesfazerRecebimento(base, usuario.id, pedido.obraId)
  const aguardando = situacao.estado === 'aberto' || situacao.estado === 'parcial'

  async function encerrar() {
    const faltam = situacao.itens.filter((linha) => linha.pendente > 0).length
    const sim = await confirmar(
      `Encerrar ${tituloDoPedido(pedido.numero)}?`,
      `O que ainda não chegou (${faltam} ${faltam === 1 ? 'item' : 'itens'}) deixa de ser esperado. O que já chegou continua valendo. Só o administrador pode desfazer.`,
      'Encerrar', 'Cancelar',
    )
    if (!sim) return
    await formulario.executar(encerrarPedido(base!, usuario!.id, pedido.obraId, pedido.numero, relogio), 'ficar')
  }

  async function excluir(id: string, encerramento: boolean) {
    const sim = await confirmar(encerramento ? 'Desfazer o encerramento?' : 'Excluir este recebimento?', encerramento ? 'O pedido volta a esperar o que falta chegar.' : 'O que chegou nesta entrega deixa de contar no pedido.', encerramento ? 'Desfazer' : 'Excluir', 'Cancelar')
    if (!sim) return
    await formulario.executar(excluirRecebimento(base!, usuario!.id, id), 'ficar')
  }

  return (
    <View style={estilos.painel}>
      <View style={estilos.linha}>
        <Text style={[estilos.titulo, { flex: 1 }]}>Recebimento</Text>
        <Etiqueta texto={ROTULO_ESTADO[situacao.estado]} tom={TOM_DO_ESTADO[situacao.estado]} />
      </View>
      {situacao.itens.map((linha) => (
        <View key={linha.item.id} style={estilos.linhaItem}>
          <Text style={[estilos.nomeItem, { flex: 1 }]}>{linha.item.nome}</Text>
          <Text style={[estilos.quantidade, linha.pendente === 0 && { color: tema.sucesso }]}>
            {formatarNumero(linha.recebido)} de {formatarNumero(linha.pedido)} {unidade(linha.item.unidade)}
          </Text>
        </View>
      ))}
      <Text style={estilos.detalhe}>Recebido até agora: {formatarMoeda(situacao.valorRecebido)}</Text>
      {situacao.encerramento ? (
        <View style={estilos.linha}>
          <Text style={[estilos.detalhe, { flex: 1 }]}>Encerrado por {situacao.encerramento.criadoPorNome} em {formatarDataIso(situacao.encerramento.data)}.</Text>
          {podeDesfazer ? <Pressable accessibilityRole="button" onPress={() => void excluir(situacao.encerramento!.id, true)}><Text style={estilos.link}>Desfazer</Text></Pressable> : null}
        </View>
      ) : null}
      {podeLancar && aguardando ? (
        <>
          <Botao rotulo="Registrar recebimento" onPress={() => router.push(`/andamento/${pedido.obraId}/compras/receber/${pedido.id}`)} testID="registrar-recebimento" />
          <Botao rotulo="Encerrar pedido com o que chegou" variante="secundario" onPress={() => void encerrar()} desabilitado={formulario.salvando} />
        </>
      ) : null}
      {entregas.length > 0 ? <Text style={estilos.secao}>Entregas registradas</Text> : null}
      {entregas.map((entrega) => (
        <View key={entrega.id} style={estilos.entrega}>
          <View style={estilos.linha}>
            <Text style={[estilos.nomeItem, { flex: 1, fontWeight: '700' }]}>
              {entrega.documento ? ROTULO_DOCUMENTO[entrega.documento] : 'Documento'} {entrega.numeroDocumento}
            </Text>
            {podeDesfazer ? <Pressable accessibilityRole="button" accessibilityLabel="Excluir recebimento" hitSlop={8} onPress={() => void excluir(entrega.id, false)}><Text style={estilos.remover}>Excluir</Text></Pressable> : null}
          </View>
          <Text style={estilos.detalhe}>{formatarDataIso(entrega.data)} · registrado por {entrega.criadoPorNome}</Text>
          {entrega.itens.map((linha) => {
            const item = pedido.itens.find((outro) => outro.id === linha.itemId)
            return <Text key={linha.itemId} style={estilos.nomeItem}>{formatarNumero(linha.quantidade)} {item ? unidade(item.unidade) : ''} · {item?.nome ?? 'Item'}</Text>
          })}
          {entrega.observacao ? <Text style={estilos.detalhe}>{entrega.observacao}</Text> : null}
        </View>
      ))}
    </View>
  )
}

/** Tela de registrar uma entrega: o documento (nota fiscal ou pedido de venda), o número, a data e quanto chegou de cada item. */
export function ReceberPedido({ obraId, pedidoId }: { obraId: string; pedidoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  if (!podeVerPedido(base, usuario.id, obraId)) return <SemPermissao />
  const aberto = base.pedidos.find((item) => item.id === pedidoId && item.obraId === obraId)
  const vigente = aberto ? gruposDePedidos(base, obraId).find((grupo) => grupo.numero === aberto.numero)?.vigente ?? null : null
  if (!aberto || !vigente) return <Tela titulo="Recebimento"><Faixa tom="erro" texto="Este pedido ainda não foi aprovado, ou não foi encontrado." /></Tela>
  if (!podeReceber(base, usuario.id, obraId)) return <SemPermissao />
  return <FormularioDeRecebimento key={vigente.id} base={base} pedido={vigente} />
}

function FormularioDeRecebimento({ base, pedido }: { base: BaseDados; pedido: PedidoCompra }) {
  const formulario = useFormulario()
  const { usuario } = formulario
  const [documento, setDocumento] = useState<DocumentoDoRecebimento | null>('nota_fiscal')
  const [numeroDocumento, setNumeroDocumento] = useState('')
  const [data, setData] = useState(formatarDataIso(relogio.agora().slice(0, 10)))
  const [quantidades, setQuantidades] = useState<Record<string, number>>({})
  const [observacao, setObservacao] = useState('')
  const situacao = situacaoDoRecebimento(base, pedido)
  const faltam = situacao.itens.filter((linha) => linha.pendente > 0)
  const fornecedor = base.pessoas.find((item) => item.id === pedido.fornecedorId)

  async function salvar() {
    const iso = interpretarData(data)
    const resultado = registrarRecebimento(
      base, usuario!.id, pedido.obraId, pedido.numero,
      {
        documento, numeroDocumento, data: iso && iso !== 'invalida' ? iso : '',
        itens: faltam.map((linha) => ({ itemId: linha.item.id, quantidade: quantidades[linha.item.id] ?? 0 })), observacao,
      },
      relogio,
    )
    await formulario.executar(resultado, `/andamento/${pedido.obraId}/compras/${pedido.id}`)
  }

  return (
    <Tela
      titulo={`Receber ${tituloDoPedido(pedido.numero)}`}
      subtitulo={fornecedor ? (fornecedor.nomeFantasia || fornecedor.razaoSocial || fornecedor.nome) : undefined}
      rodape={<Botao rotulo="Registrar recebimento" onPress={() => void salvar()} desabilitado={formulario.salvando || faltam.length === 0} testID="salvar-recebimento" />}
    >
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {faltam.length === 0 ? <Faixa texto="Tudo o que foi pedido já chegou." /> : null}
        <Seletor rotulo="Documento do fornecedor" valor={documento} opcoes={OPCOES_DOCUMENTO} onChange={(valor) => setDocumento(valor as DocumentoDoRecebimento | null)} erro={formulario.erros.documento} />
        <Campo rotulo={documento === 'pedido_venda' ? 'Número do pedido de venda' : 'Número da nota fiscal'} valor={numeroDocumento} onChange={setNumeroDocumento} erro={formulario.erros.numeroDocumento} />
        <CampoData rotulo="Data do documento" valor={data} onChange={setData} erro={formulario.erros.data} />
        <View style={estilos.linha}>
          <Text style={[estilos.secao, { flex: 1 }]}>Quanto chegou</Text>
          <Pressable accessibilityRole="button" onPress={() => setQuantidades(Object.fromEntries(faltam.map((linha) => [linha.item.id, linha.pendente])))}>
            <Text style={estilos.link}>Tudo o que falta</Text>
          </Pressable>
        </View>
        {faltam.map((linha) => (
          <View key={linha.item.id} style={estilos.painel}>
            <Text style={estilos.nomeItem}>{linha.item.nome}</Text>
            <Text style={estilos.detalhe}>Faltam {formatarNumero(linha.pendente)} {unidade(linha.item.unidade)} (já chegaram {formatarNumero(linha.recebido)} de {formatarNumero(linha.pedido)})</Text>
            <CampoQuantidade
              semRolar
              rotulo={`Recebido agora (${unidade(linha.item.unidade)})`}
              valor={quantidades[linha.item.id] ?? 0}
              onChange={(valor) => setQuantidades((atual) => ({ ...atual, [linha.item.id]: valor }))}
            />
          </View>
        ))}
        <Campo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha />
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  painel: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linhaItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  nomeItem: { ...tipografia.texto, color: tema.tinta, fontSize: 14, lineHeight: 18 },
  quantidade: { ...tipografia.textoNegrito, color: tema.tinta, fontSize: 13 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  entrega: { borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8, gap: 2 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
})
