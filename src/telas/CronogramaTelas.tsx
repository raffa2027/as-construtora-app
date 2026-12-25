import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarNumero, interpretarNumero } from '@/domain/datas'
import {
  confirmarPesos,
  criarEtapasDoModelo,
  dividirIgualmente,
  etapasDaObra,
  moverEtapa,
  removerEtapa,
  ROTULO_SITUACAO_ETAPA,
  salvarEtapa,
  salvarPesos,
  situacaoEtapa,
  somaDosPesos,
  sugerirPesos,
  type EntradaEtapa,
  type SituacaoEtapa,
} from '@/domain/etapas'
import { opcoesComValorAtual, opcoesDeBloco, semAcento } from '@/domain/estrutura'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { adicionarSubetapa, adicionarSubetapasSugeridas, removerSubetapa, subetapasDaEtapa, SUBETAPAS_FUNDACAO } from '@/domain/subetapas'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { Etapa, Modulo, Acao } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoDecimal, Faixa, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta, type Tom } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const TOM_DA_ETAPA: Record<SituacaoEtapa, Tom> = { concluida: 'bom', 'concluida-com-atraso': 'atencao', atrasada: 'ruim', 'em-andamento': 'atencao', 'a-iniciar': 'neutro', 'sem-datas': 'neutro' }

function useObraDoCronograma(obraId: string) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  if (!base || !usuario || !perfil) return { formulario, dados: null }
  const permite = (modulo: Modulo, acao: Acao) => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, acao)
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  const confirmado = Boolean(obra?.dataPesosDefinidos)
  const livre = !confirmado || usuario.administradorGeral
  return {
    formulario,
    dados: {
      base,
      usuario,
      obra,
      confirmado,
      podeVer: permite('etapas', 'ver'),
      podeLancar: permite('etapas', 'lancar'),
      podeConfirmar: permite('etapas', 'aprovar'),
      podeMudarLista: permite('etapas', 'lancar') && livre,
      podeExcluir: permite('etapas', 'excluir') && livre,
    },
  }
}

function textoPeso(peso: number | null): string {
  return peso === null ? '' : formatarNumero(peso)
}

function detalheDaEtapa(etapa: Etapa, responsavel: string | undefined): string {
  return [
    etapa.bloco ? `Bloco ${etapa.bloco.replace(/^bloco\s+/i, '')}` : '',
    subetapasDaEtapa(etapa).length ? `${subetapasDaEtapa(etapa).length} sub-etapas` : '',
    etapa.inicio ? `início ${formatarDataIso(etapa.inicio)}` : '',
    etapa.previsaoTermino ? `previsão ${formatarDataIso(etapa.previsaoTermino)}` : '',
    etapa.dataConclusao ? `concluída em ${formatarDataIso(etapa.dataConclusao)}` : '',
    responsavel ?? '',
  ].filter(Boolean).join(' · ')
}

export function Cronograma({ obraId }: { obraId: string }) {
  const router = useRouter()
  const { formulario, dados } = useObraDoCronograma(obraId)
  const [pesos, setPesos] = useState<Record<string, string> | null>(null)
  if (!dados) return null
  if (!dados.podeVer) return <SemPermissao />
  const { base, usuario, obra } = dados
  if (!obra) return <Tela titulo="Cronograma"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const etapas = etapasDaObra(base, obraId)
  const hoje = hojeLocal()
  const somaGravada = somaDosPesos(etapas.map((etapa) => etapa.peso))
  const somaDigitada = pesos
    ? somaDosPesos(etapas.map((etapa) => {
        const valor = interpretarNumero(pesos[etapa.id] ?? '')
        return valor === 'invalido' ? null : valor
      }))
    : somaGravada
  const atrasadas = etapas.filter((etapa) => situacaoEtapa(etapa, hoje) === 'atrasada').length

  function abrirPesos() {
    formulario.setErro(null)
    setPesos(Object.fromEntries(etapas.map((etapa) => [etapa.id, textoPeso(etapa.peso)])))
  }

  function dividir() {
    const partes = dividirIgualmente(etapas.length)
    setPesos(Object.fromEntries(etapas.map((etapa, indice) => [etapa.id, formatarNumero(partes[indice]!)])))
  }

  function sugerir() {
    const sugestoes = sugerirPesos(etapas)
    setPesos((atual) => ({ ...atual, ...Object.fromEntries(Object.entries(sugestoes).map(([id, peso]) => [id, formatarNumero(peso)])) }))
  }

  async function gravarPesos() {
    if (!pesos) return
    const resultado = salvarPesos(base, usuario.id, obraId, pesos)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setPesos(null)
  }

  const total = pesos ? somaDigitada : somaGravada
  const acumulados = etapas.map((_, indice) => somaDosPesos(etapas.slice(0, indice + 1).map((etapa) => {
    if (!pesos) return etapa.peso
    const valor = interpretarNumero(pesos[etapa.id] ?? '')
    return valor === 'invalido' ? null : valor
  })))

  return (
    <Tela
      titulo="Cronograma e etapas"
      tituloMenor
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      fixo={etapas.length ? <BarraDeTotal soma={total} situacao={pesos ? 'Editando' : dados.confirmado ? 'Pesos confirmados' : 'A confirmar'} /> : undefined}
      rodape={etapas.length && pesos ? (
        <Botao rotulo="Salvar pesos" onPress={() => void gravarPesos()} desabilitado={formulario.salvando} />
      ) : etapas.length && dados.podeMudarLista ? (
        <View style={estilos.botoes}>
          <View style={{ flex: 1 }}><Botao rotulo="Ajustar pesos" onPress={abrirPesos} /></View>
          <View style={{ flex: 1 }}><Botao rotulo="Criar etapa" variante="secundario" onPress={() => router.push(`/andamento/${obraId}/etapas/nova`)} /></View>
        </View>
      ) : undefined}
    >
      <View style={ficha.folha}>
        {formulario.erro ? <View style={ficha.bloco}><Faixa tom="erro" texto={formulario.erro} /></View> : null}
        {etapas.length === 0 ? (
          <View style={ficha.bloco}>
            <Vazio titulo="Nenhuma etapa" texto="Comece pelo modelo padrão e ajuste, ou crie as etapas uma a uma." />
            {dados.podeMudarLista ? (
              <>
                <Botao rotulo="Usar o modelo padrão" onPress={() => void formulario.executar(criarEtapasDoModelo(base, usuario.id, obraId, relogioReal()), 'ficar')} />
                <Botao rotulo="Criar etapa" variante="secundario" onPress={() => router.push(`/andamento/${obraId}/etapas/nova`)} />
              </>
            ) : null}
          </View>
        ) : (
          <>
            {atrasadas ? <View style={estilos.atraso}><Text style={ficha.texto}>{`${atrasadas} ${atrasadas === 1 ? 'etapa atrasada' : 'etapas atrasadas'}.`}</Text></View> : null}
            {pesos ? (
              <>
                <SecaoDaFicha titulo="Pesos" direita="%" />
                {etapas.map((etapa, indice) => (
                  <View key={etapa.id} style={[ficha.bloco, ficha.linha]}>
                    <Text style={[ficha.texto, { flex: 1 }]}>{`${etapa.ordem}. ${etapa.nome}${etapa.bloco ? ` · ${etapa.bloco}` : ''}`}</Text>
                    <View style={estilos.campoDoPeso}>
                      <CampoDecimal
                        celula
                        rotulo={`${etapa.ordem}. ${etapa.nome}${etapa.bloco ? ` · ${etapa.bloco}` : ''} (%)`}
                        valor={pesos[etapa.id] ?? ''}
                        onChange={(valor) => setPesos((atual) => ({ ...atual, [etapa.id]: valor }))}
                        erro={formulario.erros[etapa.id]}
                      />
                      {formulario.erros[etapa.id] ? <Text style={[estilos.acumulado, { color: tema.perigo }]}>{formulario.erros[etapa.id]}</Text> : null}
                      <Text style={estilos.acumulado}>acumulado {formatarNumero(acumulados[indice]!)}%</Text>
                    </View>
                  </View>
                ))}
                <View style={ficha.bloco}>
                  {Object.keys(sugerirPesos(etapas)).length ? <Botao rotulo="Preencher pesos sugeridos (exemplo)" variante="secundario" onPress={sugerir} /> : null}
                  <Botao rotulo="Dividir igualmente" variante="secundario" onPress={dividir} />
                  <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setPesos(null)} />
                </View>
              </>
            ) : (
              <>
                <SecaoDaFicha titulo="Etapas" direita="Peso" />
                {etapas.map((etapa, indice) => {
                  const responsavel = base.usuarios.find((item) => item.id === etapa.responsavelId)?.nome
                  const situacao = situacaoEtapa(etapa, hoje)
                  const detalhe = detalheDaEtapa(etapa, responsavel)
                  return (
                    <View key={etapa.id} style={[ficha.bloco, ficha.linha]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Alterar ${etapa.nome}`}
                        disabled={!dados.podeLancar}
                        onPress={() => router.push(`/andamento/${obraId}/etapas/${etapa.id}`)}
                        style={({ pressed }) => [estilos.corpo, pressed && { opacity: 0.7 }]}
                      >
                        <View style={estilos.textos}>
                          <Text style={ficha.forte}>{etapa.ordem}. {etapa.nome}</Text>
                          <View style={estilos.etiqueta}><Etiqueta texto={ROTULO_SITUACAO_ETAPA[situacao]} tom={TOM_DA_ETAPA[situacao]} /></View>
                          {detalhe ? <Text style={ficha.detalhe}>{detalhe}</Text> : null}
                        </View>
                        <View style={estilos.numeros}>
                          <Text style={estilos.peso}>{etapa.peso === null ? '—' : `${formatarNumero(etapa.peso)}%`}</Text>
                          <Text style={ficha.detalhe}>acum. {formatarNumero(acumulados[indice]!)}%</Text>
                        </View>
                      </Pressable>
                      {dados.podeLancar ? (
                        <View>
                          <Seta rotulo={`Subir ${etapa.nome}`} simbolo="▲" desabilitado={indice === 0} onPress={() => void formulario.executar(moverEtapa(base, usuario.id, etapa.id, -1), 'ficar')} />
                          <Seta rotulo={`Descer ${etapa.nome}`} simbolo="▼" desabilitado={indice === etapas.length - 1} onPress={() => void formulario.executar(moverEtapa(base, usuario.id, etapa.id, 1), 'ficar')} />
                        </View>
                      ) : null}
                    </View>
                  )
                })}
                {dados.podeConfirmar && !dados.confirmado ? (
                  <View style={ficha.bloco}>
                    <Botao rotulo="Confirmar pesos" variante="secundario" desabilitado={somaGravada !== 100} onPress={() => void formulario.executar(confirmarPesos(base, usuario.id, obraId, relogioReal()), 'ficar')} />
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
        {!dados.podeLancar ? <View style={ficha.bloco}><Text style={ficha.detalhe}>Seu perfil consulta o cronograma, sem alterar.</Text></View> : null}
      </View>
    </Tela>
  )
}

/** Total dos pesos, sempre à vista. */
function BarraDeTotal({ soma, situacao }: { soma: number; situacao: string }) {
  const diferenca = Math.round((100 - soma) * 100) / 100
  const falta = diferenca > 0 ? `faltam ${formatarNumero(diferenca)}%` : diferenca < 0 ? `passou ${formatarNumero(-diferenca)}%` : 'fechou 100%'
  const cor = diferenca < 0 ? tema.perigo : tema.tinta
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
      <View style={estilos.totalLinha}>
        <Text style={[estilos.total, { color: cor }]}>Total {formatarNumero(soma)}%</Text>
        <Text style={[estilos.detalhe, { color: cor }]}>{falta} · {situacao}</Text>
      </View>
      <View style={estilos.trilho}>
        <View style={[estilos.preenchido, { width: `${Math.min(100, Math.max(0, soma))}%`, backgroundColor: diferenca < 0 ? tema.perigo : tema.primaria }]} />
      </View>
    </View>
  )
}

function Seta({ rotulo, simbolo, desabilitado, onPress }: { rotulo: string; simbolo: string; desabilitado: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} disabled={desabilitado} onPress={onPress} hitSlop={4} style={[estilos.seta, desabilitado && estilos.setaDesligada]}>
      <Text style={estilos.setaTexto}>{simbolo}</Text>
    </Pressable>
  )
}

export function FormularioEtapa({ obraId, etapaId }: { obraId: string; etapaId: string | null }) {
  const router = useRouter()
  const { formulario, dados } = useObraDoCronograma(obraId)
  const etapa = dados?.base.etapas.find((item) => item.id === etapaId && item.obraId === obraId)
  const [entrada, setEntrada] = useState<EntradaEtapa>(() => ({
    nome: etapa?.nome ?? '',
    bloco: etapa?.bloco ?? '',
    peso: textoPeso(etapa?.peso ?? null),
    inicio: formatarDataIso(etapa?.inicio ?? null),
    previsaoTermino: formatarDataIso(etapa?.previsaoTermino ?? null),
    dataConclusao: formatarDataIso(etapa?.dataConclusao ?? null),
    responsavelId: etapa?.responsavelId ?? null,
  }))
  const [confirmando, setConfirmando] = useState(false)
  const [novaSub, setNovaSub] = useState('')
  const [removendoSub, setRemovendoSub] = useState<string | null>(null)
  if (!dados) return null
  const { base, usuario, obra } = dados
  if (!dados.podeLancar || (!etapaId && !dados.podeMudarLista)) return <SemPermissao />
  if (!obra || (etapaId && !etapa)) return <Tela titulo="Etapa"><Faixa tom="erro" texto="Etapa não encontrada." /></Tela>
  const mudar = (parcial: Partial<EntradaEtapa>) => setEntrada((atual) => ({ ...atual, ...parcial }))
  const voltar = () => (router.canGoBack() ? router.back() : router.replace(`/andamento/${obraId}/cronograma`))
  const pesoTravado = !dados.podeMudarLista
  const blocos = opcoesDeBloco(obra.estrutura)

  return (
    <Tela
      titulo={etapa ? 'Alterar etapa' : 'Nova etapa'}
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      rodape={(
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Botao
            rotulo="Salvar etapa"
            desabilitado={formulario.salvando}
            onPress={() => {
              const relogio = relogioReal()
              let resultado = salvarEtapa(base, usuario.id, obraId, etapaId, entrada, relogio)
              // A sub-etapa digitada e ainda não adicionada também é gravada.
              if (resultado.ok && etapa && novaSub.trim()) {
                const comSub = adicionarSubetapa(resultado.base, usuario.id, etapa.id, novaSub, relogio)
                resultado = comSub.ok ? { ...comSub, id: resultado.id } : comSub
              }
              void formulario.executar(resultado)
            }}
          />
        </>
      )}
    >
      <View style={ficha.folha}>
        <SecaoDaFicha titulo="Dados da etapa" />
        <View style={ficha.bloco}>
          <Campo rotulo="Nome da etapa" valor={entrada.nome} onChange={(nome) => mudar({ nome })} erro={formulario.erros.nome} />
          {blocos.length > 1 || entrada.bloco ? (
            <Seletor
              rotulo="Bloco"
              valor={entrada.bloco || null}
              opcoes={opcoesComValorAtual(blocos, entrada.bloco).map((bloco) => ({ valor: bloco, rotulo: bloco }))}
              onChange={(bloco) => mudar({ bloco: bloco ?? '' })}
              erro={formulario.erros.bloco}
              dica="Deixe sem bloco quando a etapa vale para a obra inteira."
              permitirVazio
            />
          ) : null}
          <CampoDecimal rotulo="Peso na obra (%)" valor={entrada.peso} onChange={(peso) => mudar({ peso })} erro={formulario.erros.peso} editavel={!pesoTravado} dica={pesoTravado ? 'Pesos confirmados: só o administrador altera.' : 'Pode ficar em branco e ser ajustado depois.'} />
          <CampoData rotulo="Início" valor={entrada.inicio} onChange={(inicio) => mudar({ inicio })} erro={formulario.erros.inicio} />
          <CampoData rotulo="Previsão de término" valor={entrada.previsaoTermino} onChange={(previsaoTermino) => mudar({ previsaoTermino })} erro={formulario.erros.previsaoTermino} />
          <CampoData rotulo="Concluída em" valor={entrada.dataConclusao} onChange={(dataConclusao) => mudar({ dataConclusao })} erro={formulario.erros.dataConclusao} dica="Deixe em branco enquanto a etapa não terminar." />
          <Seletor
            rotulo="Responsável"
            valor={entrada.responsavelId}
            opcoes={base.usuarios.filter((item) => item.ativo || item.id === entrada.responsavelId).map((item) => ({ valor: item.id, rotulo: item.nome }))}
            onChange={(responsavelId) => mudar({ responsavelId })}
            erro={formulario.erros.responsavelId}
            permitirVazio
          />
        </View>
        {etapa ? (
          <>
            <SecaoDaFicha titulo="Sub-etapas" direita={String(subetapasDaEtapa(etapa).length)} />
            <View style={ficha.bloco}>
              <Text style={ficha.detalhe}>
                {subetapasDaEtapa(etapa).length
                  ? 'O percentual da etapa é a média das sub-etapas, todas com o mesmo peso. Você lança cada uma no avanço semanal.'
                  : 'Sem sub-etapas, o percentual da etapa é lançado direto. Divida a etapa em partes para acompanhar cada uma.'}
              </Text>
            </View>
            {subetapasDaEtapa(etapa).map((item, indice) => (
              <View key={item.id} style={[ficha.bloco, ficha.linha]}>
                <Text style={[ficha.texto, { flex: 1 }]}>{indice + 1}. {item.nome}</Text>
                {removendoSub === item.id ? (
                  <>
                    <Pressable accessibilityRole="button" onPress={() => { setRemovendoSub(null); void formulario.executar(removerSubetapa(base, usuario.id, etapa.id, item.id), 'ficar') }} style={estilos.subAcao}>
                      <Text style={[estilos.nome, { color: tema.perigo }]}>Excluir</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={() => setRemovendoSub(null)} style={estilos.subAcao}>
                      <Text style={estilos.detalhe}>Cancelar</Text>
                    </Pressable>
                  </>
                ) : dados.podeExcluir ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Excluir a sub-etapa ${item.nome}`} onPress={() => setRemovendoSub(item.id)} style={estilos.subAcao}>
                    <Text style={[estilos.nome, { color: tema.apagado }]}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            <View style={ficha.bloco}>
              <Campo rotulo="Nova sub-etapa" valor={novaSub} onChange={setNovaSub} erro={formulario.erros.subetapa} />
              <Botao
                rotulo="Adicionar sub-etapa"
                variante="secundario"
                desabilitado={formulario.salvando || !novaSub.trim()}
                onPress={() => {
                  const resultado = adicionarSubetapa(base, usuario.id, etapa.id, novaSub, relogioReal())
                  if (resultado.ok) setNovaSub('')
                  void formulario.executar(resultado, 'ficar')
                }}
              />
              {!subetapasDaEtapa(etapa).length && semAcento(etapa.nome) === 'fundacao' ? (
                <Botao rotulo="Usar as sub-etapas sugeridas da fundação" variante="fantasma" onPress={() => void formulario.executar(adicionarSubetapasSugeridas(base, usuario.id, etapa.id, SUBETAPAS_FUNDACAO, relogioReal()), 'ficar')} />
              ) : null}
            </View>
          </>
        ) : (
          <View style={ficha.bloco}><Text style={ficha.detalhe}>Salve a etapa para cadastrar as sub-etapas dela.</Text></View>
        )}
        <View style={ficha.bloco}>
          {etapa && dados.podeExcluir ? (
            confirmando ? (
              <>
                <Faixa tom="alerta" texto={`Excluir a etapa "${etapa.nome}"?`} />
                <Botao rotulo="Sim, excluir" variante="perigo" onPress={() => void formulario.executar(removerEtapa(base, usuario.id, etapa.id))} />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setConfirmando(false)} />
              </>
            ) : (
              <Botao rotulo="Excluir etapa" variante="perigo" onPress={() => setConfirmando(true)} />
            )
          ) : null}
          <Botao rotulo="Voltar ao cronograma" variante="fantasma" onPress={voltar} />
        </View>
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  botoes: { flexDirection: 'row', gap: 8 },
  atraso: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#F8EFD9', borderBottomWidth: 1, borderBottomColor: tema.fio },
  etiqueta: { flexDirection: 'row', marginVertical: 4 },
  campoDoPeso: { width: 108 },
  corpo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  textos: { flex: 1 },
  subAcao: { paddingHorizontal: 12, paddingVertical: 10 },
  numeros: { alignItems: 'flex-end' },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  peso: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  acumulado: { ...tipografia.texto, color: tema.apagado, fontSize: 12, textAlign: 'right' },
  seta: { paddingHorizontal: 10, paddingVertical: 4 },
  setaDesligada: { opacity: 0.25 },
  setaTexto: { color: tema.douradoTexto, fontSize: 12 },
  totalLinha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  total: { ...tipografia.titulo, fontSize: 20 },
  trilho: { height: 6, borderRadius: 3, backgroundColor: tema.suave, overflow: 'hidden' },
  preenchido: { height: 6 },
}))
