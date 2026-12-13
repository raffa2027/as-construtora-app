import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { formatarMoeda } from '@/domain/datas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { relogioReal } from '@/domain/operacoes'
import {
  complementoEmAndamento, criarComplemento, gruposDaEtapa, orcamentosParaAprovar, podeEditarOrcamento, podeVerOrcamento, resumoDaObra, ROTULO_SITUACAO,
  tituloDoOrcamento, totaisDoOrcamento,
} from '@/domain/orcamento'
import { obrasVisiveis } from '@/domain/permissoes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Cartao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Orçamento da obra: uma linha por etapa, com a situação e o total aprovado. */
export function OrcamentoDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  const resumo = resumoDaObra(base, obraId)
  const aAprovar = orcamentosParaAprovar(base, usuario.id).filter((item) => item.obraId === obraId).length
  return (
    <Tela
      titulo="Orçamentos"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 12 }}>
        <View style={estilos.cartao}>
          <Text style={estilos.destaque}>{formatarMoeda(resumo.totalAprovado)}</Text>
          <Text style={estilos.detalhe}>Total aprovado · {resumo.etapasOrcadas} de {resumo.etapasTotal} {resumo.etapasTotal === 1 ? 'etapa orçada' : 'etapas orçadas'}</Text>
          {resumo.totalEmAndamento > 0 ? <Text style={estilos.detalhe}>Mais {formatarMoeda(resumo.totalEmAndamento)} em andamento, ainda sem valer.</Text> : null}
        </View>
        {aAprovar > 0 ? (
          <>
            <Faixa tom="info" texto={`${aAprovar} ${aAprovar === 1 ? 'orçamento aguarda' : 'orçamentos aguardam'} a sua aprovação nesta obra.`} />
            <Botao rotulo="Ver os orçamentos a aprovar" onPress={() => router.push('/orcamentos/aprovar')} testID="ir-aprovar" />
          </>
        ) : null}
        {resumo.etapasOrcadas > 0 ? <Botao rotulo="Ver o orçamento da obra" onPress={() => router.push(`/andamento/${obraId}/orcamento/documento`)} testID="ver-orcamento-obra" /> : null}
        {resumo.etapasTotal === 0 ? <Faixa texto="Esta obra ainda não tem etapas. Cadastre as etapas em Cronograma e etapas para orçar." /> : null}
        {resumo.etapas.map((item) => {
          const orcamentos = item.grupos.length
          const detalhe = [
            ROTULO_SITUACAO[item.situacao],
            orcamentos > 1 ? `${orcamentos} orçamentos` : '',
            item.totalEmAndamento > 0 ? `${formatarMoeda(item.totalEmAndamento)} em andamento` : '',
          ].filter(Boolean).join(' · ')
          return (
            <Cartao
              key={item.etapa.id}
              titulo={item.etapa.nome}
              detalhe={detalhe}
              extra={item.totalAprovado > 0 ? formatarMoeda(item.totalAprovado) : 'Abrir'}
              onPress={() => router.push(`/andamento/${obraId}/orcamento/${item.etapa.id}`)}
              testID={`orcamento-etapa-${item.etapa.id}`}
            />
          )
        })}
      </View>
    </Tela>
  )
}

/** Os orçamentos de uma etapa: o original e os complementos, com a situação de cada um. */
export function OrcamentoDaEtapa({ obraId, etapaId }: { obraId: string; etapaId: string }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  if (!base || !usuario) return null
  const etapa = base.etapas.find((item) => item.id === etapaId && item.obraId === obraId)
  if (!etapa) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Etapa não encontrada." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  const podeEditar = podeEditarOrcamento(base, usuario.id, obraId)
  const grupos = gruposDaEtapa(base, etapaId)
  const algumAprovado = grupos.some((item) => item.vigente)
  const complementoAberto = complementoEmAndamento(base, etapaId)

  async function complementar() {
    const resultado = criarComplemento(base!, usuario!.id, etapaId, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) {
      const criado = resultado.base.orcamentos.find((item) => item.id === resultado.id)
      if (criado) router.push(`/andamento/${obraId}/orcamento/${etapaId}/${criado.numero}`)
    }
  }

  return (
    <Tela titulo={etapa.nome} subtitulo="Orçamento da etapa">
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {grupos.length === 0 ? (
          <>
            <Faixa texto="Esta etapa ainda não tem orçamento." />
            {podeEditar ? <Botao rotulo="Montar o orçamento" onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/1`)} testID="montar-orcamento" /> : null}
          </>
        ) : null}
        {grupos.map((grupo) => {
          const mostrado = grupo.aberto ?? grupo.vigente
          if (!mostrado) return null
          const totais = totaisDoOrcamento(mostrado)
          const detalhe = [
            ROTULO_SITUACAO[mostrado.situacao],
            mostrado.revisao > 1 ? `revisão ${mostrado.revisao}` : '',
            `${mostrado.itens.length} ${mostrado.itens.length === 1 ? 'item' : 'itens'}`,
            mostrado.empreitadas.length ? `${mostrado.empreitadas.length} ${mostrado.empreitadas.length === 1 ? 'empreitada' : 'empreitadas'}` : '',
            grupo.aberto && grupo.vigente ? `aprovado vigente: ${formatarMoeda(totaisDoOrcamento(grupo.vigente).total)}` : '',
          ].filter(Boolean).join(' · ')
          return (
            <Cartao
              key={grupo.numero}
              titulo={tituloDoOrcamento(grupo.numero)}
              detalhe={detalhe}
              extra={formatarMoeda(totais.total)}
              onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/${grupo.numero}`)}
              testID={`orcamento-${grupo.numero}`}
            />
          )
        })}
        {grupos.length > 0 ? <Botao rotulo="Ver o orçamento da etapa" onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/documento`)} testID="ver-orcamento-etapa" /> : null}
        {podeEditar && algumAprovado && !complementoAberto ? <Botao rotulo="Novo orçamento complementar" variante="secundario" onPress={() => void complementar()} desabilitado={formulario.salvando} testID="novo-complemento" /> : null}
        {podeEditar && algumAprovado && complementoAberto ? <Text style={estilos.detalhe}>{tituloDoOrcamento(complementoAberto.numero)} está em andamento. Termine ou descarte esse para criar outro complemento.</Text> : null}
        {podeEditar && algumAprovado && !complementoAberto ? <Text style={estilos.detalhe}>O complemento só acrescenta itens e é aprovado à parte. Para corrigir algo já aprovado, abra o orçamento e use a revisão.</Text> : null}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 6 },
  destaque: { ...tipografia.titulo, color: tema.tinta, fontSize: 26 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  valor: { ...tipografia.textoNegrito, color: tema.tinta, fontSize: 14 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda, marginVertical: 2 },
})
