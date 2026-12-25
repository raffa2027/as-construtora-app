import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData } from '@/domain/datas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { podeGerirEquipeTecnica } from '@/domain/equipeTecnica'
import { filtrarPagamentos, pagamentosDaObra, ROTULO_TIPO_DE_PAGAMENTO, type FiltroDePagamentos, type TipoDePagamento } from '@/domain/pagamentosObra'
import { podeVerContratos } from '@/domain/empreitadas'
import { obrasVisiveis } from '@/domain/permissoes'
import { LinhaDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Campo, CampoData, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Etiqueta, Filtros } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Consulta dos pagamentos da obra e dos comprovantes: empreitadas, material e (só para o administrador) equipe técnica. */
export function PagamentosDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [comprovante, setComprovante] = useState<FiltroDePagamentos['comprovante']>('todos')
  const [busca, setBusca] = useState('')
  const [etapaId, setEtapaId] = useState('')
  const [tipo, setTipo] = useState<TipoDePagamento | ''>('')
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Pagamentos e comprovantes"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerContratos(base, usuario.id, obraId)) return <SemPermissao />
  const incluirEquipe = podeGerirEquipeTecnica(base, usuario.id)
  const todos = pagamentosDaObra(base, obraId, incluirEquipe)
  const dataDe = interpretarData(de)
  const dataAte = interpretarData(ate)
  const lista = filtrarPagamentos(todos, {
    comprovante, tipo, busca, etapaId, de: dataDe && dataDe !== 'invalida' ? dataDe : '', ate: dataAte && dataAte !== 'invalida' ? dataAte : '',
  })
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const total = lista.reduce((soma, item) => soma + item.valor, 0)
  const filtrosAtivos = [tipo, etapaId, de.trim(), ate.trim()].filter(Boolean).length
  const semComprovante = todos.filter((item) => item.anexos.length === 0).length

  return (
    <Tela
      titulo="Pagamentos e comprovantes"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 10 }}>
        <Text style={estilos.detalhe}>Pagamentos de empreitadas, de material e (para o administrador) da equipe técnica, com os comprovantes. Toque num pagamento para abrir o contrato ou o pedido; o administrador anexa o comprovante lá.</Text>
        <Filtros
          valor={comprovante}
          onChange={(valor) => setComprovante(valor as FiltroDePagamentos['comprovante'])}
          opcoes={[
            { valor: 'todos', nome: 'Todos', quantidade: todos.length },
            { valor: 'com', nome: 'Com comprovante', quantidade: todos.length - semComprovante },
            { valor: 'sem', nome: 'Sem comprovante', quantidade: semComprovante },
          ]}
        />
        <Campo compacto rotulo="Buscar por nome, atividade, parcela…" valor={busca} onChange={setBusca} />
        <Pressable accessibilityRole="button" onPress={() => setFiltrosAbertos((atual) => !atual)} hitSlop={8} testID="filtros-pagamentos">
          <Text style={estilos.link}>{filtrosAbertos ? 'Fechar filtros' : `Filtros${filtrosAtivos ? ` (${filtrosAtivos})` : ''}`}</Text>
        </Pressable>
        {filtrosAbertos ? (
          <View style={{ gap: 6 }}>
            <Seletor compacto rotulo="Tipo" valor={tipo || null} opcoes={(Object.keys(ROTULO_TIPO_DE_PAGAMENTO) as TipoDePagamento[]).filter((item) => item !== 'equipe' || incluirEquipe).map((item) => ({ valor: item, rotulo: ROTULO_TIPO_DE_PAGAMENTO[item] }))} onChange={(valor) => setTipo((valor ?? '') as TipoDePagamento | '')} permitirVazio rotuloVazio="Todos os tipos" />
            <Seletor compacto rotulo="Etapa" valor={etapaId || null} opcoes={etapas.map((etapa) => ({ valor: etapa.id, rotulo: etapa.nome }))} onChange={(valor) => setEtapaId(valor ?? '')} permitirVazio rotuloVazio="Todas as etapas" />
            <View style={estilos.linha}>
              <View style={{ flex: 1 }}><CampoData compacto rotulo="De" valor={de} onChange={setDe} dica="" /></View>
              <View style={{ flex: 1 }}><CampoData compacto rotulo="Até" valor={ate} onChange={setAte} dica="" /></View>
            </View>
          </View>
        ) : null}
        {lista.length === 0 ? <Faixa texto={todos.length === 0 ? 'Esta obra ainda não tem pagamentos.' : 'Nada encontrado com esse filtro.'} /> : (
          <>
            <Text style={estilos.detalhe}>{lista.length} {lista.length === 1 ? 'pagamento' : 'pagamentos'} · {formatarMoeda(total)}</Text>
            <View style={estilos.lista}>
              {lista.map((item, indice) => (
                <View key={item.id} style={[estilos.item, indice > 0 && estilos.separado]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Abrir pagamento de ${item.para}`} onPress={() => router.push(item.rota)} style={{ gap: 3 }}>
                    <Text style={estilos.nome}>{item.para || ROTULO_TIPO_DE_PAGAMENTO[item.tipo]} · {item.atividade}</Text>
                    <Text style={estilos.detalhe}>{ROTULO_TIPO_DE_PAGAMENTO[item.tipo]} · {item.parcela} · {formatarDataIso(item.data)}{item.etapa ? ` · ${item.etapa}` : ''}</Text>
                    <View style={[estilos.linha, { justifyContent: 'space-between' }]}>
                      <Text style={estilos.valor}>{formatarMoeda(item.valor)}</Text>
                      {item.anexos.length === 0 ? <Etiqueta texto="Sem comprovante" tom="ruim" /> : null}
                    </View>
                  </Pressable>
                  {item.anexos.map((anexo) => (
                    <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`${item.rotaAnexo}/${anexo.id}`)} />
                  ))}
                </View>
              ))}
            </View>
          </>
        )}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  lista: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  item: { paddingHorizontal: 12, paddingVertical: 10, gap: 6 },
  separado: { borderTopWidth: 1, borderTopColor: tema.borda },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  valor: { ...tipografia.textoNegrito, color: tema.tinta, fontSize: 14 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
}))
