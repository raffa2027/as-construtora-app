import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Text } from '@/ui/texto'
import { avancoTotal, lancamentosDaObra, ROTULO_SITUACAO_SEMANA, situacaoDaSemana } from '@/domain/avanco'
import { alertasDeDocumentos, ordenarEmAndamento, SECOES_EM_BREVE, textoAlertas } from '@/domain/andamento'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { etapasDaObra, situacaoEtapa } from '@/domain/etapas'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
import { DocumentosDaObra } from '@/telas/DocumentosTelas'
import { hojeLocal } from '@/telas/hoje'
import { Cartao, Faixa, Selo, Tela } from '@/ui/componentes'
import { tema } from '@/ui/tema'

/** Lista das obras em andamento. Usada na tela inicial. */
export function ObrasEmAndamento() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obras = ordenarEmAndamento(obrasVisiveis(base, usuario, perfil))
  const hoje = hojeLocal()
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Obras em andamento</Text>
      {obras.length === 0 ? (
        <Text style={{ color: tema.apagado }}>
          {usuario.administradorGeral
            ? 'Nenhuma obra em andamento. Cadastre uma em Cadastro de obras.'
            : 'Nenhuma obra em andamento vinculada a você. O administrador faz o vínculo em Usuários, no campo Obras em que atua.'}
        </Text>
      ) : null}
      {obras.map((obra) => {
        const alertas = textoAlertas(alertasDeDocumentos(base, obra.id, hoje))
        const verAvanco = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'ver')
        const ultimo = verAvanco ? lancamentosDaObra(base, obra.id)[0] : undefined
        const semana = verAvanco ? situacaoDaSemana(base, obra, hoje) : null
        const avanco = [
          ultimo ? `${formatarNumero(avancoTotal(etapasDaObra(base, obra.id), ultimo.percentuais))}% executado` : '',
          semana && semana !== 'aguardando' ? ROTULO_SITUACAO_SEMANA[semana] : '',
        ]
        return (
          <Cartao
            key={obra.id}
            titulo={obra.nome}
            detalhe={[...avanco, obra.status, obra.cidade, obra.previsaoTermino ? `previsão ${formatarDataIso(obra.previsaoTermino)}` : '', alertas].filter(Boolean).join(' · ')}
            extra="Abrir"
            onPress={() => router.push(`/andamento/${obra.id}`)}
            testID={`obra-andamento-${obra.id}`}
          />
        )
      })}
    </View>
  )
}

/** Tela de uma obra em andamento: tudo da obra num lugar só. */
export function AndamentoObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const unidades = base.unidades.filter((item) => item.obraId === obra.id).length
  const alertas = textoAlertas(alertasDeDocumentos(base, obra.id, hojeLocal()))
  const etapas = etapasDaObra(base, obra.id)
  const atrasadas = etapas.filter((etapa) => situacaoEtapa(etapa, hojeLocal()) === 'atrasada').length
  const verEtapas = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'etapas', 'ver')
  const resumoEtapas = etapas.length
    ? [`${etapas.length} ${etapas.length === 1 ? 'etapa' : 'etapas'}`, atrasadas ? `${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : ''].filter(Boolean).join(' · ')
    : 'Etapas da obra, pesos, prazos e responsáveis.'
  const verAvanco = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'ver')
  const ultimo = lancamentosDaObra(base, obra.id)[0]
  const semana = situacaoDaSemana(base, obra, hojeLocal())
  const resumoAvanco = [
    ultimo ? `${formatarNumero(avancoTotal(etapas, ultimo.percentuais))}% executado` : 'Percentual executado por etapa.',
    semana ? ROTULO_SITUACAO_SEMANA[semana] : '',
  ].filter(Boolean).join(' · ')
  return (
    <Tela titulo={obra.nome} subtitulo={[obra.cidade, obra.uf].filter(Boolean).join(' · ') || 'Obra em andamento'}>
      <Selo texto={obra.status} />
      {alertas ? <Faixa tom="alerta" texto={alertas} /> : null}
      <Cartao
        titulo="Ficha da obra"
        detalhe={`Dados, estrutura e ${unidades} ${unidades === 1 ? 'unidade' : 'unidades'}.`}
        extra="Abrir"
        onPress={() => router.push(`/obras/${obra.id}`)}
        testID="abrir-ficha-obra"
      />
      <DocumentosDaObra obraId={obra.id} />
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700', marginTop: 8 }}>Andamento da obra</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>O que o engenheiro e a equipe lançam no canteiro. As seções marcadas como em breve entram nas próximas etapas.</Text>
      {verAvanco ? (
        <Cartao titulo="Avanço semanal" detalhe={resumoAvanco} extra="Abrir" onPress={() => router.push(`/andamento/${obra.id}/avanco`)} testID="abrir-avanco" />
      ) : null}
      {verEtapas ? (
        <Cartao titulo="Cronograma e etapas" detalhe={resumoEtapas} extra="Abrir" onPress={() => router.push(`/andamento/${obra.id}/cronograma`)} testID="abrir-cronograma" />
      ) : null}
      {SECOES_EM_BREVE.map((secao) => (
        <Cartao key={secao.id} titulo={secao.titulo} detalhe={`${secao.descricao} Etapa ${secao.etapa}.`} extra="Em breve" />
      ))}
    </Tela>
  )
}
