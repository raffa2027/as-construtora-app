import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Text } from '@/ui/texto'
import { avancoPrevisto, avancoTotal, inicioDaSemana, lancamentosDaObra, ROTULO_SITUACAO_SEMANA, situacaoDaSemana } from '@/domain/avanco'
import { alertasDeDocumentos, ordenarEmAndamento, SECOES_EM_BREVE, textoAlertas } from '@/domain/andamento'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { diasComVisita, metaDeVisitas } from '@/domain/diario'
import { etapasDaObra, situacaoEtapa } from '@/domain/etapas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { orcamentosParaAprovar, podeVerOrcamento, resumoDaObra } from '@/domain/orcamento'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
import { EncerramentoDaObra } from '@/telas/EncerramentoTela'
import { hojeLocal } from '@/telas/hoje'
import { Cartao, Faixa, Selo, Tela } from '@/ui/componentes'
import { CartaoObra, type Tom } from '@/ui/lista'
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
        const documentos = alertasDeDocumentos(base, obra.id, hoje)
        const verAvanco = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'ver')
        const etapas = etapasDaObra(base, obra.id)
        const ultimo = verAvanco ? lancamentosDaObra(base, obra.id)[0] : undefined
        const semana = verAvanco ? situacaoDaSemana(base, obra, hoje) : null
        const atrasadas = etapas.filter((etapa) => situacaoEtapa(etapa, hoje) === 'atrasada').length
        const avisos: { texto: string; tom: Tom }[] = []
        if (semana === 'pendente') avisos.push({ texto: ROTULO_SITUACAO_SEMANA.pendente, tom: 'ruim' })
        if (semana === 'hoje') avisos.push({ texto: ROTULO_SITUACAO_SEMANA.hoje, tom: 'atencao' })
        if (atrasadas) avisos.push({ texto: `${atrasadas} ${atrasadas === 1 ? 'etapa atrasada' : 'etapas atrasadas'}`, tom: 'ruim' })
        if (documentos.vencidos) avisos.push({ texto: textoAlertas({ vencidos: documentos.vencidos, avisar: 0 }), tom: 'ruim' })
        if (documentos.avisar) avisos.push({ texto: textoAlertas({ vencidos: 0, avisar: documentos.avisar }), tom: 'atencao' })
        if (obra.status === 'EM EXECUÇÃO' && pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', 'ver')) {
          const feitas = diasComVisita(base, obra.id, inicioDaSemana(hoje)).length
          const meta = metaDeVisitas(obra)
          avisos.unshift({ texto: `${feitas} de ${meta} visitas`, tom: feitas >= meta ? 'bom' : 'info' })
        }
        return (
          <CartaoObra
            key={obra.id}
            nome={obra.nome}
            status={obra.status}
            local={[obra.cidade, obra.uf].filter(Boolean).join(' · ')}
            executado={ultimo ? avancoTotal(etapas, ultimo.percentuais) : null}
            rodape={obra.previsaoTermino ? `Previsão de término ${formatarDataIso(obra.previsaoTermino)}` : undefined}
            avisos={avisos}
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
  const verDiario = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', 'ver')
  const verOrcamento = podeVerOrcamento(base, usuario.id, obra.id)
  const orcamento = verOrcamento ? resumoDaObra(base, obra.id) : null
  const aAprovar = verOrcamento ? orcamentosParaAprovar(base, usuario.id).filter((item) => item.obraId === obra.id).length : 0
  const resumoOrcamento = orcamento
    ? [
        orcamento.etapasTotal === 0 ? 'Sem etapas cadastradas' : `${orcamento.etapasOrcadas} de ${orcamento.etapasTotal} ${orcamento.etapasTotal === 1 ? 'etapa orçada' : 'etapas orçadas'}`,
        orcamento.totalAprovado > 0 ? `${formatarMoeda(orcamento.totalAprovado)} aprovado` : '',
        aAprovar > 0 ? `${aAprovar} aguardando sua aprovação` : '',
      ].filter(Boolean).join(' · ')
    : ''
  const visitas = `${diasComVisita(base, obra.id, inicioDaSemana(hoje)).length} de ${metaDeVisitas(obra)} visitas nesta semana`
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
          <View style={{ height: 8, borderRadius: 4, backgroundColor: tema.suave }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: executado >= 100 ? tema.sucesso : tema.primaria, width: `${Math.min(100, executado)}%` }} />
          </View>
        </>
      ) : null}
      {verDiario ? <Cartao titulo="Diário de obra" detalhe={visitas} extra="Abrir" onPress={() => router.push(`/andamento/${obra.id}/diario`)} testID="abrir-diario" /> : null}
      {verOrcamento ? <Cartao titulo="Orçamentos" detalhe={resumoOrcamento} extra="Abrir" onPress={() => router.push(`/andamento/${obra.id}/orcamento`)} testID="abrir-orcamento" /> : null}
      <EncerramentoDaObra obraId={obra.id} />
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
