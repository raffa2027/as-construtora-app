import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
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
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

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
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  if (!base || !usuario) return null
  const saldo = saldoDoPedido(base, pedido)
  const pagamentos = pagamentosDoPedido(base, pedido.obraId, pedido.numero)
  const paga = podePagarCompra(base, usuario.id, pedido.obraId)
  const valor = valorDigitado ?? (saldo.aPagar > 0 ? mascararValor(String(Math.round(saldo.aPagar * 100))) : '')
  const abrir = (anexoId: string) => router.push(`/andamento/${pedido.obraId}/compras/pagamento/${anexoId}`)

  function escolherTipo(novo: string | null) {
    setTipo((novo ?? 'contra_entrega') as TipoPagamentoCompra)
  }
  async function registrar() {
    const numero = interpretarNumero(valor)
    const iso = interpretarData(data)
    const resultado = registrarPagamentoCompra(
      base!, usuario!.id, pedido.obraId, pedido.numero, { tipo, data: iso && iso !== 'invalida' ? iso : '', valor: typeof numero === 'number' ? numero : 0, observacao: obs, anexos }, relogio,
    )
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) { setValor(null); setObs(''); setAnexos([]); setData(formatarDataIso(hojeLocal())) }
  }
  async function excluir(id: string) {
    const sim = await confirmar('Excluir este pagamento?', 'O valor volta a ser contado como a pagar ao fornecedor.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirPagamentoCompra(base!, usuario!.id, id), 'ficar')
  }

  return (
    <View style={estilos.painel}>
      <Text style={estilos.titulo}>Pagamento ao fornecedor</Text>
      <Text style={estilos.detalhe}>
        {`${tituloDoPedido(pedido.numero)}: total ${formatarMoeda(saldo.total)} · pago ${formatarMoeda(saldo.pago)} · falta pagar ${formatarMoeda(saldo.aPagar)}`}
      </Text>
      {saldo.aPagarNaEntrega > 0.004 ? <Text style={estilos.detalhe}>{`Já recebido e não pago: ${formatarMoeda(saldo.aPagarNaEntrega)}.`}</Text> : null}
      {pagamentos.length === 0 ? <Text style={estilos.detalhe}>Nenhum pagamento registrado.</Text> : null}
      {pagamentos.map((item) => (
        <View key={item.id} style={estilos.item}>
          <Text style={estilos.nome}>{`${formatarMoeda(item.valor)} · ${formatarDataIso(item.data)} · ${ROTULO_TIPO_PAGAMENTO[item.tipo]}`}</Text>
          {item.observacao ? <Text style={estilos.detalhe}>{item.observacao}</Text> : null}
          {item.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} />)}
          {paga ? <EscolherAnexo aoEscolher={(arquivos) => formulario.executar(anexarAoPagamentoCompra(base, usuario.id, item.id, arquivos, relogio), 'ficar')} desabilitado={formulario.salvando} /> : null}
          {paga ? <Pressable accessibilityRole="button" onPress={() => excluir(item.id)}><Text style={estilos.remover}>Excluir pagamento</Text></Pressable> : null}
        </View>
      ))}
      {paga && saldo.aPagar > 0.004 ? (
        <View style={estilos.item}>
          <Text style={estilos.nome}>Registrar pagamento</Text>
          <Seletor rotulo="Tipo" valor={tipo} opcoes={OPCOES_TIPO_PAGAMENTO} onChange={escolherTipo} erro={formulario.erros.tipo} />
          <CampoValor rotulo="Valor pago (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valor} dica={`Falta pagar ${formatarMoeda(saldo.aPagar)}.`} />
          <CampoData rotulo="Data do pagamento" valor={data} onChange={setData} erro={formulario.erros.data} />
          <Campo rotulo="Observação (opcional)" valor={obs} onChange={setObs} />
          {anexos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, p) => p !== i))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Registrar pagamento'} onPress={registrar} desabilitado={formulario.salvando} />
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

const estilos = StyleSheet.create({
  painel: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  item: { gap: 6, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
})
