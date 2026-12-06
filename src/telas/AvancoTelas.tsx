import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { PanResponder, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import {
  avancoPrevisto,
  avancoTotal,
  definirDiaDoAvanco,
  diaDoAvanco,
  etapasQueDiminuiram,
  inicioDaSemana,
  lancamentosDaObra,
  NOMES_DIA,
  percentuaisAnteriores,
  percentuaisIniciais,
  prazoDaEtapa,
  ROTULO_SITUACAO_SEMANA,
  salvarAvanco,
  semanasAbertas,
  semanasParaConsulta,
  situacaoDaSemana,
  somarDias,
} from '@/domain/avanco'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { etapasDaObra } from '@/domain/etapas'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { BaseDados, Etapa } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Cartao, Faixa, Seletor, SemPermissao, Tela, useTravarRolagem, Vazio } from '@/ui/componentes'
import { tema, tipografia } from '@/ui/tema'
import { Text, TextInput } from '@/ui/texto'

const PASSO = 5

function textoSemana(semana: string): string {
  return `${formatarDataIso(semana).slice(0, 5)} a ${formatarDataIso(somarDias(semana, 6)).slice(0, 5)}`
}

export function AvancoSemanal({ obraId }: { obraId: string }) {
  const router = useRouter()
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const hoje = hojeLocal()
  const [semana, setSemana] = useState(() => inicioDaSemana(hoje))
  if (!base || !usuario || !perfil) return null
  const permite = (acao: 'ver' | 'lancar') => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', acao)
  if (!permite('ver')) return <SemPermissao />
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Avanço"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const etapas = etapasDaObra(base, obraId)
  if (!etapas.length) {
    return (
      <Tela titulo="Avanço semanal" subtitulo={obra.nome}>
        <Vazio titulo="Falta o cronograma" texto="Cadastre as etapas da obra para lançar o avanço." />
        <Botao rotulo="Abrir cronograma" onPress={() => router.push(`/andamento/${obraId}/cronograma`)} />
      </Tela>
    )
  }
  return (
    <Lancamento
      key={semana}
      base={base}
      formulario={formulario}
      obraId={obraId}
      etapas={etapas}
      semana={semana}
      aoTrocarSemana={(nova) => {
        formulario.setErro(null)
        setSemana(nova)
      }}
      podeLancar={permite('lancar')}
      hoje={hoje}
    />
  )
}

function Lancamento({ base, formulario, obraId, etapas, semana, aoTrocarSemana, podeLancar, hoje }: {
  base: BaseDados
  formulario: ReturnType<typeof useFormulario>
  obraId: string
  etapas: Etapa[]
  semana: string
  aoTrocarSemana: (semana: string) => void
  podeLancar: boolean
  hoje: string
}) {
  const usuario = formulario.usuario!
  const obra = base.obras.find((item) => item.id === obraId)!
  const historico = lancamentosDaObra(base, obraId)
  const gravado = historico.find((item) => item.semana === semana)
  const anteriores = percentuaisAnteriores(base, obraId, semana)
  const [percentuais, setPercentuais] = useState<Record<string, number>>(() => percentuaisIniciais(base, obraId, semana))
  const [observacao, setObservacao] = useState(gravado?.observacao ?? '')
  const [justificativa, setJustificativa] = useState(gravado?.justificativa ?? '')
  const [verConcluidas, setVerConcluidas] = useState(false)
  const [salvo, setSalvo] = useState(false)

  const semanas = semanasParaConsulta(base, obraId, hoje)
  const posicao = semanas.indexOf(semana)
  const semanaAtual = inicioDaSemana(hoje)
  const aberta = semanasAbertas(base, obraId, hoje).includes(semana)
  const editavel = podeLancar && aberta
  const total = !aberta && gravado ? gravado.total : avancoTotal(etapas, percentuais)
  const fim = somarDias(semana, 6)
  const previsto = !aberta && gravado ? gravado.previsto : avancoPrevisto(etapas, hoje < fim ? hoje : fim)
  const diminuiu = etapasQueDiminuiram(anteriores, percentuais).length > 0
  const concluidas = etapas.filter((etapa) => anteriores[etapa.id] === 100 && percentuais[etapa.id] === 100)
  const abertas = etapas.filter((etapa) => !concluidas.includes(etapa))
  const situacao = situacaoDaSemana(base, obra, hoje)
  const somaPesos = etapas.reduce((soma, etapa) => soma + Math.round((etapa.peso ?? 0) * 100), 0) / 100

  function mudar(etapaId: string, valor: number) {
    setSalvo(false)
    setPercentuais((atual) => ({ ...atual, [etapaId]: Math.min(100, Math.max(0, valor)) }))
  }

  async function salvar() {
    const resultado = salvarAvanco(base, usuario.id, obraId, { semana, percentuais, observacao, justificativa }, hoje, relogioReal())
    await formulario.executar(resultado, 'ficar')
    setSalvo(resultado.ok)
  }

  return (
    <Tela
      titulo="Avanço semanal"
      subtitulo={obra.nome}
      fixo={<Resumo total={total} previsto={previsto} />}
      rodape={editavel ? (
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          {salvo ? <Faixa texto="Avanço salvo." /> : null}
          <Botao rotulo={gravado ? 'Atualizar avanço' : 'Salvar avanço'} onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-avanco" />
        </>
      ) : undefined}
    >
      <View style={estilos.navegacao}>
        <Passo rotulo="Semana anterior" texto="‹" desligado={posicao <= 0} onPress={() => aoTrocarSemana(semanas[posicao - 1]!)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={estilos.semana}>Semana {textoSemana(semana)}</Text>
          <Text style={estilos.detalhe}>
            {semana === semanaAtual
              ? ['Esta semana', situacao ? ROTULO_SITUACAO_SEMANA[situacao] : ''].filter(Boolean).join(' · ')
              : gravado ? 'Lançada' : 'Sem lançamento'}
          </Text>
        </View>
        <Passo rotulo="Semana seguinte" texto="›" desligado={posicao < 0 || posicao >= semanas.length - 1} onPress={() => aoTrocarSemana(semanas[posicao + 1]!)} />
      </View>
      {!aberta ? (
        <>
          <Faixa texto={gravado ? 'Semana encerrada, só para consulta.' : 'Semana encerrada sem lançamento. Os valores são os que valiam na época.'} />
          <Botao rotulo="Voltar para esta semana" variante="secundario" onPress={() => aoTrocarSemana(semanaAtual)} />
        </>
      ) : null}
      {somaPesos !== 100 ? <Faixa tom="alerta" texto={`Os pesos somam ${formatarNumero(somaPesos)}%. O total da obra só fica correto com 100%, ajustados no cronograma.`} /> : null}

      <View style={estilos.lista}>
        {abertas.map((etapa, indice) => (
          <LinhaEtapa key={etapa.id} hoje={hoje} primeira={indice === 0} etapa={etapa} valor={percentuais[etapa.id] ?? 0} anterior={anteriores[etapa.id] ?? 0} editavel={editavel} onChange={(valor) => mudar(etapa.id, valor)} />
        ))}
        {abertas.length === 0 ? <Text style={[estilos.detalhe, { padding: 12 }]}>Todas as etapas estão concluídas.</Text> : null}
      </View>

      {concluidas.length ? (
        <>
          <Botao rotulo={`${verConcluidas ? 'Ocultar' : 'Mostrar'} concluídas (${concluidas.length})`} variante="fantasma" onPress={() => setVerConcluidas((atual) => !atual)} />
          {verConcluidas ? (
            <View style={estilos.lista}>
              {concluidas.map((etapa, indice) => (
                <LinhaEtapa key={etapa.id} hoje={hoje} primeira={indice === 0} etapa={etapa} valor={100} anterior={100} editavel={editavel} onChange={(valor) => mudar(etapa.id, valor)} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {diminuiu ? (
        <Campo rotulo="Por que o percentual diminuiu?" valor={justificativa} onChange={setJustificativa} erro={formulario.erros.justificativa} multilinha editavel={editavel} />
      ) : null}
      {editavel ? <Campo rotulo="Observação da semana (opcional)" valor={observacao} onChange={setObservacao} multilinha /> : null}

      <DiaDoAvancoDaObra base={base} obraId={obraId} formulario={formulario} />

      <Text style={estilos.titulo}>Histórico</Text>
      {historico.length === 0 ? <Text style={estilos.detalhe}>Nenhum lançamento ainda.</Text> : null}
      {historico.map((item) => (
        <Cartao
          key={item.id}
          onPress={() => aoTrocarSemana(item.semana)}
          extra="Ver semana"
          titulo={`${textoSemana(item.semana)} · ${formatarNumero(item.total)}%`}
          detalhe={[
            item.previsto === null ? '' : `Previsto ${formatarNumero(item.previsto)}%`,
            `por ${item.autorNome} em ${formatarDataIso(item.atualizadoEm.slice(0, 10))}`,
            item.comAtraso ? 'lançado com atraso' : '',
            item.justificativa ? `Redução: ${item.justificativa}` : '',
            item.observacao,
          ].filter(Boolean).join(' · ')}
        />
      ))}
    </Tela>
  )
}

/** Total da obra, sempre à vista. */
function Resumo({ total, previsto }: { total: number; previsto: number | null }) {
  const diferenca = previsto === null ? 0 : Math.round((total - previsto) * 100) / 100
  const comparacao = previsto === null
    ? 'Previsto: informe as datas no cronograma'
    : `Previsto ${formatarNumero(previsto)}% · ${diferenca < 0 ? `${formatarNumero(-diferenca)}% atrás` : diferenca > 0 ? `${formatarNumero(diferenca)}% à frente` : 'em dia'}`
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
      <Text style={estilos.total}>Obra {formatarNumero(total)}% executada</Text>
      <Barra valor={total} marca={previsto} />
      <Text style={[estilos.detalhe, diferenca < 0 && { color: tema.perigo }]}>{comparacao}</Text>
    </View>
  )
}

function Barra({ valor, marca }: { valor: number; marca?: number | null }) {
  const limitar = (numero: number) => Math.min(100, Math.max(0, numero))
  return (
    <View style={estilos.trilho}>
      <View style={[estilos.preenchido, { width: `${limitar(valor)}%` }]} />
      {marca === null || marca === undefined ? null : <View style={[estilos.marca, { left: `${limitar(marca)}%` }]} />}
    </View>
  )
}

/** Barra que se arrasta com o dedo (de 5 em 5) ou se toca para escolher o ponto. Os botões − e + ajustam de 5 em 5 e o campo aceita o número exato. */
function BarraAjustavel({ valor, onChange, rotulo }: { valor: number; onChange: (valor: number) => void; rotulo: string }) {
  const [largura, setLargura] = useState(0)
  const travar = useTravarRolagem()
  const vivo = useRef({ largura: 0, onChange, inicio: 0, travar })
  useEffect(() => {
    vivo.current.largura = largura
    vivo.current.onChange = onChange
    vivo.current.travar = travar
  })
  // Os gestos só leem `vivo` quando o dedo se move, nunca durante a renderização.
  /* eslint-disable react-hooks/refs */
  const [gesto] = useState(() => {
    const escolher = (pontos: number) => {
      const { largura: total, onChange: mudar } = vivo.current
      if (total <= 0) return
      mudar(Math.round(Math.min(100, Math.max(0, (pontos / total) * 100)) / 5) * 5)
    }
    return PanResponder.create({
      // Assume o toque assim que o dedo encosta e não solta para a rolagem da tela.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evento) => {
        vivo.current.travar(true)
        vivo.current.inicio = evento.nativeEvent.locationX
        escolher(vivo.current.inicio)
      },
      onPanResponderMove: (_evento, estado) => escolher(vivo.current.inicio + estado.dx),
      onPanResponderRelease: () => vivo.current.travar(false),
      onPanResponderTerminate: () => vivo.current.travar(false),
    })
  })
  /* eslint-enable react-hooks/refs */
  const limitado = Math.min(100, Math.max(0, valor))
  return (
    <View
      {...gesto.panHandlers}
      onTouchStart={() => travar(true)}
      onTouchEnd={() => travar(false)}
      onTouchCancel={() => travar(false)}
      onLayout={(evento: LayoutChangeEvent) => setLargura(evento.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={rotulo}
      accessibilityValue={{ min: 0, max: 100, now: limitado }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(evento) => onChange(Math.min(100, Math.max(0, limitado + (evento.nativeEvent.actionName === 'increment' ? 5 : -5))))}
      style={estilos.areaDoControle}
    >
      <View pointerEvents="none" style={estilos.trilho}>
        <View style={[estilos.preenchido, { width: `${limitado}%` }]} />
      </View>
      <View pointerEvents="none" style={[estilos.alca, { left: Math.max(0, (limitado / 100) * largura - 14) }]} />
    </View>
  )
}

function LinhaEtapa({ etapa, valor, anterior, editavel, primeira, hoje, onChange }: {
  etapa: Etapa
  valor: number
  anterior: number
  editavel: boolean
  primeira: boolean
  hoje: string
  onChange: (valor: number) => void
}) {
  const nome = `${etapa.nome}${etapa.bloco ? ` · ${etapa.bloco}` : ''}`
  const prazo = prazoDaEtapa(etapa.previsaoTermino, valor === 100, hoje)
  const mudou = valor !== anterior
  const detalhe = [mudou ? `${anterior}% → ${valor}%` : `anterior ${anterior}%`, prazo.texto, prazo.data ? `previsão ${formatarDataIso(prazo.data)}` : ''].filter(Boolean).join(' · ')
  return (
    <View style={[estilos.linha, !primeira && estilos.separador]}>
      <View style={estilos.cabeca}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.nome}>{nome}</Text>
          <Text style={[estilos.detalhe, mudou && { color: valor < anterior ? tema.perigo : tema.primaria }, prazo.atrasada && !mudou && { color: tema.perigo }]}>{detalhe}</Text>
        </View>
        {editavel ? (
          <View style={estilos.valorEtapa}>
            <TextInput
              accessibilityLabel={`Percentual executado de ${nome}`}
              keyboardType="number-pad"
              selectTextOnFocus
              maxLength={3}
              value={String(valor)}
              onChangeText={(texto) => onChange(Number(texto.replace(/\D/g, '')))}
              style={estilos.entrada}
            />
            <Text style={estilos.nome}>%</Text>
          </View>
        ) : (
          <Text style={estilos.nome}>{valor}%</Text>
        )}
      </View>
      {editavel ? (
        <View style={estilos.controles}>
          <Passo rotulo={`Diminuir ${nome}`} texto="−" desligado={valor <= 0} onPress={() => onChange(valor - PASSO)} />
          <View style={{ flex: 1 }}>
            <BarraAjustavel valor={valor} onChange={onChange} rotulo={`Ajustar ${nome}`} />
          </View>
          <Passo rotulo={`Aumentar ${nome}`} texto="+" desligado={valor >= 100} onPress={() => onChange(valor + PASSO)} />
          <Passo rotulo={`Concluir ${nome}`} texto="100%" desligado={valor >= 100} onPress={() => onChange(100)} />
        </View>
      ) : (
        <Barra valor={valor} />
      )}
    </View>
  )
}

function Passo({ rotulo, texto, desligado, onPress }: { rotulo: string; texto: string; desligado: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} disabled={desligado} onPress={onPress} style={[estilos.passo, desligado && { opacity: 0.3 }]}>
      <Text style={estilos.passoTexto}>{texto}</Text>
    </Pressable>
  )
}

function DiaDoAvancoDaObra({ base, obraId, formulario }: { base: BaseDados; obraId: string; formulario: ReturnType<typeof useFormulario> }) {
  const router = useRouter()
  const usuario = formulario.usuario!
  const obra = base.obras.find((item) => item.id === obraId)!
  return (
    <View style={{ gap: 8 }}>
      <Text style={estilos.titulo}>Dia do avanço</Text>
      {usuario.administradorGeral ? (
        <Seletor
          rotulo="Dia padrão desta obra"
          valor={String(diaDoAvanco(obra))}
          opcoes={NOMES_DIA.map((nome, indice) => ({ valor: String(indice + 1), rotulo: nome }))}
          onChange={(valor) => void formulario.executar(definirDiaDoAvanco(base, usuario.id, obraId, Number(valor)), 'ficar')}
          dica="É o prazo esperado. O lançamento pode ser feito em outro dia."
        />
      ) : (
        <Text style={estilos.detalhe}>{NOMES_DIA[diaDoAvanco(obra) - 1]}. O lançamento pode ser feito em outro dia.</Text>
      )}
      <Botao rotulo="Ajustar avisos" variante="fantasma" onPress={() => router.push('/alertas?aba=avisos')} />
    </View>
  )
}

const estilos = StyleSheet.create({
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 18, marginTop: 8 },
  navegacao: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  semana: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  total: { ...tipografia.titulo, color: tema.tinta, fontSize: 20 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  lista: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda },
  linha: { paddingVertical: 8, paddingHorizontal: 12, gap: 2 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  valorEtapa: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  prazo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, flexShrink: 1 },
  controles: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passo: { minWidth: 36, height: 36, borderRadius: 10, borderWidth: 1.5, borderColor: tema.primaria, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  passoTexto: { ...tipografia.titulo, color: tema.primaria, fontSize: 16 },
  entrada: { width: 54, height: 38, borderRadius: 10, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco, textAlign: 'center', fontSize: 17, color: tema.tinta },
  areaDoControle: { height: 44, justifyContent: 'center' },
  alca: { position: 'absolute', top: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: tema.branco, borderWidth: 3, borderColor: tema.primaria },
  trilho: { height: 8, borderRadius: 4, backgroundColor: tema.suave },
  preenchido: { height: 8, borderRadius: 4, backgroundColor: tema.primaria },
  marca: { position: 'absolute', top: -3, width: 2, height: 14, backgroundColor: tema.perigo },
})
