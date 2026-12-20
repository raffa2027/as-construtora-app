import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { avancoPrevisto, avancoTotal, inicioDaSemana, lancamentosDaObra, ROTULO_SITUACAO_SEMANA, situacaoDaSemana } from '@/domain/avanco'
import { alertasDeDocumentos, obrasConcluidas, ordenarEmAndamento, SECOES_EM_BREVE, textoAlertas } from '@/domain/andamento'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { diasComVisita, metaDeVisitas } from '@/domain/diario'
import { etapasDaObra, situacaoEtapa } from '@/domain/etapas'
import { naoLidasDaObra } from '@/domain/conversas'
import { itensDoMenuDaObra } from '@/domain/menu'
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

/** Obras concluídas, recolhidas por padrão. Servem para lançar gastos de pós-obra, acompanhar vendas e contas que continuam depois do encerramento. */
export function ObrasConcluidas() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [aberta, setAberta] = useState(false)
  if (!base || !usuario || !perfil) return null
  const obras = obrasConcluidas(obrasVisiveis(base, usuario, perfil))
  if (obras.length === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => setAberta((valor) => !valor)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} testID="obras-concluidas">
        <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700', flex: 1 }}>{`Obras concluídas (${obras.length})`}</Text>
        <Text style={{ color: tema.tinta, fontSize: 14 }}>{aberta ? '▴' : '▾'}</Text>
      </Pressable>
      {aberta ? obras.map((obra) => (
        <CartaoObra
          key={obra.id}
          nome={obra.nome}
          status={obra.status}
          local={[obra.cidade, obra.uf].filter(Boolean).join(' · ')}
          executado={null}
          rodape={obra.dataRealTermino ? `Concluída em ${formatarDataIso(obra.dataRealTermino)}` : undefined}
          avisos={[]}
          onPress={() => router.push(`/andamento/${obra.id}`)}
          testID={`obra-concluida-${obra.id}`}
        />
      )) : <Text style={{ color: tema.apagado }}>Toque para ver. Dá para lançar gastos de pós-obra, acompanhar vendas e contas.</Text>}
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
  const visitas = `${diasComVisita(base, obra.id, inicioDaSemana(hoje)).length} de ${metaDeVisitas(obra)} visitas nesta semana`
  return (
    <Tela
      compacto
      titulo={obra.nome}
      subtitulo={[obra.cidade, obra.uf].filter(Boolean).join(' · ') || 'Obra em andamento'}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obra.id)} conversas={naoLidasDaObra(base, usuario.id, obra.id)} onAbrir={(item) => router.push(item.rota)} />}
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
