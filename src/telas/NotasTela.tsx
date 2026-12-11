import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { documentosDeCompra, filtrarDocumentosDeCompra, ROTULO_TIPO, type FiltroDeDocumentoDeCompra } from '@/domain/documentosCompra'
import { itensDoMenuDaObra } from '@/domain/menu'
import { podeVerPedido } from '@/domain/pedidos'
import { obrasVisiveis } from '@/domain/permissoes'
import { ROTULO_SITUACAO } from '@/domain/orcamento'
import { rotuloDoRecebimento } from '@/domain/recebimentos'
import { TOM_DA_SITUACAO } from '@/telas/OrcamentoEditor'
import { LinhaDeAnexo, TOM_DO_ESTADO } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Campo, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Etiqueta, Filtros } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Consulta das notas fiscais, dos pedidos de venda e dos pedidos de compra da obra. */
export function NotasEPedidos({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [filtro, setFiltro] = useState<FiltroDeDocumentoDeCompra>('todos')
  const [busca, setBusca] = useState('')
  const [destino, setDestino] = useState('')
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Notas e pedidos"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerPedido(base, usuario.id, obraId)) return <SemPermissao />
  const todos = documentosDeCompra(base, obraId)
  const contar = (tipo: FiltroDeDocumentoDeCompra) => (tipo === 'todos' ? todos.length : todos.filter((item) => item.tipo === tipo).length)
  const lista = filtrarDocumentosDeCompra(todos, filtro, busca, destino)
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const nomeDoDestino = destino === 'estoque' ? 'Estoque da obra' : etapas.find((item) => `etapa:${item.id}` === destino)?.nome ?? ''
  const irParaPedido = (pedidoId: string | null) => router.push(pedidoId ? `/andamento/${obraId}/compras/${pedidoId}` : `/andamento/${obraId}/compras`)

  return (
    <Tela
      titulo="Notas e pedidos"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 10 }}>
        <Text style={estilos.detalhe}>Só consulta. Toque num documento para abrir o pedido; os anexos podem ser abertos e enviados daqui.</Text>
        <Filtros
          valor={filtro}
          onChange={(valor) => setFiltro(valor as FiltroDeDocumentoDeCompra)}
          opcoes={[
            { valor: 'todos', nome: 'Todos', quantidade: contar('todos') },
            { valor: 'nota_fiscal', nome: 'Notas fiscais', quantidade: contar('nota_fiscal') },
            { valor: 'pedido_venda', nome: 'Pedidos de venda', quantidade: contar('pedido_venda') },
            { valor: 'pedido_compra', nome: 'Pedidos de compra', quantidade: contar('pedido_compra') },
          ]}
        />
        <Seletor
          rotulo="Etapa"
          valor={destino || null}
          opcoes={[{ valor: 'estoque', rotulo: 'Estoque da obra' }, ...etapas.map((etapa) => ({ valor: `etapa:${etapa.id}`, rotulo: etapa.nome }))]}
          onChange={(valor) => setDestino(valor ?? '')}
          permitirVazio
          rotuloVazio="Todas as etapas"
          dica={destino ? `Mostra o que vai para ${nomeDoDestino}. O valor de cada documento é só a parte dela.` : undefined}
        />
        {todos.length > 5 ? <Campo rotulo="Buscar por número ou fornecedor" valor={busca} onChange={setBusca} /> : null}
        {lista.length === 0 ? <Faixa texto={todos.length === 0 ? 'Esta obra ainda não tem notas nem pedidos.' : 'Nada encontrado com esse filtro.'} /> : (
          <View style={estilos.lista}>
            {lista.map((item, indice) => (
              <View key={`${item.tipo}-${item.id}`} style={[estilos.documento, indice > 0 && estilos.separado]}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${item.titulo}`} onPress={() => irParaPedido(item.pedidoId)} style={{ gap: 3 }}>
                  <Text style={estilos.nome}>{item.titulo}{item.fornecedor ? ` · ${item.fornecedor}` : ''}</Text>
                  <Text style={estilos.detalhe}>
                    {[item.tipo === 'pedido_compra' ? ROTULO_TIPO.pedido_compra : '', formatarDataIso(item.data), item.tipo === 'pedido_compra' ? '' : `Pedido ${item.numeroPedido}`].filter(Boolean).join(' · ')}
                  </Text>
                  <View style={[estilos.linha, { justifyContent: 'space-between' }]}>
                    <Text style={estilos.valor}>{formatarMoeda(item.valor)}</Text>
                    {item.recebimento ? <Etiqueta texto={rotuloDoRecebimento(item.recebimento)} tom={TOM_DO_ESTADO[item.recebimento.estado]} /> : null}
                    {item.situacao && !item.recebimento ? <Etiqueta texto={ROTULO_SITUACAO[item.situacao]} tom={TOM_DA_SITUACAO[item.situacao]} /> : null}
                    {item.semAnexo ? <Etiqueta texto="Sem anexo" tom="ruim" /> : null}
                  </View>
                </Pressable>
                {item.anexos.map((anexo) => (
                  <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`/andamento/${obraId}/compras/anexo/${anexo.id}`)} />
                ))}
              </View>
            ))}
          </View>
        )}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  lista: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  documento: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  separado: { borderTopWidth: 1, borderTopColor: tema.borda },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  valor: { ...tipografia.textoNegrito, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
})
