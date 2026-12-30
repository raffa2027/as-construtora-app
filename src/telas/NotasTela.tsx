import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { documentosDeCompra, filtrarDocumentosDeCompra, ROTULO_TIPO, type FiltroDeDocumentoDeCompra } from '@/domain/documentosCompra'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { podeConsultarCompras } from '@/domain/pedidos'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { useFormulario } from '@/telas/usarFormulario'
import { Campo, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Consulta das notas fiscais e dos pedidos de venda que chegaram com as entregas da obra. Os pedidos de compra ficam em "Pedidos de compra". */
export function NotasEPedidos({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [filtro, setFiltro] = useState<FiltroDeDocumentoDeCompra>('todos')
  const [busca, setBusca] = useState('')
  const [destino, setDestino] = useState('')
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Notas e pedidos recebidos"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeConsultarCompras(base, usuario.id, obraId) || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'notas_pedidos', 'ver', { obraId })) return <SemPermissao />
  const todos = documentosDeCompra(base, obraId).filter((item) => item.tipo !== 'pedido_compra')
  const contar = (tipo: FiltroDeDocumentoDeCompra) => (tipo === 'todos' ? todos.length : todos.filter((item) => item.tipo === tipo).length)
  const lista = filtrarDocumentosDeCompra(todos, filtro, busca, destino)
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const nomeDoDestino = destino === 'estoque' ? 'Estoque da obra' : destino === 'pos_obra' ? 'Pós-obra' : etapas.find((item) => `etapa:${item.id}` === destino)?.nome ?? ''
  const irParaPedido = (pedidoId: string | null) => router.push(pedidoId ? `/andamento/${obraId}/compras/${pedidoId}` : `/andamento/${obraId}/compras`)

  const abas: { valor: FiltroDeDocumentoDeCompra; nome: string }[] = [
    { valor: 'todos', nome: 'Todos' },
    { valor: 'nota_fiscal', nome: 'Notas fiscais' },
    { valor: 'pedido_venda', nome: 'Pedidos de venda' },
  ]

  return (
    <Tela
      titulo="Notas e pedidos recebidos"
      tituloMenor
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={ficha.folha}>
        <View style={estilos.abas}>
          {abas.map((aba) => (
            <Pressable key={aba.valor} accessibilityRole="button" accessibilityState={{ selected: filtro === aba.valor }} accessibilityLabel={`${aba.nome}, ${contar(aba.valor)}`} onPress={() => setFiltro(aba.valor)} style={[estilos.aba, filtro === aba.valor && estilos.abaMarcada]}>
              <Text style={[estilos.abaTexto, filtro === aba.valor && estilos.abaTextoMarcado]} numberOfLines={1} adjustsFontSizeToFit>{aba.nome}</Text>
              <Text style={[estilos.abaTexto, filtro === aba.valor && estilos.abaTextoMarcado]}>{contar(aba.valor)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={ficha.bloco}>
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
        </View>
        {lista.length === 0 ? <Text style={estilos.nota}>{todos.length === 0 ? 'Esta obra ainda não recebeu notas fiscais nem pedidos de venda.' : 'Nada encontrado com esse filtro.'}</Text> : (
          <>
            <SecaoDaFicha titulo="Documento" direita="Valor" />
            {lista.map((item) => (
              <View key={`${item.tipo}-${item.id}`} style={ficha.bloco}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${item.titulo}`} onPress={() => irParaPedido(item.pedidoId)} style={({ pressed }) => [{ gap: 2 }, pressed && { opacity: 0.7 }]}>
                  <View style={ficha.linha}>
                    <Text style={[ficha.forte, { flex: 1 }]}>{item.titulo}</Text>
                    <Text style={ficha.valor}>{formatarMoeda(item.valor)}</Text>
                  </View>
                  {item.fornecedor ? <Text style={ficha.texto}>{item.fornecedor}</Text> : null}
                  <Text style={ficha.detalhe}>
                    {[item.tipo === 'pedido_compra' ? ROTULO_TIPO.pedido_compra : '', formatarDataIso(item.data), item.tipo === 'pedido_compra' ? '' : `Pedido ${item.numeroPedido}`].filter(Boolean).join(' · ')}
                  </Text>
                  {item.semAnexo || item.diferenca ? (
                    <View style={[ficha.linha, { marginTop: 4 }]}>
                      {item.semAnexo ? <Etiqueta texto="Sem anexo" tom="ruim" /> : null}
                      {item.diferenca ? <Etiqueta texto={item.diferencaConferida ? 'Diferença conferida' : `Nota ${item.diferenca > 0 ? '+' : '−'}${formatarMoeda(Math.abs(item.diferenca))}`} tom={item.diferencaConferida ? 'neutro' : 'atencao'} /> : null}
                    </View>
                  ) : null}
                </Pressable>
                {item.anexos.map((anexo) => (
                  <Pressable key={anexo.id} accessibilityRole="button" accessibilityLabel={`Abrir ou enviar ${anexo.nomeArquivo}`} hitSlop={6} onPress={() => router.push(`/andamento/${obraId}/compras/anexo/${anexo.id}`)} style={estilos.anexo}>
                    <Text style={estilos.anexoTexto} numberOfLines={1}>{`${anexo.nomeArquivo} ›`}</Text>
                  </Pressable>
                ))}
              </View>
            ))}
          </>
        )}
        <Text style={estilos.nota}>Só consulta, do que já chegou. Toque num documento para abrir o pedido.</Text>
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  // As três abas dividem a largura, com a quantidade embaixo do nome, para nenhuma ficar cortada.
  abas: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingHorizontal: 14, backgroundColor: tema.branco, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { flexShrink: 1, alignItems: 'center', paddingTop: 11, paddingBottom: 7, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.primaria },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  anexo: { alignSelf: 'flex-end', maxWidth: '100%' },
  anexoTexto: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 13 },
  nota: { ...tipografia.texto, color: tema.apagado, fontSize: 12, lineHeight: 17, paddingHorizontal: 14, paddingVertical: 10 },
}))
