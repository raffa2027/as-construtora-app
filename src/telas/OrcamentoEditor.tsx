import { estilosDoTema } from '@/ui/estilosDoTema'
import { usePreventRemove, useRouter } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Pressable, useWindowDimensions, View } from 'react-native'
import { apagarRascunhoOrcamento, carregarRascunhoOrcamento, guardarRascunhoOrcamento } from '@/dados/rascunhos'
import { formatarDataIso, formatarMoeda, quantidadeParaTexto } from '@/domain/datas'
import { relogioReal } from '@/domain/operacoes'
import {
  abrirRevisao, aprovarOrcamentos, avisosDoOrcamento, descartarOrcamento, devolverOrcamento, enviarParaAprovacao, gruposDaEtapa, itemDaSinapi, itemProprio, podeEditarOrcamento,
  podeAprovarOrcamento, podeVerOrcamento, precoDoItem, problemasParaEnviar, retirarEnvio, ROTULO_SITUACAO, salvarOrcamento, tituloDoOrcamento, totaisDoOrcamento, UNIDADES_DO_ITEM_PROPRIO,
  totalDoItem, trocarModoDoItem,
} from '@/domain/orcamento'
import { nomeDaPessoa } from '@/domain/pedidos'
import { conteudoIgual, conteudoVazio, rascunhoValeOferecer, type ConteudoOrcamento, type RascunhoOrcamento } from '@/domain/rascunhoOrcamento'
import type { EmpreitadaOrcamento, ItemOrcamento, ModoComposicao, SituacaoOrcamento, TipoCustoProprio } from '@/domain/tipos'
import type { ResultadoDeBusca } from '@/nuvem/sinapi'
import { BuscaSinapi } from '@/telas/BuscaSinapi'
import { CamposDaEmpreitada } from '@/telas/CamposDaEmpreitada'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoQuantidade, CampoReaisLivre, Carregando, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta, type Tom } from '@/ui/lista'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
/** A partir desta largura, cada item cabe numa linha só. */
const LARGURA_DE_COMPUTADOR = 900
const EDITAVEIS: SituacaoOrcamento[] = ['em_elaboracao', 'devolvido']
export const TOM_DA_SITUACAO: Record<SituacaoOrcamento | 'sem_orcamento', Tom> = {
  sem_orcamento: 'neutro',
  em_elaboracao: 'info',
  aguardando: 'atencao',
  aprovado: 'bom',
  devolvido: 'ruim',
  substituido: 'neutro',
}

const TIPOS_DE_CUSTO: { valor: TipoCustoProprio; rotulo: string }[] = [
  { valor: 'material', rotulo: 'Material' },
  { valor: 'mao_de_obra', rotulo: 'Diária' },
  { valor: 'equipamento', rotulo: 'Equipamento' },
  { valor: 'outros', rotulo: 'Outros' },
]

type Painel = 'busca' | 'proprio' | 'empreitada'

const FERRAMENTAS: { id: Painel; rotulo: string }[] = [
  { id: 'busca', rotulo: 'Buscar na SINAPI' },
  { id: 'proprio', rotulo: 'Item próprio' },
  { id: 'empreitada', rotulo: 'Empreitada' },
]

/** Os três caminhos para pôr algo no orçamento. Ficam parados no alto enquanto a lista rola. */
function BarraDeFerramentas({ painel, onEscolher }: { painel: Painel | null; onEscolher: (painel: Painel) => void }) {
  return (
    <View style={estilos.barra}>
      {FERRAMENTAS.map((item) => {
        const ativo = painel === item.id
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected: ativo }}
            accessibilityLabel={item.rotulo}
            testID={`ferramenta-${item.id}`}
            onPress={() => onEscolher(item.id)}
            style={({ pressed }) => [estilos.ferramenta, item.id !== 'busca' && estilos.ferramentaDivisa, ativo && estilos.ferramentaAtiva, pressed && { opacity: 0.7 }]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit style={[estilos.ferramentaTexto, ativo && { color: tema.sobrePrimaria }]}>{item.rotulo}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

function etiquetaDoItem(item: ItemOrcamento): string {
  if (item.origem === 'proprio') return item.tipoCusto === 'mao_de_obra' ? 'Item próprio · Diária' : 'Item próprio'
  if (item.origem === 'insumo') return 'Insumo SINAPI'
  return item.modo === 'com_mao_de_obra' ? 'SINAPI · com mão de obra' : 'SINAPI · sem mão de obra'
}

function mesPorExtenso(mes: string | null): string {
  if (!mes) return ''
  const [ano, mm] = mes.split('-')
  return `tabela ${mm}/${ano}`
}

/** Entrada da tela de montagem: carrega o rascunho guardado neste aparelho e só então abre o editor. */
export function OrcamentoEditor({ obraId, etapaId, numero: numeroDoOrcamento }: { obraId: string; etapaId: string; numero: number }) {
  const { base, usuario } = useFormulario()
  const usuarioId = usuario?.id
  const [rascunho, setRascunho] = useState<RascunhoOrcamento | null | undefined>(undefined)

  useEffect(() => {
    if (!usuarioId) return
    let ativo = true
    carregarRascunhoOrcamento(usuarioId, etapaId, numeroDoOrcamento)
      .then((lido) => { if (ativo) setRascunho(lido) })
      .catch(() => { if (ativo) setRascunho(null) })
    return () => { ativo = false }
  }, [usuarioId, etapaId, numeroDoOrcamento])

  if (!base || !usuario) return null
  const etapa = base.etapas.find((item) => item.id === etapaId && item.obraId === obraId)
  if (!etapa) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Etapa não encontrada." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  if (rascunho === undefined) return <Tela titulo={tituloDoOrcamento(numeroDoOrcamento)} subtitulo={etapa.nome} tituloMenor subtituloDiscreto compacto={false} filete><Carregando /></Tela>
  return <EditorInterno key={`${etapaId}-${numeroDoOrcamento}`} obraId={obraId} etapaId={etapaId} numero={numeroDoOrcamento} rascunho={rascunho} />
}

function EditorInterno({ obraId, etapaId, numero: numeroDoOrcamento, rascunho }: { obraId: string; etapaId: string; numero: number; rascunho: RascunhoOrcamento | null }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const largo = useWindowDimensions().width >= LARGURA_DE_COMPUTADOR
  const [liberado, setLiberado] = useState(false)
  const grupo = base ? (gruposDaEtapa(base, etapaId).find((item) => item.numero === numeroDoOrcamento) ?? null) : null
  const mostrado = grupo?.aberto ?? grupo?.vigente ?? null
  const podeEditar = Boolean(base && usuario && podeEditarOrcamento(base, usuario.id, obraId))
  const podeAprovar = Boolean(base && usuario && podeAprovarOrcamento(base, usuario.id, obraId))
  const editavel = podeEditar && (mostrado ? EDITAVEIS.includes(mostrado.situacao) : numeroDoOrcamento === 1 && !grupo)
  const salvo: ConteudoOrcamento = mostrado ? { itens: mostrado.itens, empreitadas: mostrado.empreitadas } : conteudoVazio()

  const [conteudo, setConteudo] = useState<ConteudoOrcamento>(salvo)
  const [oferta, setOferta] = useState<RascunhoOrcamento | null>(editavel && rascunhoValeOferecer(rascunho, salvo) ? rascunho : null)
  const [painel, setPainel] = useState<Painel | null>(null)
  const [devolvendo, setDevolvendo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [recente, setRecente] = useState<string | null>(null)
  /** O item ou a empreitada aberta para edição. O resto fica em linhas fechadas. */
  const [aberto, setAberto] = useState<string | null>(null)
  /** O último incluído, com a confirmação, para ficar claro que entrou. */
  const [incluido, setIncluido] = useState<{ id: string; texto: string } | null>(null)
  const [atividade, setAtividade] = useState('')
  const [detalhe, setDetalhe] = useState('')
  const [valorEmpreitada, setValorEmpreitada] = useState(0)
  const [empreiteiroNovo, setEmpreiteiroNovo] = useState<string | null>(null)
  const [erroEmpreitada, setErroEmpreitada] = useState<string | null>(null)
  const [descricao, setDescricao] = useState('')
  const [unidade, setUnidade] = useState('')
  const [tipoCusto, setTipoCusto] = useState<TipoCustoProprio | null>(null)
  const [quantidade, setQuantidade] = useState(0)
  const [preco, setPreco] = useState(0)
  const [erroProprio, setErroProprio] = useState<string | null>(null)

  const atual = editavel ? conteudo : salvo
  const sujo = editavel && !conteudoIgual(conteudo, salvo)
  const usuarioId = usuario?.id ?? ''

  const conteudoRef = useRef(conteudo)
  useEffect(() => {
    conteudoRef.current = conteudo
  }, [conteudo])

  // Rascunho automático: guarda neste aparelho o que ainda não foi salvo, e apaga quando não sobra diferença.
  useEffect(() => {
    if (!editavel || oferta || !usuarioId) return
    const espera = setTimeout(() => {
      if (sujo) void guardarRascunhoOrcamento(usuarioId, etapaId, numeroDoOrcamento, conteudoRef.current, relogio.agora())
      else void apagarRascunhoOrcamento(usuarioId, etapaId, numeroDoOrcamento)
    }, 500)
    return () => clearTimeout(espera)
  }, [conteudo, sujo, editavel, oferta, usuarioId, etapaId, numeroDoOrcamento])

  // Aviso ao sair com alteração não salva. O rascunho é guardado antes de sair.
  usePreventRemove(sujo && !liberado, ({ repeat }) => {
    void confirmar('Alterações não salvas', 'Estas alterações ficam guardadas como rascunho neste aparelho, mas só valem depois de tocar em Salvar. Sair mesmo assim?', 'Sair', 'Continuar editando').then(async (sair) => {
      if (!sair) return
      if (usuarioId) await guardarRascunhoOrcamento(usuarioId, etapaId, numeroDoOrcamento, conteudoRef.current, relogio.agora()).catch(() => undefined)
      setLiberado(true)
      repeat()
    })
  })

  if (!base || !usuario) return null
  const etapa = base.etapas.find((item) => item.id === etapaId)
  const obra = base.obras.find((item) => item.id === obraId)
  if (!etapa) return null
  const itemRecente = recente ? atual.itens.find((item) => item.id === recente) : undefined
  const totais = totaisDoOrcamento(atual)
  const avisos = avisosDoOrcamento(atual)
  const problemas = editavel ? problemasParaEnviar(atual) : []

  function trocarItens(troca: (itens: ItemOrcamento[]) => ItemOrcamento[]) {
    setConteudo((anterior) => ({ ...anterior, itens: troca(anterior.itens) }))
  }

  function adicionarDaSinapi(dados: ResultadoDeBusca, mes: string, modo: ModoComposicao): string | null {
    const repetido = conteudo.itens.findIndex((item) => item.origem === dados.tipo && item.codigo === dados.codigo)
    if (repetido >= 0) {
      return dados.tipo === 'composicao'
        ? `Esta composição já está na linha ${repetido + 1}. Na linha, use o botão para trocar entre com e sem mão de obra.`
        : `Este insumo já está na linha ${repetido + 1}. Ajuste a quantidade nela.`
    }
    const criado = itemDaSinapi(dados, mes, 0, relogio.novoId(), modo)
    if (!criado.ok) return criado.erro
    trocarItens((itens) => [...itens, criado.item])
    setRecente(criado.item.id)
    setIncluido({ id: criado.item.id, texto: 'Item adicionado' })
    return null
  }

  function adicionarProprio() {
    const nome = descricao.trim()
    if (!nome) return setErroProprio('Informe a descrição.')
    if (!tipoCusto) return setErroProprio('Escolha o tipo de custo.')
    if (!unidade && tipoCusto !== 'mao_de_obra') return setErroProprio('Escolha a unidade na lista.')
    if (!(quantidade > 0)) return setErroProprio('Informe a quantidade.')
    if (!(preco > 0)) return setErroProprio('Informe o preço.')
    const novoItem = relogio.novoId()
    setIncluido({ id: novoItem, texto: 'Item adicionado' })
    setAberto(null)
    trocarItens((itens) => [...itens, itemProprio({ id: novoItem, descricao: nome, unidade: tipoCusto === 'mao_de_obra' ? 'diária' : unidade, quantidade, preco, tipoCusto })])
    setDescricao('')
    setUnidade('')
    setTipoCusto(null)
    setQuantidade(0)
    setPreco(0)
    setErroProprio(null)
    setPainel(null)
  }

  function trocarEmpreitadas(troca: (lista: EmpreitadaOrcamento[]) => EmpreitadaOrcamento[]) {
    setConteudo((anterior) => ({ ...anterior, empreitadas: troca(anterior.empreitadas) }))
  }

  function adicionarEmpreitada() {
    if (!atividade.trim()) return setErroEmpreitada('Escolha a atividade na lista.')
    if (!(valorEmpreitada > 0)) return setErroEmpreitada('Informe o valor da empreitada.')
    const novaEmpreitada = relogio.novoId()
    setIncluido({ id: novaEmpreitada, texto: 'Empreitada adicionada' })
    setAberto(null)
    trocarEmpreitadas((lista) => [...lista, { id: novaEmpreitada, atividade: atividade.trim(), ...(detalhe.trim() ? { detalhe: detalhe.trim() } : {}), valor: valorEmpreitada, empreiteiroId: empreiteiroNovo }])
    setAtividade('')
    setDetalhe('')
    setValorEmpreitada(0)
    setEmpreiteiroNovo(null)
    setErroEmpreitada(null)
    setPainel(null)
  }

  function propsDaLinha(item: ItemOrcamento, indice: number) {
    return {
      indice,
      item,
      editavel,
      onQuantidade: (valor: number) => trocarItens((itens) => itens.map((outro) => (outro.id === item.id ? { ...outro, quantidade: valor } : outro))),
      onPreco: (valor: number) => trocarItens((itens) => itens.map((outro) => (outro.id === item.id ? { ...outro, precoProprio: valor } : outro))),
      onModo: () => trocarItens((itens) => itens.map((outro) => (outro.id === item.id ? trocarModoDoItem(outro, outro.modo === 'com_mao_de_obra' ? 'sem_mao_de_obra' : 'com_mao_de_obra') : outro))),
      onExcluir: () => trocarItens((itens) => itens.filter((outro) => outro.id !== item.id)),
    }
  }

  async function salvar() {
    setIncluido(null)
    setAberto(null)
    return formulario.executar(salvarOrcamento(base!, usuario!.id, etapaId, numeroDoOrcamento, conteudo, relogio), 'ficar')
  }

  /** O documento mostra o que está salvo: com mudança pendente, salva antes. */
  async function visualizar() {
    if (sujo) {
      const sim = await confirmar('Salvar antes de visualizar?', 'Há alterações não salvas. O documento mostra só o que está salvo.', 'Salvar e visualizar', 'Cancelar')
      if (!sim || !(await salvar())) return
    }
    router.push(`/andamento/${obraId}/orcamento/${etapaId}/documento?andamento=1`)
  }

  async function enviar() {
    if (!mostrado) return
    const sim = await confirmar('Enviar para aprovação?', 'Depois de enviado, o orçamento fica travado até o administrador decidir. Você pode retirar o envio enquanto ele não decidiu.', 'Enviar', 'Cancelar')
    if (sim) await formulario.executar(enviarParaAprovacao(base!, usuario!.id, mostrado.id, relogio), 'ficar')
  }

  async function retirar() {
    if (mostrado) await formulario.executar(retirarEnvio(base!, usuario!.id, mostrado.id, relogio), 'ficar')
  }

  async function aprovar() {
    if (!mostrado) return
    const sim = await confirmar('Aprovar este orçamento?', `Total: ${formatarMoeda(totais.total)}. Depois de aprovado, ele trava. Para mudar, o engenheiro abre uma revisão.`, 'Aprovar', 'Cancelar')
    if (sim) await formulario.executar(aprovarOrcamentos(base!, usuario!.id, [mostrado.id], relogio), 'ficar')
  }

  async function devolver() {
    if (!mostrado) return
    const resultado = devolverOrcamento(base!, usuario!.id, mostrado.id, motivo, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) {
      setDevolvendo(false)
      setMotivo('')
    }
  }

  async function revisar() {
    const sim = await confirmar('Abrir uma revisão?', 'A revisão copia os itens deste orçamento para você corrigir. O aprovado continua valendo até a revisão ser aprovada. Para só acrescentar itens, use um orçamento complementar.', 'Abrir revisão', 'Cancelar')
    if (sim) await formulario.executar(abrirRevisao(base!, usuario!.id, etapaId, numeroDoOrcamento, relogio), 'ficar')
  }

  async function descartar() {
    if (!mostrado) return
    const sim = await confirmar('Descartar este orçamento?', 'Os itens e as empreitadas dele serão apagados. Isso não pode ser desfeito.', 'Descartar', 'Cancelar')
    if (!sim) return
    await apagarRascunhoOrcamento(usuario!.id, etapaId, numeroDoOrcamento).catch(() => undefined)
    setLiberado(true)
    await formulario.executar(descartarOrcamento(base!, usuario!.id, mostrado.id))
  }

  const situacao = mostrado?.situacao ?? 'sem_orcamento'
  const verOrcamento = mostrado || (editavel && sujo) ? (
    <Pressable accessibilityRole="button" hitSlop={6} onPress={() => void visualizar()} disabled={formulario.salvando} style={estilos.verOrcamento} testID="visualizar-orcamento">
      <Text style={estilos.verOrcamentoTexto}>Visualizar orçamento</Text>
    </Pressable>
  ) : null
  const rodape = editavel ? (
    <View style={{ gap: 6 }}>
      {verOrcamento}
      {sujo ? <Text style={estilos.meta}>Há alterações não salvas, guardadas como rascunho.</Text> : null}
      <View style={estilos.linhaDoForm}>
        <View style={{ flex: 1.2 }}><Botao pequeno umaLinha rotulo={sujo ? 'Salvar orçamento' : 'Salvo'} onPress={() => void salvar()} desabilitado={!sujo || formulario.salvando} testID="salvar-orcamento" /></View>
        {mostrado ? <View style={{ flex: 1.4 }}><Botao pequeno umaLinha rotulo="Enviar para aprovação" variante="secundario" onPress={() => void enviar()} desabilitado={sujo || problemas.length > 0 || formulario.salvando} testID="enviar-orcamento" /></View> : null}
      </View>
    </View>
  ) : verOrcamento ?? undefined

  return (
    <Tela titulo={tituloDoOrcamento(numeroDoOrcamento)} subtitulo={[etapa.nome, obra?.nome].filter(Boolean).join(' · ')} rodape={rodape} fixo={editavel ? <BarraDeFerramentas painel={painel} onEscolher={(novo) => setPainel((atualPainel) => (atualPainel === novo ? null : novo))} /> : undefined} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        <View style={estilos.linhaHorizontal}>
          <Etiqueta texto={ROTULO_SITUACAO[situacao]} tom={TOM_DA_SITUACAO[situacao]} />
          {mostrado && mostrado.revisao > 1 ? <Etiqueta texto={`Revisão ${mostrado.revisao}`} tom="neutro" /> : null}
        </View>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {mostrado?.situacao === 'devolvido' && mostrado.motivoDevolucao ? <Faixa tom="alerta" texto={`Devolvido${mostrado.decididoPorNome ? ` por ${mostrado.decididoPorNome}` : ''}: ${mostrado.motivoDevolucao}`} /> : null}
        {mostrado?.situacao === 'aguardando' ? <Text style={estilos.detalhe}>{`Enviado${mostrado.enviadoEm ? ` em ${formatarDataIso(mostrado.enviadoEm.slice(0, 10))}` : ''}${mostrado.enviadoPorNome ? ` por ${mostrado.enviadoPorNome}` : ''}. Está travado até o administrador decidir.`}</Text> : null}
        {mostrado?.situacao === 'aprovado' ? <Faixa tom="info" texto={`Aprovado${mostrado.decididoEm ? ` em ${formatarDataIso(mostrado.decididoEm.slice(0, 10))}` : ''}${mostrado.decididoPorNome ? ` por ${mostrado.decididoPorNome}` : ''}. Para corrigir, abra uma revisão. Para acrescentar, use um orçamento complementar.`} /> : null}
        {!mostrado && !editavel ? <Faixa texto="Esta etapa ainda não tem orçamento." /> : null}
        {oferta ? (
          <View style={estilos.rascunho}>
            <Text style={estilos.rascunhoTexto}>{`Há um rascunho não salvo, guardado neste aparelho${oferta.guardadoEm ? ` em ${formatarDataIso(oferta.guardadoEm.slice(0, 10))}` : ''}. Quer recuperá-lo?`}</Text>
            <View style={estilos.linhaHorizontal}>
              <Pressable accessibilityRole="button" accessibilityLabel="Recuperar rascunho" hitSlop={8} onPress={() => { setConteudo({ itens: oferta.itens, empreitadas: oferta.empreitadas }); setOferta(null) }} style={[estilos.opcao, estilos.opcaoPrincipal]}>
                <Text style={[estilos.opcaoTexto, { color: tema.sobrePrimaria }]}>Recuperar</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Descartar rascunho" hitSlop={8} onPress={() => { void apagarRascunhoOrcamento(usuario.id, etapaId, numeroDoOrcamento).catch(() => undefined); setOferta(null) }} style={estilos.opcao}>
                <Text style={estilos.opcaoTexto}>Descartar</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {editavel && painel === 'busca' ? (
          <View style={estilos.painel}>
            {itemRecente ? (
              <>
                <Text style={estilos.nome}>Item adicionado. Informe a quantidade:</Text>
                <View style={estilos.cartao}><LinhaDoItem {...propsDaLinha(itemRecente, atual.itens.indexOf(itemRecente))} aberto /></View>
                <Botao rotulo="Buscar outro item" onPress={() => setRecente(null)} testID="buscar-outro" />
                <Botao rotulo="Concluir" variante="secundario" onPress={() => { setRecente(null); setPainel(null) }} />
              </>
            ) : null}
            <View style={itemRecente ? { display: 'none' } : { gap: 10 }}>
              <Text style={estilos.nome}>Buscar na SINAPI</Text>
              <BuscaSinapi onAdicionar={adicionarDaSinapi} />
            </View>
          </View>
        ) : null}
        {editavel && painel === 'proprio' ? (
          <View style={estilos.painel}>
            <Text style={estilos.nome}>Item próprio (fora da SINAPI)</Text>
            <Campo baixo rotulo="Descrição" valor={descricao} onChange={setDescricao} />
            <View style={estilos.linhaDoForm}>
              <View style={{ flex: 1.3 }}>
                <Seletor baixo rotulo="Tipo de custo" valor={tipoCusto} opcoes={TIPOS_DE_CUSTO} onChange={(valor) => setTipoCusto(valor as TipoCustoProprio | null)} />
              </View>
              {tipoCusto === 'mao_de_obra' ? null : (
                <View style={{ flex: 1 }}>
                  <Seletor baixo rotulo="Unidade" valor={unidade || null} opcoes={UNIDADES_DO_ITEM_PROPRIO} onChange={(valor) => setUnidade(valor ?? '')} />
                </View>
              )}
            </View>
            <View style={estilos.linhaDoForm}>
              <View style={{ flex: 1 }}><CampoQuantidade baixo rotulo={tipoCusto === 'mao_de_obra' ? 'Diárias' : 'Quantidade'} valor={quantidade} onChange={setQuantidade} /></View>
              <View style={{ flex: 1 }}><CampoReaisLivre baixo rotulo={tipoCusto === 'mao_de_obra' ? 'Diária (R$)' : 'Preço (R$)'} valor={preco} onChange={setPreco} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={estilos.rotuloDoTotal}>Total</Text>
                <Text style={estilos.totalDoForm} numberOfLines={1} adjustsFontSizeToFit>{formatarMoeda(Math.round(quantidade * preco * 100) / 100)}</Text>
              </View>
            </View>
            {erroProprio ? <Text style={estilos.erro}>{erroProprio}</Text> : null}
            <Botao pequeno rotulo="Adicionar item próprio" onPress={adicionarProprio} />
          </View>
        ) : null}
        {editavel && painel === 'empreitada' ? (
          <View style={estilos.painel}>
            <Text style={estilos.nome}>Empreitada de mão de obra</Text>
            <CamposDaEmpreitada editavel dados={{ atividade, detalhe, empreiteiroId: empreiteiroNovo }} onChange={(parcial) => {
              if (parcial.atividade !== undefined) setAtividade(parcial.atividade)
              if (parcial.detalhe !== undefined) setDetalhe(parcial.detalhe)
              if (parcial.empreiteiroId !== undefined) setEmpreiteiroNovo(parcial.empreiteiroId)
            }} aoLado={<CampoReaisLivre baixo rotulo="Valor (R$)" valor={valorEmpreitada} onChange={setValorEmpreitada} />} />
            {erroEmpreitada ? <Text style={estilos.erro}>{erroEmpreitada}</Text> : null}
            <Botao pequeno rotulo="Adicionar empreitada" onPress={adicionarEmpreitada} />
          </View>
        ) : null}

        {incluido && editavel && painel === null ? <Text accessibilityLiveRegion="polite" style={estilos.confirmacao}>✓ {incluido.texto}</Text> : null}
        <View style={estilos.quadro}>
          <Text style={estilos.faixa}>Itens ({atual.itens.length})</Text>
          {atual.itens.length === 0 ? <Text style={[estilos.detalhe, estilos.linhaDoQuadro]}>Nenhum item ainda.{editavel ? ' Use os botões do alto para buscar na SINAPI ou lançar um item próprio.' : ''}</Text> : null}
          {largo && atual.itens.length > 0 ? (
            <View style={[estilos.linhaDoQuadro, estilos.colunas]}>
              <Text style={[estilos.meta, { flex: 1 }]}>Descrição</Text>
              <Text style={[estilos.meta, estilos.aDireita, estilos.colunaQuantidade]}>Quantidade</Text>
              <Text style={[estilos.meta, estilos.aDireita, estilos.colunaPreco]}>Preço unitário</Text>
              <Text style={[estilos.meta, estilos.aDireita, estilos.colunaTotal]}>Total</Text>
              {editavel ? <View style={estilos.colunaAcoes} /> : null}
            </View>
          ) : null}
          {atual.itens.map((item, indice) => (
            <View key={item.id} style={[estilos.linhaDoQuadro, indice % 2 === 1 && estilos.zebra, editavel && incluido?.id === item.id && estilos.recemIncluido]}>
              <LinhaDoItem {...propsDaLinha(item, indice)} largo={largo} aberto={aberto === item.id} onEditar={() => { setAberto(item.id); setIncluido(null) }} onConcluir={() => setAberto(null)} />
            </View>
          ))}
        </View>

        <View style={estilos.quadro}>
          <Text style={estilos.faixa}>Empreitadas de mão de obra ({atual.empreitadas.length})</Text>
          {atual.empreitadas.length === 0 ? <Text style={[estilos.detalhe, estilos.linhaDoQuadro]}>Nenhuma empreitada.{editavel ? ' Use o botão Empreitada, no alto. Uma etapa pode ter várias, com empreiteiros diferentes.' : ''}</Text> : null}
          {atual.empreitadas.map((empreitada, indice) => {
            const excluir = editavel ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Excluir a empreitada ${indice + 1}`} hitSlop={10} onPress={() => trocarEmpreitadas((lista) => lista.filter((outra) => outra.id !== empreitada.id))}>
                <Text style={estilos.excluirItem}>Excluir</Text>
              </Pressable>
            ) : null
            const empreiteiro = base.pessoas.find((pessoa) => pessoa.id === empreitada.empreiteiroId)
            return (
              <View key={empreitada.id} style={[estilos.linhaDoQuadro, indice % 2 === 1 && estilos.zebra, editavel && incluido?.id === empreitada.id && estilos.recemIncluido]}>
                {editavel && aberto === empreitada.id ? (
                  <>
                    <View style={estilos.linhaHorizontal}>
                      <Text style={[estilos.nome, { flex: 1 }]}>Empreitada {indice + 1}</Text>
                      {excluir}
                    </View>
                    <CamposDaEmpreitada editavel dados={empreitada} onChange={(parcial) => trocarEmpreitadas((lista) => lista.map((outra) => (outra.id === empreitada.id ? { ...outra, ...parcial } : outra)))}
                      aoLado={<CampoReaisLivre baixo rotulo="Valor (R$)" valor={empreitada.valor} onChange={(valor) => trocarEmpreitadas((lista) => lista.map((outra) => (outra.id === empreitada.id ? { ...outra, valor } : outra)))} />} />
                    <Botao pequeno rotulo="Concluir" onPress={() => setAberto(null)} />
                  </>
                ) : (
                  <LinhaFechada
                    titulo={[empreitada.atividade || 'Sem atividade', empreitada.detalhe].filter(Boolean).join(' · ')}
                    detalhe={empreiteiro ? nomeDaPessoa(empreiteiro) : 'Empreiteiro não escolhido'}
                    valor={empreitada.valor}
                    acoes={editavel ? (
                      <>
                        <Pressable accessibilityRole="button" accessibilityLabel={`Editar a empreitada ${indice + 1}`} hitSlop={10} onPress={() => { setAberto(empreitada.id); setIncluido(null) }}>
                          <Text style={estilos.editar}>Editar</Text>
                        </Pressable>
                        {excluir}
                      </>
                    ) : null}
                  />
                )}
              </View>
            )
          })}
        </View>

        <Quadro titulo="Totais">
          <LinhaDeTotal rotulo="Material SINAPI" valor={totais.materialSinapi} />
          <LinhaDeTotal rotulo="Mão de obra SINAPI" valor={totais.maoDeObraSinapi} />
          {totais.outrosSinapi !== 0 ? <LinhaDeTotal rotulo="Equipamento e outros da SINAPI" valor={totais.outrosSinapi} /> : null}
          <LinhaDeTotal rotulo="Empreitadas digitadas" valor={totais.empreitada} />
          <LinhaDeTotal rotulo="Itens próprios" valor={totais.proprios} />
          <View style={estilos.separador} />
          <LinhaDeTotal rotulo="Total do orçamento" valor={totais.total} forte />
        </Quadro>
        {avisos.map((aviso) => <Faixa key={aviso} tom="alerta" texto={aviso} />)}
        {problemas.length > 0 && !sujo ? <Faixa tom="alerta" texto={`Para enviar, falta acertar: ${problemas.join(' ')}`} /> : null}

        {mostrado?.situacao === 'aguardando' && podeEditar && mostrado.enviadoPorId === usuario.id ? <Botao rotulo="Retirar o envio" variante="secundario" onPress={() => void retirar()} desabilitado={formulario.salvando} /> : null}
        {mostrado?.situacao === 'aguardando' && podeAprovar ? (
          <View style={{ gap: 8 }}>
            <Botao rotulo="Aprovar este orçamento" onPress={() => void aprovar()} desabilitado={formulario.salvando} testID="aprovar-este" />
            <LinkDePerigo rotulo={devolvendo ? 'Cancelar a devolução' : 'Devolver ao engenheiro'} onPress={() => { setDevolvendo((aberto) => !aberto); setMotivo('') }} />
            {devolvendo ? (
              <>
                <Campo rotulo="Motivo da devolução" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} dica="O engenheiro vê este motivo ao abrir o orçamento." />
                <Botao rotulo="Devolver" variante="perigo" onPress={() => void devolver()} desabilitado={formulario.salvando} />
              </>
            ) : null}
          </View>
        ) : null}
        {mostrado?.situacao === 'aprovado' && podeEditar && !grupo?.aberto ? <Botao rotulo="Abrir revisão para corrigir" variante="secundario" onPress={() => void revisar()} desabilitado={formulario.salvando} /> : null}
        {editavel && mostrado ? <LinkDePerigo rotulo="Descartar este orçamento" onPress={() => void descartar()} desabilitado={formulario.salvando} /> : null}
      </View>
    </Tela>
  )
}

/** Um item ou empreitada já incluído: o que é e quanto custa, sem caixas de digitar. */
function LinhaFechada({ titulo, detalhe, valor, alerta, acoes }: { titulo: string; detalhe: string; valor: number; alerta?: string; acoes: ReactNode }) {
  return (
    <View style={estilos.fechada}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.descricaoDaFechada}>{titulo}</Text>
        <Text style={estilos.meta}>{detalhe}</Text>
        {alerta ? <Text style={estilos.falta}>{alerta}</Text> : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Text style={estilos.numero}>{formatarMoeda(valor)}</Text>
        {acoes ? <View style={estilos.acoes}>{acoes}</View> : null}
      </View>
    </View>
  )
}

function LinkDePerigo({ rotulo, onPress, desabilitado }: { rotulo: string; onPress: () => void; desabilitado?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: desabilitado }} disabled={desabilitado} onPress={onPress} style={[estilos.link, desabilitado && { opacity: 0.5 }]}>
      <Text style={estilos.linkTexto}>{rotulo}</Text>
    </Pressable>
  )
}

function LinhaDeTotal({ rotulo, valor, forte }: { rotulo: string; valor: number; forte?: boolean }) {
  return (
    <View style={estilos.linhaHorizontal}>
      <Text style={[forte ? estilos.nome : estilos.detalhe, { flex: 1 }]}>{rotulo}</Text>
      <Text style={forte ? estilos.nome : estilos.valor}>{formatarMoeda(valor)}</Text>
    </View>
  )
}

/** Um item do orçamento: no celular em blocos, no computador numa linha só, debaixo dos nomes das colunas. */
function LinhaDoItem({ indice, item, editavel: podeMudar, largo, aberto, onEditar, onConcluir, onQuantidade, onPreco, onModo, onExcluir }: {
  indice: number
  item: ItemOrcamento
  editavel: boolean
  largo?: boolean
  /** Aberto para edição; fechado, mostra só o que é e quanto custa. */
  aberto?: boolean
  onEditar?: () => void
  onConcluir?: () => void
  onQuantidade: (valor: number) => void
  onPreco: (valor: number) => void
  onModo: () => void
  onExcluir: () => void
}) {
  const semQuantidade = !(item.quantidade > 0)
  const equipamentoFora = item.origem === 'composicao' && item.modo !== 'com_mao_de_obra' && (item.partes?.equipamento ?? 0) > 0
  const diaria = item.origem === 'proprio' && item.tipoCusto === 'mao_de_obra'
  const unidade = diaria ? (item.quantidade === 1 ? 'diária' : 'diárias') : item.unidade.toLowerCase()

  // Daqui para baixo, `editavel` é este item aberto para edição.
  const editavel = podeMudar && Boolean(aberto)
  const excluir = podeMudar ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`Excluir o item ${indice + 1}`} onPress={onExcluir} hitSlop={10}>
      <Text style={estilos.excluirItem}>Excluir</Text>
    </Pressable>
  ) : null

  const abrirOuFechar = podeMudar && (editavel ? onConcluir : onEditar) ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${editavel ? 'Concluir' : 'Editar'} o item ${indice + 1}`} onPress={editavel ? onConcluir : onEditar} hitSlop={10}>
      <Text style={estilos.editar}>{editavel ? 'Concluir' : 'Editar'}</Text>
    </Pressable>
  ) : null

  const descricao = (
    <View style={{ gap: 3 }}>
      <View style={estilos.topoDoItem}>
        <Text style={estilos.descricaoDoItem}>{indice + 1}. {item.descricao}</Text>
        {largo ? null : excluir}
      </View>
      <Text style={estilos.meta}>{[etiquetaDoItem(item), item.codigo ? `código ${item.codigo}` : '', mesPorExtenso(item.mes)].filter(Boolean).join(' · ')}</Text>
      {item.origem === 'composicao' && editavel ? (
        <Pressable accessibilityRole="button" onPress={onModo} style={estilos.trocar}>
          <Text style={estilos.trocarTexto}>{item.modo === 'com_mao_de_obra' ? 'Trocar para sem mão de obra' : 'Trocar para com mão de obra'}</Text>
        </Pressable>
      ) : null}
      {equipamentoFora ? <Text style={estilos.meta}>Equipamento da composição ({formatarMoeda(item.partes?.equipamento ?? 0)} por {unidade}) não está incluso. Lance à parte se for usar.</Text> : null}
      {semQuantidade && podeMudar ? <Text style={estilos.falta}>Informe a quantidade.</Text> : null}
    </View>
  )

  const quantidade = editavel ? (
    <CampoQuantidade celula rotulo={diaria ? 'Diárias' : unidade ? `Quantidade (${unidade})` : 'Quantidade'} valor={item.quantidade} onChange={onQuantidade} />
  ) : (
    <Text style={[estilos.numero, largo && estilos.aDireita]}>{`${quantidadeParaTexto(item.quantidade)} ${unidade}`.trim()}</Text>
  )
  const preco = editavel && item.origem === 'proprio' ? (
    <CampoReaisLivre celula rotulo="Preço unitário (R$)" valor={item.precoProprio ?? 0} onChange={onPreco} />
  ) : (
    <Text style={[estilos.numero, largo && estilos.aDireita]}>{formatarMoeda(precoDoItem(item))}</Text>
  )
  const total = <Text style={[estilos.numero, estilos.aDireita]}>{formatarMoeda(totalDoItem(item))}</Text>

  if (largo) {
    return (
      <View style={[estilos.colunas, semQuantidade && podeMudar && estilos.semQuantidade]}>
        <View style={{ flex: 1 }}>{descricao}</View>
        <View style={[estilos.colunaQuantidade, estilos.quantidadeNaLinha]}>
          <View style={{ flex: 1 }}>{quantidade}</View>
          {editavel && unidade ? <Text style={estilos.numero}>{unidade}</Text> : null}
        </View>
        <View style={estilos.colunaPreco}>{preco}</View>
        <View style={estilos.colunaTotal}>{total}</View>
        {podeMudar ? <View style={estilos.colunaAcoes}>{abrirOuFechar}{excluir}</View> : null}
      </View>
    )
  }

  if (podeMudar && !editavel) {
    return (
      <View style={semQuantidade && estilos.semQuantidade}>
        <LinhaFechada
          titulo={`${indice + 1}. ${item.descricao}`}
          detalhe={`${etiquetaDoItem(item)} · ${`${quantidadeParaTexto(item.quantidade)} ${unidade}`.trim()} × ${formatarMoeda(precoDoItem(item))}`}
          valor={totalDoItem(item)}
          alerta={semQuantidade ? 'Informe a quantidade.' : undefined}
          acoes={<>{abrirOuFechar}{excluir}</>}
        />
      </View>
    )
  }

  return (
    <View style={[{ gap: 6 }, semQuantidade && editavel && estilos.semQuantidade]}>
      {descricao}
      <View style={estilos.blocos}>
        <View style={[estilos.bloco, { flex: 1.1 }]}>
          <Text style={estilos.rotuloDoBloco}>{diaria ? 'Diárias' : editavel && unidade ? `Quantidade (${unidade})` : 'Quantidade'}</Text>
          {quantidade}
        </View>
        <View style={[estilos.bloco, estilos.divisa]}>
          <Text style={estilos.rotuloDoBloco}>{diaria ? 'Valor da diária' : 'Preço unitário'}</Text>
          {preco}
        </View>
        <View style={[estilos.bloco, estilos.divisa, estilos.blocoDoTotal]}>
          <Text style={[estilos.rotuloDoBloco, estilos.aDireita]}>Total</Text>
          {total}
        </View>
      </View>
      {editavel && onConcluir ? <Botao pequeno rotulo="Concluir" onPress={onConcluir} /> : null}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  barra: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  ferramenta: { flex: 1, paddingHorizontal: 2, paddingVertical: 7, alignItems: 'center', justifyContent: 'center' },
  ferramentaDivisa: { borderLeftWidth: 1, borderLeftColor: tema.primaria },
  ferramentaAtiva: { backgroundColor: tema.primaria },
  ferramentaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textAlign: 'center' },
  painel: { backgroundColor: tema.suave, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, padding: 10, gap: 8 },
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, overflow: 'hidden' },
  faixa: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 7 },
  linhaDoQuadro: { borderTopWidth: 1, borderTopColor: tema.fio, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  zebra: { backgroundColor: tema.papel },
  semQuantidade: { borderLeftWidth: 3, borderLeftColor: tema.alerta, paddingLeft: 8 },
  link: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 12 },
  linkTexto: { ...tipografia.titulo, color: tema.perigo, fontSize: 13, textDecorationLine: 'underline' },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  valor: { ...tipografia.textoNegrito, color: tema.tinta, fontSize: 14 },
  erro: { ...tipografia.texto, color: tema.perigo, fontSize: 13 },
  cartao: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, padding: 12, gap: 8 },
  linhaHorizontal: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rascunho: { backgroundColor: tema.alertaFundo, borderRadius: 8, padding: 10, gap: 8 },
  rascunhoTexto: { ...tipografia.texto, color: tema.alerta, fontSize: 13, lineHeight: 18 },
  opcao: { borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, backgroundColor: tema.branco, paddingHorizontal: 14, paddingVertical: 6 },
  opcaoPrincipal: { backgroundColor: tema.primaria },
  opcaoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  linhaDoForm: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  rotuloDoTotal: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  totalDoForm: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, minHeight: 38, lineHeight: 38 },
  topoDoItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  descricaoDoItem: { ...tipografia.texto, color: tema.tinta, fontSize: 13, lineHeight: 18, flex: 1 },
  meta: { ...tipografia.texto, color: tema.apagado, fontSize: 11, lineHeight: 15 },
  falta: { ...tipografia.texto, color: tema.alerta, fontSize: 12 },
  excluirItem: { ...tipografia.texto, color: tema.perigo, fontSize: 12, textDecorationLine: 'underline' },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  aDireita: { textAlign: 'right' },
  blocos: { flexDirection: 'row', borderWidth: 1, borderColor: tema.fio, borderRadius: 6, overflow: 'hidden', backgroundColor: tema.branco },
  bloco: { flex: 1, paddingHorizontal: 7, paddingVertical: 3, gap: 1 },
  divisa: { borderLeftWidth: 1, borderLeftColor: tema.fio },
  blocoDoTotal: { backgroundColor: tema.papel },
  rotuloDoBloco: { ...tipografia.texto, color: tema.apagado, fontSize: 10 },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quantidadeNaLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  colunaQuantidade: { width: 130 },
  colunaPreco: { width: 110 },
  colunaTotal: { width: 110 },
  colunaAcoes: { width: 110, flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  fechada: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  descricaoDaFechada: { ...tipografia.texto, color: tema.tinta, fontSize: 13, lineHeight: 18 },
  acoes: { flexDirection: 'row', gap: 14 },
  editar: { ...tipografia.texto, color: tema.tinta, fontSize: 12, textDecorationLine: 'underline' },
  verOrcamento: { alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 12 },
  verOrcamentoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  confirmacao: { ...tipografia.titulo, color: tema.sucesso, backgroundColor: tema.sucessoFundo, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12 },
  recemIncluido: { backgroundColor: tema.sucessoFundo, borderLeftWidth: 4, borderLeftColor: tema.sucesso },
  trocar: { alignSelf: 'flex-start', borderRadius: 8, borderWidth: 1, borderColor: tema.borda, paddingHorizontal: 10, paddingVertical: 6 },
  trocarTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda, marginVertical: 2 },
}))
