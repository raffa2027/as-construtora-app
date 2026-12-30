import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { avancoPrevisto, avancoTotal, inicioDaSemana, lancamentosDaObra, ROTULO_SITUACAO_SEMANA, situacaoDaSemana } from '@/domain/avanco'
import { alertasDeDocumentos, obrasConcluidas, ordenarEmAndamento, SECOES_EM_BREVE, textoAlertas } from '@/domain/andamento'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { diasComVisita, metaDeVisitas } from '@/domain/diario'
import { etapasDaObra, situacaoEtapa } from '@/domain/etapas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { obraConcluida, type Obra } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { EncerramentoDaObra } from '@/telas/EncerramentoTela'
import { hojeLocal } from '@/telas/hoje'
import { QuadroDeVendas, ResumoCompactoDeVendas } from '@/telas/QuadroDeVendas'
import { useObrasDaEmpresa } from '@/telas/SeletorDeEmpresa'
import { Faixa, Tela } from '@/ui/componentes'
import { ficha } from '@/ui/ficha'
import { Etiqueta, STATUS_DA_OBRA, type Tom } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Anel, QuadroDoPainel } from '@/ui/painelDaObra'
import { tema, tipografia } from '@/ui/tema'

type AbaDoInicio = 'andamento' | 'em_venda' | 'finalizadas'

/** As obras da tela inicial, em três abas. Sempre abre nas obras em andamento, que são a prioridade. */
export function ObrasDoInicio() {
  const { base, usuario, perfil } = useSessao()
  const [aba, setAba] = useState<AbaDoInicio>('andamento')
  const daEmpresa = useObrasDaEmpresa(usuario, base && usuario && perfil ? obrasVisiveis(base, usuario, perfil) : [])
  if (!base || !usuario || !perfil) return null
  const concluidas = obrasConcluidas(daEmpresa)
  const emAndamento = ordenarEmAndamento(daEmpresa)
  const emVenda = concluidas.filter((obra) => obra.status !== 'EMPREENDIMENTO FINALIZADO')
  const finalizadas = concluidas.filter((obra) => obra.status === 'EMPREENDIMENTO FINALIZADO')
  const abas: { chave: AbaDoInicio; nome: string; total: number }[] = [
    { chave: 'andamento', nome: 'Andamento', total: emAndamento.length },
    { chave: 'em_venda', nome: 'Em venda', total: emVenda.length },
    { chave: 'finalizadas', nome: 'Finalizadas', total: finalizadas.length },
  ]
  return (
    <View style={{ gap: 8 }}>
      <View style={estilos.abas}>
        {abas.map((item) => (
          <Pressable key={item.chave} accessibilityRole="tab" accessibilityState={{ selected: aba === item.chave }} accessibilityLabel={`${item.nome}, ${item.total}`} testID={`aba-${item.chave}`} onPress={() => setAba(item.chave)} style={[estilos.aba, aba === item.chave && estilos.abaMarcada]}>
            <Text style={[estilos.abaTexto, aba === item.chave && estilos.abaTextoMarcado]} numberOfLines={1} adjustsFontSizeToFit>{`${item.nome} ${item.total}`}</Text>
          </Pressable>
        ))}
      </View>
      {aba === 'andamento' ? <ObrasEmAndamento obras={emAndamento} /> : null}
      {aba === 'em_venda' ? <ObrasEmVenda obras={emVenda} /> : null}
      {aba === 'finalizadas' ? <ObrasFinalizadas obras={finalizadas} /> : null}
    </View>
  )
}

function ObrasEmAndamento({ obras }: { obras: Obra[] }) {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const hoje = hojeLocal()
  return (
    <View style={{ gap: 8 }}>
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
          <QuadroDoPainel key={obra.id} rotulo={`${obra.nome}, ${STATUS_DA_OBRA[obra.status].nome}`} onPress={() => router.push(`/andamento/${obra.id}`)} testID={`obra-andamento-${obra.id}`} style={estilos.cartao}>
            {verAvanco ? <Anel valor={ultimo ? avancoTotal(etapas, ultimo.percentuais) : 0} previsto={avancoPrevisto(etapas, hoje)} tamanho={60} /> : null}
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={estilos.nome}>{semGritar(obra.nome)}</Text>
              <Text style={ficha.detalhe}>{[[semGritar(obra.cidade), obra.uf].filter(Boolean).join(' · '), obra.previsaoTermino ? `término ${formatarDataIso(obra.previsaoTermino)}` : ''].filter(Boolean).join(' · ')}</Text>
              {avisos.length || obra.status !== 'EM EXECUÇÃO' ? (
                <View style={estilos.avisos}>
                  {obra.status !== 'EM EXECUÇÃO' ? <Etiqueta texto={STATUS_DA_OBRA[obra.status].nome} tom={STATUS_DA_OBRA[obra.status].tom} /> : null}
                  {avisos.map((aviso) => <Etiqueta key={aviso.texto} texto={aviso.texto} tom={aviso.tom} />)}
                </View>
              ) : null}
            </View>
          </QuadroDoPainel>
        )
      })}
    </View>
  )
}

const localDaConcluida = (obra: Obra) => [[semGritar(obra.cidade), obra.uf].filter(Boolean).join(' · '), obra.dataRealTermino ? `concluída em ${formatarDataIso(obra.dataRealTermino)}` : STATUS_DA_OBRA[obra.status].nome].filter(Boolean).join(' · ')

/** Obras concluídas e ainda não finalizadas, com o resumo das vendas, que passam a ser o principal. */
function ObrasEmVenda({ obras }: { obras: Obra[] }) {
  const router = useRouter()
  if (obras.length === 0) return <Text style={{ color: tema.apagado }}>Nenhuma obra concluída aguardando venda.</Text>
  return (
    <View style={{ gap: 8 }}>
      {obras.map((obra) => (
        <QuadroDoPainel key={obra.id} rotulo={`${obra.nome}, ${STATUS_DA_OBRA[obra.status].nome}`} onPress={() => router.push(`/andamento/${obra.id}`)} testID={`obra-concluida-${obra.id}`}>
          <Text style={estilos.nome}>{semGritar(obra.nome)}</Text>
          <Text style={ficha.detalhe}>{localDaConcluida(obra)}</Text>
          <ResumoCompactoDeVendas obraId={obra.id} />
        </QuadroDoPainel>
      ))}
    </View>
  )
}

/** Empreendimentos finalizados: servem para os gastos de pós-obra e a consulta. */
function ObrasFinalizadas({ obras }: { obras: Obra[] }) {
  const router = useRouter()
  if (obras.length === 0) return <Text style={{ color: tema.apagado }}>Nenhum empreendimento finalizado.</Text>
  return (
    <View style={estilos.lista}>
      {obras.map((obra, indice) => (
        <Pressable key={obra.id} accessibilityRole="button" accessibilityLabel={`${obra.nome}, ${STATUS_DA_OBRA[obra.status].nome}`} testID={`obra-concluida-${obra.id}`} onPress={() => router.push(`/andamento/${obra.id}`)} style={({ pressed }) => [estilos.linha, indice > 0 && estilos.separador, pressed && { opacity: 0.6 }]}>
          <View style={{ flex: 1 }}>
            <Text style={estilos.nome}>{semGritar(obra.nome)}</Text>
            <Text style={ficha.detalhe}>{localDaConcluida(obra)}</Text>
          </View>
          <Text style={estilos.seta}>›</Text>
        </Pressable>
      ))}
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
  const concluida = obraConcluida(obra)
  const semana = situacaoDaSemana(base, obra, hoje)
  const verDiario = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', 'ver')
  const visitas = `${diasComVisita(base, obra.id, inicioDaSemana(hoje)).length} de ${metaDeVisitas(obra)} visitas`
  const situacao = concluida ? `Obra ${STATUS_DA_OBRA[obra.status].nome.toLowerCase()}` : obra.status === 'EM EXECUÇÃO' ? 'Em andamento' : STATUS_DA_OBRA[obra.status].nome
  const detalheDaSituacao = concluida
    ? (obra.dataRealTermino ? `em ${formatarDataIso(obra.dataRealTermino)}` : '')
    : verAvanco ? [`executado ${formatarNumero(executado)}%`, previsto === null ? '' : `previsto ${formatarNumero(previsto)}%`].filter(Boolean).join(' · ') : ''
  return (
    <Tela
      titulo={semGritar(obra.nome)}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      subtitulo={[obra.cidade, obra.uf].filter(Boolean).join(' · ') || 'Obra em andamento'}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obra.id)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 8 }}>
        <QuadroDoPainel style={estilos.cartao}>
          {verAvanco ? <Anel valor={executado} previsto={concluida ? null : previsto} tamanho={80} /> : null}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={estilos.situacao}>{situacao}</Text>
            {detalheDaSituacao ? <Text style={ficha.detalhe}>{detalheDaSituacao}</Text> : null}
          </View>
        </QuadroDoPainel>
        <QuadroDeVendas key={obra.id} obraId={obra.id} />
        {alertas ? <View style={estilos.aviso}><Text style={ficha.texto}>{alertas}</Text></View> : null}
        {atrasadas ? <View style={estilos.aviso}><Text style={ficha.texto}>{`${atrasadas} ${atrasadas === 1 ? 'etapa atrasada' : 'etapas atrasadas'} no cronograma.`}</Text></View> : null}
        {verAvanco || verDiario ? (
          <View style={estilos.atalhos}>
            {verAvanco ? (
              <QuadroDoPainel style={{ flex: 1 }} onPress={() => router.push(`/andamento/${obra.id}/avanco`)} testID="abrir-avanco">
                <Text style={ficha.forte}>Avanço semanal</Text>
                <Text style={ficha.detalhe}>{semana ? ROTULO_SITUACAO_SEMANA[semana] : 'Ver lançamentos'}</Text>
              </QuadroDoPainel>
            ) : null}
            {verDiario ? (
              <QuadroDoPainel style={{ flex: 1 }} onPress={() => router.push(`/andamento/${obra.id}/diario`)} testID="abrir-diario">
                <Text style={ficha.forte}>Diário de obra</Text>
                <Text style={ficha.detalhe}>{visitas}</Text>
              </QuadroDoPainel>
            ) : null}
          </View>
        ) : null}
      </View>
      {/* Fica no conteúdo, e não no rodapé: a reabertura pede um motivo, e o rodapé some com o teclado aberto. */}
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

const estilos = estilosDoTema(() => ({
  abas: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.primaria },
  abaTexto: { fontSize: 14, color: tema.apagado },
  abaTextoMarcado: { color: tema.tinta, fontFamily: tipografia.titulo.fontFamily },
  cartao: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  situacao: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  avisos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  lista: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9 },
  separador: { borderTopWidth: 1, borderTopColor: tema.fio },
  seta: { color: tema.douradoTexto, fontSize: 20 },
  aviso: { backgroundColor: tema.alertaFundo, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  atalhos: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
}))
