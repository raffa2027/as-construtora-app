import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { compartilharTexto, gerarPdf } from '@/dados/pdf'
import { comparativoDaObra, ROTULO_GASTO, type LinhaDoComparativo, type SituacaoDoGasto } from '@/domain/comparativo'
import { formatarMoeda } from '@/domain/datas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { podeVerOrcamento } from '@/domain/orcamento'
import { podeVerPedido } from '@/domain/pedidos'
import { obrasVisiveis } from '@/domain/permissoes'
import { htmlDoComparativo, NOTA_DO_COMPARATIVO, textoDoComparativo } from '@/domain/relatorioComparativo'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta, type Tom } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const TOM_DO_GASTO: Record<SituacaoDoGasto, Tom> = { dentro: 'bom', atencao: 'atencao', estourou: 'ruim', sem_orcamento: 'atencao', sem_gasto: 'neutro' }
const COR_DA_BARRA: Record<SituacaoDoGasto, string> = { dentro: '#1B5E20', atencao: '#B7791F', estourou: '#8C2F2F', sem_orcamento: '#B7791F', sem_gasto: tema.apagado }

const comSinal = (valor: number, texto = formatarMoeda(Math.abs(valor))) => `${valor < 0 ? '−' : ''}${texto}`
const semCifrao = (valor: number) => formatarMoeda(Math.abs(valor)).replace(/^R\$\s*/, '')
const percentualEscrito = (valor: number | null) => (valor === null ? '—' : `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)

function Barra({ percentual, cor }: { percentual: number | null; cor: string }) {
  return (
    <View style={estilos.barra}>
      <View style={[estilos.preenchido, { width: `${Math.min(100, Math.max(0, percentual ?? 0))}%`, backgroundColor: cor }]} />
    </View>
  )
}

function Informacao({ nome, valor, recuo }: { nome: string; valor: string; recuo?: boolean }) {
  return (
    <View style={[ficha.bloco, estilos.informacao, recuo && estilos.recuo]}>
      <Text style={[ficha.detalhe, estilos.nome]}>{nome}</Text>
      <Text style={estilos.valor}>{valor}</Text>
    </View>
  )
}

/** Uma etapa: a situação e a barra; ao tocar, o material, as empreitadas e as diárias. */
function Etapa({ linha }: { linha: LinhaDoComparativo }) {
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} accessibilityLabel={linha.etapa.nome} onPress={() => setAberta((v) => !v)} style={({ pressed }) => [ficha.bloco, estilos.etapa, pressed && { opacity: 0.7 }]}>
        <View style={ficha.linha}>
          <Text style={[ficha.forte, { flex: 1 }]}>{linha.etapa.nome}</Text>
          <Text style={estilos.seta}>{aberta ? '▴' : '▾'}</Text>
        </View>
        <View style={estilos.etiqueta}><Etiqueta texto={ROTULO_GASTO[linha.situacao]} tom={TOM_DO_GASTO[linha.situacao]} /></View>
        <Barra percentual={linha.percentual} cor={COR_DA_BARRA[linha.situacao]} />
        <View style={estilos.par}>
          <Text style={estilos.valor}>{formatarMoeda(linha.realizado)}</Text>
          <Text style={[ficha.detalhe, estilos.de]}>{`de ${formatarMoeda(linha.orcado)} · ${percentualEscrito(linha.percentual)}`}</Text>
        </View>
      </Pressable>
      {aberta ? (
        <View style={estilos.detalhes}>
          <Informacao recuo nome="Material orçado" valor={formatarMoeda(linha.materialOrcado)} />
          <Informacao recuo nome="Material realizado" valor={formatarMoeda(linha.materialRealizado)} />
          <Informacao recuo nome="Empreitada orçada" valor={formatarMoeda(linha.empreitadaOrcada)} />
          <Informacao recuo nome="Empreitada contratada" valor={formatarMoeda(linha.empreitadaContratada)} />
          <Informacao recuo nome="Empreitada paga" valor={formatarMoeda(linha.empreitadaPaga)} />
          <Informacao recuo nome="Diárias orçadas" valor={formatarMoeda(linha.diariaOrcada)} />
          <Informacao recuo nome="Diárias pagas" valor={formatarMoeda(linha.diariaPaga)} />
          <Informacao recuo nome="Diferença" valor={comSinal(linha.diferenca)} />
        </View>
      ) : null}
    </>
  )
}

/** Orçado × realizado da obra na tela, com as formas de enviar o documento (PDF ou texto). */
export function ComparativoDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [explicando, setExplicando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [aviso, setAviso] = useState<{ tom: 'info' | 'erro'; texto: string } | null>(null)
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Orçado × realizado"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId) || !podeVerPedido(base, usuario.id, obraId)) return <SemPermissao />
  const hoje = hojeLocal()
  const c = comparativoDaObra(base, obra.id)

  async function enviarTexto() {
    setAviso(null)
    try {
      if ((await compartilharTexto(textoDoComparativo(base!, obra!, hoje))) === 'copiado') setAviso({ tom: 'info', texto: 'Texto copiado. Cole no WhatsApp ou onde quiser.' })
    } catch {
      setAviso({ tom: 'erro', texto: 'Não foi possível compartilhar.' })
    }
  }

  async function enviarPdf() {
    setAviso(null)
    setGerando(true)
    try {
      await gerarPdf(htmlDoComparativo(base!, obra!, hoje), 'Comparativo orçado e realizado', { verAntes: true })
    } catch {
      setAviso({ tom: 'erro', texto: 'Não foi possível gerar o PDF neste aparelho.' })
    } finally {
      setGerando(false)
    }
  }

  return (
    <Tela
      titulo="Orçado × realizado"
      tituloMenor
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
      rodape={(
        <View style={{ gap: 8 }}>
          {aviso ? <Faixa tom={aviso.tom} texto={aviso.texto} /> : null}
          <View style={estilos.botoes}>
            <View style={estilos.botao}><Botao rotulo={gerando ? 'Gerando…' : 'Enviar PDF'} onPress={() => void enviarPdf()} desabilitado={gerando} testID="enviar-pdf-comparativo" /></View>
            <View style={estilos.botao}><Botao rotulo="Enviar texto" variante="secundario" onPress={() => void enviarTexto()} /></View>
          </View>
        </View>
      )}
    >
      <View style={ficha.folha}>
        <View style={estilos.totais}>
          {[
            { rotulo: 'Orçado', numero: semCifrao(c.orcado), negativo: false },
            { rotulo: 'Realizado', numero: semCifrao(c.realizado), negativo: false },
            { rotulo: 'Saldo', numero: comSinal(c.diferenca, semCifrao(c.diferenca)), negativo: c.diferenca < 0 },
          ].map((item, indice) => (
            <View key={item.rotulo} style={[estilos.total, indice > 0 && estilos.totalSeparado]}>
              <Text style={[estilos.numero, item.negativo && { color: tema.perigo }]} numberOfLines={1} adjustsFontSizeToFit>{item.numero}</Text>
              <Text style={ficha.detalhe}>{item.rotulo}</Text>
            </View>
          ))}
        </View>
        <View style={ficha.bloco}>
          <Barra percentual={c.percentual} cor={c.diferenca < 0 ? tema.perigo : tema.tinta} />
          <Text style={ficha.detalhe}>{c.percentual === null ? 'Ainda não há valor orçado.' : `${percentualEscrito(c.percentual)} do orçado já foi gasto`}</Text>
        </View>

        <SecaoDaFicha titulo="Por etapa" direita="Gasto" />
        {c.linhas.map((linha) => <Etapa key={linha.etapa.id} linha={linha} />)}

        <SecaoDaFicha titulo="Compras de material" />
        <Informacao nome="Comprado" valor={formatarMoeda(c.compras.total)} />
        <Informacao nome="Pago ao fornecedor" valor={formatarMoeda(c.compras.pago)} />
        <Informacao nome="Falta pagar" valor={formatarMoeda(c.compras.aPagar)} />

        <SecaoDaFicha titulo="Fora das etapas" />
        {c.posObra > 0 ? <Informacao nome="Material de pós-obra" valor={formatarMoeda(c.posObra)} /> : null}
        <Informacao nome="Em estoque, não usado" valor={formatarMoeda(c.emEstoque)} />
        <Informacao nome="Orçamento total aprovado" valor={formatarMoeda(c.orcamentoTotal)} />

        <Pressable accessibilityRole="button" accessibilityState={{ expanded: explicando }} onPress={() => setExplicando((v) => !v)} style={ficha.bloco}>
          <Text style={ficha.detalhe}>{`O que entra nesta conta ${explicando ? '▴' : '▾'}`}</Text>
          {explicando ? <Text style={ficha.detalhe}>{NOTA_DO_COMPARATIVO}</Text> : null}
        </Pressable>
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  totais: { flexDirection: 'row', backgroundColor: tema.branco, borderBottomWidth: 1, borderBottomColor: tema.fio },
  total: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center', gap: 2 },
  totalSeparado: { borderLeftWidth: 1, borderLeftColor: tema.fio },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 16, fontVariant: ['tabular-nums'] },
  barra: { height: 6, borderRadius: 3, backgroundColor: '#E9E5DA', overflow: 'hidden' },
  preenchido: { height: 6 },
  etapa: { gap: 6 },
  etiqueta: { flexDirection: 'row' },
  seta: { color: tema.douradoTexto, fontSize: 18 },
  par: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 8 },
  de: { flexShrink: 1 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, fontVariant: ['tabular-nums'] },
  detalhes: { backgroundColor: tema.branco, borderBottomWidth: 1.5, borderBottomColor: tema.primaria },
  informacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  recuo: { paddingLeft: 26 },
  nome: { flex: 1, fontSize: 13 },
  botoes: { flexDirection: 'row', gap: 8 },
  botao: { flex: 1 },
}))
