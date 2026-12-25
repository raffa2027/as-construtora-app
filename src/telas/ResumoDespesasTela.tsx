import { estilosDoTema } from '@/ui/estilosDoTema'
import { AbasDeDespesas } from '@/telas/AbasDeDespesas'
import { useRouter } from 'expo-router'
import { semGritar } from '@/domain/nomes'
import { createElement, useState } from 'react'
import { Platform, Pressable, View, useWindowDimensions } from 'react-native'
import { WebView } from 'react-native-webview'
import { gerarPdf } from '@/dados/pdf'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { formatarMoeda } from '@/domain/datas'
import { nomeDoMes } from '@/domain/despesas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { obrasVisiveis } from '@/domain/permissoes'
import { htmlDoResumo, resumoDeDespesas } from '@/domain/resumoDespesas'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { Filtros } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Resumo do que foi gasto, por grupo e categoria, de uma obra (ou da empresa, com `obraId` nulo). Só o administrador. */
export function ResumoDespesasTela({ obraId }: { obraId: string | null }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [mes, setMes] = useState('')
  const [gerando, setGerando] = useState(false)
  const [visao, setVisao] = useState<'resumo' | 'relatorio'>('resumo')
  const { height } = useWindowDimensions()
  const [erro, setErro] = useState<string | null>(null)
  if (!base || !usuario || !perfil) return null
  if (!podeGerirCategorias(base, usuario.id)) return <SemPermissao />
  const obra = obraId ? obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId) : null
  if (obraId && !obra) return <Tela titulo="Resumo de despesas"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const resumo = resumoDeDespesas(base, obraId, mes)
  const posicao = resumo.meses.indexOf(mes)
  const anterior = () => setMes(posicao > 0 ? resumo.meses[posicao - 1]! : posicao === -1 ? (resumo.meses.at(-1) ?? '') : mes)
  const proximo = () => setMes(posicao >= 0 && posicao < resumo.meses.length - 1 ? resumo.meses[posicao + 1]! : posicao === -1 ? (resumo.meses[0] ?? '') : mes)
  const comAPagar = resumo.aPagar > 0
  const html = htmlDoResumo(base, obraId, mes, hojeLocal())

  async function gerar() {
    setErro(null)
    setGerando(true)
    try {
      await gerarPdf(html, obraId ? 'Resumo de despesas' : 'Despesas administrativas')
    } catch {
      setErro('Não foi possível gerar o PDF neste aparelho.')
    } finally {
      setGerando(false)
    }
  }

  return (
    <Tela
      titulo={obraId ? 'Resumo de despesas' : 'Despesas administrativas'}
      subtitulo={obra ? semGritar(obra.nome) : 'Empresa'}
      tituloMenor subtituloDiscreto compacto={false} filete
      lateral={obraId ? <MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} /> : undefined}
    >
      <View style={{ gap: 10 }}>
        <AbasDeDespesas ativa="resumo" obraId={obraId} />
        <Text style={estilos.detalhe}>
          {obraId ? 'Despesas pelo mês de referência, mão de obra pelo mês do pagamento (a que falta pagar, pelo mês previsto) e material pelo mês da entrega.' : 'Despesas da empresa pelo mês de referência.'}
        </Text>
        {resumo.meses.length > 0 ? (
          <View style={estilos.navegadorMes}>
            <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={anterior} disabled={posicao === 0} hitSlop={8} style={[estilos.seta, posicao === 0 && estilos.setaOff]}><Text style={estilos.setaTexto}>‹</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Ver o acumulado" onPress={() => setMes('')} style={{ flex: 1 }}>
              <Text style={estilos.nomeMes}>{mes ? `Mês: ${nomeDoMes(mes)}` : 'Acumulado de todos os meses'}</Text>
              {mes ? <Text style={estilos.mesDica}>toque para ver o acumulado</Text> : null}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={proximo} disabled={posicao === resumo.meses.length - 1} hitSlop={8} style={[estilos.seta, posicao === resumo.meses.length - 1 && estilos.setaOff]}><Text style={estilos.setaTexto}>›</Text></Pressable>
          </View>
        ) : null}
        <Filtros valor={visao} onChange={(valor) => setVisao(valor as 'resumo' | 'relatorio')} opcoes={[{ valor: 'resumo', nome: 'Resumo' }, { valor: 'relatorio', nome: 'Relatório (como no PDF)' }]} />
        {visao === 'relatorio' ? (
          <View style={[estilos.folha, { height: Math.max(420, height - 420) }]}>
            {Platform.OS === 'web'
              ? createElement('iframe', { srcDoc: html, style: { width: '100%', height: '100%', border: 'none' }, title: 'Relatório de despesas' })
              : <WebView originWhitelist={['*']} source={{ html }} style={{ flex: 1 }} scalesPageToFit />}
          </View>
        ) : (
        <>
        <View style={estilos.cartoes}>
          <View style={estilos.cartao}><Text style={estilos.cartaoRotulo}>Pago</Text><Text style={estilos.cartaoValor}>{formatarMoeda(resumo.pago)}</Text></View>
          {comAPagar ? <View style={estilos.cartao}><Text style={estilos.cartaoRotulo}>A pagar</Text><Text style={estilos.cartaoValor}>{formatarMoeda(resumo.aPagar)}</Text></View> : null}
          {resumo.posObra.pago + resumo.posObra.aPagar > 0 ? <View style={estilos.cartao}><Text style={estilos.cartaoRotulo}>Pós-obra</Text><Text style={estilos.cartaoValor}>{formatarMoeda(resumo.posObra.pago + resumo.posObra.aPagar)}</Text></View> : null}
        </View>
        {resumo.grupos.length === 0 ? <Faixa texto="Nenhuma despesa neste período." /> : null}
        {resumo.grupos.map((grupo) => (
          <View key={grupo.grupoId} style={estilos.bloco}>
            <View style={estilos.cabecalho}>
              <Text style={[estilos.nomeGrupo, { flex: 1 }]}>{grupo.nome}</Text>
              <Text style={estilos.valorGrupo}>{formatarMoeda(grupo.pago)}</Text>
              {comAPagar ? <Text style={[estilos.valorGrupo, estilos.colunaAPagar]}>{formatarMoeda(grupo.aPagar)}</Text> : null}
            </View>
            {grupo.categorias.map((categoria) => (
              <View key={categoria.categoriaId} style={estilos.linha}>
                <Text style={[estilos.nomeCategoria, { flex: 1 }]}>{categoria.nome}</Text>
                <Text style={estilos.valorCategoria}>{formatarMoeda(categoria.pago)}</Text>
                {comAPagar ? <Text style={[estilos.valorCategoria, estilos.colunaAPagar]}>{formatarMoeda(categoria.aPagar)}</Text> : null}
              </View>
            ))}
          </View>
        ))}
        {comAPagar ? <Text style={estilos.detalhe}>Primeira coluna: pago. Segunda: a pagar (contas ainda sem baixa).</Text> : null}
        </>
        )}
        {erro ? <Faixa tom="erro" texto={erro} /> : null}
        <Botao rotulo={gerando ? 'Gerando…' : 'Gerar PDF do relatório'} onPress={() => void gerar()} desabilitado={gerando} testID="gerar-pdf-resumo" />
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  folha: { borderWidth: 1, borderColor: '#d8d8d8', borderRadius: 8, overflow: 'hidden', backgroundColor: '#ffffff' },
  cartoes: { flexDirection: 'row', gap: 8 },
  cartao: { flex: 1, backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, padding: 10, gap: 2 },
  cartaoRotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  cartaoValor: { ...tipografia.titulo, color: tema.tinta, fontSize: 18 },
  bloco: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: tema.fundo },
  nomeGrupo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  valorGrupo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 22, paddingRight: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: tema.borda },
  nomeCategoria: { ...tipografia.texto, color: tema.tinta, fontSize: 14 },
  valorCategoria: { ...tipografia.texto, color: tema.tinta, fontSize: 14 },
  colunaAPagar: { minWidth: 86, textAlign: 'right' },
}))
