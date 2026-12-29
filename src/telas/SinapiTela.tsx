import { estilosDoTema } from '@/ui/estilosDoTema'
import * as DocumentPicker from 'expo-document-picker'
import { useCallback, useEffect, useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { formatarMoeda, formatarNumero } from '@/domain/datas'
import { conferirReferencia, type Conferencia } from '@/domain/sinapi/conferencia'
import { ErroDeFormato, lerArquivoSinapi, type Referencia } from '@/domain/sinapi/importacao'
import { buscarItens, carregarItensDoMes, importarReferencia, listarMeses, mesEmUso, type MesSinapi, type ResultadoDeBusca } from '@/nuvem/sinapi'
import { nuvemLigada } from '@/nuvem/cliente'
import { useFormulario } from '@/telas/usarFormulario'
import { useEhDono } from '@/nuvem/dono'
import { Botao, Campo, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { Etiqueta, Linha, Lista } from '@/ui/lista'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

type Etapa = 'inicio' | 'lendo' | 'conferir' | 'enviando'

function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split('-')
  return `${numero}/${ano}`
}

function quando(iso: string): string {
  const data = new Date(iso)
  return Number.isNaN(data.getTime()) ? '' : data.toLocaleDateString('pt-BR')
}

function mensagemDe(falha: unknown): string {
  return falha instanceof Error ? falha.message : 'Algo deu errado. Tente de novo.'
}

/** Importação mensal da tabela SINAPI (Goiás, com desoneração). Só o administrador geral, e no computador. */
export function SinapiTela() {
  const { usuario } = useFormulario()
  const dono = useEhDono(usuario)
  const [meses, setMeses] = useState<MesSinapi[] | null>(nuvemLigada ? null : [])
  const [etapa, setEtapa] = useState<Etapa>('inicio')
  const [erro, setErro] = useState<string | null>(null)
  const [pronto, setPronto] = useState<string | null>(null)
  const [referencia, setReferencia] = useState<Referencia | null>(null)
  const [conferencia, setConferencia] = useState<Conferencia | null>(null)
  const [andamento, setAndamento] = useState('')
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<'todos' | 'composicao' | 'insumo'>('todos')
  const [resultado, setResultado] = useState<{ chave: string; itens: ResultadoDeBusca[] } | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [erroBusca, setErroBusca] = useState<string | null>(null)

  const recarregar = useCallback(async () => {
    try {
      setMeses(await listarMeses())
    } catch (falha) {
      setErro(mensagemDe(falha))
      setMeses([])
    }
  }, [])

  useEffect(() => {
    if (!nuvemLigada) return
    let ativo = true
    listarMeses()
      .then((lista) => { if (ativo) setMeses(lista) })
      .catch((falha: unknown) => { if (ativo) { setErro(mensagemDe(falha)); setMeses([]) } })
    return () => { ativo = false }
  }, [])

  const emUso = meses ? mesEmUso(meses) : null
  const mesDaBusca = emUso?.mes
  const palavras = texto.trim()
  const chaveDaBusca = `${mesDaBusca}|${tipo}|${palavras}`

  // Espera a pessoa parar de digitar e descarta resposta velha, para não empilhar consultas.
  useEffect(() => {
    if (!mesDaBusca || palavras.length < 3) return
    let ativo = true
    const espera = setTimeout(() => {
      setBuscando(true)
      setErroBusca(null)
      buscarItens(mesDaBusca, palavras, tipo)
        .then((itens) => { if (ativo) setResultado({ chave: chaveDaBusca, itens }) })
        .catch((falha: unknown) => { if (ativo) setErroBusca(mensagemDe(falha)) })
        .finally(() => { if (ativo) setBuscando(false) })
    }, 250)
    return () => { ativo = false; clearTimeout(espera) }
  }, [mesDaBusca, palavras, tipo, chaveDaBusca])

  if (!usuario) return null
  if (dono === null) return null
  if (!dono) return <SemPermissao texto="Só o dono do aplicativo publica a tabela SINAPI. Os preços já aparecem na busca do orçamento." />
  const achados = resultado && resultado.chave === chaveDaBusca ? resultado.itens : null
  const noComputador = Platform.OS === 'web'

  async function escolherArquivo() {
    setErro(null)
    setPronto(null)
    try {
      const escolha = await DocumentPicker.getDocumentAsync({
        type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        copyToCacheDirectory: false,
        base64: false,
      })
      const arquivo = escolha.canceled ? null : escolha.assets[0]?.file
      if (!arquivo) return
      setEtapa('lendo')
      setAndamento('Lendo a planilha. Isso leva alguns segundos.')
      await new Promise((continuar) => setTimeout(continuar, 50))
      const lida = lerArquivoSinapi(new Uint8Array(await arquivo.arrayBuffer()))
      setAndamento('Comparando com o mês que está valendo.')
      await new Promise((continuar) => setTimeout(continuar, 50))
      const atual = meses ? mesEmUso(meses) : null
      const anteriores = atual ? await carregarItensDoMes(atual.mes) : null
      setReferencia(lida)
      setConferencia(conferirReferencia(lida, atual && anteriores ? { mes: atual.mes, itens: anteriores } : null))
      setEtapa('conferir')
    } catch (falha) {
      setErro(falha instanceof ErroDeFormato ? `O arquivo mudou de formato e não foi importado. ${falha.message} Me mande esta mensagem para ajustar a leitura.` : mensagemDe(falha))
      setEtapa('inicio')
    }
  }

  async function importar() {
    if (!referencia) return
    setEtapa('enviando')
    setErro(null)
    try {
      const jaExiste = Boolean(meses?.some((item) => item.mes === referencia.mes))
      const limpou = await importarReferencia(referencia, jaExiste, (enviados, total) => setAndamento(`Enviando para a nuvem: ${enviados} de ${total} itens.`))
      setPronto(`Tabela de ${nomeDoMes(referencia.mes)} importada e em uso.${limpou ? '' : ' A tabela antiga não pôde ser apagada; a próxima importação tenta de novo.'}`)
      setReferencia(null)
      setConferencia(null)
      setEtapa('inicio')
      await recarregar()
    } catch (falha) {
      // Ao substituir o próprio mês em uso, ele é apagado antes do envio.
      const perdeu = referencia.mes === emUso?.mes
      setErro(`Não foi possível importar. ${perdeu ? 'A tabela deste mês foi retirada para ser substituída: importe de novo antes de orçar.' : 'Nada foi trocado: o mês que estava valendo continua valendo.'} ${mensagemDe(falha)}`)
      await recarregar()
      setEtapa('conferir')
    }
  }

  function cancelar() {
    setReferencia(null)
    setConferencia(null)
    setErro(null)
    setEtapa('inicio')
  }

  return (
    <Tela titulo="Tabela SINAPI" subtitulo="Goiás, com desoneração" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {!nuvemLigada ? <Faixa tom="alerta" texto="A tabela SINAPI fica na nuvem. Entre com a conta da empresa, com internet." /> : null}
        {erro ? <Faixa tom="erro" texto={erro} /> : null}
        {pronto ? <Faixa tom="info" texto={pronto} /> : null}

        <Quadro titulo="Mês em uso">
          {meses === null ? <Text style={estilos.detalhe}>Carregando…</Text> : emUso ? (
            <>
              <Text style={estilos.destaque}>{nomeDoMes(emUso.mes)}</Text>
              <Text style={estilos.detalhe}>{formatarNumero(emUso.insumos, 0)} insumos e {formatarNumero(emUso.composicoes, 0)} composições · importada em {quando(emUso.importadoEm)}</Text>
            </>
          ) : <Text style={estilos.detalhe}>Nenhum mês importado ainda.</Text>}
          {meses && meses.length > 1 ? <Text style={estilos.detalhe}>Também guardados: {meses.filter((item) => item !== emUso).map((item) => nomeDoMes(item.mes)).join(', ')}</Text> : null}
        </Quadro>

        {etapa === 'inicio' ? (
          noComputador ? (
            <Botao rotulo={emUso ? 'Importar um mês novo' : 'Escolher o arquivo da SINAPI'} onPress={() => void escolherArquivo()} desabilitado={!nuvemLigada} testID="escolher-arquivo-sinapi" />
          ) : <Faixa texto="Para importar a tabela, abra o aplicativo no computador. Aqui no celular dá para consultar." />
        ) : null}
        {noComputador && etapa === 'inicio' ? <Text style={estilos.detalhe}>Escolha o arquivo SINAPI_Referência_AAAA_MM.xlsx baixado da Caixa. É só esse arquivo.</Text> : null}

        {etapa === 'lendo' || etapa === 'enviando' ? <Faixa texto={andamento} /> : null}

        {etapa === 'conferir' && conferencia ? <ConferenciaCartao conferencia={conferencia} /> : null}
        {etapa === 'conferir' ? (
          <View style={{ gap: 8 }}>
            {referencia && emUso ? <Faixa tom={referencia.mes < emUso.mes ? 'alerta' : 'info'} texto={referencia.mes === emUso.mes
              ? `A tabela de ${nomeDoMes(emUso.mes)} será substituída por este arquivo.`
              : `${referencia.mes < emUso.mes ? `Atenção: este arquivo é mais antigo que o mês em uso. ` : ''}Depois de importar, a tabela de ${nomeDoMes(emUso.mes)} será apagada. Os orçamentos já feitos não mudam.`} /> : null}
            <Botao rotulo={`Importar o mês ${referencia ? nomeDoMes(referencia.mes) : ''}`} onPress={() => void importar()} testID="importar-sinapi" />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={cancelar} />
          </View>
        ) : null}

        {emUso && etapa === 'inicio' ? (
          <View style={{ gap: 8 }}>
            <Text style={estilos.titulo}>Consultar a tabela</Text>
            <Campo rotulo="Buscar por palavras" valor={texto} onChange={setTexto} dica="Mínimo de 3 letras. Palavras em qualquer ordem." />
            <View style={estilos.chave}>
              {([['todos', 'Todos'], ['composicao', 'Composições'], ['insumo', 'Insumos']] as const).map(([valor, rotulo]) => (
                <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: tipo === valor }} onPress={() => setTipo(valor)} style={[estilos.parte, tipo === valor && estilos.marcada]} testID={`sinapi-${valor}`}>
                  <Text style={[estilos.parteTexto, tipo === valor && { color: tema.branco }]}>{rotulo}</Text>
                </Pressable>
              ))}
            </View>
            {erroBusca ? <Faixa tom="erro" texto={`A busca não respondeu: ${erroBusca}`} /> : null}
            {buscando ? <Text style={estilos.detalhe}>Buscando…</Text> : null}
            {achados && achados.length === 0 ? <Text style={estilos.detalhe}>Nada encontrado.</Text> : null}
            {achados && achados.length > 0 ? (
              <Lista>
                {achados.map((item, indice) => (
                  <Linha
                    key={`${item.tipo}-${item.codigo}`}
                    primeira={indice === 0}
                    titulo={item.descricao}
                    detalhe={detalheDoItem(item)}
                    direita={<View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={estilos.preco}>{item.preco === null ? 'sem preço' : formatarMoeda(item.preco)}</Text><Etiqueta texto={item.tipo === 'composicao' ? 'Composição' : 'Insumo'} tom={item.tipo === 'composicao' ? 'info' : 'neutro'} /></View>}
                  />
                ))}
              </Lista>
            ) : null}
          </View>
        ) : null}
      </View>
    </Tela>
  )
}

function detalheDoItem(item: ResultadoDeBusca): string {
  const partes = [`código ${item.codigo}`, item.unidade]
  if (item.tipo === 'composicao' && item.preco !== null) {
    partes.push(`material ${formatarMoeda(item.material)}`, `mão de obra ${formatarMoeda(item.maoDeObra)}`)
    if (item.equipamento > 0) partes.push(`equipamento ${formatarMoeda(item.equipamento)}`)
  } else if (item.classe) partes.push(item.classe.toLowerCase())
  return partes.join(' · ')
}

function ConferenciaCartao({ conferencia }: { conferencia: Conferencia }) {
  const { insumos, composicoes, insumosAntes, composicoesAntes } = conferencia
  return (
    <View style={{ gap: 10 }}>
      <Quadro titulo={`Conferência do arquivo de ${nomeDoMes(conferencia.mes)}`}>
        <Text style={estilos.detalhe}>
          Insumos com preço: {formatarNumero(insumos.comPreco, 0)} de {formatarNumero(insumos.total, 0)}{insumosAntes ? ` (antes: ${formatarNumero(insumosAntes.comPreco, 0)})` : ''}
        </Text>
        <Text style={estilos.detalhe}>
          Composições com preço: {formatarNumero(composicoes.comPreco, 0)} de {formatarNumero(composicoes.total, 0)}{composicoesAntes ? ` (antes: ${formatarNumero(composicoesAntes.comPreco, 0)})` : ''}
        </Text>
        {conferencia.mesAnterior ? (
          <Text style={estilos.detalhe}>Comparado com {nomeDoMes(conferencia.mesAnterior)}: {conferencia.novos} itens novos, {conferencia.sumiram} que não aparecem mais, {conferencia.precosQueMudaramMuito} com preço mudado em mais de 30%.</Text>
        ) : <Text style={estilos.detalhe}>Primeira importação: não há mês anterior para comparar.</Text>}
        <Text style={estilos.detalhe}>Composições com a divisão material e mão de obra diferente do custo oficial: {conferencia.divergentes}.</Text>
      </Quadro>
      {conferencia.avisos.length === 0 ? <Faixa texto="Nada estranho encontrado. Confira os números e importe." /> : conferencia.avisos.map((aviso) => <Faixa key={aviso.texto} tom={aviso.gravidade === 'atencao' ? 'alerta' : 'info'} texto={aviso.texto} />)}
      {conferencia.maioresVariacoes.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text style={estilos.titulo}>Maiores variações de preço</Text>
          <Lista>
            {conferencia.maioresVariacoes.map((item, indice) => (
              <Linha
                key={`${item.tipo}-${item.codigo}`}
                primeira={indice === 0}
                titulo={item.descricao}
                detalhe={`${formatarMoeda(item.antes)} → ${formatarMoeda(item.agora)} por ${item.unidade.toLowerCase()}`}
                direita={<Text style={estilos.preco}>{item.percentual > 0 ? '+' : ''}{formatarNumero(item.percentual, 1)}%</Text>}
              />
            ))}
          </Lista>
        </View>
      ) : null}
      {conferencia.sumiramAmostra.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text style={estilos.titulo}>Itens que não aparecem mais (primeiros {conferencia.sumiramAmostra.length})</Text>
          <Lista>
            {conferencia.sumiramAmostra.map((item, indice) => <Linha key={`${item.tipo}-${item.codigo}`} primeira={indice === 0} titulo={item.descricao} detalhe={`código ${item.codigo}`} />)}
          </Lista>
        </View>
      ) : null}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  chave: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  parte: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  marcada: { backgroundColor: tema.primaria },
  parteTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  destaque: { ...tipografia.titulo, color: tema.tinta, fontSize: 24 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  preco: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
}))
