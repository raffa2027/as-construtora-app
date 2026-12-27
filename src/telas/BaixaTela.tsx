import { CampoContaPagadora } from '@/telas/CampoContaPagadora'
import { alvoDaChave, comContaPagadora } from '@/domain/contaPagadora'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { contaParaBaixa, registrarBaixa } from '@/domain/baixa'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { contaAPagar, darBaixa, reembolsar, reembolsoPendente } from '@/domain/despesas'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import type { ArquivoRevisao } from '@/domain/tipos'
import { EscolherAnexo, LinhaDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ficha } from '@/ui/ficha'
import { tema } from '@/ui/tema'
import { Text } from '@/ui/texto'

const relogio = relogioReal()

/** Toda baixa do Contas a pagar: despesa, reembolso ao engenheiro, contrato ou pedido. */
export function BaixaTela({ chave }: { chave: string }) {
  if (chave.startsWith('despesa-')) return <BaixaDeDespesa despesaId={chave.slice('despesa-'.length)} />
  if (chave.startsWith('reembolso-')) return <BaixaDeDespesa despesaId={chave.slice('reembolso-'.length)} reembolso />
  return <BaixaDeContrato chave={chave} />
}

/** A despesa é quitada com o valor informado (juros, multa ou desconto entram aqui); o combinado fica guardado. */
function BaixaDeDespesa({ despesaId, reembolso = false }: { despesaId: string; reembolso?: boolean }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const hoje = relogio.agora().slice(0, 10)
  const [data, setData] = useState(formatarDataIso(hoje))
  const [digitado, setDigitado] = useState<string | null>(null)
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  const [contaId, setContaId] = useState<string | null>(null)
  if (!base || !usuario) return null
  if (!podeGerirCategorias(base, usuario.id)) return <SemPermissao />
  const despesa = base.despesas.find((item) => item.id === despesaId)
  const emAberto = despesa && (reembolso ? reembolsoPendente(despesa) : contaAPagar(despesa))
  if (!despesa || !emAberto) return <Tela titulo="Dar baixa"><Faixa texto="Esta conta não está mais em aberto." /></Tela>
  const valor = digitado ?? mascararValor(String(Math.round(despesa.valor * 100)))
  const obra = base.obras.find((item) => item.id === despesa.obraId)
  const vencimento = despesa.vencimento ?? despesa.data

  async function confirmarPagamento() {
    const lido = interpretarData(data)
    const iso = lido && lido !== 'invalida' ? lido : ''
    const numero = interpretarNumero(valor)
    const resultado = comContaPagadora(reembolso
      ? reembolsar(base!, usuario!.id, despesaId, { data: iso, anexos }, relogio)
      : darBaixa(base!, usuario!.id, despesaId, { data: iso, valor: typeof numero === 'number' ? numero : 0, anexos }, relogio),
    reembolso ? 'reembolso' : 'despesa', despesa!.obraId, contaId)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) router.back()
  }

  return (
    <Tela titulo={reembolso ? 'Reembolso' : 'Dar baixa'} subtitulo="Contas a pagar" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {reembolso && despesa.anexos.length === 0 ? <Faixa tom="alerta" texto="Sem nota nem recibo: confira com quem recebeu antes de reembolsar." /> : null}
        <View style={estilos.quadro}>
          <Text style={ficha.forte}>{despesa.descricao}</Text>
          <Text style={ficha.detalhe}>{[obra ? semGritar(obra.nome) : 'Empresa', despesa.recebedor].filter(Boolean).join(' · ')}</Text>
          <Text style={ficha.detalhe}>{reembolso ? `Paga por ${despesa.pagoPorEngenheiro?.nome ?? 'o engenheiro'} em ${formatarDataIso(despesa.data)}` : `${vencimento < hoje ? 'Venceu' : 'Vence'} ${formatarDataIso(vencimento)}`}</Text>
          <View>
            <Text style={ficha.detalhe}>{reembolso ? 'A devolver' : 'Valor'}</Text>
            <Text style={ficha.forte}>{formatarMoeda(despesa.valor)}</Text>
          </View>
        </View>
        <View style={estilos.quadro}>
          <View style={estilos.lado}>
            <View style={{ flex: 1 }}><CampoData rotulo={reembolso ? 'Data do reembolso' : 'Data do pagamento'} valor={data} onChange={setData} erro={formulario.erros.data} /></View>
            {reembolso ? null : <View style={{ flex: 1 }}><CampoValor semRolar rotulo="Valor pago (R$)" valor={valor} onChange={setDigitado} erro={formulario.erros.valor} /></View>}
          </View>
          {reembolso ? null : <Text style={ficha.detalhe}>Se pagou juros, multa ou teve desconto, mude o valor. O valor combinado fica guardado.</Text>}
          <CampoContaPagadora base={base} obraId={despesa.obraId} empresaId={despesa.empresaId} daMatriz={despesa.daMatriz} valor={contaId} onChange={setContaId} />
          <Text style={ficha.forte}>Comprovante (opcional)</Text>
          {anexos.map((anexo, indice) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${indice}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, posicao) => posicao !== indice))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
        </View>
        <Botao rotulo={formulario.salvando ? 'Salvando…' : reembolso ? 'Confirmar o reembolso' : 'Confirmar pagamento'} onPress={() => void confirmarPagamento()} desabilitado={formulario.salvando} testID="confirmar-pagamento" />
      </View>
    </Tela>
  )
}

/** O pagamento de uma conta de contrato ou pedido, inteiro ou em parte. */
function BaixaDeContrato({ chave }: { chave: string }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const hoje = relogio.agora().slice(0, 10)
  const conta = base && usuario ? contaParaBaixa(base, usuario.id, chave, hoje) : undefined
  const [data, setData] = useState(formatarDataIso(hoje))
  // Enquanto ninguém digita, o valor acompanha o que falta.
  const [digitado, setDigitado] = useState<string | null>(null)
  const [observacao, setObservacao] = useState('')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  const [contaId, setContaId] = useState<string | null>(null)
  if (!base || !usuario) return null
  if (!podeGerirCategorias(base, usuario.id)) return <SemPermissao />
  if (!conta) return <Tela titulo="Dar baixa"><Faixa texto="Esta conta não está mais em aberto." /></Tela>
  const valor = digitado ?? mascararValor(String(Math.round(conta.falta * 100)))
  const obra = base.obras.find((item) => item.id === conta.obraId)

  async function confirmarPagamento() {
    const iso = interpretarData(data)
    const numero = interpretarNumero(valor)
    const resultado = comContaPagadora(registrarBaixa(base!, usuario!.id, chave, { data: iso && iso !== 'invalida' ? iso : '', valor: typeof numero === 'number' ? numero : 0, observacao, anexos }, relogio), alvoDaChave(chave), conta!.obraId, contaId)
    const sobra = resultado.ok && typeof numero === 'number' ? Math.round((conta!.falta - numero) * 100) / 100 : 0
    if (sobra > 0 && !(await confirmar('Pagamento parcial', `Vão ficar ${formatarMoeda(sobra)} em aberto. Confirma?`, 'Confirmar', 'Cancelar'))) return
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) router.back()
  }

  return (
    <Tela titulo="Dar baixa" subtitulo="Contas a pagar" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <View style={estilos.quadro}>
          <Text style={ficha.forte}>{conta.titulo}</Text>
          <Text style={ficha.detalhe}>{[semGritar(obra?.nome ?? ''), conta.documento, conta.parcela].filter(Boolean).join(' · ')}</Text>
          <Text style={ficha.detalhe}>{conta.data ? `${conta.dias < 0 ? 'Venceu' : 'Vence'} ${formatarDataIso(conta.data)}` : 'Pagar na entrega'}</Text>
          <View style={estilos.lado}>
            {[['Valor', conta.valor], ['Já pago', conta.pago], ['Falta', conta.falta]].map(([rotulo, quantia]) => (
              <View key={rotulo} style={{ flex: 1 }}>
                <Text style={ficha.detalhe}>{rotulo}</Text>
                <Text style={ficha.forte} numberOfLines={1} adjustsFontSizeToFit>{formatarMoeda(Number(quantia))}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={estilos.quadro}>
          <View style={estilos.lado}>
            <View style={{ flex: 1 }}><CampoData rotulo="Data do pagamento" valor={data} onChange={setData} erro={formulario.erros.data} /></View>
            <View style={{ flex: 1 }}><CampoValor semRolar rotulo="Valor pago (R$)" valor={valor} onChange={setDigitado} erro={formulario.erros.valor} /></View>
          </View>
          <CampoContaPagadora base={base} obraId={conta.obraId} daMatriz={conta.tipo === 'material' && base.pedidos.some((item) => item.daMatriz && conta.rota.endsWith(`/${item.id}`))} valor={contaId} onChange={setContaId} />
          <Campo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha />
          <Text style={ficha.forte}>Comprovante (opcional)</Text>
          {anexos.map((anexo, indice) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${indice}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, posicao) => posicao !== indice))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
        </View>
        <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Confirmar pagamento'} onPress={() => void confirmarPagamento()} desabilitado={formulario.salvando} testID="confirmar-pagamento" />
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, padding: 12, gap: 8 },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
}))
