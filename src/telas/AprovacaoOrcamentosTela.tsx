import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { relogioReal } from '@/domain/operacoes'
import { aprovarOrcamentos, avisosDoOrcamento, devolverOrcamento, orcamentosParaAprovar, podeAprovarOrcamento, tituloDoOrcamento, totaisDoOrcamento } from '@/domain/orcamento'
import type { OrcamentoEtapa } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Orçamentos esperando decisão. O administrador marca um ou vários e aprova de uma vez, ou devolve um com o motivo. */
export function AprovacaoDeOrcamentos() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const [marcados, setMarcados] = useState<string[]>([])
  const [devolvendo, setDevolvendo] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  if (!base || !usuario) return null
  if (!base.obras.some((obra) => podeAprovarOrcamento(base, usuario.id, obra.id))) return <SemPermissao texto="Seu perfil não aprova orçamentos." />
  const fila = orcamentosParaAprovar(base, usuario.id)
  // Marcações de orçamentos que já saíram da fila (retirados ou decididos por outra pessoa) não valem.
  const validos = marcados.filter((id) => fila.some((item) => item.id === id))
  const porObra = [...new Set(fila.map((item) => item.obraId))]

  function alternar(id: string) {
    setMarcados((atual) => (atual.includes(id) ? atual.filter((outro) => outro !== id) : [...atual, id]))
  }

  async function aprovar() {
    const quantos = validos.length
    const total = fila.filter((item) => validos.includes(item.id)).reduce((soma, item) => soma + totaisDoOrcamento(item).total, 0)
    const sim = await confirmar(
      quantos === 1 ? 'Aprovar este orçamento?' : `Aprovar ${quantos} orçamentos?`,
      `Total: ${formatarMoeda(total)}. Depois de aprovado, o orçamento trava. Para mudar, o engenheiro abre uma revisão.`,
      'Aprovar',
      'Cancelar',
    )
    if (!sim) return
    if (await formulario.executar(aprovarOrcamentos(base!, usuario!.id, validos, relogio), 'ficar')) setMarcados([])
  }

  async function devolver(orcamento: OrcamentoEtapa) {
    const resultado = devolverOrcamento(base!, usuario!.id, orcamento.id, motivo, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) {
      setDevolvendo(null)
      setMotivo('')
    }
  }

  const rodape = fila.length > 0 ? (
    <Botao rotulo={validos.length === 0 ? 'Marque os orçamentos para aprovar' : `Aprovar ${validos.length} ${validos.length === 1 ? 'selecionado' : 'selecionados'}`} onPress={() => void aprovar()} desabilitado={validos.length === 0 || formulario.salvando} testID="aprovar-selecionados" />
  ) : undefined

  return (
    <Tela titulo="Orçamentos a aprovar" subtitulo={fila.length === 0 ? undefined : `${fila.length} aguardando sua decisão`} rodape={rodape}>
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {fila.length === 0 ? <Vazio titulo="Nada para aprovar" texto="Quando o engenheiro enviar um orçamento, ele aparece aqui." /> : (
          <Pressable accessibilityRole="button" onPress={() => setMarcados(validos.length === fila.length ? [] : fila.map((item) => item.id))} style={estilos.todos}>
            <Text style={estilos.todosTexto}>{validos.length === fila.length ? 'Limpar a seleção' : 'Marcar todos'}</Text>
          </Pressable>
        )}
        {porObra.map((obraId) => (
          <View key={obraId} style={{ gap: 8 }}>
            <Text style={estilos.obra}>{base.obras.find((obra) => obra.id === obraId)?.nome ?? 'Obra'}</Text>
            {fila.filter((item) => item.obraId === obraId).map((orcamento) => {
              const etapa = base.etapas.find((item) => item.id === orcamento.etapaId)
              const totais = totaisDoOrcamento(orcamento)
              const marcado = validos.includes(orcamento.id)
              return (
                <View key={orcamento.id} style={[estilos.cartao, marcado && { borderColor: tema.primaria }]}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marcado }} accessibilityLabel={`Marcar ${etapa?.nome ?? 'etapa'}`} onPress={() => alternar(orcamento.id)} style={estilos.linha}>
                    <View style={[estilos.caixa, marcado && estilos.caixaMarcada]}>{marcado ? <Text style={estilos.visto}>✓</Text> : null}</View>
                    <View style={{ flex: 1 }}>
                      <Text style={estilos.nome}>{etapa?.nome ?? 'Etapa'}</Text>
                      <Text style={estilos.detalhe}>
                        {[tituloDoOrcamento(orcamento.numero), orcamento.revisao > 1 ? `revisão ${orcamento.revisao}` : '', orcamento.enviadoPorNome ? `enviado por ${orcamento.enviadoPorNome}` : '', orcamento.enviadoEm ? formatarDataIso(orcamento.enviadoEm.slice(0, 10)) : ''].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Text style={estilos.nome}>{formatarMoeda(totais.total)}</Text>
                  </Pressable>
                  <Text style={estilos.detalhe}>
                    {orcamento.itens.length} {orcamento.itens.length === 1 ? 'item' : 'itens'}
                    {orcamento.empreitadas.length ? ` · ${orcamento.empreitadas.length} ${orcamento.empreitadas.length === 1 ? 'empreitada' : 'empreitadas'} (${formatarMoeda(totais.empreitada)})` : ''}
                    {totais.proprios > 0 ? ` · itens próprios ${formatarMoeda(totais.proprios)}` : ''}
                  </Text>
                  {avisosDoOrcamento(orcamento).map((aviso) => <Faixa key={aviso} tom="alerta" texto={aviso} />)}
                  <View style={estilos.linha}>
                    <View style={{ flex: 1 }}><Botao rotulo="Ver os itens" variante="secundario" onPress={() => router.push(`/andamento/${orcamento.obraId}/orcamento/${orcamento.etapaId}/${orcamento.numero}`)} /></View>
                    <View style={{ flex: 1 }}><Botao rotulo={devolvendo === orcamento.id ? 'Cancelar' : 'Devolver'} variante="fantasma" onPress={() => { setDevolvendo(devolvendo === orcamento.id ? null : orcamento.id); setMotivo('') }} /></View>
                  </View>
                  {devolvendo === orcamento.id ? (
                    <View style={{ gap: 8 }}>
                      <Campo rotulo="Motivo da devolução" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} dica="O engenheiro vê este motivo ao abrir o orçamento." />
                      <Botao rotulo="Devolver ao engenheiro" variante="perigo" onPress={() => void devolver(orcamento)} desabilitado={formulario.salvando} />
                    </View>
                  ) : null}
                </View>
              )
            })}
          </View>
        ))}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  obra: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  caixa: { width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: tema.primaria, alignItems: 'center', justifyContent: 'center', backgroundColor: tema.branco },
  caixaMarcada: { backgroundColor: tema.primaria },
  visto: { color: tema.sobrePrimaria, fontSize: 16, lineHeight: 18 },
  todos: { alignSelf: 'flex-start', paddingVertical: 6 },
  todosTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
}))
