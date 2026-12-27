import { CampoContaPagadora } from '@/telas/CampoContaPagadora'
import { comContaPagadora } from '@/domain/contaPagadora'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { ajustarParcelasDoPedido, aplicarCondicaoAoPedido, completarParcelas, digitadasDepoisDe, parcelasDoPlano, planoDoPedido, removerCombinadoDoPedido, resumoDaCondicao } from '@/domain/condicoesPagamento'
import { ROTULO_SITUACAO_PARCELA } from '@/domain/empreitadas'
import {
  anexarAoPagamentoCompra, excluirPagamentoCompra, OPCOES_TIPO_PAGAMENTO, pagamentosDoPedido, podePagarCompra, registrarPagamentoCompra, ROTULO_TIPO_PAGAMENTO, saldoDoPedido,
} from '@/domain/pagamentosCompra'
import { podeVerPedido, tituloDoPedido } from '@/domain/pedidos'
import { relogioReal } from '@/domain/operacoes'
import type { ArquivoRevisao, PedidoCompra, TipoPagamentoCompra } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Faixa, Seletor } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

const TOM_DA_PARCELA = { paga: 'bom', parcial: 'info', atrasada: 'ruim', a_pagar: 'atencao' } as const

/** Pagamentos do pedido ao fornecedor. Quem vê o pedido consulta; só o administrador registra, anexa e exclui. */
export function QuadroDePagamentoCompra({ pedido }: { pedido: PedidoCompra }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const [tipo, setTipo] = useState<TipoPagamentoCompra>('contra_entrega')
  // Nulo = ainda não mexeu: o campo mostra o que falta pagar.
  const [valorDigitado, setValor] = useState<string | null>(null)
  const [data, setData] = useState(() => formatarDataIso(hojeLocal()))
  const [obs, setObs] = useState('')
  const [contaId, setContaId] = useState<string | null>(null)
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  // Combinado: condição escolhida, ajustes ainda não gravados e parcela do pagamento (undefined = a primeira em aberto; null = avulso).
  const [condicaoId, setCondicaoId] = useState<string | null>(null)
  const [ajustes, setAjustes] = useState<Record<string, { valor?: string; data?: string }>>({})
  const [parcelaEscolhida, setParcelaEscolhida] = useState<string | null | undefined>(undefined)
  const [ordemDigitada, setOrdemDigitada] = useState<string[]>([])
  if (!base || !usuario) return null
  const saldo = saldoDoPedido(base, pedido)
  const pagamentos = pagamentosDoPedido(base, pedido.obraId, pedido.numero)
  const paga = podePagarCompra(base, usuario.id, pedido.obraId)
  const plano = planoDoPedido(base, pedido.obraId, pedido.numero)
  const hoje = hojeLocal()
  const linhasDoPlano = plano ? parcelasDoPlano(base, plano, hoje) : []
  const emAberto = linhasDoPlano.filter((item) => item.falta > 0.004)
  const parcelaAtual = parcelaEscolhida === undefined ? emAberto[0]?.parcela.id ?? null : parcelaEscolhida
  const linhaAtual = linhasDoPlano.find((item) => item.parcela.id === parcelaAtual)
  const faltaParaPagar = linhaAtual ? linhaAtual.falta : saldo.aPagar
  const valor = valorDigitado ?? (faltaParaPagar > 0 ? mascararValor(String(Math.round(faltaParaPagar * 100))) : '')
  const somaDoPlano = plano ? plano.parcelas.reduce((soma, item) => soma + item.valor, 0) : 0
  const ajustesPendentes = Object.keys(ajustes).length > 0
  const abrir = (anexoId: string) => router.push(`/andamento/${pedido.obraId}/compras/pagamento/${anexoId}`)

  const textoDoValor = (numero: number) => mascararValor(String(Math.round(numero * 100)))
  function mudarAjuste(id: string, campo: 'valor' | 'data', texto: string) {
    setAjustes((atual) => ({ ...atual, [id]: { ...atual[id], [campo]: texto } }))
  }
  // A parcela digitada fica como está e as outras, ainda sem pagamento, dividem o que falta para o total.
  function mudarValor(id: string, texto: string) {
    const travadas = linhasDoPlano.filter((linha) => linha.pago > 0).map((linha) => linha.parcela.id)
    const digitadas = digitadasDepoisDe(ordemDigitada, id, linhasDoPlano.map((linha) => linha.parcela.id), travadas)
    const fixos = linhasDoPlano.map(({ parcela, pago }) => {
      if (!digitadas.includes(parcela.id) && !(pago > 0)) return null
      const escrito = parcela.id === id ? texto : ajustes[parcela.id]?.valor
      const lido = escrito === undefined ? parcela.valor : interpretarNumero(escrito)
      return typeof lido === 'number' ? lido : 0
    })
    const valores = completarParcelas(saldo.total, fixos, linhasDoPlano.map((linha) => linha.parcela.valor))
    setOrdemDigitada(digitadas)
    setAjustes((atual) => Object.fromEntries(linhasDoPlano.map(({ parcela, pago }, indice) => {
      const fixa = digitadas.includes(parcela.id) || pago > 0
      const valorNovo = parcela.id === id ? texto : fixa ? atual[parcela.id]?.valor : textoDoValor(valores[indice] ?? parcela.valor)
      return [parcela.id, { ...atual[parcela.id], valor: valorNovo }]
    })))
  }
  async function aplicarCondicao() {
    if (plano && !(await confirmar('Refazer o combinado?', 'As parcelas e os ajustes que você fez serão refeitos pela condição escolhida.', 'Refazer', 'Cancelar'))) return
    const resultado = aplicarCondicaoAoPedido(base!, usuario!.id, pedido.obraId, pedido.numero, condicaoId ?? '', relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) { setCondicaoId(null); setAjustes({}); setOrdemDigitada([]); setParcelaEscolhida(undefined); setValor(null) }
  }
  async function salvarAjustes() {
    const edicoes = plano!.parcelas.map((parcela) => {
      const mudou = ajustes[parcela.id]
      const numero = interpretarNumero(mudou?.valor ?? textoDoValor(parcela.valor))
      const iso = parcela.naEntrega ? '' : interpretarData(mudou?.data ?? formatarDataIso(parcela.data))
      return { id: parcela.id, valor: typeof numero === 'number' ? numero : 0, data: iso && iso !== 'invalida' ? iso : '' }
    })
    const resultado = ajustarParcelasDoPedido(base!, usuario!.id, pedido.obraId, pedido.numero, edicoes)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) { setAjustes({}); setOrdemDigitada([]); setValor(null) }
  }
  async function removerCombinado() {
    const sim = await confirmar('Remover o combinado?', 'As parcelas deste pedido somem. Os pagamentos avulsos continuam.', 'Remover', 'Cancelar')
    if (!sim) return
    const salvou = await formulario.executar(removerCombinadoDoPedido(base!, usuario!.id, pedido.obraId, pedido.numero), 'ficar')
    if (salvou) { setAjustes({}); setOrdemDigitada([]); setParcelaEscolhida(undefined); setValor(null) }
  }
  function escolherParcela(id: string | null) {
    setParcelaEscolhida(id)
    setValor(null)
  }
  function escolherTipo(novo: string | null) {
    setTipo((novo ?? 'contra_entrega') as TipoPagamentoCompra)
  }
  async function registrar() {
    const numero = interpretarNumero(valor)
    const iso = interpretarData(data)
    const lancado = registrarPagamentoCompra(
      base!, usuario!.id, pedido.obraId, pedido.numero, { tipo: parcelaAtual ? 'parcela' : tipo, parcelaId: parcelaAtual ?? undefined, data: iso && iso !== 'invalida' ? iso : '', valor: typeof numero === 'number' ? numero : 0, observacao: obs, anexos }, relogio,
    )
    const resultado = comContaPagadora(lancado, 'compra', pedido.obraId, contaId)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) { setValor(null); setObs(''); setAnexos([]); setParcelaEscolhida(undefined); setData(formatarDataIso(hojeLocal())) }
  }
  async function excluir(id: string) {
    const sim = await confirmar('Excluir este pagamento?', 'O valor volta a ser contado como a pagar ao fornecedor.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirPagamentoCompra(base!, usuario!.id, id), 'ficar')
  }

  return (
    <View>
      <SecaoDaFicha titulo="Pagamento ao fornecedor" />
      <View style={[ficha.bloco, { gap: 2 }]}>
        <Text style={estilos.detalhe}>
          {`${tituloDoPedido(pedido.numero)}: total ${formatarMoeda(saldo.total)} · pago ${formatarMoeda(saldo.pago)} · falta pagar ${formatarMoeda(saldo.aPagar)}`}
        </Text>
        {saldo.aPagarNaEntrega > 0.004 ? <Text style={estilos.detalhe}>{`Já recebido e não pago: ${formatarMoeda(saldo.aPagarNaEntrega)}.`}</Text> : null}
      </View>
      {plano || paga ? (
        <View>
          <SecaoDaFicha titulo={plano ? `Combinado: ${plano.condicaoNome}` : 'Combinado de pagamento'} />
          {!plano ? <View style={ficha.bloco}><Text style={estilos.detalhe}>{paga ? 'Escolha a condição negociada com o fornecedor. O total é dividido em parcelas e você ajusta as datas e os valores.' : 'Ainda não há combinado de pagamento.'}</Text></View> : null}
          {plano && Math.abs(somaDoPlano - saldo.total) > 0.004 ? <View style={ficha.bloco}><Faixa tom="alerta" texto={`As parcelas somam ${formatarMoeda(somaDoPlano)} e o pedido ${formatarMoeda(saldo.total)}. ${paga ? 'Ajuste os valores ou refaça pela condição.' : ''}`} /></View> : null}
          {linhasDoPlano.map((linha) => {
            const editavel = paga
            const pendente = ajustes[linha.parcela.id]
            return (
              <View key={linha.parcela.id} style={ficha.bloco}>
                <View style={ficha.linha}>
                  <Text style={[ficha.forte, { flex: 1 }]}>{linha.parcela.rotulo}</Text>
                  <Etiqueta texto={ROTULO_SITUACAO_PARCELA[linha.situacao]} tom={TOM_DA_PARCELA[linha.situacao]} />
                </View>
                {editavel ? (
                  <>
                    <CampoValor rotulo="Valor da parcela (R$)" valor={pendente?.valor ?? textoDoValor(linha.parcela.valor)} onChange={(texto) => mudarValor(linha.parcela.id, texto)} erro={formulario.erros[linha.parcela.id]} />
                    {linha.parcela.naEntrega ? <Text style={estilos.detalhe}>Vence na entrega do material.</Text> : <CampoData rotulo="Vencimento" valor={pendente?.data ?? formatarDataIso(linha.parcela.data)} onChange={(texto) => mudarAjuste(linha.parcela.id, 'data', texto)} />}
                  </>
                ) : <Text style={estilos.detalhe}>{`${formatarMoeda(linha.parcela.valor)} · ${linha.parcela.naEntrega ? 'na entrega' : formatarDataIso(linha.parcela.data)}`}</Text>}
                {linha.pago > 0 ? <Text style={estilos.detalhe}>{`Pago ${formatarMoeda(linha.pago)}${linha.falta > 0.004 ? ` · falta ${formatarMoeda(linha.falta)}` : ''}`}</Text> : null}
              </View>
            )
          })}
          {paga ? (
          <View style={ficha.bloco}>
          {plano && ajustesPendentes ? <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar parcelas'} onPress={salvarAjustes} desabilitado={formulario.salvando} testID="salvar-parcelas-compra" /> : null}
            <>
              <Seletor
                rotulo={plano ? 'Refazer pela condição' : 'Condição de pagamento'} valor={condicaoId} onChange={setCondicaoId} permitirVazio rotuloVazio="Escolha a condição"
                opcoes={base.condicoesPagamento.map((item) => ({ valor: item.id, rotulo: `${item.nome} (${resumoDaCondicao(item)})` }))} erro={formulario.erros.condicao}
              />
              {condicaoId ? <Botao pequeno rotulo={plano ? 'Refazer as parcelas' : 'Aplicar condição'} variante="secundario" onPress={aplicarCondicao} desabilitado={formulario.salvando} testID="aplicar-condicao" /> : null}
              {plano ? <Pressable accessibilityRole="button" onPress={removerCombinado}><Text style={estilos.remover}>Remover o combinado</Text></Pressable> : null}
            </>
          </View>
          ) : null}
        </View>
      ) : null}
      {pagamentos.length > 0 ? <SecaoDaFicha titulo="Pagamentos feitos" /> : <View style={ficha.bloco}><Text style={estilos.detalhe}>Nenhum pagamento registrado.</Text></View>}
      {pagamentos.map((item) => (
        <View key={item.id} style={ficha.bloco}>
          <View style={ficha.linha}>
            <View style={{ flex: 1 }}>
              <Text style={ficha.texto}>{plano?.parcelas.find((parcela) => parcela.id === item.parcelaId)?.rotulo ?? ROTULO_TIPO_PAGAMENTO[item.tipo]}</Text>
              <Text style={ficha.detalhe}>{formatarDataIso(item.data)}</Text>
            </View>
            <Text style={ficha.valor}>{formatarMoeda(item.valor)}</Text>
          </View>
          {item.contaPaga ? <Text style={estilos.detalhe}>{`Conta: ${item.contaPaga}`}</Text> : null}
          {item.observacao ? <Text style={estilos.detalhe}>{item.observacao}</Text> : null}
          {item.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} />)}
          {paga ? <EscolherAnexo aoEscolher={(arquivos) => formulario.executar(anexarAoPagamentoCompra(base, usuario.id, item.id, arquivos, relogio), 'ficar')} desabilitado={formulario.salvando} /> : null}
          {paga ? <Pressable accessibilityRole="button" onPress={() => excluir(item.id)}><Text style={estilos.remover}>Excluir pagamento</Text></Pressable> : null}
        </View>
      ))}
      {paga && saldo.aPagar > 0.004 ? (
        <View>
          <SecaoDaFicha titulo="Registrar pagamento" />
          <View style={ficha.bloco}>
          {plano ? (
            <Seletor
              rotulo="Parcela" valor={parcelaAtual} onChange={escolherParcela} permitirVazio rotuloVazio="Pagamento avulso (sem parcela)" erro={formulario.erros.parcela}
              opcoes={emAberto.map((item) => ({ valor: item.parcela.id, rotulo: `${item.parcela.rotulo} · falta ${formatarMoeda(item.falta)}` }))}
            />
          ) : null}
          {parcelaAtual ? null : <Seletor rotulo="Tipo" valor={tipo} opcoes={OPCOES_TIPO_PAGAMENTO} onChange={escolherTipo} erro={formulario.erros.tipo} />}
          <CampoValor rotulo="Valor pago (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valor} dica={linhaAtual ? `Falta ${formatarMoeda(linhaAtual.falta)} nesta parcela.` : `Falta pagar ${formatarMoeda(saldo.aPagar)}.`} />
          <CampoData rotulo="Data do pagamento" valor={data} onChange={setData} erro={formulario.erros.data} />
          <CampoContaPagadora base={base} obraId={pedido.obraId} daMatriz={pedido.daMatriz} valor={contaId} onChange={setContaId} />
          <Campo rotulo="Observação (opcional)" valor={obs} onChange={setObs} />
          {anexos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, p) => p !== i))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Registrar pagamento'} onPress={registrar} desabilitado={formulario.salvando} />
          </View>
        </View>
      ) : null}
    </View>
  )
}

export function VerComprovanteDeCompra({ obraId, anexoId }: { obraId: string; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const pagamento = base.pagamentosCompra.find((item) => item.obraId === obraId && item.anexos.some((anexo) => anexo.id === anexoId))
  return (
    <VisorDeAnexo
      anexo={pagamento?.anexos.find((item) => item.id === anexoId)}
      subtitulo={pagamento ? `${tituloDoPedido(pagamento.numeroPedido)} · comprovante de pagamento` : ''}
      permitido={podeVerPedido(base, usuario.id, obraId)}
    />
  )
}

const estilos = estilosDoTema(() => ({
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
}))
