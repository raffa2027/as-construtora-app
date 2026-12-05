import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Text } from '@/ui/texto'
import { avancoPrevisto, avancoTotal, lancamentosDaObra, ROTULO_SITUACAO_SEMANA, situacaoDaSemana } from '@/domain/avanco'
import { alertasDeDocumentos, ordenarEmAndamento, SECOES_EM_BREVE, textoAlertas } from '@/domain/andamento'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { etapasDaObra, situacaoEtapa } from '@/domain/etapas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
import { hojeLocal } from '@/telas/hoje'
import { Cartao, Faixa, Selo, Tela } from '@/ui/componentes'
import { MenuLateral } from '@/ui/menuLateral'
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

/** Tela de uma obra em andamento: menu da obra à esquerda e o andamento no centro. */
export function AndamentoObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const hoje = hojeLocal()
  const alertas = textoAlertas(alertasDeDocumentos(base, obra.id, hoje))
  const etapas = etapasDaObra(base, obra.id)
  const atrasadas = etapas.filter((etapa) => situacaoEtapa(etapa, hoje) === 'atrasada').length
  const verAvanco = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'ver')
  const ultimo = lancamentosDaObra(base, obra.id)[0]
  const executado = ultimo ? avancoTotal(etapas, ultimo.percentuais) : 0
  const previsto = avancoPrevisto(etapas, hoje)
  const semana = situacaoDaSemana(base, obra, hoje)
  const resumoAvanco = [
    `${formatarNumero(executado)}% executado`,
    previsto === null ? '' : `previsto ${formatarNumero(previsto)}%`,
    semana ? ROTULO_SITUACAO_SEMANA[semana] : '',
  ].filter(Boolean).join(' · ')
  const diario = SECOES_EM_BREVE.find((secao) => secao.id === 'diario')!
  return (
    <Tela
      titulo={obra.nome}
      subtitulo={[obra.cidade, obra.uf].filter(Boolean).join(' · ') || 'Obra em andamento'}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obra.id)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <Selo texto={obra.status} />
      {alertas ? <Faixa tom="alerta" texto={alertas} /> : null}
      {atrasadas ? <Faixa tom="alerta" texto={`${atrasadas} ${atrasadas === 1 ? 'etapa atrasada' : 'etapas atrasadas'} no cronograma.`} /> : null}
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Andamento da obra</Text>
      {verAvanco ? (
        <>
          <Cartao titulo="Avanço semanal" detalhe={resumoAvanco} extra="Abrir" onPress={() => router.push(`/andamento/${obra.id}/avanco`)} testID="abrir-avanco" />
          <View style={{ height: 10, borderRadius: 5, backgroundColor: tema.suave }}>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: tema.primaria, width: `${Math.min(100, executado)}%` }} />
          </View>
        </>
      ) : null}
      <Cartao titulo={diario.titulo} detalhe={diario.descricao} extra="Em breve" />
    </Tela>
  )
}

/** Seção da obra que ainda vai ser construída. */
export function SecaoEmBreve({ obraId, secao }: { obraId: string; secao: string }) {
  const { base } = useSessao()
  const dados = SECOES_EM_BREVE.find((item) => item.id === secao)
  return (
    <Tela titulo={dados?.titulo ?? 'Em breve'} subtitulo={base?.obras.find((item) => item.id === obraId)?.nome}>
      <Faixa texto={dados ? `${dados.descricao} Entra na etapa ${dados.etapa}. Por enquanto esta tela não lança dados.` : 'Esta seção ainda vai ser construída.'} />
    </Tela>
  )
}
