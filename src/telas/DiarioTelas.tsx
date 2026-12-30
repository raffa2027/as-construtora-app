import { obraConcluida } from '@/domain/tipos'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Image, Modal, Pressable, useWindowDimensions, View } from 'react-native'
import { escolherFotos } from '@/dados/fotos'
import { fotosParaPdf } from '@/dados/fotosParaPdf'
import { useUriDaFoto } from '@/dados/usarFoto'
import type { OrigemDaFoto } from '@/dados/fotosComum'
import { obraEmAndamento } from '@/domain/andamento'
import { inicioDaSemana, somarDias } from '@/domain/avanco'
import { formatarDataIso } from '@/domain/datas'
import { nomeDoMes } from '@/domain/despesas'
import { marcarDiarioVisto } from '@/domain/diarioVisto'
import { definirMetaDeVisitas, diarioEditavel, diariosDaObra, diasComVisita, metaDeVisitas, ROTULO_CLIMA, salvarDiario, semanasDoDiario } from '@/domain/diario'
import { funcoesAtivas } from '@/domain/equipes'
import { etapasDaObra } from '@/domain/etapas'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { diarioEmHtml } from '@/domain/relatorioDiario'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { CLIMAS, type Clima, type DiarioDeObra, type FotoDiario } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { entregarPdf } from '@/ui/pdf'
import { BotoesDeFoto } from '@/ui/botoesDeFoto'
import { Botao, Campo, Faixa, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta } from '@/ui/lista'
import { tema, tipografia } from '@/ui/tema'
import { Text, TextInput } from '@/ui/texto'

const SIGLAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function textoSemana(semana: string): string {
  return `${formatarDataIso(semana).slice(0, 5)} a ${formatarDataIso(somarDias(semana, 6)).slice(0, 5)}`
}

function textoDia(data: string): string {
  const indice = (new Date(`${data}T00:00:00Z`).getUTCDay() + 6) % 7
  return `${SIGLAS[indice]}, ${formatarDataIso(data)}`
}

function useDiario(obraId: string) {
  const { base, usuario, perfil } = useSessao()
  if (!base || !usuario || !perfil) return null
  const permite = (acao: 'ver' | 'lancar') => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', acao)
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  return { base, usuario, obra, ver: permite('ver'), lancar: permite('lancar') && Boolean(obra && obraEmAndamento(obra)) }
}

/** Foto do diário: usa a do aparelho ou baixa da nuvem (quando foi tirada em outro aparelho). */
export function FotoDoDiario({ foto, rotulo, miniatura, lado, grande }: { foto: FotoDiario; rotulo: string; miniatura?: boolean; lado?: number; grande?: boolean }) {
  const uri = useUriDaFoto(foto)
  const medida = grande ? estilos.fotoGrande : lado ? { width: lado, height: lado, borderRadius: 8, backgroundColor: tema.suave } : miniatura ? estilos.miniatura : estilos.foto
  if (!uri) return <View style={[medida, { alignItems: 'center', justifyContent: 'center', backgroundColor: tema.fundo }]}><Text style={estilos.detalhe}>Carregando foto…</Text></View>
  return <Image source={{ uri }} style={medida} resizeMode={grande ? 'contain' : 'cover'} accessibilityLabel={rotulo} />
}

export function DiarioDaObra({ obraId }: { obraId: string }) {
  const router = useRouter()
  const formulario = useFormulario()
  const contexto = useDiario(obraId)
  const [alterandoMeta, setAlterandoMeta] = useState(false)
  const [mes, setMes] = useState<string | null>(null)
  if (!contexto) return null
  const { base, usuario, obra, ver, lancar } = contexto
  if (!ver) return <SemPermissao />
  if (!obra) return <Tela titulo="Diário de obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const hoje = hojeLocal()
  const ontem = somarDias(hoje, -1)
  const semana = inicioDaSemana(hoje)
  const meta = metaDeVisitas(obra)
  const visitas = diasComVisita(base, obraId, semana)
  const diarios = diariosDaObra(base, obraId)
  const deHoje = diarios.find((item) => item.data === hoje)
  const deOntem = diarios.find((item) => item.data === ontem)
  // Filtro por mês: só os meses que têm diário. A semana que atravessa dois meses mostra os dias do mês escolhido.
  const meses = [...new Set(diarios.map((item) => item.data.slice(0, 7)))].sort().reverse()
  const doMes = mes ? diarios.filter((item) => item.data.startsWith(mes)) : diarios
  const semanas = semanasDoDiario(base, obraId, hoje).filter((item) => !mes || doMes.some((diario) => inicioDaSemana(diario.data) === item))
  const abrirLancamento = (data: string) => router.push(`/andamento/${obraId}/diario/lancar?data=${data}`)

  return (
    <Tela
      titulo="Diário de obra"
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      rodape={lancar && (!deHoje || diarioEditavel(deHoje, hoje) || !deOntem) ? (
        <>
          {!deHoje ? <Botao rotulo="+ Diário de hoje" testID="diario-hoje" onPress={() => abrirLancamento(hoje)} />
            : diarioEditavel(deHoje, hoje) ? <Botao rotulo="Corrigir o diário de hoje" testID="diario-hoje" onPress={() => abrirLancamento(hoje)} /> : null}
          {!deOntem ? <Botao rotulo="Lançar o de ontem (com atraso)" variante="fantasma" testID="diario-ontem" onPress={() => abrirLancamento(ontem)} /> : null}
        </>
      ) : undefined}
    >
      <View style={ficha.folha}>
        {formulario.erro ? <View style={ficha.bloco}><Faixa tom="erro" texto={formulario.erro} /></View> : null}
        <View style={ficha.secao}>
          <Text style={[ficha.coluna, { flex: 1 }]}>Visitas na semana</Text>
          {usuario.administradorGeral ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Alterar meta" hitSlop={12} onPress={() => setAlterandoMeta((atual) => !atual)}>
              <Text style={[ficha.coluna, estilos.meta]}>Meta {meta}</Text>
            </Pressable>
          ) : <Text style={ficha.coluna}>Meta {meta}</Text>}
        </View>
        <View style={ficha.bloco}>
          <View style={estilos.entre}>
            <Text style={estilos.contagem}>{`${visitas.length} de ${meta}`}</Text>
            <Etiqueta texto={visitas.length >= meta ? 'Cumprida' : `${meta - visitas.length === 1 ? 'Falta' : 'Faltam'} ${meta - visitas.length}`} tom={visitas.length >= meta ? 'bom' : 'info'} />
          </View>
          <View style={estilos.entre}>
            {SIGLAS.map((sigla, indice) => {
              const feita = visitas.includes(somarDias(semana, indice))
              return (
                <View key={sigla} style={{ alignItems: 'center', gap: 4 }} accessibilityLabel={`${sigla}: ${feita ? 'com visita' : 'sem visita'}`}>
                  <Text style={ficha.detalhe}>{sigla}</Text>
                  <View style={[estilos.ponto, feita && estilos.pontoCheio]} />
                </View>
              )
            })}
          </View>
          {alterandoMeta ? (
            <Seletor
              rotulo="Visitas por semana nesta obra"
              valor={String(meta)}
              opcoes={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ valor: String(n), rotulo: String(n) }))}
              onChange={(valor) => {
                setAlterandoMeta(false)
                void formulario.executar(definirMetaDeVisitas(base, usuario.id, obraId, Number(valor)), 'ficar')
              }}
            />
          ) : null}
        </View>

        {diarios.length === 0 ? <View style={ficha.bloco}><Vazio titulo="Nenhum diário ainda" texto="Cada diário preenchido pelo engenheiro, com foto, conta como uma visita." /></View> : null}
        {meses.length > 1 ? (
          <View style={ficha.bloco}>
            <Seletor rotulo="Mês" valor={mes} permitirVazio rotuloVazio="Todos" opcoes={meses.map((item) => ({ valor: item, rotulo: nomeDoMes(item) }))} onChange={setMes} />
          </View>
        ) : null}
        {diarios.length ? semanas.map((item) => {
          const daSemana = doMes.filter((diario) => inicioDaSemana(diario.data) === item)
          const feitas = diasComVisita(base, obraId, item).length
          return (
            <View key={item}>
              <View style={[ficha.secao, { alignItems: 'center' }]}>
                <Text style={[ficha.coluna, { flex: 1 }]}>{item === semana ? 'Esta semana' : textoSemana(item)}</Text>
                <Text style={ficha.coluna}>{`${feitas} de ${meta}`}</Text>
                {item === semana ? null : <Etiqueta texto={feitas >= meta ? 'Cumprida' : 'Abaixo da meta'} tom={feitas >= meta ? 'bom' : 'ruim'} />}
              </View>
              {daSemana.map((diario) => (
                <Pressable key={diario.id} accessibilityRole="button" accessibilityLabel={textoDia(diario.data)} onPress={() => router.push(`/andamento/${obraId}/diario/${diario.id}`)} style={({ pressed }) => [ficha.bloco, ficha.linha, pressed && { opacity: 0.7 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={ficha.forte}>{textoDia(diario.data)}</Text>
                    <Text style={ficha.detalhe}>{[diario.autorNome, `${diario.fotos.length} ${diario.fotos.length === 1 ? 'foto' : 'fotos'}`, diario.visita ? '' : 'não conta como visita'].filter(Boolean).join(' · ')}</Text>
                  </View>
                  {diario.comAtraso ? <Etiqueta texto="Atrasado" tom="atencao" /> : null}
                  <Text style={estilos.abrir}>›</Text>
                </Pressable>
              ))}
            </View>
          )
        }) : null}
      </View>
    </Tela>
  )
}

function EscolhaDeClima({ rotulo, curto, valor, onChange, erro }: { rotulo: string; curto: string; valor: Clima | null; onChange: (clima: Clima) => void; erro?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={ficha.detalhe}>{curto}</Text>
      <View style={estilos.chips}>
        {CLIMAS.map((clima) => <Chip key={clima} texto={ROTULO_CLIMA[clima]} rotulo={`${rotulo}: ${ROTULO_CLIMA[clima]}`} marcado={valor === clima} onPress={() => onChange(clima)} />)}
      </View>
      {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
    </View>
  )
}

function Chip({ texto, rotulo, marcado, onPress }: { texto: string; rotulo?: string; marcado: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo ?? texto} accessibilityState={{ selected: marcado }} onPress={onPress} style={[estilos.chip, marcado && estilos.chipMarcado]}>
      <Text style={[estilos.chipTexto, marcado && { color: tema.sobrePrimaria }]}>{texto}</Text>
    </Pressable>
  )
}

export function FormularioDiario({ obraId, data }: { obraId: string; data: string }) {
  const contexto = useDiario(obraId)
  if (!contexto) return null
  if (contexto.ver && contexto.obra && obraConcluida(contexto.obra)) return <SemPermissao texto="Obra concluída. O diário não recebe mais registros." />
  if (!contexto.ver || !contexto.lancar) return <SemPermissao texto="Seu perfil não preenche o diário desta obra." />
  const dia = data || hojeLocal()
  const existente = contexto.base.diarios.find((item) => item.obraId === obraId && item.data === dia)
  if (existente && !diarioEditavel(existente, hojeLocal())) {
    return <Tela titulo="Diário de obra"><Faixa texto="Este diário já está fechado, só para consulta." /></Tela>
  }
  return <Preenchimento obraId={obraId} data={dia} existente={existente} />
}

function Preenchimento({ obraId, data, existente }: { obraId: string; data: string; existente?: DiarioDeObra }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [climaManha, setClimaManha] = useState<Clima | null>(existente?.climaManha ?? null)
  const [climaTarde, setClimaTarde] = useState<Clima | null>(existente?.climaTarde ?? null)
  const [equipe, setEquipe] = useState(() => (existente?.equipe ?? []).map((item) => ({ funcao: item.funcao, quantidade: String(item.quantidade) })))
  const [etapaIds, setEtapaIds] = useState<string[]>(existente?.etapaIds ?? [])
  const [atividades, setAtividades] = useState(existente?.atividades ?? '')
  const [ocorrencias, setOcorrencias] = useState(existente?.ocorrencias ?? '')
  const [fotos, setFotos] = useState<FotoDiario[]>(existente?.fotos ?? [])
  const [erroFoto, setErroFoto] = useState<string | null>(null)
  if (!base || !usuario) return null
  const hoje = hojeLocal()
  const obra = base.obras.find((item) => item.id === obraId)!
  const etapas = etapasDaObra(base, obraId).filter((etapa) => !etapa.dataConclusao || etapaIds.includes(etapa.id))
  const opcoesDeFuncao = funcoesAtivas(base).filter((funcao) => !equipe.some((item) => item.funcao === funcao.nome)).map((funcao) => ({ valor: funcao.nome, rotulo: funcao.nome }))
  const ultimaEquipe = diariosDaObra(base, obraId).find((item) => item.data < data && item.equipe.length)?.equipe

  const mudarEquipe = (indice: number, parcial: Partial<{ funcao: string; quantidade: string }>) =>
    setEquipe((atual) => atual.map((item, i) => (i === indice ? { ...item, ...parcial } : item)))

  async function incluirFotos(origem: OrigemDaFoto) {
    setErroFoto(null)
    try {
      const escolha = await escolherFotos(origem)
      setErroFoto(escolha.erro ?? null)
      const relogio = relogioReal()
      setFotos((atual) => [...atual, ...escolha.fotos.map((foto) => ({ ...foto, id: relogio.novoId(), legenda: '' }))])
    } catch {
      setErroFoto('Não foi possível incluir a foto.')
    }
  }

  return (
    <Tela
      titulo={existente ? 'Corrigir diário' : 'Novo diário'}
      subtitulo={`${semGritar(obra.nome)} · ${textoDia(data)}`}
      subtituloDiscreto
      compacto={false}
      filete
      rodape={(
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Botao
            rotulo="Salvar diário"
            testID="salvar-diario"
            desabilitado={formulario.salvando}
            onPress={() => void formulario.executar(salvarDiario(base, usuario.id, obraId, { data, climaManha, climaTarde, equipe, etapaIds, atividades, ocorrencias, fotos }, hoje, relogioReal()))}
          />
        </>
      )}
    >
      <View style={ficha.folha}>
        {data < hoje && !existente ? <View style={ficha.bloco}><Faixa tom="alerta" texto="Este diário será marcado como lançado com atraso." /></View> : null}
        {usuario.administradorGeral && !usuario.fazVisitas ? <View style={ficha.bloco}><Faixa texto="Lançamento do administrador fica registrado, mas não conta como visita do engenheiro." /></View> : null}

        <SecaoDaFicha titulo="Clima" />
        <View style={ficha.bloco}>
          <EscolhaDeClima rotulo="Clima pela manhã" curto="Manhã" valor={climaManha} onChange={setClimaManha} erro={formulario.erros.climaManha} />
          <EscolhaDeClima rotulo="Clima à tarde" curto="Tarde" valor={climaTarde} onChange={setClimaTarde} erro={formulario.erros.climaTarde} />
        </View>

        <SecaoDaFicha titulo="Fotos" direita={String(fotos.length)} />
        <View style={ficha.bloco}>
          <BotoesDeFoto incluir={(origem) => void incluirFotos(origem)} />
          {erroFoto || formulario.erros.fotos ? <Text style={estilos.erro}>{erroFoto ?? formulario.erros.fotos}</Text> : <Text style={ficha.detalhe}>Pelo menos uma foto.</Text>}
          {fotos.map((foto, indice) => (
            <View key={foto.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <FotoDoDiario foto={foto} rotulo={`Foto ${indice + 1}`} miniatura />
              <View style={{ flex: 1, gap: 4 }}>
                <Campo rotulo={`Legenda ${indice + 1}`} valor={foto.legenda} onChange={(legenda) => setFotos((atual) => atual.map((item) => (item.id === foto.id ? { ...item, legenda } : item)))} />
                <Pressable accessibilityRole="button" accessibilityLabel={`Remover foto ${indice + 1}`} onPress={() => setFotos((atual) => atual.filter((item) => item.id !== foto.id))}>
                  <Text style={[estilos.link, { color: tema.perigo }]}>Remover foto</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>

        <SecaoDaFicha titulo="Atividades" />
        <View style={ficha.bloco}>
          {etapas.length ? (
            <View style={estilos.chips}>
              {etapas.map((etapa) => (
                <Chip
                  key={etapa.id}
                  texto={[etapa.nome, etapa.bloco].filter(Boolean).join(' · ')}
                  marcado={etapaIds.includes(etapa.id)}
                  onPress={() => setEtapaIds((atual) => (atual.includes(etapa.id) ? atual.filter((id) => id !== etapa.id) : [...atual, etapa.id]))}
                />
              ))}
            </View>
          ) : null}
          <Campo rotulo="O que foi feito no dia" valor={atividades} onChange={setAtividades} multilinha erro={formulario.erros.atividades} testID="diario-atividades" />
        </View>

        <SecaoDaFicha titulo="Equipe presente" direita={equipe.length ? String(equipe.reduce((soma, item) => soma + (Number(item.quantidade) || 0), 0)) : undefined} />
        {equipe.map((item, indice) => {
          const quantidade = Number(item.quantidade) || 0
          return (
            <View key={`${item.funcao}-${indice}`} style={[ficha.bloco, ficha.linha]}>
              <Text style={[estilos.texto, { flex: 1 }]} numberOfLines={1}>{item.funcao}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Diminuir ${item.funcao}`} hitSlop={6} style={estilos.passo} onPress={() => mudarEquipe(indice, { quantidade: String(Math.max(1, quantidade - 1)) })}>
                <Text style={estilos.passoTexto}>−</Text>
              </Pressable>
              <TextInput
                accessibilityLabel={`Quantidade de ${item.funcao}`}
                value={item.quantidade}
                onChangeText={(texto) => mudarEquipe(indice, { quantidade: texto.replace(/\D/g, '').slice(0, 3) })}
                keyboardType="number-pad"
                selectTextOnFocus
                style={estilos.quantidade}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={`Aumentar ${item.funcao}`} hitSlop={6} style={estilos.passo} onPress={() => mudarEquipe(indice, { quantidade: String(Math.min(999, quantidade + 1)) })}>
                <Text style={estilos.passoTexto}>+</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${item.funcao}`} hitSlop={8} style={estilos.removerLinha} onPress={() => setEquipe((atual) => atual.filter((_, i) => i !== indice))}>
                <Text style={estilos.erro}>✕</Text>
              </Pressable>
            </View>
          )
        })}
        <View style={ficha.bloco}>
          {formulario.erros.equipe ? <Text style={estilos.erro}>{formulario.erros.equipe}</Text> : null}
          {opcoesDeFuncao.length ? (
            <Seletor
              rotulo="Adicionar profissional"
              valor={null}
              opcoes={opcoesDeFuncao}
              onChange={(nomeEscolhido) => { if (nomeEscolhido) setEquipe((atual) => [...atual, { funcao: nomeEscolhido, quantidade: '1' }]) }}
              testID="diario-adicionar-funcao"
            />
          ) : (
            <Text style={ficha.detalhe}>{base.funcoesEquipe.length ? 'Todas as funções cadastradas já estão na equipe.' : 'Nenhuma função cadastrada. Peça ao administrador em Equipes e profissionais.'}</Text>
          )}
          {!equipe.length && ultimaEquipe ? (
            <Botao rotulo="Repetir a equipe do último diário" variante="fantasma" onPress={() => setEquipe(ultimaEquipe.map((item) => ({ funcao: item.funcao, quantidade: String(item.quantidade) })))} />
          ) : null}
        </View>

        <SecaoDaFicha titulo="Ocorrências" />
        <View style={ficha.bloco}>
          <Campo rotulo="Ocorrências (opcional)" valor={ocorrencias} onChange={setOcorrencias} multilinha dica="Falta de material, atraso, acidente." />
        </View>
      </View>
    </Tela>
  )
}

export function DetalheDiario({ obraId, diarioId }: { obraId: string; diarioId: string }) {
  const router = useRouter()
  const contexto = useDiario(obraId)
  const [erroPdf, setErroPdf] = useState<string | null>(null)
  const sessao = useSessao()
  const { base: dados, usuario: leitor, persistir } = sessao
  // Abrir o diário apaga o alerta de "diário novo".
  useEffect(() => {
    if (!dados || !leitor) return
    const vista = marcarDiarioVisto(dados, leitor.id, diarioId, new Date().toISOString())
    if (vista !== dados) void persistir(vista).catch(() => undefined)
  }, [dados, leitor, diarioId, persistir])
  if (!contexto) return null
  const { base, obra, ver, lancar } = contexto
  if (!ver) return <SemPermissao />
  const diario = obra ? base.diarios.find((item) => item.id === diarioId && item.obraId === obraId) : undefined
  if (!obra || !diario) return <Tela titulo="Diário de obra"><Faixa tom="erro" texto="Diário não encontrado." /></Tela>
  const etapas = etapasDaObra(base, obraId).filter((etapa) => diario.etapaIds.includes(etapa.id))
  const equipe = diario.equipe.map((item) => `${item.funcao} ${item.quantidade}`).join(' · ')
  const linhas = [
    { rotulo: 'Clima', valor: `Manhã ${ROTULO_CLIMA[diario.climaManha]} · Tarde ${ROTULO_CLIMA[diario.climaTarde]}` },
    { rotulo: 'Equipe', valor: equipe },
    { rotulo: 'Etapas', valor: etapas.map((etapa) => etapa.nome).join(', ') },
  ].filter((linha) => linha.valor)
  const textos = [
    { titulo: 'Atividades', texto: diario.atividades },
    { titulo: 'Ocorrências', texto: diario.ocorrencias },
  ].filter((item) => item.texto)
  const podeCorrigir = lancar && diarioEditavel(diario, hojeLocal())
  const gerarPdf = async () => {
    try {
      const html = diarioEmHtml(base, obraId, diario.id, await fotosParaPdf(diario.fotos))
      if (html) await entregarPdf(html, `Diário de obra - ${obra.nome} - ${formatarDataIso(diario.data)}`)
    } catch (e) {
      setErroPdf(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.')
    }
  }
  return (
    <Tela
      titulo={textoDia(diario.data)}
      subtitulo={`${semGritar(obra.nome)} · por ${diario.autorNome}`}
      subtituloDiscreto
      compacto={false}
      filete
      acao={podeCorrigir ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Corrigir" testID="corrigir-diario" hitSlop={8} onPress={() => router.push(`/andamento/${obraId}/diario/lancar?data=${diario.data}`)}>
          <Text style={[estilos.link, { color: tema.sobrePrimaria }]}>Corrigir</Text>
        </Pressable>
      ) : undefined}
      rodape={(
        <>
          {erroPdf ? <Faixa tom="alerta" texto={erroPdf} /> : null}
          <Botao rotulo="Gerar PDF do dia" variante="secundario" testID="gerar-pdf-diario" onPress={() => void gerarPdf()} />
        </>
      )}
    >
      <View style={ficha.folha}>
        <View style={[ficha.bloco, estilos.chips]}>
          <Etiqueta texto={diario.visita ? 'Conta como visita' : 'Não conta como visita'} tom={diario.visita ? 'bom' : 'neutro'} />
          {diario.comAtraso ? <Etiqueta texto="Lançado com atraso" tom="atencao" /> : null}
        </View>
        {linhas.map((linha) => (
          <View key={linha.rotulo} style={[ficha.bloco, estilos.linhaDado]}>
            <Text style={estilos.rotuloDado}>{linha.rotulo}</Text>
            <Text style={estilos.valorDado}>{linha.valor}</Text>
          </View>
        ))}
        {textos.map((item) => (
          <View key={item.titulo}>
            <SecaoDaFicha titulo={item.titulo} />
            <View style={ficha.bloco}><Text style={estilos.texto}>{item.texto}</Text></View>
          </View>
        ))}
        {diario.fotos.length ? <GradeDeFotos fotos={diario.fotos} /> : null}
      </View>
    </Tela>
  )
}

/** Miniaturas em grade; toque numa foto para vê-la grande, com a legenda. */
function GradeDeFotos({ fotos }: { fotos: FotoDiario[] }) {
  const { width } = useWindowDimensions()
  const [aberta, setAberta] = useState<number | null>(null)
  const lado = Math.floor((Math.min(width, 880) - 28 - 16) / 3)
  return (
    <View>
      <SecaoDaFicha titulo="Fotos" direita={String(fotos.length)} />
      <View style={[ficha.bloco, { flexDirection: 'row', flexWrap: 'wrap' }]}>
        {fotos.map((foto, indice) => (
          <Pressable key={foto.id} accessibilityRole="imagebutton" accessibilityLabel={foto.legenda || `Foto ${indice + 1}`} onPress={() => setAberta(indice)}>
            <View style={{ width: lado, height: lado }}>
              <FotoDoDiario foto={foto} rotulo={foto.legenda || `Foto ${indice + 1}`} lado={lado} />
            </View>
          </Pressable>
        ))}
      </View>
      <VisualizadorDeFotos fotos={fotos} indice={aberta} onMudar={setAberta} />
    </View>
  )
}

/** Foto em tela cheia, com a legenda e setas para a anterior e a próxima. `indice` nulo mantém fechado. */
export function VisualizadorDeFotos({ fotos, indice, onMudar }: { fotos: FotoDiario[]; indice: number | null; onMudar: (indice: number | null) => void }) {
  const atual = indice !== null ? fotos[indice] : null
  const temAnterior = indice !== null && indice > 0
  const temProxima = indice !== null && indice < fotos.length - 1
  return (
    <Modal visible={atual !== null} transparent animationType="fade" onRequestClose={() => onMudar(null)}>
      <View style={estilos.fundoFoto}>
        <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => onMudar(null)} accessibilityLabel="Fechar foto" />
        {atual ? <FotoDoDiario foto={atual} rotulo={atual.legenda || 'Foto'} grande /> : null}
        {atual?.legenda ? <Text style={estilos.legendaFoto}>{atual.legenda}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 24 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Foto anterior" disabled={!temAnterior} hitSlop={12} onPress={() => onMudar((indice ?? 0) - 1)}>
            <Text style={[estilos.seta, !temAnterior && { opacity: 0.25 }]}>‹</Text>
          </Pressable>
          <Text style={estilos.legendaFoto}>{indice !== null ? `${indice + 1} de ${fotos.length}` : ''}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Próxima foto" disabled={!temProxima} hitSlop={12} onPress={() => onMudar((indice ?? 0) + 1)}>
            <Text style={[estilos.seta, !temProxima && { opacity: 0.25 }]}>›</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={12} onPress={() => onMudar(null)}>
          <Text style={estilos.legendaFoto}>Fechar</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

const estilos = estilosDoTema(() => ({
  contagem: { ...tipografia.titulo, color: tema.tinta, fontSize: 24 },
  meta: { color: tema.douradoTexto, textDecorationLine: 'underline' },
  abrir: { color: tema.douradoTexto, fontSize: 20 },
  botoes: { flexDirection: 'row', gap: 8 },
  entre: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  texto: { ...tipografia.texto, color: tema.tinta, fontSize: 15, lineHeight: 21 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  erro: { ...tipografia.texto, color: tema.perigo, fontSize: 13 },
  link: { ...tipografia.titulo, color: tema.primaria, fontSize: 14 },
  ponto: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: tema.borda },
  pontoCheio: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco },
  chipMarcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  chipTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  foto: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: tema.suave },
  linhaDado: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  rotuloDado: { ...tipografia.titulo, color: tema.apagado, fontSize: 13, width: 64 },
  valorDado: { ...tipografia.texto, color: tema.tinta, fontSize: 15, lineHeight: 20, flex: 1 },
  fundoFoto: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 12, gap: 10 },
  fotoGrande: { width: '100%', height: '68%' },
  seta: { color: '#FFFFFF', fontSize: 44, lineHeight: 48 },
  legendaFoto: { ...tipografia.texto, color: '#FFFFFF', fontSize: 14, textAlign: 'center' },
  miniatura: { width: 96, height: 96, borderRadius: 10, backgroundColor: tema.suave },
  passo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: tema.suave },
  passoTexto: { ...tipografia.titulo, color: tema.primaria, fontSize: 20, lineHeight: 22 },
  quantidade: { ...tipografia.titulo, color: tema.tinta, fontSize: 16, width: 44, height: 36, textAlign: 'center', borderRadius: 4, borderWidth: 1, borderColor: tema.borda, paddingVertical: 0 },
  removerLinha: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
}))
