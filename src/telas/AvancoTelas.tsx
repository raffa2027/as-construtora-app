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
import { percentualDaEtapa, subetapasDaEtapa } from '@/domain/subetapas'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { BaseDados, Etapa } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Cartao, Faixa, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { tema, tipografia } from '@/ui/tema'
import { Text, TextInput } from '@/ui/texto'

const PASSO = 5
const CINZA = '#6B6B6B'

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

      <View style={estilos.filtros}>
        {([
          ['faltam', `Faltam (${abertas.length})`],
          ['concluidas', `Concluídas (${concluidas.length})`],
          ['todas', `Todas (${etapas.length})`],
        ] as const).map(([chave, rotulo]) => (
          <Pressable
            key={chave}
            accessibilityRole="button"
            accessibilityState={{ selected: filtro === chave }}
            onPress={() => setFiltro(chave)}
            style={[estilos.filtro, filtro === chave && estilos.atalhoAtivo]}
          >
            <Text style={[estilos.atalhoTexto, filtro === chave && { color: tema.tinta }]}>{rotulo}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={estilos.detalhe}>
        {filtro === 'faltam' ? 'Etapas em andamento e as que ainda não começaram.' : filtro === 'concluidas' ? 'Etapas que já chegaram a 100%.' : 'Todas as etapas, na ordem do cronograma.'}
      </Text>

      <View style={estilos.lista}>
        {visiveis.map((etapa, indice) => (
          <LinhaEtapa key={etapa.id} hoje={hoje} primeira={indice === 0} etapa={etapa} valor={percentuais[etapa.id] ?? 0} anterior={anteriores[etapa.id] ?? 0} editavel={editavel} onChange={(valor) => mudar(etapa.id, valor)} valores={percentuais} anteriores={anteriores} onChangeSub={(subId, valor) => mudarSub(etapa, subId, valor)} anotacao={anotacoes[etapa.id] ?? ''} registrada={gravado?.anotacoes?.[etapa.id] ?? ''} onAnotar={(texto) => anotar(etapa.id, texto)} anotando={Boolean(anotacoesAbertas[etapa.id])} onAlternarAnotacao={() => alternarAnotacao(etapa.id)} />
        ))}
        {visiveis.length === 0 ? (
          <Text style={[estilos.detalhe, { padding: 12 }]}>
            {filtro === 'faltam' ? 'Todas as etapas estão concluídas.' : filtro === 'concluidas' ? 'Nenhuma etapa concluída ainda.' : 'A obra não tem etapas.'}
          </Text>
        ) : null}
      </View>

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
      <View style={[estilos.preenchido, { width: `${limitar(valor)}%` }, valor >= 100 && { backgroundColor: tema.sucesso }]} />
      {marca === null || marca === undefined ? null : <View style={[estilos.marca, { left: `${limitar(marca)}%` }]} />}
    </View>
  )
}

/** Campo do percentual, botões − e +, atalhos e barra de uma etapa ou sub-etapa. */
function ControlesDePercentual({ nome, valor, onChange }: { nome: string; valor: number; onChange: (valor: number) => void }) {
  return (
    <View style={estilos.controles}>
      <Passo rotulo={`Diminuir ${nome}`} texto="−" suave desligado={valor <= 0} onPress={() => onChange(valor - PASSO)} />
      {[25, 50, 75, 100].map((atalho) => (
        <Pressable
          key={atalho}
          accessibilityRole="button"
          accessibilityLabel={atalho === 100 ? `Concluir ${nome}` : `Marcar ${nome} com ${atalho}%`}
          onPress={() => onChange(atalho)}
          style={[estilos.atalho, valor === atalho && estilos.atalhoAtivo]}
        >
          <Text style={[estilos.atalhoTexto, valor === atalho && { color: tema.tinta }]}>{atalho}</Text>
        </Pressable>
      ))}
      <Passo rotulo={`Aumentar ${nome}`} texto="+" suave desligado={valor >= 100} onPress={() => onChange(valor + PASSO)} />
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

function LinhaEtapa({ etapa, valor, anterior, editavel, primeira, hoje, onChange, valores, anteriores, onChangeSub, anotacao, registrada, onAnotar, anotando, onAlternarAnotacao }: {
  etapa: Etapa
  valor: number
  anterior: number
  editavel: boolean
  primeira: boolean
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
  const prontas = subetapas.filter((sub) => (valores[sub.id] ?? 0) === 100).length
  const inicioDoDetalhe = [subetapas.length ? `${prontas} de ${subetapas.length} sub-etapas` : '', textoDoDetalhe(valor, anterior)].filter(Boolean).join(' · ')
  const fimDoDetalhe = prazo.data ? ` · previsão ${formatarDataIso(prazo.data)}` : ''
  return (
    <View style={[estilos.linha, !primeira && estilos.separador]}>
      <Pressable
        accessibilityRole={subetapas.length ? 'button' : undefined}
        accessibilityLabel={subetapas.length ? `${aberta ? 'Recolher' : 'Abrir'} as sub-etapas de ${nome}` : undefined}
        accessibilityState={subetapas.length ? { expanded: aberta } : undefined}
        disabled={!subetapas.length}
        onPress={() => setAberta((atual) => !atual)}
        style={estilos.cabeca}
      >
        <View style={{ flex: 1 }}>
          <Text style={estilos.nome}>{subetapas.length ? `${aberta ? '▾' : '▸'} ` : ''}{nome}</Text>
          <Text style={[estilos.detalhe, mudou && { color: valor < anterior ? tema.perigo : tema.primaria }]}>
            {inicioDoDetalhe} · <Text style={prazo.atrasada ? estilos.atraso : undefined}>{prazo.texto}</Text>{fimDoDetalhe}
          </Text>
        </View>
        {editavel && !subetapas.length ? <CampoPercentual nome={nome} valor={valor} onChange={onChange} /> : <Text style={estilos.nome}>{valor}%</Text>}
      </Pressable>
      <View style={estilos.linhaDaBarra}>
        <View style={{ flex: 1 }}>
          <Barra valor={valor} />
        </View>
        {editavel || registrada ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Anotação de ${nome}`} onPress={onAlternarAnotacao} hitSlop={8}>
            <Text style={estilos.linkPequeno}>{registrada || anotacao ? 'Anotação ✓' : 'Anotar'}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" accessibilityLabel={`Histórico de ${nome}`} onPress={() => router.push(`/andamento/${etapa.obraId}/historico/${etapa.id}`)} hitSlop={8}>
          <Text style={estilos.linkPequeno}>Histórico ›</Text>
        </Pressable>
      </View>
      {anotando ? (
        <View style={{ gap: 4 }}>
          {registrada ? <Text style={estilos.detalhe}>Já registrado nesta semana: {registrada}</Text> : null}
          {editavel ? (
            <Campo rotulo="Nova anotação desta etapa (opcional)" valor={anotacao} onChange={onAnotar} multilinha semMaiusculas dica="Toque em Salvar avanço para registrar. Depois de salvar, o texto sai daqui e fica no histórico da etapa." />
          ) : null}
        </View>
      ) : null}
      {editavel && !subetapas.length ? <ControlesDePercentual nome={nome} valor={valor} onChange={onChange} /> : null}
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
            <View style={{ marginVertical: 4 }}>
              <Barra valor={valorSub} />
            </View>
            {editavel ? <ControlesDePercentual nome={nomeSub} valor={valorSub} onChange={(novo) => onChangeSub(sub.id, novo)} /> : null}
          </View>
        )
      })}
    </View>
  )
}

function Passo({ rotulo, texto, desligado, onPress, suave }: { rotulo: string; texto: string; desligado: boolean; onPress: () => void; suave?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} disabled={desligado} onPress={onPress} style={[estilos.passo, suave && estilos.passoSuave, desligado && { opacity: 0.3 }]}>
      <Text style={[estilos.passoTexto, suave && { color: '#4A4A4A' }]}>{texto}</Text>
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

const estilos = estilosDoTema(() => ({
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
  atraso: { ...tipografia.titulo, color: tema.perigo, fontSize: 13 },
  linhaDaBarra: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  linkPequeno: { ...tipografia.titulo, color: tema.apagado, fontSize: 12 },
  filtros: { flexDirection: 'row', gap: 6 },
  filtro: { flex: 1, height: 40, borderRadius: 10, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco, alignItems: 'center', justifyContent: 'center' },
  controles: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passo: { minWidth: 52, height: 46, borderRadius: 10, borderWidth: 1.5, borderColor: tema.primaria, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  atalho: { flex: 1, height: 46, borderRadius: 10, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco, alignItems: 'center', justifyContent: 'center' },
  atalhoAtivo: { backgroundColor: tema.borda, borderColor: '#B5B5B5' },
  atalhoTexto: { ...tipografia.titulo, color: CINZA, fontSize: 14 },
  passoSuave: { borderColor: '#8A8A8A', backgroundColor: tema.branco },
  subetapa: { marginLeft: 12, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: tema.borda, paddingVertical: 4, gap: 2 },
  nomeSub: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, flexShrink: 1 },
  passoTexto: { ...tipografia.titulo, color: tema.primaria, fontSize: 24 },
  entrada: { width: 54, height: 38, borderRadius: 4, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco, textAlign: 'center', fontSize: 17, color: tema.tinta },
  trilho: { height: 8, borderRadius: 4, backgroundColor: tema.suave },
  preenchido: { height: 8, borderRadius: 4, backgroundColor: tema.primaria },
  marca: { position: 'absolute', top: -3, width: 2, height: 14, backgroundColor: tema.perigo },
}))
