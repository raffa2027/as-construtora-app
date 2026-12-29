import { estilosDoTema } from '@/ui/estilosDoTema'
import * as DocumentPicker from 'expo-document-picker'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform, Pressable, View, useWindowDimensions } from 'react-native'
import { arquivoPodeSerAberto, guardarArquivo, visualizarArquivo } from '@/dados/arquivos'
import type { Visualizacao } from '@/dados/arquivosComum'
import { escolherFotos } from '@/dados/fotos'
import { tipoDeArquivo } from '@/domain/tipoDeArquivo'
import { IconeDeArquivo } from '@/ui/IconeDeArquivo'
import { formatarDataIso, formatarMoeda, formatarNumero, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { relogioReal } from '@/domain/operacoes'
import { gruposDePedidos, itensComDesconto, podeConsultarCompras, tituloDoPedido } from '@/domain/pedidos'
import {
  anexarAoRecebimento, conferirCorrecoes, corrigirRecebimento, encerrarPedido, podeCorrigirRecebimento, excluirRecebimento, removerAnexoRecebimento, OPCOES_DOCUMENTO, podeDesfazerRecebimento, podeReceber, recebimentosDoPedido, registrarRecebimento, ROTULO_DOCUMENTO,
  cancelarPedidoDeCorrecao, conferirDiferencaDaNota, corrigirValorDaNota, correcaoEmAberto, diferencaDaNota, pedirCorrecaoDaEntrega, podeCorrigirValorDaNota, responderQueNaoHaErro,
  rotuloDoRecebimento, situacaoDoRecebimento, valorPeloPedidoDaEntrega, type EstadoDoRecebimento,
} from '@/domain/recebimentos'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, DocumentoDoRecebimento, PedidoCompra, RecebimentoCompra } from '@/domain/tipos'
import { AcoesDoArquivo } from '@/telas/ArquivoTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoQuantidade, CampoValor, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { umBotaoDeFoto } from '@/ui/umBotaoDeFoto'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta, type Tom } from '@/ui/lista'
import { Visualizador } from '@/ui/visualizador'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

export const TOM_DO_ESTADO: Record<EstadoDoRecebimento, Tom> = { aberto: 'atencao', parcial: 'info', fechado: 'bom', encerrado: 'neutro' }

function unidade(texto: string): string {
  return texto.toLowerCase()
}

function tamanho(bytes: number | null): string {
  if (bytes === null) return ''
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** Tirar foto, escolher da galeria ou escolher um PDF. Entrega os arquivos já guardados no aparelho. */
export function EscolherAnexo({ aoEscolher, desabilitado }: { aoEscolher: (arquivos: ArquivoRevisao[]) => void; desabilitado?: boolean }) {
  const [erro, setErro] = useState<string | null>(null)

  async function escolher(origem: 'camera' | 'galeria' | 'pdf') {
    setErro(null)
    try {
      if (origem === 'pdf') {
        const resultado = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true, base64: Platform.OS === 'web' })
        const asset = resultado.canceled ? null : resultado.assets[0]
        if (!asset) return
        aoEscolher([await guardarArquivo({ nomeArquivo: asset.name, mime: asset.mimeType ?? 'application/pdf', tamanho: asset.size ?? null, uri: asset.uri, base64: asset.base64 ?? null })])
        return
      }
      const escolha = await escolherFotos(origem, { recortar: true })
      setErro(escolha.erro ?? null)
      if (escolha.fotos.length > 0) aoEscolher(escolha.fotos)
    } catch {
      setErro('Não foi possível guardar este arquivo no aparelho.')
    }
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={estilos.linha}>
        {umBotaoDeFoto ? (
          <View style={{ flex: 1, flexBasis: 0, minWidth: 0 }}><Botao pequeno rotulo="Incluir foto" variante="secundario" onPress={() => void escolher('galeria')} desabilitado={desabilitado} testID="anexo-foto" /></View>
        ) : (
          <>
            <View style={{ flex: 1, flexBasis: 0, minWidth: 0 }}><Botao pequeno rotulo="Foto" variante="secundario" onPress={() => void escolher('camera')} desabilitado={desabilitado} testID="anexo-foto" /></View>
            <View style={{ flex: 1, flexBasis: 0, minWidth: 0 }}><Botao pequeno rotulo="Galeria" variante="secundario" onPress={() => void escolher('galeria')} desabilitado={desabilitado} /></View>
          </>
        )}
        <View style={{ flex: 1, flexBasis: 0, minWidth: 0 }}><Botao pequeno rotulo="PDF" variante="secundario" onPress={() => void escolher('pdf')} desabilitado={desabilitado} testID="anexo-pdf" /></View>
      </View>
      {erro ? <Text style={[estilos.detalhe, { color: tema.perigo }]}>{erro}</Text> : null}
    </View>
  )
}

/** O anexo como cartão, para a conversa: o balão se ajusta ao conteúdo, então a largura é fixa. */
export function CartaoDeAnexo({ anexo, onAbrir }: { anexo: ArquivoRevisao; onAbrir: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${anexo.nomeArquivo}`} onPress={onAbrir} style={estilos.cartao}>
      <IconeDeArquivo nome={anexo.nomeArquivo} mime={anexo.mime} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={estilos.nomeItem} numberOfLines={1}>{anexo.nomeArquivo}</Text>
        <Text style={estilos.rotuloAnexo}>{[tipoDeArquivo(anexo.nomeArquivo, anexo.mime).nome, tamanho(anexo.tamanho)].filter(Boolean).join(' · ')}</Text>
      </View>
    </Pressable>
  )
}

export function LinhaDeAnexo({ anexo, onAbrir, onRemover }: { anexo: ArquivoRevisao & { id?: string }; onAbrir?: () => void; onRemover?: () => void }) {
  return (
    <View style={estilos.linha}>
      <IconeDeArquivo nome={anexo.nomeArquivo} mime={anexo.mime} />
      <Text style={[estilos.nomeItem, { flex: 1 }]} numberOfLines={1}>
        {anexo.nomeArquivo}{anexo.tamanho ? ` · ${tamanho(anexo.tamanho)}` : ''}
      </Text>
      {onAbrir ? <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ou enviar ${anexo.nomeArquivo}`} hitSlop={8} onPress={onAbrir}><Text style={estilos.link}>Abrir ou enviar</Text></Pressable> : null}
      {onRemover ? <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${anexo.nomeArquivo}`} hitSlop={8} onPress={onRemover}><Text style={estilos.remover}>Remover</Text></Pressable> : null}
    </View>
  )
}

/** Em um pedido aprovado: o que já chegou, o botão de registrar a entrega, o encerramento e as entregas feitas. */
export function QuadroDeRecebimento({ pedido }: { pedido: PedidoCompra }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const [novosValores, setNovosValores] = useState<Record<string, string>>({})
  const [textos, setTextos] = useState<Record<string, string>>({})
  if (!base || !usuario) return null
  const situacao = situacaoDoRecebimento(base, pedido)
  const entregas = recebimentosDoPedido(base, pedido.obraId, pedido.numero).filter((item) => item.tipo === 'entrega')
  const podeLancar = podeReceber(base, usuario.id, pedido.obraId)
  const podeDesfazer = podeDesfazerRecebimento(base, usuario.id, pedido.obraId)
  const aguardando = situacao.estado === 'aberto' || situacao.estado === 'parcial'

  async function encerrar() {
    const faltam = situacao.itens.filter((linha) => linha.pendente > 0).length
    const sim = await confirmar(
      `Encerrar ${tituloDoPedido(pedido.numero)}?`,
      `O que ainda não chegou (${faltam} ${faltam === 1 ? 'item' : 'itens'}) deixa de ser esperado. O que já chegou continua valendo. Só o administrador pode desfazer.`,
      'Encerrar', 'Cancelar',
    )
    if (!sim) return
    await formulario.executar(encerrarPedido(base!, usuario!.id, pedido.obraId, pedido.numero, relogio), 'ficar')
  }

  async function anexar(recebimentoId: string, arquivos: ArquivoRevisao[]) {
    await formulario.executar(anexarAoRecebimento(base!, usuario!.id, recebimentoId, arquivos, relogio), 'ficar')
  }

  async function removerAnexo(recebimentoId: string, anexoId: string) {
    const sim = await confirmar('Remover este anexo?', 'O documento deixa de ficar guardado neste recebimento.', 'Remover', 'Cancelar')
    if (!sim) return
    await formulario.executar(removerAnexoRecebimento(base!, usuario!.id, recebimentoId, anexoId), 'ficar')
  }

  async function salvarValorDaNota(id: string) {
    const numero = interpretarNumero(novosValores[id] ?? '')
    const resultado = corrigirValorDaNota(base!, usuario!.id, id, typeof numero === 'number' ? numero : null, relogio)
    if (await formulario.executar(resultado, 'ficar')) setNovosValores((atual) => ({ ...atual, [id]: '' }))
  }
  const texto = (chave: string) => textos[chave] ?? ''
  const mudarTexto = (chave: string, valor: string) => setTextos((atual) => ({ ...atual, [chave]: valor }))
  async function pedirCorrecao(id: string) {
    const resultado = pedirCorrecaoDaEntrega(base!, usuario!.id, id, texto(`recado-${id}`), relogio)
    if (await formulario.executar(resultado, 'ficar')) mudarTexto(`recado-${id}`, '')
  }
  async function cancelarCorrecao(id: string) {
    const sim = await confirmar('Cancelar o pedido de correção?', 'O engenheiro deixa de receber o alerta. A diferença da nota continua para você conferir.', 'Cancelar o pedido', 'Voltar')
    if (sim) await formulario.executar(cancelarPedidoDeCorrecao(base!, usuario!.id, id), 'ficar')
  }
  async function responderSemErro(id: string) {
    const resultado = responderQueNaoHaErro(base!, usuario!.id, id, texto(`resposta-${id}`), relogio)
    if (await formulario.executar(resultado, 'ficar')) mudarTexto(`resposta-${id}`, '')
  }
  async function conferir(id: string) {
    const sim = await confirmar('Aceitar a diferença?', 'A nota veio com valor diferente do pedido. Ao confirmar, o alerta some e fica registrado que você conferiu. As parcelas e o gasto continuam pelo valor do pedido.', 'Conferi', 'Cancelar')
    if (sim) await formulario.executar(conferirDiferencaDaNota(base!, usuario!.id, id, relogio), 'ficar')
  }
  async function conferirAsCorrecoes(id: string) {
    await formulario.executar(conferirCorrecoes(base!, usuario!.id, id, relogio), 'ficar')
  }
  async function excluir(id: string, encerramento: boolean) {
    const sim = await confirmar(encerramento ? 'Desfazer o encerramento?' : 'Excluir este recebimento?', encerramento ? 'O pedido volta a esperar o que falta chegar.' : 'O que chegou nesta entrega deixa de contar no pedido.', encerramento ? 'Desfazer' : 'Excluir', 'Cancelar')
    if (!sim) return
    await formulario.executar(excluirRecebimento(base!, usuario!.id, id), 'ficar')
  }

  return (
    <View>
      <SecaoDaFicha titulo="Recebimento" direita="Chegou" />
      <View style={[ficha.bloco, ficha.linha]}>
        <Etiqueta texto={rotuloDoRecebimento(situacao)} tom={TOM_DO_ESTADO[situacao.estado]} />
      </View>
      {situacao.itens.map((linha) => (
        <View key={linha.item.id} style={[ficha.bloco, ficha.linha]}>
          <Text style={[ficha.texto, { flex: 1 }]}>{linha.item.nome}</Text>
          <Text style={[ficha.valor, linha.pendente === 0 && { color: tema.sucesso }]}>
            {formatarNumero(linha.recebido)} de {formatarNumero(linha.pedido)} {unidade(linha.item.unidade)}
          </Text>
        </View>
      ))}
      <View style={ficha.bloco}>
        <Text style={estilos.detalhe}>Recebido até agora: {formatarMoeda(situacao.valorRecebido)}</Text>
        {situacao.encerramento ? (
          <View style={estilos.linha}>
            <Text style={[estilos.detalhe, { flex: 1 }]}>Encerrado por {situacao.encerramento.criadoPorNome} em {formatarDataIso(situacao.encerramento.data)}.</Text>
            {podeDesfazer ? <Botao pequeno rotulo="Desfazer o encerramento" variante="secundario" onPress={() => void excluir(situacao.encerramento!.id, true)} desabilitado={formulario.salvando} /> : null}
          </View>
        ) : null}
        {podeLancar && aguardando ? (
          <>
            <Botao rotulo="Registrar recebimento" onPress={() => router.push(`/andamento/${pedido.obraId}/compras/receber/${pedido.id}`)} testID="registrar-recebimento" />
            <Botao rotulo="Encerrar pedido com o que chegou" variante="secundario" onPress={() => void encerrar()} desabilitado={formulario.salvando} />
          </>
        ) : null}
      </View>
      {entregas.length > 0 ? <SecaoDaFicha titulo="Entregas registradas" /> : null}
      {entregas.map((entrega) => (
        <View key={entrega.id} style={estilos.entrega}>
          <View style={ficha.bloco}>
            <Text style={ficha.forte}>
              {entrega.documento ? ROTULO_DOCUMENTO[entrega.documento] : 'Documento'} {entrega.numeroDocumento}
            </Text>
            <Text style={ficha.detalhe}>{formatarDataIso(entrega.data)} · registrado por {entrega.criadoPorNome}{entrega.corrigidoPorNome ? ` · corrigido por ${entrega.corrigidoPorNome}` : ''}</Text>
            {podeCorrigirRecebimento(base, usuario.id, entrega, relogio.agora()) || podeDesfazer ? (
              <View style={estilos.linha}>
                {podeCorrigirRecebimento(base, usuario.id, entrega, relogio.agora()) ? (
                  <View style={{ flex: 1 }}><Botao pequeno rotulo="Corrigir entrega" variante="secundario" onPress={() => router.push(`/andamento/${pedido.obraId}/compras/receber/${pedido.id}?recebimentoId=${entrega.id}`)} testID="corrigir-recebimento" /></View>
                ) : null}
                {podeDesfazer ? <View style={{ flex: 1 }}><Botao pequeno rotulo="Excluir entrega" variante="perigo" onPress={() => void excluir(entrega.id, false)} desabilitado={formulario.salvando} testID="excluir-recebimento" /></View> : null}
              </View>
            ) : null}
          </View>
          {entrega.itens.map((linha) => {
            const item = pedido.itens.find((outro) => outro.id === linha.itemId)
            return (
              <View key={linha.itemId} style={[ficha.bloco, ficha.linha]}>
                <Text style={[ficha.texto, { flex: 1 }]}>{item?.nome ?? 'Item'}</Text>
                <Text style={ficha.valor}>{formatarNumero(linha.quantidade)} {item ? unidade(item.unidade) : ''}</Text>
              </View>
            )
          })}
          <View style={ficha.bloco}>
          {entrega.valorDocumento ? (
            <View style={{ gap: 8 }}>
              {diferencaDaNota(entrega) === 0 ? <Text style={estilos.detalhe}>{`Valor da nota: ${formatarMoeda(entrega.valorDocumento)} · confere com o pedido`}</Text> : (
                <Faixa
                  tom={entrega.diferencaConferida ? undefined : 'alerta'}
                  texto={`Valor da nota: ${formatarMoeda(entrega.valorDocumento)}. Pelo pedido seriam ${formatarMoeda(valorPeloPedidoDaEntrega(entrega))}: a nota veio ${formatarMoeda(Math.abs(diferencaDaNota(entrega)))} a ${diferencaDaNota(entrega) > 0 ? 'mais' : 'menos'}.${entrega.diferencaConferida ? ` Conferida por ${entrega.diferencaConferida.porNome} em ${formatarDataIso(entrega.diferencaConferida.em.slice(0, 10))}.` : ''}`}
                />
              )}
              {podeCorrigirValorDaNota(base, usuario.id, entrega) ? (
                <View style={{ gap: 6 }}>
                  <CampoValor semRolar rotulo="Digitou errado? Informe o valor correto da nota (R$)" valor={novosValores[entrega.id] ?? ''} onChange={(texto) => setNovosValores((atual) => ({ ...atual, [entrega.id]: texto }))} erro={formulario.erros.valorDocumento} />
                  <Botao pequeno rotulo="Salvar o valor da nota" variante="secundario" onPress={() => void salvarValorDaNota(entrega.id)} desabilitado={formulario.salvando || !(novosValores[entrega.id] ?? '').trim()} testID="salvar-valor-nota" />
                </View>
              ) : null}
              {diferencaDaNota(entrega) !== 0 && !entrega.diferencaConferida && podeDesfazer ? (
                <Botao rotulo="Conferi, está certo" variante="secundario" onPress={() => void conferir(entrega.id)} desabilitado={formulario.salvando} testID="conferir-diferenca" />
              ) : null}
            </View>
          ) : null}
          {entrega.correcaoPedida ? (
            <View style={{ gap: 8 }}>
              <Faixa tom="alerta" texto={`${entrega.correcaoPedida.porNome} pediu a correção em ${formatarDataIso(entrega.correcaoPedida.em.slice(0, 10))}: ${entrega.correcaoPedida.recado}`} />
              {entrega.correcaoPedida.semErro ? <Faixa texto={`${entrega.correcaoPedida.semErro.porNome} respondeu que não há erro: ${entrega.correcaoPedida.semErro.texto}`} /> : null}
              {correcaoEmAberto(entrega) && !podeDesfazer && podeLancar ? (
                <View style={{ gap: 6 }}>
                  <Campo rotulo="Está certo? Explique para o administrador" valor={texto(`resposta-${entrega.id}`)} onChange={(valor) => mudarTexto(`resposta-${entrega.id}`, valor)} multilinha erro={formulario.erros.resposta} />
                  <Botao pequeno rotulo="Responder que não há erro" variante="secundario" onPress={() => void responderSemErro(entrega.id)} desabilitado={formulario.salvando || !texto(`resposta-${entrega.id}`).trim()} testID="responder-sem-erro" />
                </View>
              ) : null}
              {podeDesfazer ? <Botao pequeno rotulo="Cancelar o pedido de correção" variante="secundario" onPress={() => void cancelarCorrecao(entrega.id)} desabilitado={formulario.salvando} testID="cancelar-correcao" /> : null}
            </View>
          ) : null}
          {podeDesfazer && (!entrega.correcaoPedida || entrega.correcaoPedida.semErro) && diferencaDaNota(entrega) !== 0 && !entrega.diferencaConferida ? (
            <View style={{ gap: 6 }}>
              <Campo rotulo="Recado para o engenheiro corrigir" valor={texto(`recado-${entrega.id}`)} onChange={(valor) => mudarTexto(`recado-${entrega.id}`, valor)} multilinha erro={formulario.erros.recado} dica="Ele recebe um alerta com este recado e pode corrigir a entrega." />
              <Botao pequeno rotulo={entrega.correcaoPedida ? 'Pedir a correção de novo' : 'Pedir correção ao engenheiro'} variante="secundario" onPress={() => void pedirCorrecao(entrega.id)} desabilitado={formulario.salvando || !texto(`recado-${entrega.id}`).trim()} testID="pedir-correcao" />
            </View>
          ) : null}
          {entrega.observacao ? <Text style={estilos.detalhe}>{entrega.observacao}</Text> : null}
          {(entrega.correcoes ?? []).length > 0 && podeDesfazer ? (
            <View style={{ gap: 6 }}>
              <Text style={estilos.secao}>Correções desta entrega</Text>
              {(entrega.correcoes ?? []).map((correcao) => (
                <Faixa
                  key={correcao.em}
                  tom={correcao.conferidaEm ? undefined : 'alerta'}
                  texto={`${correcao.porNome} corrigiu em ${formatarDataIso(correcao.em.slice(0, 10))}. Antes: ${correcao.antes.documento ? ROTULO_DOCUMENTO[correcao.antes.documento] : 'Documento'} ${correcao.antes.numeroDocumento}, ${formatarDataIso(correcao.antes.data)}${correcao.antes.valorDocumento ? `, nota de ${formatarMoeda(correcao.antes.valorDocumento)}` : ''}. ${correcao.antes.itens.map((linha) => `${formatarNumero(linha.quantidade)} ${linha.nome}`).join('; ')}.${correcao.antes.observacao ? ` Obs.: ${correcao.antes.observacao}.` : ''}${correcao.conferidaEm ? ' Conferida.' : ''}`}
                />
              ))}
              {(entrega.correcoes ?? []).some((correcao) => !correcao.conferidaEm) ? <Botao pequeno rotulo="Conferi as correções" variante="secundario" onPress={() => void conferirAsCorrecoes(entrega.id)} desabilitado={formulario.salvando} testID="conferir-correcoes" /> : null}
            </View>
          ) : null}
          {entrega.anexos.length === 0 ? <View style={estilos.linha}><Etiqueta texto="Sem documento anexado" tom="ruim" /></View> : null}
          {entrega.anexos.map((anexo) => (
            <LinhaDeAnexo
              key={anexo.id}
              anexo={anexo}
              onAbrir={() => router.push(`/andamento/${pedido.obraId}/compras/anexo/${anexo.id}`)}
              onRemover={podeDesfazer ? () => void removerAnexo(entrega.id, anexo.id) : undefined}
            />
          ))}
          {podeLancar ? <EscolherAnexo aoEscolher={(arquivos) => void anexar(entrega.id, arquivos)} desabilitado={formulario.salvando} /> : null}
          </View>
        </View>
      ))}
    </View>
  )
}

/** Tela de registrar uma entrega: o documento (nota fiscal ou pedido de venda), o número, a data e quanto chegou de cada item. */
export function ReceberPedido({ obraId, pedidoId, recebimentoId }: { obraId: string; pedidoId: string; recebimentoId?: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  if (!podeConsultarCompras(base, usuario.id, obraId)) return <SemPermissao />
  const aberto = base.pedidos.find((item) => item.id === pedidoId && item.obraId === obraId)
  const vigente = aberto ? gruposDePedidos(base, obraId).find((grupo) => grupo.numero === aberto.numero)?.vigente ?? null : null
  if (!aberto || !vigente) return <Tela titulo="Recebimento"><Faixa tom="erro" texto="Este pedido ainda não foi aprovado, ou não foi encontrado." /></Tela>
  if (!podeReceber(base, usuario.id, obraId)) return <SemPermissao />
  const corrigindo = recebimentoId ? base.recebimentos.find((item) => item.id === recebimentoId && item.tipo === 'entrega' && item.numeroPedido === vigente.numero) ?? null : null
  if (recebimentoId && !corrigindo) return <Tela titulo="Recebimento"><Faixa tom="erro" texto="Entrega não encontrada." /></Tela>
  if (corrigindo && !podeCorrigirRecebimento(base, usuario.id, corrigindo, relogio.agora())) return <Tela titulo="Recebimento"><Faixa tom="alerta" texto="Esta entrega só pode ser corrigida por quem a registrou, no mesmo dia. Peça ao administrador." /></Tela>
  return <FormularioDeRecebimento key={`${vigente.id}-${corrigindo?.id ?? 'novo'}`} base={base} pedido={vigente} corrigindo={corrigindo} />
}

function FormularioDeRecebimento({ base, pedido, corrigindo }: { base: BaseDados; pedido: PedidoCompra; corrigindo: RecebimentoCompra | null }) {
  const formulario = useFormulario()
  const { usuario } = formulario
  const [documento, setDocumento] = useState<DocumentoDoRecebimento | null>(corrigindo?.documento ?? 'nota_fiscal')
  const [numeroDocumento, setNumeroDocumento] = useState(corrigindo?.numeroDocumento ?? '')
  const [data, setData] = useState(formatarDataIso(corrigindo?.data ?? relogio.agora().slice(0, 10)))
  const [quantidades, setQuantidades] = useState<Record<string, number>>(Object.fromEntries((corrigindo?.itens ?? []).map((linha) => [linha.itemId, linha.quantidade])))
  const [observacao, setObservacao] = useState(corrigindo?.observacao ?? '')
  const [valorNota, setValorNota] = useState(corrigindo?.valorDocumento ? mascararValor(String(Math.round(corrigindo.valorDocumento * 100))) : '')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  // Ao corrigir, o que esta entrega já trouxe não conta como recebido: ela mesma pode ser refeita.
  const situacao = situacaoDoRecebimento({ recebimentos: base.recebimentos.filter((item) => item.id !== corrigindo?.id) }, pedido)
  const faltam = situacao.itens.filter((linha) => linha.pendente > 0)
  const fornecedor = base.pessoas.find((item) => item.id === pedido.fornecedorId)
  // Quanto o pedido manda cobrar pelo que está sendo marcado como recebido, para conferir com o valor da nota.
  const rateio = itensComDesconto(pedido)
  const valorPeloPedido = valorPeloPedidoDaEntrega({
    itens: faltam.map((linha) => ({ itemId: linha.item.id, quantidade: quantidades[linha.item.id] ?? 0, precoLiquido: rateio[pedido.itens.findIndex((item) => item.id === linha.item.id)]?.precoLiquido ?? linha.item.precoUnitario })),
  })
  const precoDoItem = (itemId: string, padrao: number) => rateio[pedido.itens.findIndex((item) => item.id === itemId)]?.precoLiquido ?? padrao
  const numeroDaNota = interpretarNumero(valorNota)
  const valorDaNota = typeof numeroDaNota === 'number' ? numeroDaNota : 0

  async function salvar() {
    if (!corrigindo && anexos.length === 0) {
      const sim = await confirmar(
        'Registrar sem o documento?',
        'A foto ou o PDF da nota (ou do pedido de venda) é importante. Se registrar agora sem ele, você receberá um alerta até anexar.',
        'Registrar sem anexo', 'Voltar e anexar',
      )
      if (!sim) return
    }
    const iso = interpretarData(data)
    const entrada = {
      documento, numeroDocumento, data: iso && iso !== 'invalida' ? iso : '',
      itens: faltam.map((linha) => ({ itemId: linha.item.id, quantidade: quantidades[linha.item.id] ?? 0 })), observacao, anexos, valorDocumento: valorDaNota > 0 ? valorDaNota : null,
    }
    const resultado = corrigindo
      ? corrigirRecebimento(base, usuario!.id, corrigindo.id, entrada, relogio)
      : registrarRecebimento(base, usuario!.id, pedido.obraId, pedido.numero, entrada, relogio)
    await formulario.executar(resultado, `/andamento/${pedido.obraId}/compras/${pedido.id}`)
  }

  return (
    <Tela
      titulo={`${corrigindo ? 'Corrigir entrega do' : 'Receber'} ${tituloDoPedido(pedido.numero)}`}
      subtitulo={fornecedor ? (fornecedor.nomeFantasia || fornecedor.razaoSocial || fornecedor.nome) : undefined}
      rodape={<Botao rotulo={corrigindo ? 'Salvar correção' : 'Registrar recebimento'} onPress={() => void salvar()} desabilitado={formulario.salvando || faltam.length === 0} testID="salvar-recebimento" />}
    >
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {corrigindo ? <Faixa tom="alerta" texto="Corrigir muda o estoque e o gasto da etapa. Os anexos continuam como estão." /> : null}
        {faltam.length === 0 ? <Faixa texto="Tudo o que foi pedido já chegou." /> : null}
        <Seletor rotulo="Documento do fornecedor" valor={documento} opcoes={OPCOES_DOCUMENTO} onChange={(valor) => setDocumento(valor as DocumentoDoRecebimento | null)} erro={formulario.erros.documento} />
        <Campo rotulo={documento === 'pedido_venda' ? 'Número do pedido de venda' : 'Número da nota fiscal'} valor={numeroDocumento} onChange={setNumeroDocumento} erro={formulario.erros.numeroDocumento} />
        <CampoData rotulo="Data do documento" valor={data} onChange={setData} erro={formulario.erros.data} />
        <View style={estilos.linha}>
          <Text style={[estilos.secao, { flex: 1 }]}>Quanto chegou</Text>
          <Pressable accessibilityRole="button" onPress={() => setQuantidades(Object.fromEntries(faltam.map((linha) => [linha.item.id, linha.pendente])))}>
            <Text style={estilos.link}>Tudo o que falta</Text>
          </Pressable>
        </View>
        {faltam.map((linha) => (
          <View key={linha.item.id} style={estilos.painel}>
            <Text style={estilos.nomeItem}>{linha.item.nome}</Text>
            <Text style={estilos.detalhe}>Faltam {formatarNumero(linha.pendente)} {unidade(linha.item.unidade)} (já chegaram {formatarNumero(linha.recebido)} de {formatarNumero(linha.pedido)})</Text>
            <Text style={estilos.detalhe}>Preço no pedido: {formatarMoeda(precoDoItem(linha.item.id, linha.item.precoUnitario))} por {unidade(linha.item.unidade)}</Text>
            <CampoQuantidade
              semRolar
              rotulo={`Recebido agora (${unidade(linha.item.unidade)})`}
              valor={quantidades[linha.item.id] ?? 0}
              onChange={(valor) => setQuantidades((atual) => ({ ...atual, [linha.item.id]: valor }))}
            />
          </View>
        ))}
        {faltam.length > 0 ? (
          <View style={estilos.painel}>
            <Text style={estilos.secao}>Conferência com o pedido</Text>
            <Text style={estilos.nomeItem}>{valorPeloPedido > 0 ? `Pelo pedido, o que está chegando vale ${formatarMoeda(valorPeloPedido)}` : 'Digite as quantidades que chegaram para ver quanto o pedido manda cobrar.'}</Text>
            <CampoValor semRolar rotulo="Valor da nota (R$, opcional)" valor={valorNota} onChange={setValorNota} erro={formulario.erros.valorDocumento} />
            {valorDaNota > 0 && valorPeloPedido > 0 ? (
              <Faixa
                tom={Math.abs(valorDaNota - valorPeloPedido) < 0.005 ? undefined : 'alerta'}
                texto={Math.abs(valorDaNota - valorPeloPedido) < 0.005 ? `A nota bate com o pedido: ${formatarMoeda(valorPeloPedido)}.` : `A nota vem com ${formatarMoeda(Math.abs(valorDaNota - valorPeloPedido))} a ${valorDaNota > valorPeloPedido ? 'mais' : 'menos'} que o pedido (${formatarMoeda(valorPeloPedido)}).`}
              />
            ) : null}
            {valorDaNota > 0 && valorPeloPedido === 0 ? <Faixa tom="alerta" texto="Informe as quantidades recebidas para conferir a nota com o pedido." /> : null}
          </View>
        ) : null}
        {!corrigindo ? (
          <>
        <Text style={estilos.secao}>Documento (nota fiscal ou pedido de venda)</Text>
        <View style={estilos.painel}>
          {anexos.length === 0 ? <Text style={[estilos.detalhe, { color: tema.alerta }]}>Nada anexado. Tire uma foto da nota ou escolha o PDF.</Text> : null}
          {anexos.map((anexo, indice) => (
            <LinhaDeAnexo key={`${anexo.uri}-${indice}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, i) => i !== indice))} />
          ))}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
        </View>
          </>
        ) : null}
        <Campo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha />
      </View>
    </Tela>
  )
}

/** Abre uma foto ou PDF anexado a um recebimento. */
/** Abre um anexo: mostra na tela quando dá, e oferece abrir em outro app ou enviar. */
export function VisorDeAnexo({ anexo, subtitulo, permitido }: { anexo: AnexoRecebimento | undefined; subtitulo: string; permitido: boolean }) {
  const { height } = useWindowDimensions()
  const [visao, setVisao] = useState<Visualizacao | 'carregando' | 'erro'>('carregando')

  useEffect(() => {
    if (!permitido || !anexo) return
    let ativo = true
    visualizarArquivo(anexo)
      .then((resultado) => ativo && setVisao(resultado))
      .catch(() => ativo && setVisao('erro'))
    return () => {
      ativo = false
    }
  }, [permitido, anexo])

  if (!anexo) return <Tela titulo="Anexo"><Faixa tom="erro" texto="Anexo não encontrado." /></Tela>
  if (!permitido) return <SemPermissao />
  return (
    <Tela titulo={anexo.nomeArquivo} subtitulo={subtitulo}>
      <View style={{ gap: 12 }}>
        {arquivoPodeSerAberto(anexo) ? <AcoesDoArquivo arquivo={anexo} /> : <Faixa tom="alerta" texto="Este arquivo não está neste aparelho e ainda não chegou da nuvem." />}
        {visao === 'carregando' ? <Faixa texto="Abrindo o arquivo…" /> : null}
        {visao === 'erro' ? <Faixa tom="erro" texto="Não foi possível abrir. Se não houver um leitor para este formato, use o botão de envio." /> : null}
        {typeof visao === 'object' && visao.tipo === 'externo' ? <Faixa texto={visao.mensagem} /> : null}
        {typeof visao === 'object' && visao.tipo === 'indisponivel' ? <Faixa tom="erro" texto="Este arquivo não está mais neste aparelho." /> : null}
        {typeof visao === 'object' && visao.tipo === 'tela' ? <Visualizador uri={visao.uri} imagem={visao.imagem} altura={Math.max(320, height - 320)} /> : null}
      </View>
    </Tela>
  )
}

export function VerAnexoDoRecebimento({ obraId, anexoId }: { obraId: string; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const registro = base.recebimentos.find((item) => item.obraId === obraId && item.anexos.some((anexo) => anexo.id === anexoId))
  return (
    <VisorDeAnexo
      anexo={registro?.anexos.find((item) => item.id === anexoId)}
      subtitulo={registro ? `${registro.documento ? ROTULO_DOCUMENTO[registro.documento] : 'Documento'} ${registro.numeroDocumento}` : ''}
      permitido={podeConsultarCompras(base, usuario.id, obraId)}
    />
  )
}

const estilos = estilosDoTema(() => ({
  painel: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  nomeItem: { ...tipografia.texto, color: tema.tinta, fontSize: 14, lineHeight: 18 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  entrega: { borderBottomWidth: 3, borderBottomColor: tema.fio },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
  cartao: { width: 220, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, backgroundColor: tema.papel, paddingHorizontal: 8, paddingVertical: 8 },
  rotuloAnexo: { ...tipografia.titulo, color: tema.apagado, fontSize: 13 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
}))
