import { estilosDoTema } from '@/ui/estilosDoTema'
import { atendimentosDaObra } from '@/domain/posObra'
import { obraConcluida } from '@/domain/tipos'
import { useFocusEffect, useRouter, usePreventRemove } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'
import { completarParcelas, digitadasDepoisDe, dividirIgualmente, esqueletoDaCondicao, resumoDaCondicao } from '@/domain/condicoesPagamento'
import { formatarDataIso, formatarMoeda, formatarNumero, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { ROTULO_SITUACAO } from '@/domain/orcamento'
import {
  abrirRevisaoPedido, aprovarPedidos, descartarPedido, devolverPedido, enviarPedido, fornecedoresDeMaterial, gruposDePedidos, itensComDesconto, itensComMaterialInativo, materiaisOrdenados,
  nomeDaPessoa, pedidoJaRecebeu, pedidoMostrado, pedidosParaAprovar, podeAprovarPedido, podeConsultarCompras, podeEditarPedido, podeVerPedido, problemasParaEnviarPedido, retirarEnvioPedido,
  resumoDosDestinos, rotuloDoDestino, salvarPedido, subtotalDoItem, tituloDoPedido, totaisDoPedido,
} from '@/domain/pedidos'
import { entregasSemAnexo, rotuloDoRecebimento, situacaoDoRecebimento } from '@/domain/recebimentos'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { BaseDados, DestinoPedido, ItemPedido, PagamentoPrevisto, PedidoCompra } from '@/domain/tipos'
import { gerarPdf } from '@/dados/pdf'
import { empresaDaCompra } from '@/domain/empresaEscolhida'
import { htmlDoPedido } from '@/domain/pedidoDocumento'
import { formatarCep, formatarCnpj } from '@/domain/pessoa'
import { hojeLocal } from '@/telas/hoje'
import { TOM_DA_SITUACAO } from '@/telas/OrcamentoEditor'
import { QuadroDePagamentoCompra } from '@/telas/PagamentosCompraTelas'
import { QuadroDeRecebimento, TOM_DO_ESTADO } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoQuantidade, CampoReaisLivre, CampoValor, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

function nomeDoFornecedor(base: BaseDados, id: string | null): string {
  const pessoa = base.pessoas.find((item) => item.id === id)
  return pessoa ? nomeDaPessoa(pessoa) : 'Fornecedor não escolhido'
}

/** Compras da obra: a lista de pedidos, com a situação de cada um. */
export function ComprasDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Pedidos de compra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeConsultarCompras(base, usuario.id, obraId)) return <SemPermissao />
  // Quem só recebe (encarregado) vê os pedidos aprovados, não os rascunhos e os que aguardam decisão.
  const soAprovados = !podeVerPedido(base, usuario.id, obraId)
  // Os que pedem ação (em elaboração, aguardando, devolvido) vêm primeiro; os aprovados, depois.
  const pedidos = gruposDePedidos(base, obraId)
    .map((grupo) => pedidoMostrado(grupo))
    .filter((pedido): pedido is PedidoCompra => pedido !== null && (!soAprovados || pedido.situacao === 'aprovado'))
    .sort((a, b) => Number(a.situacao === 'aprovado') - Number(b.situacao === 'aprovado') || b.numero - a.numero)
  const aAprovar = pedidosParaAprovar(base, usuario.id).filter((item) => item.obraId === obraId).length
  const secoes = [
    { titulo: 'Pedem ação', itens: pedidos.filter((pedido) => pedido.situacao !== 'aprovado') },
    { titulo: 'Aprovados', itens: pedidos.filter((pedido) => pedido.situacao === 'aprovado') },
  ].filter((secao) => secao.itens.length > 0)
  const semAnexo = entregasSemAnexo(base, usuario.id)
  return (
    <Tela
      titulo="Pedidos de compra"
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
      rodape={podeEditarPedido(base, usuario.id, obraId) ? (
        <Pressable accessibilityRole="button" accessibilityLabel="+ Novo pedido" testID="novo-pedido" onPress={() => router.push(`/andamento/${obraId}/compras/novo`)} style={({ pressed }) => [estilos.botaoDoPe, pressed && { opacity: 0.8 }]}>
          <Text style={estilos.botaoDoPeTexto}>+ Novo pedido</Text>
        </Pressable>
      ) : undefined}
    >
      <View style={estilos.ficha}>
        {aAprovar > 0 ? (
          <View style={estilos.aviso}>
            <Text style={estilos.avisoTexto}>{aAprovar} {aAprovar === 1 ? 'pedido aguarda' : 'pedidos aguardam'} a sua aprovação.</Text>
            <Botao pequeno variante="secundario" rotulo="Ver" onPress={() => router.push('/pedidos/aprovar')} testID="ir-aprovar-pedidos" />
          </View>
        ) : null}
        {secoes.map((secao, posicao) => (
          <View key={secao.titulo}>
            <View style={estilos.cabecalhoDaFicha}>
              <Text style={[estilos.coluna, { flex: 1 }]}>{secao.titulo}</Text>
              {posicao === 0 ? <Text style={estilos.coluna}>Total</Text> : null}
            </View>
            {secao.itens.map((pedido) => (
              <Pressable
                key={pedido.id}
                accessibilityRole="button"
                accessibilityLabel={tituloDoPedido(pedido.numero)}
                onPress={() => router.push(`/andamento/${obraId}/compras/${pedido.id}`)}
                style={({ pressed }) => [estilos.pedido, pressed && { opacity: 0.7 }]}
                testID={`pedido-${pedido.numero}`}
              >
                <View style={estilos.linha}>
                  <Text style={[estilos.nome, { flex: 1 }]}>{tituloDoPedido(pedido.numero)}</Text>
                  <Text style={estilos.totalDoPedido}>{formatarMoeda(totaisDoPedido(pedido).total)}</Text>
                </View>
                <View style={estilos.linha}>
                  <Text style={estilos.fornecedor}>{nomeDoFornecedor(base, pedido.fornecedorId)}</Text>
                  <View style={{ flexDirection: 'row' }}>{pedido.situacao === 'aprovado'
                    ? <Etiqueta texto={rotuloDoRecebimento(situacaoDoRecebimento(base, pedido))} tom={TOM_DO_ESTADO[situacaoDoRecebimento(base, pedido).estado]} />
                    : <Etiqueta texto={ROTULO_SITUACAO[pedido.situacao]} tom={TOM_DA_SITUACAO[pedido.situacao]} />}</View>
                </View>
                <Text style={estilos.detalhe}>
                  {[resumoDosDestinos(base, pedido.itens), pedido.revisao > 1 ? `rev. ${pedido.revisao}` : '', `${pedido.itens.length} ${pedido.itens.length === 1 ? 'item' : 'itens'}`, semAnexo.some((entrega) => entrega.obraId === pedido.obraId && entrega.numeroPedido === pedido.numero) ? 'documento sem anexo' : ''].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
            ))}
          </View>
        ))}
        {pedidos.length === 0 ? <Text style={estilos.nota}>Esta obra ainda não tem pedidos de compra.</Text> : null}
        <Text style={estilos.nota}>O material só conta quando é recebido.</Text>
      </View>
    </Tela>
  )
}

/** A empresa que está comprando: a responsável pela obra ou, na filial do RET, a matriz. Só aparece para quem pode ler o cadastro de empresas. */
function CompradorDoPedido({ base, obraId, admin, daMatriz }: { base: BaseDados; obraId: string; admin: boolean; daMatriz: boolean }) {
  const obra = base.obras.find((item) => item.id === obraId)
  const empresa = empresaDaCompra(base, obra, daMatriz)
  if (!empresa && !admin) return null
  const endereco = empresa ? [[empresa.logradouro, empresa.numero].filter(Boolean).join(', '), empresa.bairro, [empresa.cidade, empresa.uf].filter(Boolean).join(' - '), empresa.cep ? `CEP ${formatarCep(empresa.cep)}` : ''].filter(Boolean).join(' · ') : ''
  return (
    <View style={[ficha.bloco, { gap: 2 }]}>
      <Text style={ficha.detalhe}>Comprador</Text>
      {empresa ? (
        <>
          <Text style={ficha.forte}>{empresa.razaoSocial}</Text>
          <Text style={ficha.detalhe}>{`CNPJ ${formatarCnpj(empresa.cnpj)}`}</Text>
          {endereco ? <Text style={ficha.detalhe}>{endereco}</Text> : null}
        </>
      ) : <Text style={ficha.detalhe}>{obra?.empresaDeVendasId ? 'A compra sai pela matriz. Cadastre-a como Construtora em Empresas e contas e, havendo mais de uma, escolha nos dados da obra.' : 'Informe a empresa responsável nos dados da obra para o pedido sair com o CNPJ.'}</Text>}
    </View>
  )
}

/** O documento para mandar ao fornecedor. Só do pedido aprovado e com a empresa compradora. */
function PdfDoPedido({ base, pedido }: { base: BaseDados; pedido: PedidoCompra }) {
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')
  const obra = base.obras.find((item) => item.id === pedido.obraId)
  const empresa = empresaDaCompra(base, obra, Boolean(pedido.daMatriz))
  if (!obra || !empresa) return null
  async function gerar() {
    setErro('')
    setGerando(true)
    try {
      await gerarPdf(htmlDoPedido(base, obra!, pedido, empresa!, hojeLocal()), `Pedido de compra ${pedido.numero}`)
    } catch {
      setErro('Não foi possível gerar o PDF neste aparelho.')
    } finally {
      setGerando(false)
    }
  }
  return (
    <View style={[ficha.bloco, { gap: 8 }]}>
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      <Botao rotulo={gerando ? 'Gerando…' : 'Visualizar PDF do pedido'} desabilitado={gerando} onPress={() => void gerar()} testID="pdf-do-pedido" />
    </View>
  )
}

/** Abre o pedido (ou um novo, quando o id é "novo"). */
export function PedidoDeCompra({ obraId, pedidoId, atendimentoId, conferir }: { obraId: string; pedidoId: string; /** Pedido novo aberto a partir de um atendimento de pós-obra. */ atendimentoId?: string | null; /** Abre direto na conferência (pedido novo que acabou de ser salvo). */ conferir?: boolean }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Pedido"><Faixa tom="erro" texto="Obra não encontrada." /></Tela>
  if (!podeConsultarCompras(base, usuario.id, obraId)) return <SemPermissao />
  const novo = pedidoId === 'novo'
  const pedido = novo ? null : base.pedidos.find((item) => item.id === pedidoId && item.obraId === obraId) ?? null
  if (!podeVerPedido(base, usuario.id, obraId) && (novo || pedido?.situacao !== 'aprovado')) return <SemPermissao />
  if (!novo && !pedido) return <Tela titulo="Pedido"><Faixa tom="erro" texto="Pedido não encontrado." /></Tela>
  if (novo && !podeEditarPedido(base, usuario.id, obraId)) return <SemPermissao />
  return <FormularioDoPedido key={pedido?.id ?? 'novo'} obraId={obraId} pedido={pedido} atendimentoId={novo ? atendimentoId : null} conferir={conferir} />
}

/** Parcela do pagamento no formulário. Valor nulo = automático: acompanha a divisão igual do total do pedido. */
type ParcelaForm = { id: string; rotulo: string; naEntrega: boolean; data: string; valor: string | null }
type PagamentoForm = { condicaoId: string | null; condicaoNome: string; parcelas: ParcelaForm[] }
type Conteudo = { fornecedorId: string | null; itens: ItemPedido[]; desconto: number; observacao: string; atendimentoId: string | null; pagamento: PagamentoForm | null }

function pagamentoParaOFormulario(base: BaseDados | null, pagamento: PagamentoPrevisto | undefined): PagamentoForm | null {
  if (!pagamento) return null
  return {
    condicaoId: base?.condicoesPagamento.find((item) => item.nome === pagamento.condicaoNome)?.id ?? null, condicaoNome: pagamento.condicaoNome,
    parcelas: pagamento.parcelas.map((parcela) => ({ id: parcela.id, rotulo: parcela.rotulo, naEntrega: parcela.naEntrega, data: parcela.naEntrega ? '' : formatarDataIso(parcela.data), valor: mascararValor(String(Math.round(parcela.valor * 100))) })),
  }
}

function chaveDoDestino(destino: DestinoPedido | null): string {
  if (!destino) return ''
  if (destino.tipo === 'pos_obra') return 'pos_obra'
  return destino.tipo === 'estoque' ? 'estoque' : `etapa:${destino.etapaId}`
}

function destinoDaChave(chave: string): DestinoPedido | null {
  if (chave === 'estoque') return { tipo: 'estoque' }
  if (chave === 'pos_obra') return { tipo: 'pos_obra' }
  if (chave.startsWith('etapa:')) return { tipo: 'etapa', etapaId: chave.slice(6) }
  return null
}

function FormularioDoPedido({ obraId, pedido, atendimentoId, conferir }: { obraId: string; pedido: PedidoCompra | null; atendimentoId?: string | null; conferir?: boolean }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const inicial: Conteudo = {
    fornecedorId: pedido?.fornecedorId ?? null,
    itens: pedido?.itens ?? [],
    desconto: pedido?.desconto ?? 0,
    observacao: pedido?.observacao ?? '',
    atendimentoId: pedido?.atendimentoId ?? atendimentoId ?? null,
    pagamento: pagamentoParaOFormulario(base, pedido?.pagamento),
  }
  const [conteudo, setConteudo] = useState<Conteudo>(inicial)
  const [devolvendo, setDevolvendo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [liberado, setLiberado] = useState(false)
  const [salvo, setSalvo] = useState(JSON.stringify(inicial))
  // O desconto pode ser digitado em reais ou em percentual; o que vale e é guardado é sempre o valor em reais.
  const [emPercentual, setEmPercentual] = useState(false)
  // Parcelas com valor digitado nesta edição, da mais antiga para a mais nova.
  const [ordemDigitada, setOrdemDigitada] = useState<string[]>([])
  const [percentual, setPercentual] = useState(0)
  const subtotalBruto = totaisDoPedido({ itens: conteudo.itens, desconto: 0 }).subtotal
  const descontoEmReais = emPercentual ? Math.round(subtotalBruto * percentual) / 100 : conteudo.desconto
  const atual: Conteudo = { ...conteudo, desconto: descontoEmReais }
  const sujo = JSON.stringify(atual) !== salvo

  const [conferindo, setConferindo] = useState(Boolean(conferir))
  // Enquanto o envio grava, a ida para a lista não pode ser tratada como "voltar da conferência".
  const saindo = useRef(false)

  usePreventRemove(conferindo || (sujo && !liberado), ({ repeat }) => {
    if (saindo.current) return repeat()
    // Na conferência, o "Voltar" leva de volta ao preenchimento.
    if (conferindo) return setConferindo(false)
    void confirmar('Alterações não salvas', 'Você mudou o pedido e ainda não tocou em Salvar. Sair mesmo assim? As alterações serão perdidas.', 'Sair', 'Continuar editando').then((sair) => {
      if (!sair) return
      setLiberado(true)
      repeat()
    })
  })

  // Fornecedores que já existiam quando se abriu o cadastro: na volta, o que for novo entra no pedido.
  const antesDoCadastro = useRef<string[] | null>(null)
  useFocusEffect(useCallback(() => {
    const antes = antesDoCadastro.current
    if (!antes || !base) return
    antesDoCadastro.current = null
    const novo = fornecedoresDeMaterial(base).find((pessoa) => !antes.includes(pessoa.id))
    if (novo) setConteudo((atual) => ({ ...atual, fornecedorId: novo.id }))
  }, [base]))

  if (!base || !usuario) return null
  const perfil = base.perfis.find((item) => item.id === usuario.perfilId)
  const permiteParceiro = (acao: 'ver' | 'lancar') => Boolean(perfil) && pode(usuario, perfil!, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', acao)
  const podeCadastrarFornecedor = permiteParceiro('ver') && permiteParceiro('lancar')
  const podeEditar = podeEditarPedido(base, usuario.id, obraId)
  const podeAprovar = podeAprovarPedido(base, usuario.id, obraId)
  const situacao = pedido?.situacao ?? 'em_elaboracao'
  const editavel = podeEditar && (situacao === 'em_elaboracao' || situacao === 'devolvido')
  const grupo = pedido ? gruposDePedidos(base, obraId).find((item) => item.numero === pedido.numero) : null
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const totais = totaisDoPedido({ itens: conteudo.itens, desconto: descontoEmReais })
  const rateio = itensComDesconto({ itens: conteudo.itens, desconto: descontoEmReais })
  // As parcelas sem valor digitado dividem o que falta para o total do pedido.
  const parcelasDoForm = conteudo.pagamento?.parcelas ?? []
  const automaticos = completarParcelas(
    totais.total,
    parcelasDoForm.map((parcela) => { if (parcela.valor === null) return null; const lido = interpretarNumero(parcela.valor); return typeof lido === 'number' ? lido : 0 }),
    dividirIgualmente(totais.total, parcelasDoForm.length),
  )
  const valorDaParcela = (parcela: ParcelaForm, indice: number) => parcela.valor ?? mascararValor(String(Math.round((automaticos[indice] ?? 0) * 100)))
  const pagamentoDoPedido: PagamentoPrevisto | null = conteudo.pagamento ? {
    condicaoNome: conteudo.pagamento.condicaoNome,
    parcelas: conteudo.pagamento.parcelas.map((parcela, indice) => {
      const iso = parcela.naEntrega ? '' : interpretarData(parcela.data)
      const numero = interpretarNumero(valorDaParcela(parcela, indice))
      return { id: parcela.id, rotulo: parcela.rotulo, naEntrega: parcela.naEntrega, data: iso && iso !== 'invalida' ? iso : '', valor: typeof numero === 'number' ? numero : 0 }
    }),
  } : null
  const somaDoPagamento = pagamentoDoPedido ? Math.round(pagamentoDoPedido.parcelas.reduce((soma, parcela) => soma + parcela.valor, 0) * 100) / 100 : 0
  const entrada = { fornecedorId: conteudo.fornecedorId, itens: conteudo.itens, desconto: descontoEmReais, observacao: conteudo.observacao, atendimentoId: conteudo.atendimentoId, pagamento: pagamentoDoPedido }
  const materiais = materiaisOrdenados(base).filter((material) => !material.inativo)
  const atendimentos = atendimentosDaObra(base, obraId)
  const posObra = obraConcluida(base.obras.find((item) => item.id === obraId) ?? { status: 'EM EXECUÇÃO' })
  // Obra concluída: o material do reparo é gasto de pós-obra, sem etapa e sem estoque.
  const opcoesDeDestino = posObra ? [{ valor: 'pos_obra', rotulo: 'Pós-obra' }] : [{ valor: 'estoque', rotulo: 'Estoque da obra' }, ...etapas.map((etapa) => ({ valor: `etapa:${etapa.id}`, rotulo: `Etapa: ${etapa.nome}` }))]

  function mudar(parcial: Partial<Conteudo>) {
    setConteudo((atual) => ({ ...atual, ...parcial }))
  }

  function escolherCondicao(id: string | null) {
    const condicao = base!.condicoesPagamento.find((item) => item.id === id)
    if (!condicao) return mudar({ pagamento: null })
    const parcelas = esqueletoDaCondicao(condicao, hojeLocal(), () => relogio.novoId()).map((parcela): ParcelaForm => ({
      id: parcela.id, rotulo: parcela.rotulo, naEntrega: parcela.naEntrega, data: parcela.naEntrega ? '' : formatarDataIso(parcela.data), valor: null,
    }))
    setOrdemDigitada([])
    mudar({ pagamento: { condicaoId: condicao.id, condicaoNome: condicao.nome, parcelas } })
  }

  function mudarParcela(id: string, parcial: Partial<ParcelaForm>) {
    setConteudo((atual) => (atual.pagamento ? { ...atual, pagamento: { ...atual.pagamento, parcelas: atual.pagamento.parcelas.map((parcela) => (parcela.id === id ? { ...parcela, ...parcial } : parcela)) } } : atual))
  }

  /** A parcela digitada fica como está; as outras voltam a acompanhar o total. */
  function mudarValorDaParcela(id: string, texto: string) {
    const digitadas = digitadasDepoisDe(ordemDigitada, id, parcelasDoForm.map((parcela) => parcela.id))
    setOrdemDigitada(digitadas)
    setConteudo((atual) => (atual.pagamento ? { ...atual, pagamento: { ...atual.pagamento, parcelas: atual.pagamento.parcelas.map((parcela) => ({ ...parcela, valor: parcela.id === id ? texto : digitadas.includes(parcela.id) ? parcela.valor : null })) } } : atual))
  }

  function dividirDeNovo() {
    setOrdemDigitada([])
    setConteudo((atual) => (atual.pagamento ? { ...atual, pagamento: { ...atual.pagamento, parcelas: atual.pagamento.parcelas.map((parcela) => ({ ...parcela, valor: null })) } } : atual))
  }

  function mudarItem(id: string, parcial: Partial<ItemPedido>) {
    setConteudo((atual) => ({ ...atual, itens: atual.itens.map((item) => (item.id === id ? { ...item, ...parcial } : item)) }))
  }

  function adicionarMaterial(materialId: string | null) {
    const material = base!.materiais.find((item) => item.id === materialId)
    if (!material) return
    setConteudo((atual) => ({ ...atual, itens: [...atual.itens, { id: relogio.novoId(), materialId: material.id, nome: material.nome, unidade: material.unidade, quantidade: 0, precoUnitario: 0, destino: null }] }))
  }

  async function terminar(resultado: ReturnType<typeof salvarPedido>, destino?: string) {
    if (resultado.ok) setLiberado(true)
    const salvou = await formulario.executar(resultado, destino ?? 'ficar')
    if (salvou && resultado.ok) setSalvo(JSON.stringify(atual))
    // Continuando na tela, o aviso de alterações não salvas volta a valer.
    if (salvou && !destino) setLiberado(false)
    return salvou
  }

  /** Salva e abre o resumo. O que faltar é avisado antes, sem abrir. */
  async function abrirConferencia() {
    const salvo = salvarPedido(base!, usuario!.id, obraId, pedido?.numero ?? null, entrada, relogio)
    if (!salvo.ok) return void formulario.executar(salvo)
    const ensaio = enviarPedido(salvo.base, usuario!.id, salvo.id!, relogio)
    if (!ensaio.ok) return void formulario.executar(ensaio)
    if (!pedido) return void terminar(salvo, `/andamento/${obraId}/compras/${salvo.id}?conferir=1`)
    if (!sujo || await terminar(salvo)) {
      formulario.setErro(null)
      setConferindo(true)
    }
  }

  async function salvar() {
    const resultado = salvarPedido(base!, usuario!.id, obraId, pedido?.numero ?? null, entrada, relogio)
    await terminar(resultado, resultado.ok && !pedido ? `/andamento/${obraId}/compras/${resultado.id}` : undefined)
  }

  async function enviar() {
    const salvo = salvarPedido(base!, usuario!.id, obraId, pedido?.numero ?? null, entrada, relogio)
    if (!salvo.ok) return void formulario.executar(salvo)
    const resultado = enviarPedido(salvo.base, usuario!.id, salvo.id!, relogio)
    saindo.current = resultado.ok
    const enviou = await terminar(resultado, resultado.ok ? `/andamento/${obraId}/compras` : undefined)
    if (!enviou) saindo.current = false
  }

  async function retirar() {
    if (pedido) await formulario.executar(retirarEnvioPedido(base!, usuario!.id, pedido.id, relogio), 'ficar')
  }

  async function descartar() {
    if (!pedido) return
    const sim = await confirmar('Descartar este pedido?', 'Os itens dele serão apagados. Isso não pode ser desfeito.', 'Descartar', 'Cancelar')
    if (!sim) return
    setLiberado(true)
    await formulario.executar(descartarPedido(base!, usuario!.id, pedido.id), `/andamento/${obraId}/compras`)
  }

  async function aprovar() {
    if (!pedido) return
    const sim = await confirmar('Aprovar este pedido?', `Total: ${formatarMoeda(totais.total)}. Depois de aprovado, ele trava. Para mudar, o engenheiro abre uma revisão.`, 'Aprovar', 'Cancelar')
    if (sim) await formulario.executar(aprovarPedidos(base!, usuario!.id, [pedido.id], relogio), 'ficar')
  }

  async function devolver() {
    if (!pedido) return
    const resultado = devolverPedido(base!, usuario!.id, pedido.id, motivo, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) {
      setDevolvendo(false)
      setMotivo('')
    }
  }

  async function revisar() {
    if (!pedido) return
    const sim = await confirmar('Abrir uma revisão?', 'A revisão copia os itens deste pedido para você corrigir. O pedido aprovado continua valendo até a revisão ser aprovada.', 'Abrir revisão', 'Cancelar')
    if (!sim) return
    const resultado = abrirRevisaoPedido(base!, usuario!.id, obraId, pedido.numero, relogio)
    await formulario.executar(resultado, resultado.ok ? `/andamento/${obraId}/compras/${resultado.id}` : undefined)
  }

  const problemas = editavel && pedido ? problemasParaEnviarPedido({ fornecedorId: conteudo.fornecedorId, itens: conteudo.itens, desconto: descontoEmReais, pagamento: pagamentoDoPedido ?? undefined }, base) : []

  const daMatriz = pedido ? Boolean(pedido.daMatriz) : Boolean(base.obras.find((item) => item.id === obraId)?.speBaixadaEm)
  const nomeDaObra = semGritar(base.obras.find((item) => item.id === obraId)?.nome ?? '')

  if (editavel && conferindo) {
    return (
      <Tela
        key="conferir"
        titulo="Conferir pedido"
        subtitulo={nomeDaObra}
        subtituloDiscreto
        compacto={false}
        filete
        rodape={(
          <View style={estilos.linha}>
            <View style={{ flex: 1 }}><Botao ladoALado rotulo="Voltar e corrigir" variante="secundario" onPress={() => setConferindo(false)} testID="voltar-e-corrigir" /></View>
            <View style={{ flex: 1 }}><Botao ladoALado rotulo="Enviar" onPress={() => void enviar()} desabilitado={formulario.salvando} testID="enviar-pedido" /></View>
          </View>
        )}
      >
        <View style={ficha.folha}>
          {formulario.erro ? <View style={ficha.bloco}><Faixa tom="erro" texto={formulario.erro} /></View> : null}
          <ResumoDoPedido base={base} obraId={obraId} admin={Boolean(usuario.administradorGeral)} daMatriz={daMatriz} comPagamento pedido={{ ...atual, atendimentoId: atual.atendimentoId ?? undefined, pagamento: pagamentoDoPedido ?? undefined }} />
        </View>
      </Tela>
    )
  }

  const decidindo = situacao === 'aguardando' && podeAprovar
  const rodapeDaDecisao = devolvendo ? (
    <View style={estilos.linha}>
      <View style={{ flex: 1 }}><Botao ladoALado rotulo="Cancelar" variante="secundario" onPress={() => { setDevolvendo(false); setMotivo('') }} /></View>
      <View style={{ flex: 1 }}><Botao ladoALado rotulo="Confirmar devolução" variante="perigo" onPress={() => void devolver()} desabilitado={formulario.salvando} /></View>
    </View>
  ) : (
    <View style={estilos.linha}>
      <View style={{ flex: 1 }}><Botao ladoALado rotulo="Devolver" variante="secundario" onPress={() => setDevolvendo(true)} testID="devolver-este-pedido" /></View>
      <View style={{ flex: 1 }}><Botao ladoALado rotulo="Aprovar" onPress={() => void aprovar()} desabilitado={formulario.salvando} testID="aprovar-este-pedido" /></View>
    </View>
  )

  return (
    <Tela
      titulo={pedido ? tituloDoPedido(pedido.numero) : 'Novo pedido de compra'}
      subtitulo={semGritar(base.obras.find((item) => item.id === obraId)?.nome ?? '')}
      subtituloDiscreto
      compacto={false}
      filete
      rodape={decidindo ? rodapeDaDecisao : editavel ? (
        <View style={estilos.linha}>
          <View style={{ flex: 1 }}><Botao ladoALado rotulo={sujo ? 'Salvar' : 'Salvo'} variante="secundario" onPress={() => void salvar()} desabilitado={formulario.salvando || !sujo} testID="salvar-pedido" /></View>
          <View style={{ flex: 1 }}><Botao ladoALado rotulo="Conferir e enviar" onPress={() => void abrirConferencia()} desabilitado={formulario.salvando} testID="conferir-pedido" /></View>
        </View>
      ) : undefined}
    >
      <View style={ficha.folha}>
        {formulario.erro ? <View style={ficha.bloco}><Faixa tom="erro" texto={formulario.erro} /></View> : null}
        {pedido ? (
          <View style={[ficha.bloco, ficha.linha]}>
            <Etiqueta texto={ROTULO_SITUACAO[situacao]} tom={TOM_DA_SITUACAO[situacao]} />
            {pedido.revisao > 1 ? <Etiqueta texto={`Revisão ${pedido.revisao}`} tom="neutro" /> : null}
          </View>
        ) : null}
        {situacao === 'devolvido' && pedido?.motivoDevolucao ? <View style={ficha.bloco}><Faixa tom="alerta" texto={`Devolvido por ${pedido.decididoPorNome ?? 'quem aprova'}: ${pedido.motivoDevolucao}`} /></View> : null}
        {situacao === 'aguardando' ? <View style={ficha.aviso}><Text style={ficha.texto}>{`Aguardando aprovação${pedido?.enviadoPorNome ? `, enviado por ${pedido.enviadoPorNome}` : ''}${pedido?.enviadoEm ? ` em ${formatarDataIso(pedido.enviadoEm.slice(0, 10))}` : ''}.`}</Text></View> : null}
        {situacao === 'aprovado' ? <View style={ficha.aviso}><Text style={ficha.texto}>{pedido && pedidoJaRecebeu(base, obraId, pedido.numero) ? 'Pedido aprovado. Como já recebeu material, não pode mais ser revisado: se faltar algo, encerre o pedido e faça outro.' : 'Pedido aprovado. Para mudar algo, abra uma revisão.'}</Text></View> : null}
        {problemas.length > 0 && situacao === 'devolvido' ? <View style={ficha.bloco}><Faixa tom="alerta" texto={problemas.join(' ')} /></View> : null}

        {editavel ? (
        <>
          <View style={ficha.bloco}>
            <Seletor
              rotulo="Fornecedor"
              valor={conteudo.fornecedorId}
              opcoes={fornecedoresDeMaterial(base).map((pessoa) => ({ valor: pessoa.id, rotulo: nomeDaPessoa(pessoa) }))}
              onChange={(valor) => mudar({ fornecedorId: valor })}
              editavel={editavel}
              dica={fornecedoresDeMaterial(base).length === 0 && !podeCadastrarFornecedor ? 'Cadastre o fornecedor em Cadastro de parceiros, com o papel Material.' : undefined}
            />
            {podeCadastrarFornecedor ? (
              <Pressable accessibilityRole="button" hitSlop={8} testID="novo-fornecedor" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                onPress={() => { antesDoCadastro.current = fornecedoresDeMaterial(base).map((pessoa) => pessoa.id); router.push('/cadastros/pessoas/nova?fornecedor=1') }}>
                <Text style={[ficha.forte, { textDecorationLine: 'underline' }]}>+ Cadastrar novo fornecedor</Text>
              </Pressable>
            ) : null}
          </View>
        <CompradorDoPedido base={base} obraId={obraId} admin={Boolean(usuario.administradorGeral)} daMatriz={daMatriz} />
        <SecaoDaFicha titulo="Itens" direita="Total" />
        {conteudo.itens.length === 0 ? <View style={ficha.bloco}><Text style={estilos.detalhe}>Nenhum item ainda. Escolha um material abaixo.</Text></View> : (
          <View>
            {conteudo.itens.map((item, indice) => {
              const linha = rateio[indice]
              const comDesconto = linha && linha.desconto > 0 ? `Com o desconto: ${formatarNumero(linha.liquido)} (${formatarNumero(linha.precoLiquido)} por ${item.unidade.toLowerCase()})` : ''
              return (
                <View key={item.id} style={ficha.bloco}>
                  <View style={estilos.linha}>
                    <Text style={[estilos.nomeItem, { flex: 1 }]}>{indice + 1}. {item.nome} <Text style={estilos.detalhe}>({item.unidade.toLowerCase()})</Text>{itensComMaterialInativo(base, [item]).length ? <Text style={estilos.detalhe}> · material inativo, tire o item</Text> : null}</Text>
                    {editavel ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Tirar ${item.nome}`} hitSlop={8} onPress={() => mudar({ itens: conteudo.itens.filter((outro) => outro.id !== item.id) })}>
                        <Text style={estilos.remover}>Tirar</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={estilos.linha}>
                    <View style={estilos.celulaComNome}>
                      <Text style={estilos.nomeDaCelula}>Unit.</Text>
                      <View style={{ flex: 1 }}><CampoReaisLivre celula rotulo={`Valor unitário de ${item.nome}`} valor={item.precoUnitario} onChange={(valor) => mudarItem(item.id, { precoUnitario: valor })} editavel={editavel} /></View>
                    </View>
                    <View style={estilos.celulaComNome}>
                      <Text style={estilos.nomeDaCelula}>Qtd.</Text>
                      <View style={{ flex: 1 }}><CampoQuantidade celula rotulo={`Quantidade de ${item.nome}`} valor={item.quantidade} onChange={(valor) => mudarItem(item.id, { quantidade: valor })} editavel={editavel} /></View>
                    </View>
                    <View style={estilos.celulaComNome}>
                      <Text style={estilos.nomeDaCelula}>Total</Text>
                      <Text style={[estilos.totalDoItem, { flex: 1, textAlign: 'right' }]} numberOfLines={1} adjustsFontSizeToFit>{formatarNumero(subtotalDoItem(item))}</Text>
                    </View>
                  </View>
                  <Seletor
                    compacto
                    rotulo="Destino"
                    valor={chaveDoDestino(item.destino) || null}
                    opcoes={opcoesDeDestino}
                    onChange={(valor) => mudarItem(item.id, { destino: destinoDaChave(valor ?? '') })}
                    editavel={editavel}
                  />
                  {comDesconto ? <Text style={estilos.detalhe}>{comDesconto}</Text> : null}
                </View>
              )
            })}
          </View>
        )}
        {editavel ? (
          <View style={ficha.bloco}>
          {materiais.length === 0 ? (
            <>
              <Faixa texto="A lista de materiais está vazia. Cadastre o primeiro material para montar o pedido." />
              <Botao rotulo="Cadastrar material" variante="secundario" onPress={() => router.push('/cadastros/materiais?novo=1')} />
            </>
          ) : (
            <>
              <Seletor rotulo="Adicionar material" valor={null} opcoes={materiais.map((material) => ({ valor: material.id, rotulo: `${material.nome} (${material.unidade.toLowerCase()})` }))} onChange={adicionarMaterial} testID="adicionar-material" />
              <Pressable accessibilityRole="button" onPress={() => router.push('/cadastros/materiais?novo=1')}><Text style={estilos.link}>O material não está na lista? Cadastre aqui.</Text></Pressable>
            </>
          )}
          </View>
        ) : null}

        <SecaoDaFicha titulo="Desconto e observação" />
        <View style={ficha.bloco}>
        <View style={estilos.modoDesconto}>
          <Text style={estilos.nome}>Desconto no total</Text>
          {(['reais', 'percentual'] as const).map((modo) => {
            const ativo = (modo === 'percentual') === emPercentual
            return (
              <Pressable
                key={modo}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
                disabled={!editavel}
                onPress={() => {
                  if (ativo) return
                  if (modo === 'percentual') setPercentual(subtotalBruto > 0 ? Math.round((conteudo.desconto / subtotalBruto) * 10000) / 100 : 0)
                  else mudar({ desconto: descontoEmReais })
                  setEmPercentual(modo === 'percentual')
                }}
                style={[estilos.modo, ativo && estilos.modoAtivo]}
              >
                <Text style={[estilos.modoTexto, ativo && estilos.modoTextoAtivo]}>{modo === 'reais' ? 'R$' : '%'}</Text>
              </Pressable>
            )
          })}
        </View>
        {emPercentual ? (
          <CampoQuantidade rotulo="Desconto em percentual (%)" valor={percentual} onChange={(valor) => setPercentual(Math.min(100, Math.max(0, valor)))} editavel={editavel} dica={`Equivale a ${formatarMoeda(descontoEmReais)}. É abatido de todos os itens, na proporção do valor de cada um.`} />
        ) : (
          <CampoReaisLivre rotulo="Desconto em reais (R$)" valor={conteudo.desconto} onChange={(valor) => mudar({ desconto: valor })} editavel={editavel} dica="É abatido de todos os itens, na proporção do valor de cada um." />
        )}
        {posObra && atendimentos.length > 0 ? <Seletor rotulo="Atendimento de pós-obra (opcional)" valor={conteudo.atendimentoId} opcoes={atendimentos.map((item) => ({ valor: item.id, rotulo: `${item.local} · ${formatarDataIso(item.data)}` }))} onChange={(valor) => mudar({ atendimentoId: valor })} permitirVazio rotuloVazio="Nenhum" editavel={editavel} /> : null}
        <Campo rotulo="Observação" valor={conteudo.observacao} onChange={(texto) => mudar({ observacao: texto })} multilinha editavel={editavel} />
        </View>
        <View style={[ficha.bloco, { gap: 4 }]}>
          <LinhaDeTotal rotulo="Valor dos itens" valor={totais.subtotal} />
          <LinhaDeTotal rotulo="Desconto" valor={-totais.desconto} />
          <View style={estilos.tracoDoTotal} />
          <LinhaDeTotal rotulo="Total do pedido" valor={totais.total} forte />
        </View>

        <SecaoDaFicha titulo="Pagamento ao fornecedor" />
        <View style={ficha.bloco}>
                <Seletor
                  rotulo="Condição de pagamento" valor={conteudo.pagamento?.condicaoId ?? null} onChange={escolherCondicao} erro={formulario.erros.condicao}
                  opcoes={base.condicoesPagamento.map((item) => ({ valor: item.id, rotulo: `${item.nome} (${resumoDaCondicao(item)})` }))}
                  dica={conteudo.pagamento && !conteudo.pagamento.condicaoId ? `Condição atual: ${conteudo.pagamento.condicaoNome}. Escolha outra para refazer as parcelas.` : base.condicoesPagamento.length === 0 ? 'Peça ao administrador para cadastrar as condições de pagamento.' : 'Obrigatório. Informe como foi negociado com o fornecedor; as datas e os valores podem ser ajustados.'}
                />
                {conteudo.pagamento?.parcelas.map((parcela, indice) => (
                  <View key={parcela.id} style={estilos.parcelaDoPagamento}>
                    <Text style={estilos.nome}>{parcela.rotulo}</Text>
                    <CampoValor rotulo="Valor da parcela (R$)" valor={valorDaParcela(parcela, indice)} onChange={(texto) => mudarValorDaParcela(parcela.id, texto)} />
                    {parcela.naEntrega ? <Text style={estilos.detalhe}>Vence na entrega do material.</Text> : <CampoData rotulo="Vencimento" valor={parcela.data} onChange={(texto) => mudarParcela(parcela.id, { data: texto })} />}
                  </View>
                ))}
                {conteudo.pagamento && totais.total > 0 && Math.abs(somaDoPagamento - totais.total) > 0.004 ? (
                  <>
                    <Faixa tom="alerta" texto={`As parcelas somam ${formatarMoeda(somaDoPagamento)} e o pedido ${formatarMoeda(totais.total)}. Ajuste os valores para fechar.`} />
                    <Botao pequeno rotulo="Dividir igualmente" variante="secundario" onPress={dividirDeNovo} testID="dividir-pagamento" />
                  </>
                ) : null}
        </View>
        </>
        ) : pedido ? (
          <ResumoDoPedido base={base} obraId={obraId} admin={Boolean(usuario.administradorGeral)} daMatriz={daMatriz} comPagamento={situacao !== 'aprovado'} pedido={pedido} />
        ) : null}

        {situacao === 'aguardando' && podeEditar && pedido?.enviadoPorId === usuario.id ? <View style={ficha.bloco}><Botao rotulo="Retirar o envio" variante="secundario" onPress={() => void retirar()} desabilitado={formulario.salvando} /></View> : null}
        {decidindo && devolvendo ? (
          <View style={ficha.bloco}>
            <Campo rotulo="Motivo da devolução" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} dica="O engenheiro vê este motivo ao abrir o pedido." />
          </View>
        ) : null}
        {grupo?.vigente ? <PdfDoPedido base={base} pedido={grupo.vigente} /> : null}
        {grupo?.vigente ? <QuadroDeRecebimento pedido={grupo.vigente} /> : null}
        {grupo?.vigente ? <QuadroDePagamentoCompra pedido={grupo.vigente} /> : null}
        {situacao === 'aprovado' && podeEditar && !grupo?.aberto && !pedidoJaRecebeu(base, obraId, pedido!.numero) ? <View style={ficha.bloco}><Botao rotulo="Abrir revisão para corrigir" variante="secundario" onPress={() => void revisar()} desabilitado={formulario.salvando} /></View> : null}
        {editavel && pedido ? <View style={ficha.bloco}><Botao rotulo="Descartar este pedido" variante="perigo" onPress={() => void descartar()} desabilitado={formulario.salvando} /></View> : null}
      </View>
    </Tela>
  )
}

/** O pedido inteiro só para ler: a conferência antes de enviar, a aprovação e a consulta. */
function ResumoDoPedido({ base, obraId, admin, daMatriz, comPagamento, pedido }: {
  base: BaseDados
  obraId: string
  admin: boolean
  daMatriz: boolean
  comPagamento: boolean
  pedido: Pick<PedidoCompra, 'fornecedorId' | 'itens' | 'desconto' | 'observacao' | 'atendimentoId' | 'pagamento'>
}) {
  const totais = totaisDoPedido(pedido)
  const rateio = itensComDesconto(pedido)
  const atendimento = pedido.atendimentoId ? atendimentosDaObra(base, obraId).find((item) => item.id === pedido.atendimentoId) : null
  return (
    <>
      <CompradorDoPedido base={base} obraId={obraId} admin={admin} daMatriz={daMatriz} />
      <View style={[ficha.bloco, { gap: 2 }]}>
        <Text style={ficha.detalhe}>Fornecedor</Text>
        <Text style={ficha.forte}>{nomeDoFornecedor(base, pedido.fornecedorId)}</Text>
      </View>
      <SecaoDaFicha titulo={`Itens (${pedido.itens.length})`} direita="Total" />
      {pedido.itens.map((item, indice) => {
        const linha = rateio[indice]
        return (
          <View key={item.id} style={[ficha.bloco, { gap: 2 }]}>
            <View style={ficha.linha}>
              <Text style={[ficha.forte, { flex: 1 }]}>{indice + 1}. {item.nome}</Text>
              <Text style={ficha.valor}>{formatarNumero(subtotalDoItem(item))}</Text>
            </View>
            <Text style={ficha.detalhe}>{`${formatarNumero(item.quantidade)} ${item.unidade.toLowerCase()} × ${formatarNumero(item.precoUnitario)}`}</Text>
            <Text style={ficha.detalhe}>{`→ ${rotuloDoDestino(base, item.destino)}${itensComMaterialInativo(base, [item]).length ? ' · material inativo' : ''}`}</Text>
            {linha && linha.desconto > 0 ? <Text style={ficha.detalhe}>{`Com o desconto: ${formatarNumero(linha.liquido)} (${formatarNumero(linha.precoLiquido)} por ${item.unidade.toLowerCase()})`}</Text> : null}
          </View>
        )
      })}
      <View style={[ficha.bloco, { gap: 4 }]}>
        <LinhaDeTotal rotulo="Valor dos itens" valor={totais.subtotal} />
        <LinhaDeTotal rotulo="Desconto" valor={-totais.desconto} />
        <View style={estilos.tracoDoTotal} />
        <LinhaDeTotal rotulo="Total do pedido" valor={totais.total} forte />
      </View>
      {comPagamento && pedido.pagamento ? (
        <>
          <SecaoDaFicha titulo={`Pagamento · ${pedido.pagamento.condicaoNome}`} />
          <View style={[ficha.bloco, { gap: 4 }]}>
            {pedido.pagamento.parcelas.map((parcela) => (
              <Text key={parcela.id} style={ficha.texto}>{`${parcela.rotulo}: ${formatarMoeda(parcela.valor)} · ${parcela.naEntrega ? 'na entrega' : formatarDataIso(parcela.data)}`}</Text>
            ))}
          </View>
        </>
      ) : null}
      {atendimento || pedido.observacao ? (
        <View style={[ficha.bloco, { gap: 2 }]}>
          {atendimento ? <Text style={ficha.detalhe}>{`Atendimento de pós-obra: ${atendimento.local} · ${formatarDataIso(atendimento.data)}`}</Text> : null}
          {pedido.observacao ? <Text style={ficha.detalhe}>{`Observação: ${pedido.observacao}`}</Text> : null}
        </View>
      ) : null}
    </>
  )
}

function LinhaDeTotal({ rotulo, valor, forte }: { rotulo: string; valor: number; forte?: boolean }) {
  return (
    <View style={estilos.linha}>
      <Text style={[forte ? estilos.nome : estilos.detalhe, { flex: 1 }]}>{rotulo}</Text>
      <Text style={forte ? estilos.nome : estilos.valor}>{formatarMoeda(valor)}</Text>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  parcelaDoPagamento: { gap: 6, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 6 },
  // A lista de pedidos vai de ponta a ponta, por cima da margem do conteúdo da tela.
  ficha: { marginHorizontal: -16, marginTop: -16, backgroundColor: tema.papel },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: tema.douradoFundo, borderBottomWidth: 1, borderBottomColor: tema.fio },
  avisoTexto: { ...tipografia.texto, color: tema.tinta, fontSize: 14, flex: 1 },
  cabecalhoDaFicha: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6, borderBottomWidth: 1.5, borderBottomColor: tema.primaria },
  coluna: { ...tipografia.texto, color: tema.apagado, fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase' },
  pedido: { paddingHorizontal: 14, paddingVertical: 12, gap: 4, borderBottomWidth: 1, borderBottomColor: tema.fio },
  totalDoPedido: { ...tipografia.titulo, color: tema.tinta, fontSize: 17, fontVariant: ['tabular-nums'] },
  fornecedor: { ...tipografia.texto, color: tema.tinta, fontSize: 14, flex: 1 },
  nota: { ...tipografia.texto, color: tema.apagado, fontSize: 12, paddingHorizontal: 14, paddingVertical: 10 },
  botaoDoPe: { minHeight: 50, borderRadius: 4, backgroundColor: tema.primaria, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  botaoDoPeTexto: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 15, textAlign: 'center' },
  modoDesconto: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modo: { minWidth: 44, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: tema.borda, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: tema.branco },
  modoAtivo: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  modoTexto: { ...tipografia.texto, color: tema.tinta, fontWeight: '700' },
  modoTextoAtivo: { color: tema.branco },
  celulaComNome: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 3 },
  nomeDaCelula: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  totalDoItem: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  nomeItem: { ...tipografia.texto, color: tema.tinta, fontSize: 14, lineHeight: 18 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  valor: { ...tipografia.textoNegrito, color: tema.tinta, fontSize: 14 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
  tracoDoTotal: { borderTopWidth: 1.5, borderTopColor: tema.primaria, marginVertical: 4 },
}))
