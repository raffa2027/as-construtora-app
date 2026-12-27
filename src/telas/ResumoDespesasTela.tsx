import { useBaseDaEmpresa, useNomeDaEmpresaEscolhida } from '@/telas/SeletorDeEmpresa'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { AbasDeDespesas } from '@/telas/AbasDeDespesas'
import { useRouter } from 'expo-router'
import { semGritar } from '@/domain/nomes'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { gerarPdf } from '@/dados/pdf'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { semCustosDeVenda } from '@/domain/custosDeVenda'
import { formatarNumero } from '@/domain/datas'
import { nomeDoMes } from '@/domain/despesas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { obrasVisiveis } from '@/domain/permissoes'
import { htmlDoResumo, resumoDeDespesas } from '@/domain/resumoDespesas'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Resumo do que foi gasto, por grupo e categoria, de uma obra (ou da empresa, com `obraId` nulo). Só o administrador. */
export function ResumoDespesasTela({ obraId }: { obraId: string | null }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [mes, setMes] = useState('')
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const daEmpresa = useBaseDaEmpresa()
  const empresa = useNomeDaEmpresaEscolhida()
  if (!base || !daEmpresa || !usuario || !perfil) return null
  if (!podeGerirCategorias(base, usuario.id)) return <SemPermissao />
  const obra = obraId ? obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId) : null
  if (obraId && !obra) return <Tela titulo="Resumo de despesas"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  // Os custos de venda são vistos em Vendas.
  const daObra = semCustosDeVenda(obraId ? base : daEmpresa, obraId)
  const resumo = resumoDeDespesas(daObra, obraId, mes)
  const posicao = resumo.meses.indexOf(mes)
  const anterior = () => setMes(posicao > 0 ? resumo.meses[posicao - 1]! : posicao === -1 ? (resumo.meses.at(-1) ?? '') : mes)
  const proximo = () => setMes(posicao >= 0 && posicao < resumo.meses.length - 1 ? resumo.meses[posicao + 1]! : posicao === -1 ? (resumo.meses[0] ?? '') : mes)
  const comAPagar = resumo.aPagar > 0

  async function gerar() {
    setErro(null)
    setGerando(true)
    try {
      await gerarPdf(htmlDoResumo(daObra, obraId, mes, hojeLocal()), obraId ? 'Resumo de despesas' : 'Despesas administrativas')
    } catch {
      setErro('Não foi possível gerar o PDF neste aparelho.')
    } finally {
      setGerando(false)
    }
  }

  return (
    <Tela
      titulo={obraId ? 'Resumo de despesas' : 'Despesas administrativas'}
      subtitulo={obra ? semGritar(obra.nome) : empresa || 'Empresa'}
      tituloMenor subtituloDiscreto compacto={false} filete
      lateral={obraId ? <MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} /> : undefined}
    >
      <View style={{ gap: 8 }}>
        <AbasDeDespesas ativa="resumo" obraId={obraId} />
        <View style={estilos.bloco}>
          {resumo.meses.length > 0 ? (
            <View style={estilos.navegadorMes}>
              <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={anterior} disabled={posicao === 0} hitSlop={8} style={[estilos.seta, posicao === 0 && estilos.setaOff]}><Text style={estilos.setaTexto}>‹</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Ver o acumulado" onPress={() => setMes('')} style={{ flex: 1 }}>
                <Text style={estilos.nomeMes}>{mes ? nomeDoMes(mes) : 'Todos os meses'}</Text>
                {mes ? <Text style={estilos.mesDica}>toque para ver todos</Text> : null}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={proximo} disabled={posicao === resumo.meses.length - 1} hitSlop={8} style={[estilos.seta, posicao === resumo.meses.length - 1 && estilos.setaOff]}><Text style={estilos.setaTexto}>›</Text></Pressable>
            </View>
          ) : null}
          <Total rotulo="Pago" valor={resumo.pago} />
          <Total rotulo="A pagar" valor={resumo.aPagar} />
          <Total rotulo="Total" valor={resumo.pago + resumo.aPagar} destaque />
          {resumo.posObra.pago + resumo.posObra.aPagar > 0 ? <Total rotulo="Dos quais, pós-obra" valor={resumo.posObra.pago + resumo.posObra.aPagar} /> : null}
        </View>
        {resumo.grupos.length === 0 ? <Faixa texto="Nenhuma despesa neste período." /> : (
          <View style={estilos.titulos}>
            <Text style={[estilos.titulo, { flex: 1 }]}>Grupo e categoria</Text>
            <Text style={[estilos.titulo, estilos.coluna]}>Pago</Text>
            {comAPagar ? <Text style={[estilos.titulo, estilos.coluna]}>A pagar</Text> : null}
          </View>
        )}
        {resumo.grupos.map((grupo) => (
          <View key={grupo.grupoId} style={estilos.bloco}>
            <View style={estilos.cabecalho}>
              <Text style={[estilos.nomeGrupo, { flex: 1 }]}>{grupo.nome}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[estilos.valorGrupo, estilos.coluna]}>{formatarNumero(grupo.pago)}</Text>
              {comAPagar ? <Text numberOfLines={1} adjustsFontSizeToFit style={[estilos.valorGrupo, estilos.coluna]}>{formatarNumero(grupo.aPagar)}</Text> : null}
            </View>
            {grupo.categorias.map((categoria) => (
              <View key={categoria.categoriaId} style={estilos.linha}>
                <Text style={[estilos.nomeCategoria, { flex: 1 }]}>{categoria.nome}</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[estilos.valorCategoria, estilos.coluna]}>{formatarNumero(categoria.pago)}</Text>
                {comAPagar ? <Text numberOfLines={1} adjustsFontSizeToFit style={[estilos.valorCategoria, estilos.coluna]}>{formatarNumero(categoria.aPagar)}</Text> : null}
              </View>
            ))}
          </View>
        ))}
        {erro ? <Faixa tom="erro" texto={erro} /> : null}
        <Botao rotulo={gerando ? 'Gerando…' : 'Visualizar PDF'} onPress={() => void gerar()} desabilitado={gerando} testID="gerar-pdf-resumo" />
        <Text style={estilos.detalhe}>
          {obraId ? 'Despesas pelo mês de referência, mão de obra pelo pagamento (a que falta pagar, pelo mês previsto) e material pela entrega.' : 'Despesas da empresa pelo mês de referência.'}
        </Text>
      </View>
    </Tela>
  )
}

function Total({ rotulo, valor, destaque }: { rotulo: string; valor: number; destaque?: boolean }) {
  return (
    <View style={[estilos.total, destaque && estilos.totalDestaque]}>
      <Text style={destaque ? estilos.nomeGrupo : estilos.nomeCategoria}>{rotulo}</Text>
      <Text style={estilos.nomeGrupo}>{formatarNumero(valor)}</Text>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.douradoFundo, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  total: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6 },
  totalDestaque: { backgroundColor: tema.fio, paddingVertical: 8 },
  titulos: { flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  titulo: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  coluna: { width: 76, textAlign: 'right' },
  bloco: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: tema.fundo },
  nomeGrupo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  valorGrupo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 18, paddingRight: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: tema.borda },
  nomeCategoria: { ...tipografia.texto, color: tema.tinta, fontSize: 14 },
  valorCategoria: { ...tipografia.texto, color: tema.tinta, fontSize: 14 },
}))
