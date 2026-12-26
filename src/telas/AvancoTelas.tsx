import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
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
import { semGritar } from '@/domain/nomes'
import { percentualDaEtapa, subetapasDaEtapa } from '@/domain/subetapas'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { BaseDados, Etapa } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Anel, QuadroDoPainel } from '@/ui/painelDaObra'
import { Quadro } from '@/ui/quadro'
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
      <Tela titulo="Avanço semanal" subtitulo={semGritar(obra.nome)} tituloMenor subtituloDiscreto compacto={false} filete>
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
  const [anotacoes, setAnotacoes] = useState<Record<string, string>>({})
  // Os campos de anotação ficam fechados; depois de salvar o avanço, voltam a fechar (a anotação segue no histórico da etapa).
  const [anotacoesAbertas, setAnotacoesAbertas] = useState<Record<string, boolean>>({})
  const [filtro, setFiltro] = useState<'faltam' | 'concluidas' | 'todas'>('faltam')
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
  // Conta como concluída a etapa que já estava em 100% antes desta semana ou que foi salva em 100% nesta.
  // Quem acabou de chegar a 100% e ainda não salvou continua em "Faltam", para não sumir da tela durante o lançamento.
  const salvos = { ...anteriores, ...gravado?.percentuais }
  const concluidas = etapas.filter((etapa) => salvos[etapa.id] === 100 && percentuais[etapa.id] === 100)
  const abertas = etapas.filter((etapa) => !concluidas.includes(etapa))
  const visiveis = filtro === 'todas' ? etapas : filtro === 'concluidas' ? concluidas : abertas
  const situacao = situacaoDaSemana(base, obra, hoje)
  const somaPesos = etapas.reduce((soma, etapa) => soma + Math.round((etapa.peso ?? 0) * 100), 0) / 100

  function mudar(etapaId: string, valor: number) {
    setSalvo(false)
    setPercentuais((atual) => ({ ...atual, [etapaId]: Math.min(100, Math.max(0, valor)) }))
  }

  function alternarAnotacao(etapaId: string) {
    setAnotacoesAbertas((atual) => ({ ...atual, [etapaId]: !atual[etapaId] }))
  }

  function anotar(etapaId: string, texto: string) {
    setSalvo(false)
    setAnotacoes((atual) => ({ ...atual, [etapaId]: texto }))
  }

  /** Mexer numa sub-etapa recalcula a etapa, que é a média das sub-etapas. */
  function mudarSub(etapa: Etapa, subetapaId: string, valor: number) {
    setSalvo(false)
    setPercentuais((atual) => {
      const novo = { ...atual, [subetapaId]: Math.min(100, Math.max(0, valor)) }
      novo[etapa.id] = percentualDaEtapa(subetapasDaEtapa(etapa), novo)
      return novo
    })
  }

  async function salvar() {
    const resultado = salvarAvanco(base, usuario.id, obraId, { semana, percentuais, observacao, justificativa, anotacoes }, hoje, relogioReal())
    const gravou = await formulario.executar(resultado, 'ficar')
    setSalvo(gravou)
    if (gravou) {
      setAnotacoesAbertas({})
      setAnotacoes({})
    }
  }

  return (
    <Tela
      titulo="Avanço semanal"
      subtitulo={semGritar(obra.nome)}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      fixo={<Resumo total={total} previsto={previsto} />}
      rodape={editavel ? (
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          {salvo ? <Faixa texto="Avanço salvo." /> : null}
          <Botao rotulo={gravado ? 'Atualizar avanço' : 'Salvar avanço'} onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-avanco" />
        </>
      ) : undefined}
    >
      <View style={{ gap: 8 }}>
        <View style={estilos.navegacao}>
          <Passo rotulo="Semana anterior" texto="‹" desligado={posicao <= 0} onPress={() => aoTrocarSemana(semanas[posicao - 1]!)} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={estilos.semana}>{textoSemana(semana)}</Text>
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
            <Botao pequeno rotulo="Voltar para esta semana" variante="secundario" onPress={() => aoTrocarSemana(semanaAtual)} />
          </>
        ) : null}
        {somaPesos !== 100 ? <Faixa tom="alerta" texto={`Os pesos somam ${formatarNumero(somaPesos)}%. O total da obra só fica correto com 100%, ajustados no cronograma.`} /> : null}

        <View style={estilos.filtros}>
          {([
            ['faltam', `Faltam ${abertas.length}`],
            ['concluidas', `Concluídas ${concluidas.length}`],
            ['todas', `Todas ${etapas.length}`],
          ] as const).map(([chave, rotulo], indice) => (
            <Pressable key={chave} accessibilityRole="button" accessibilityState={{ selected: filtro === chave }} onPress={() => setFiltro(chave)} style={[estilos.filtro, indice > 0 && estilos.divisa, filtro === chave && estilos.marcado]}>
              <Text numberOfLines={1} style={[estilos.filtroTexto, filtro === chave && { color: tema.sobrePrimaria }]}>{rotulo}</Text>
            </Pressable>
          ))}
        </View>

        <View style={estilos.quadro}>
          <Text style={estilos.faixaDoQuadro}>Etapas</Text>
          {visiveis.map((etapa) => (
            <LinhaEtapa key={etapa.id} hoje={hoje} etapa={etapa} valor={percentuais[etapa.id] ?? 0} anterior={anteriores[etapa.id] ?? 0} editavel={editavel} onChange={(valor) => mudar(etapa.id, valor)} valores={percentuais} anteriores={anteriores} onChangeSub={(subId, valor) => mudarSub(etapa, subId, valor)} anotacao={anotacoes[etapa.id] ?? ''} registrada={gravado?.anotacoes?.[etapa.id] ?? ''} onAnotar={(texto) => anotar(etapa.id, texto)} anotando={Boolean(anotacoesAbertas[etapa.id])} onAlternarAnotacao={() => alternarAnotacao(etapa.id)} />
          ))}
          {visiveis.length === 0 ? (
            <Text style={[estilos.detalhe, estilos.linha]}>
              {filtro === 'faltam' ? 'Todas as etapas estão concluídas.' : filtro === 'concluidas' ? 'Nenhuma etapa concluída ainda.' : 'A obra não tem etapas.'}
            </Text>
          ) : null}
        </View>

        {diminuiu || editavel ? (
          <Quadro titulo="Observação da semana">
            {diminuiu ? (
              <Campo baixo rotulo="Por que o percentual diminuiu?" valor={justificativa} onChange={setJustificativa} erro={formulario.erros.justificativa} multilinha editavel={editavel} />
            ) : null}
            {editavel ? <Campo baixo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha /> : null}
          </Quadro>
        ) : null}

        <DiaDoAvancoDaObra base={base} obraId={obraId} formulario={formulario} />

        <View style={estilos.quadro}>
          <Text style={estilos.faixaDoQuadro}>Histórico</Text>
          {historico.length === 0 ? <Text style={[estilos.detalhe, estilos.linha]}>Nenhum lançamento ainda.</Text> : null}
          {historico.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Ver semana ${textoSemana(item.semana)}`} onPress={() => aoTrocarSemana(item.semana)} style={({ pressed }) => [estilos.linha, pressed && { opacity: 0.6 }]}>
              <View style={estilos.cabeca}>
                <Text style={[estilos.nome, { flex: 1 }]}>{textoSemana(item.semana)}</Text>
                <Text style={estilos.nome}>{`${formatarNumero(item.total)}% ›`}</Text>
              </View>
              <Text style={estilos.detalhe}>{[
                item.previsto === null ? '' : `Previsto ${formatarNumero(item.previsto)}%`,
                `por ${item.autorNome} em ${formatarDataIso(item.atualizadoEm.slice(0, 10))}`,
                item.comAtraso ? 'lançado com atraso' : '',
                item.justificativa ? `Redução: ${item.justificativa}` : '',
                item.observacao,
              ].filter(Boolean).join(' · ')}</Text>
            </Pressable>
          ))}
        </View>
      </View>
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
    <View accessibilityLiveRegion="polite">
      <QuadroDoPainel style={estilos.resumo}>
        <Anel valor={total} previsto={previsto} tamanho={68} />
        <View style={{ flex: 1 }}>
          <Text style={estilos.total}>Obra {formatarNumero(total)}% executada</Text>
          <Text style={[estilos.detalhe, diferenca < 0 && { color: tema.perigo }]}>{comparacao}</Text>
        </View>
      </QuadroDoPainel>
    </View>
  )
}

function Barra({ valor }: { valor: number }) {
  return (
    <View style={estilos.trilho}>
      <View style={[estilos.preenchido, { width: `${Math.min(100, Math.max(0, valor))}%` }, valor >= 100 && { backgroundColor: tema.sucesso }]} />
    </View>
  )
}

/** Campo do percentual, botões − e +, atalhos e barra de uma etapa ou sub-etapa. */
function ControlesDePercentual({ nome, valor, onChange }: { nome: string; valor: number; onChange: (valor: number) => void }) {
  return (
    <View style={estilos.controles}>
      <Passo rotulo={`Diminuir ${nome}`} texto="−" controle desligado={valor <= 0} onPress={() => onChange(valor - PASSO)} />
      {[25, 50, 75, 100].map((atalho) => (
        <Pressable
          key={atalho}
          accessibilityRole="button"
          accessibilityLabel={atalho === 100 ? `Concluir ${nome}` : `Marcar ${nome} com ${atalho}%`}
          onPress={() => onChange(atalho)}
          style={[estilos.atalho, valor === atalho && estilos.marcado]}
        >
          <Text style={[estilos.atalhoTexto, valor === atalho && { color: tema.sobrePrimaria }]}>{atalho}</Text>
        </Pressable>
      ))}
      <Passo rotulo={`Aumentar ${nome}`} texto="+" controle desligado={valor >= 100} onPress={() => onChange(valor + PASSO)} />
    </View>
  )
}

function CampoPercentual({ nome, valor, onChange }: { nome: string; valor: number; onChange: (valor: number) => void }) {
  return (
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
  )
}

function textoDoDetalhe(valor: number, anterior: number, prazoTexto?: string, previsao?: string): string {
  return [valor !== anterior ? `${anterior}% → ${valor}%` : `anterior ${anterior}%`, prazoTexto ?? '', previsao ? `previsão ${previsao}` : ''].filter(Boolean).join(' · ')
}

function LinhaEtapa({ etapa, valor, anterior, editavel, hoje, onChange, valores, anteriores, onChangeSub, anotacao, registrada, onAnotar, anotando, onAlternarAnotacao }: {
  etapa: Etapa
  valor: number
  anterior: number
  editavel: boolean
  hoje: string
  onChange: (valor: number) => void
  valores: Record<string, number>
  anteriores: Record<string, number>
  onChangeSub: (subetapaId: string, valor: number) => void
  anotacao: string
  registrada: string
  onAnotar: (texto: string) => void
  anotando: boolean
  onAlternarAnotacao: () => void
}) {
  const router = useRouter()
  const nome = `${etapa.nome}${etapa.bloco ? ` · ${etapa.bloco}` : ''}`
  const prazo = prazoDaEtapa(etapa.previsaoTermino, valor === 100, hoje)
  const mudou = valor !== anterior
  const subetapas = subetapasDaEtapa(etapa)
  const [aberta, setAberta] = useState(false)
  const [digitando, setDigitando] = useState(false)
  const temAnotacao = Boolean(registrada || anotacao)
  const prontas = subetapas.filter((sub) => (valores[sub.id] ?? 0) === 100).length
  const inicioDoDetalhe = [subetapas.length ? `${prontas} de ${subetapas.length} sub-etapas` : '', textoDoDetalhe(valor, anterior)].filter(Boolean).join(' · ')
  const fimDoDetalhe = prazo.data ? ` · previsão ${formatarDataIso(prazo.data)}` : ''
  return (
    <View style={estilos.linha}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${aberta ? 'Recolher' : 'Abrir'} ${nome}`}
        accessibilityState={{ expanded: aberta }}
        onPress={() => setAberta((atual) => !atual)}
        style={{ gap: 3 }}
      >
        <View style={estilos.cabeca}>
          <Text style={[estilos.nome, { flex: 1 }]}>{nome}</Text>
          <Text style={estilos.nome}>{`${valor}% ${aberta ? '▴' : '▾'}`}</Text>
        </View>
        <Text style={[estilos.detalhe, mudou && { color: valor < anterior ? tema.perigo : tema.tinta }]}>
          {inicioDoDetalhe} · <Text style={prazo.atrasada ? estilos.atraso : undefined}>{prazo.texto}</Text>{fimDoDetalhe}{temAnotacao ? ' · anotação ✓' : ''}
        </Text>
        <Barra valor={valor} />
      </Pressable>
      {aberta ? (
        <>
          {editavel && !subetapas.length ? <ControlesDePercentual nome={nome} valor={valor} onChange={onChange} /> : null}
          <View style={estilos.acoes}>
            {editavel && !subetapas.length ? (
              digitando
                ? <CampoPercentual nome={nome} valor={valor} onChange={onChange} />
                : <Pressable accessibilityRole="button" accessibilityLabel={`Digitar o percentual de ${nome}`} onPress={() => setDigitando(true)} hitSlop={8}><Text style={estilos.linkPequeno}>Digitar %</Text></Pressable>
            ) : null}
            {editavel || registrada ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Anotação de ${nome}`} onPress={onAlternarAnotacao} hitSlop={8}>
                <Text style={estilos.linkPequeno}>{temAnotacao ? 'Anotação ✓' : 'Anotar'}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel={`Histórico de ${nome}`} onPress={() => router.push(`/andamento/${etapa.obraId}/historico/${etapa.id}`)} hitSlop={8}>
              <Text style={estilos.linkPequeno}>Histórico</Text>
            </Pressable>
          </View>
          {anotando ? (
            <View style={{ gap: 4 }}>
              {registrada ? <Text style={estilos.detalhe}>Já registrado nesta semana: {registrada}</Text> : null}
              {editavel ? (
                <Campo baixo rotulo="Nova anotação desta etapa (opcional)" valor={anotacao} onChange={onAnotar} multilinha semMaiusculas dica="Toque em Salvar avanço para registrar. Depois de salvar, o texto sai daqui e fica no histórico da etapa." />
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}
      {(aberta ? subetapas : []).map((sub) => {
        const valorSub = valores[sub.id] ?? 0
        const anteriorSub = anteriores[sub.id] ?? 0
        const nomeSub = `${etapa.nome} › ${sub.nome}`
        return (
          <View key={sub.id} style={estilos.subetapa}>
            <View style={estilos.cabeca}>
              <View style={{ flex: 1 }}>
                <Text style={estilos.nomeSub}>{sub.nome}</Text>
                <Text style={[estilos.detalhe, valorSub !== anteriorSub && { color: valorSub < anteriorSub ? tema.perigo : tema.primaria }]}>{textoDoDetalhe(valorSub, anteriorSub)}</Text>
              </View>
              {editavel ? <CampoPercentual nome={nomeSub} valor={valorSub} onChange={(novo) => onChangeSub(sub.id, novo)} /> : <Text style={estilos.nome}>{valorSub}%</Text>}
            </View>
            <Barra valor={valorSub} />
            {editavel ? <ControlesDePercentual nome={nomeSub} valor={valorSub} onChange={(novo) => onChangeSub(sub.id, novo)} /> : null}
          </View>
        )
      })}
    </View>
  )
}

function Passo({ rotulo, texto, desligado, onPress, controle }: { rotulo: string; texto: string; desligado: boolean; onPress: () => void; /** Botão − ou + da etapa, com contorno; sem isso, é a seta de trocar de semana. */ controle?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} disabled={desligado} onPress={onPress} hitSlop={6} style={[controle ? estilos.atalho : estilos.seta, desligado && { opacity: 0.3 }]}>
      <Text style={estilos.passoTexto}>{texto}</Text>
    </Pressable>
  )
}

function DiaDoAvancoDaObra({ base, obraId, formulario }: { base: BaseDados; obraId: string; formulario: ReturnType<typeof useFormulario> }) {
  const router = useRouter()
  const usuario = formulario.usuario!
  const obra = base.obras.find((item) => item.id === obraId)!
  return (
    <Quadro titulo="Dia do avanço">
      {usuario.administradorGeral ? (
        <Seletor
          baixo
          rotulo="Dia padrão desta obra"
          valor={String(diaDoAvanco(obra))}
          opcoes={NOMES_DIA.map((nome, indice) => ({ valor: String(indice + 1), rotulo: nome }))}
          onChange={(valor) => void formulario.executar(definirDiaDoAvanco(base, usuario.id, obraId, Number(valor)), 'ficar')}
          dica="É o prazo esperado. O lançamento pode ser feito em outro dia."
        />
      ) : (
        <Text style={estilos.detalhe}>{NOMES_DIA[diaDoAvanco(obra) - 1]}. O lançamento pode ser feito em outro dia.</Text>
      )}
      <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/alertas?aba=avisos')} style={{ alignSelf: 'flex-start' }}>
        <Text style={estilos.linkPequeno}>Ajustar avisos</Text>
      </Pressable>
    </Quadro>
  )
}

const estilos = estilosDoTema(() => ({
  resumo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  total: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  navegacao: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 34, alignItems: 'center', justifyContent: 'center' },
  semana: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12, lineHeight: 17 },
  filtros: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  filtro: { flex: 1, minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  divisa: { borderLeftWidth: 1, borderLeftColor: tema.primaria },
  marcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  filtroTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, overflow: 'hidden' },
  faixaDoQuadro: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 7 },
  linha: { borderTopWidth: 1, borderTopColor: tema.fio, paddingVertical: 9, paddingHorizontal: 12, gap: 6 },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, flexShrink: 1 },
  nomeSub: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, flexShrink: 1 },
  atraso: { ...tipografia.titulo, color: tema.perigo, fontSize: 12 },
  controles: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  atalho: { flex: 1, height: 36, borderRadius: 4, borderWidth: 1, borderColor: tema.primaria, backgroundColor: tema.branco, alignItems: 'center', justifyContent: 'center' },
  atalhoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  passoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 20 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18 },
  linkPequeno: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textDecorationLine: 'underline' },
  valorEtapa: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  entrada: { width: 54, height: 34, borderRadius: 4, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco, textAlign: 'center', fontSize: 15, color: tema.tinta },
  subetapa: { marginLeft: 8, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: tema.fio, paddingVertical: 4, gap: 4 },
  trilho: { height: 6, borderRadius: 3, backgroundColor: tema.fio },
  preenchido: { height: 6, borderRadius: 3, backgroundColor: tema.andamentoEmDia },
}))
