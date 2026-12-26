import { estilosDoTema } from '@/ui/estilosDoTema'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { excluirCondicaoPagamento, MAXIMO_DE_PARCELAS, podeGerirCondicoes, resumoDaCondicao, ROTULO_VENCIMENTO, salvarCondicaoPagamento } from '@/domain/condicoesPagamento'
import { relogioReal } from '@/domain/operacoes'
import type { VencimentoDaParcelaCompra } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ListaDeCadastro } from '@/ui/listaDeCadastro'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

type Linha = { tipo: VencimentoDaParcelaCompra['tipo']; dias: string }

const OPCOES_UMA_PARCELA = [{ valor: 'aprovacao', rotulo: 'À vista (na aprovação)' }, { valor: 'entrega', rotulo: 'Contra a entrega' }]
const OPCOES_VARIAS = (['aprovacao', 'dias', 'entrega'] as const).map((valor) => ({ valor, rotulo: ROTULO_VENCIMENTO[valor] }))

function linhaPadrao(posicao: number, quantidade: number): Linha {
  if (quantidade === 1) return { tipo: 'aprovacao', dias: '' }
  return posicao === 0 ? { tipo: 'aprovacao', dias: '' } : { tipo: 'dias', dias: String(30 * posicao) }
}

/** Condições de pagamento ao fornecedor: quantas parcelas e quando cada uma vence. Só o administrador cadastra; no pedido, ele escolhe e ajusta as datas. */
export function CondicoesPagamentoTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [edicao, setEdicao] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  const [linhas, setLinhas] = useState<Linha[]>([linhaPadrao(0, 1)])
  if (!base || !usuario) return null
  if (!podeGerirCondicoes(base, usuario.id)) return <SemPermissao />

  function abrir(id: string | 'novo') {
    const condicao = base!.condicoesPagamento.find((item) => item.id === id)
    setEdicao(id)
    setNome(condicao?.nome ?? '')
    setQuantidade(String(condicao?.parcelas.length ?? 1))
    setLinhas(condicao ? condicao.parcelas.map((item) => ({ tipo: item.tipo, dias: item.tipo === 'dias' ? String(item.dias) : '' })) : [linhaPadrao(0, 1)])
    formulario.setErro(null)
  }

  function mudarQuantidade(texto: string) {
    const limpo = texto.replace(/\D/g, '').slice(0, 2)
    setQuantidade(limpo)
    const total = Number(limpo)
    if (!Number.isInteger(total) || total < 1 || total > MAXIMO_DE_PARCELAS) return
    setLinhas((atual) => {
      const ajustadas = Array.from({ length: total }, (_, i) => atual[i] ?? linhaPadrao(i, total))
      // Com uma parcela só não existe prazo em dias.
      return total === 1 && ajustadas[0]!.tipo === 'dias' ? [{ tipo: 'aprovacao', dias: '' }] : ajustadas
    })
  }

  function mudarLinha(posicao: number, mudanca: Partial<Linha>) {
    setLinhas((atual) => atual.map((item, i) => (i === posicao ? { ...item, ...mudanca } : item)))
  }

  async function salvar() {
    const resultado = salvarCondicaoPagamento(base!, usuario!.id, {
      id: edicao && edicao !== 'novo' ? edicao : undefined, nome, parcelas: linhas.map((item) => ({ tipo: item.tipo, dias: item.tipo === 'dias' ? Number(item.dias || 0) : 0 })),
    }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEdicao(null)
  }

  async function excluir(id: string, titulo: string) {
    const sim = await confirmar(`Excluir "${titulo}"?`, 'Os pedidos que já usaram esta condição continuam com as parcelas que têm.', 'Excluir', 'Cancelar')
    if (!sim) return
    const resultado = excluirCondicaoPagamento(base!, usuario!.id, id)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEdicao(null)
  }

  const total = Number(quantidade)
  const opcoes = total === 1 ? OPCOES_UMA_PARCELA : OPCOES_VARIAS

  return (
    <Tela titulo="Condições de pagamento" subtitulo="Fornecedores" tituloMenor subtituloDiscreto compacto={false} filete>
      <RolarParaOTopoQuando quando={edicao} />
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {edicao === null ? <Botao rotulo="Nova condição" onPress={() => abrir('novo')} testID="nova-condicao" /> : (
          <>
            <Quadro titulo={edicao === 'novo' ? 'Nova condição' : 'Editar condição'}>
              <Campo rotulo="Nome" valor={nome} onChange={setNome} erro={formulario.erros.nome} dica='Por exemplo: "Sinal + 30 dias".' />
              <Campo rotulo="Número de parcelas" valor={quantidade} onChange={mudarQuantidade} teclado="number-pad" dica={`De 1 a ${MAXIMO_DE_PARCELAS}.`} />
            </Quadro>
            <Quadro titulo="Quando vence cada parcela">
              {total >= 1 && total <= MAXIMO_DE_PARCELAS ? linhas.map((linha, i) => (
                <View key={i} style={[estilos.parcela, i > 0 && estilos.separada]}>
                  <Text style={estilos.nome}>{total === 1 ? 'Pagamento' : i === 0 ? 'Parcela 1 (sinal)' : `Parcela ${i + 1}`}</Text>
                  <Seletor rotulo="Vence" valor={linha.tipo} opcoes={opcoes} onChange={(valor) => mudarLinha(i, { tipo: (valor ?? 'aprovacao') as Linha['tipo'] })} />
                  {linha.tipo === 'dias' ? <Campo rotulo="Dias depois da aprovação" valor={linha.dias} onChange={(texto) => mudarLinha(i, { dias: texto.replace(/\D/g, '').slice(0, 3) })} teclado="number-pad" /> : null}
                </View>
              )) : <Faixa tom="alerta" texto={`Informe de 1 a ${MAXIMO_DE_PARCELAS} parcelas.`} />}
              {formulario.erros.parcelas ? <Faixa tom="erro" texto={formulario.erros.parcelas} /> : null}
              <Text style={estilos.detalhe}>No pedido, o valor é dividido igualmente entre as parcelas e você pode alterar a data e o valor de cada uma.</Text>
            </Quadro>
            <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar condição'} onPress={salvar} desabilitado={formulario.salvando} testID="salvar-condicao" />
            <Botao rotulo="Cancelar" variante="secundario" onPress={() => { setEdicao(null); formulario.setErro(null) }} desabilitado={formulario.salvando} />
            {edicao !== 'novo' ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void excluir(edicao, base.condicoesPagamento.find((item) => item.id === edicao)?.nome ?? nome)} disabled={formulario.salvando} testID="excluir-condicao">
                <Text style={estilos.remover}>Excluir condição</Text>
              </Pressable>
            ) : null}
          </>
        )}
        {edicao === null && base.condicoesPagamento.length === 0 ? <Faixa texto="Nenhuma condição cadastrada ainda." /> : null}
        {edicao === null && base.condicoesPagamento.length > 0 ? (
          <ListaDeCadastro
            linhas={base.condicoesPagamento.map((condicao) => {
              const resumo = resumoDaCondicao(condicao)
              const parcelas = `${condicao.parcelas.length} ${condicao.parcelas.length === 1 ? 'parcela' : 'parcelas'}`
              return {
                chave: condicao.id, nome: condicao.nome, testID: `condicao-${condicao.id}`, aoEditar: () => abrir(condicao.id),
                // Sem repetir o nome ("À vista").
                detalhe: resumo === condicao.nome ? parcelas : `${resumo} · ${parcelas}`,
              }
            })}
          />
        ) : null}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  parcela: { gap: 6 },
  separada: { borderTopWidth: 1, borderTopColor: tema.fio, paddingTop: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
}))
