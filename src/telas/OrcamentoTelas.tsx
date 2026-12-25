import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { formatarMoeda } from '@/domain/datas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import {
  complementoEmAndamento, criarComplemento, gruposDaEtapa, orcamentosParaAprovar, podeEditarOrcamento, podeVerOrcamento, resumoDaObra, ROTULO_SITUACAO,
  tituloDoOrcamento, totaisDoOrcamento, type SituacaoDaEtapa,
} from '@/domain/orcamento'
import { obrasVisiveis } from '@/domain/permissoes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta, type Tom } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

const TOM_DO_ORCAMENTO: Record<SituacaoDaEtapa, Tom> = { sem_orcamento: 'neutro', em_elaboracao: 'info', aguardando: 'atencao', aprovado: 'bom', devolvido: 'ruim' }

/** Uma linha da ficha: nome, situação e detalhe à esquerda; o valor à direita. */
function LinhaDoOrcamento({ titulo, situacao, detalhe, valor, onPress, testID }: { titulo: string; situacao: SituacaoDaEtapa; detalhe: string; valor: string; onPress: () => void; testID: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={titulo} onPress={onPress} testID={testID} style={({ pressed }) => [ficha.bloco, ficha.linha, pressed && { opacity: 0.7 }]}>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={ficha.forte}>{titulo}</Text>
        <View style={estilos.etiqueta}><Etiqueta texto={ROTULO_SITUACAO[situacao]} tom={TOM_DO_ORCAMENTO[situacao]} /></View>
        {detalhe ? <Text style={ficha.detalhe}>{detalhe}</Text> : null}
      </View>
      <Text style={estilos.valor}>{valor}</Text>
      <Text style={estilos.seta}>›</Text>
    </Pressable>
  )
}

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
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
      rodape={resumo.etapasOrcadas > 0 ? <Botao rotulo="Ver o orçamento da obra" onPress={() => router.push(`/andamento/${obraId}/orcamento/documento`)} testID="ver-orcamento-obra" /> : undefined}
    >
      <View style={ficha.folha}>
        {aAprovar > 0 ? (
          <View style={[ficha.aviso, ficha.linha]}>
            <Text style={[ficha.texto, { flex: 1 }]}>{`${aAprovar} ${aAprovar === 1 ? 'orçamento aguarda' : 'orçamentos aguardam'} a sua aprovação nesta obra.`}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Ver os orçamentos a aprovar" onPress={() => router.push('/orcamentos/aprovar')} testID="ir-aprovar" hitSlop={8} style={estilos.ver}>
              <Text style={estilos.verTexto}>Ver</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={ficha.bloco}>
          <Text style={estilos.destaque} numberOfLines={1} adjustsFontSizeToFit>{formatarMoeda(resumo.totalAprovado)}</Text>
          <Text style={ficha.detalhe}>Total aprovado · {resumo.etapasOrcadas} de {resumo.etapasTotal} {resumo.etapasTotal === 1 ? 'etapa orçada' : 'etapas orçadas'}</Text>
          {resumo.totalEmAndamento > 0 ? <Text style={ficha.detalhe}>Mais {formatarMoeda(resumo.totalEmAndamento)} em andamento, ainda sem valer.</Text> : null}
        </View>
        {resumo.etapasTotal === 0 ? <View style={ficha.bloco}><Faixa texto="Esta obra ainda não tem etapas. Cadastre as etapas em Cronograma e etapas para orçar." /></View> : <SecaoDaFicha titulo="Por etapa" direita="Aprovado" />}
        {resumo.etapas.map((item) => (
          <LinhaDoOrcamento
            key={item.etapa.id}
            titulo={item.etapa.nome}
            situacao={item.situacao}
            detalhe={[item.grupos.length > 1 ? `${item.grupos.length} orçamentos` : '', item.totalEmAndamento > 0 ? `${formatarMoeda(item.totalEmAndamento)} em andamento` : ''].filter(Boolean).join(' · ')}
            valor={item.totalAprovado > 0 ? formatarMoeda(item.totalAprovado) : '—'}
            onPress={() => router.push(`/andamento/${obraId}/orcamento/${item.etapa.id}`)}
            testID={`orcamento-etapa-${item.etapa.id}`}
          />
        ))}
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
    <Tela
      titulo={etapa.nome}
      subtitulo="Orçamento da etapa"
      subtituloDiscreto
      compacto={false}
      filete
      rodape={grupos.length > 0 ? <Botao rotulo="Ver o orçamento da etapa" onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/documento`)} testID="ver-orcamento-etapa" /> : undefined}
    >
      <View style={ficha.folha}>
        {formulario.erro ? <View style={ficha.bloco}><Faixa tom="erro" texto={formulario.erro} /></View> : null}
        {grupos.length === 0 ? (
          <View style={ficha.bloco}>
            <Faixa texto="Esta etapa ainda não tem orçamento." />
            {podeEditar ? <Botao rotulo="Montar o orçamento" onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/1`)} testID="montar-orcamento" /> : null}
          </View>
        ) : <SecaoDaFicha titulo="Orçamentos da etapa" direita="Valor" />}
        {grupos.map((grupo) => {
          const mostrado = grupo.aberto ?? grupo.vigente
          if (!mostrado) return null
          const detalhe = [
            mostrado.revisao > 1 ? `revisão ${mostrado.revisao}` : '',
            `${mostrado.itens.length} ${mostrado.itens.length === 1 ? 'item' : 'itens'}`,
            mostrado.empreitadas.length ? `${mostrado.empreitadas.length} ${mostrado.empreitadas.length === 1 ? 'empreitada' : 'empreitadas'}` : '',
            grupo.aberto && grupo.vigente ? `aprovado vigente: ${formatarMoeda(totaisDoOrcamento(grupo.vigente).total)}` : '',
          ].filter(Boolean).join(' · ')
          return (
            <LinhaDoOrcamento
              key={grupo.numero}
              titulo={tituloDoOrcamento(grupo.numero)}
              situacao={mostrado.situacao === 'substituido' ? 'aprovado' : mostrado.situacao}
              detalhe={detalhe}
              valor={formatarMoeda(totaisDoOrcamento(mostrado).total)}
              onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/${grupo.numero}`)}
              testID={`orcamento-${grupo.numero}`}
            />
          )
        })}
        {podeEditar && algumAprovado && !complementoAberto ? (
          <View style={ficha.bloco}>
            <Botao rotulo="Novo orçamento complementar" variante="secundario" onPress={() => void complementar()} desabilitado={formulario.salvando} testID="novo-complemento" />
            <Text style={ficha.detalhe}>O complemento só acrescenta itens e é aprovado à parte. Para corrigir algo já aprovado, abra o orçamento e use a revisão.</Text>
          </View>
        ) : null}
        {podeEditar && algumAprovado && complementoAberto ? <View style={ficha.bloco}><Text style={ficha.detalhe}>{tituloDoOrcamento(complementoAberto.numero)} está em andamento. Termine ou descarte esse para criar outro complemento.</Text></View> : null}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  destaque: { ...tipografia.titulo, color: tema.tinta, fontSize: 26 },
  etiqueta: { flexDirection: 'row' },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, fontVariant: ['tabular-nums'] },
  seta: { color: tema.douradoTexto, fontSize: 20 },
  ver: { borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 6 },
  verTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
}))
