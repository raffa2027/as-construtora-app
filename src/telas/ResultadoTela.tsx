import { estilosDoTema } from '@/ui/estilosDoTema'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarMoeda, formatarNumero } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { hojeLocal } from '@/telas/hoje'
import { resultadoEmHtml } from '@/domain/relatorioResultado'
import { resultadoDaObra, type ResultadoDaUnidade } from '@/domain/resultado'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { entregarPdf } from '@/ui/pdf'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const cor = (valor: number) => (valor < 0 ? tema.perigo : tema.sucesso)
const sinal = (valor: number) => `${valor < 0 ? '−' : ''}${formatarMoeda(Math.abs(valor))}`
// Nas linhas dos quadros o "R$" sai: o título já diz que é dinheiro.
const numero = (valor: number) => sinal(valor).replace(/R\$\s?/, '')
const menos = (valor: number) => `− ${numero(valor)}`

/** Resultado da obra e de cada apartamento. Só o administrador, e só com a obra concluída. */
export function ResultadoTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [obraId, setObraId] = useState('')
  const [terreno, setTerreno] = useState<'com' | 'sem'>('com')
  const [abertas, setAbertas] = useState<string[]>([])
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const obras = base.obras.filter((obra) => base.unidades.some((item) => item.obraId === obra.id))
  const escolhida = obras.find((item) => item.id === obraId) ?? obras[0]
  const resultado = escolhida ? resultadoDaObra(base, escolhida.id, terreno === 'com') : null
  const gerarPdf = async () => {
    const html = escolhida ? resultadoEmHtml(base, escolhida.id, terreno === 'com', hojeLocal()) : null
    if (!html) return
    try { await entregarPdf(html, `Resultado - ${escolhida?.nome ?? 'obra'}`, { verAntes: true }) } catch (e) { formulario.setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.') }
  }
  const alternar = (id: string) => setAbertas((lista) => (lista.includes(id) ? lista.filter((item) => item !== id) : [...lista, id]))

  return (
    <Tela titulo="Resultado das obras" subtitulo="Obras concluídas" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="alerta" texto={formulario.erro} /> : null}
        {obras.length === 0 ? <Faixa texto="Nenhuma obra com unidades cadastradas." /> : (
          <>
            {obras.length > 1 ? <Seletor rotulo="Obra" valor={escolhida?.id ?? null} opcoes={obras.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => setObraId(valor ?? '')} /> : null}
            <View style={estilos.chave}>
              {([['com', 'Com terreno'], ['sem', 'Sem terreno']] as const).map(([valor, rotulo]) => (
                <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: terreno === valor }} onPress={() => setTerreno(valor)} style={[estilos.opcao, terreno === valor && estilos.opcaoMarcada]} testID={`terreno-${valor}`}>
                  <Text style={[estilos.opcaoTexto, terreno === valor && { color: tema.branco }]}>{rotulo}</Text>
                </Pressable>
              ))}
            </View>
            {resultado && !resultado.pronto ? (
              <View style={{ gap: 6 }}>{resultado.motivos.map((motivo) => <Faixa key={motivo} tom="alerta" texto={motivo} />)}</View>
            ) : null}
            {resultado?.pronto ? (
              <>
                <Quadro titulo={`Resultado da obra · ${resultado.comTerreno ? 'com' : 'sem'} terreno`}>
                  <View style={{ alignItems: 'center', gap: 2 }}>
                    <Text style={[estilos.grande, { color: cor(resultado.totais.resultado) }]} numberOfLines={1} adjustsFontSizeToFit>{sinal(resultado.totais.resultado)}</Text>
                    <Text style={[estilos.rotulo, { textAlign: 'center' }]}>{`${resultado.totais.margem !== null ? `Margem de ${formatarNumero(resultado.totais.margem)}% sobre a receita · ` : ''}${resultado.totais.unidadesVendidas} de ${resultado.totais.unidades} unidades vendidas`}</Text>
                  </View>
                </Quadro>
                <Quadro titulo="Receita">
                  <Linha rotulo="Receita da Caixa" valor={numero(resultado.totais.receitaCaixa)} />
                  <Linha rotulo="Valor extra dos clientes (sem imposto)" valor={numero(resultado.totais.receitaExtra)} />
                  {resultado.totais.perdaComInadimplencia > 0 ? <Linha rotulo="Baixado sem pagamento (não entra)" valor={numero(resultado.totais.perdaComInadimplencia)} cor={tema.perigo} /> : null}
                  <Linha rotulo="Já recebido da receita" valor={numero(resultado.totais.recebido)} />
                </Quadro>
                <Quadro titulo="Custos">
                  <Linha rotulo="Imposto sobre o valor da Caixa" valor={menos(resultado.totais.imposto)} />
                  <Linha rotulo="Custo da obra" valor={menos(resultado.totais.custoDaObra)} />
                  {resultado.comTerreno ? <Linha rotulo="Terreno e taxas da compra" valor={menos(resultado.totais.terreno)} /> : null}
                  <Linha rotulo="Custos das vendas" valor={menos(resultado.totais.custosDaVenda)} />
                  <View style={estilos.total}>
                    <Text style={estilos.totalTexto}>Resultado da obra</Text>
                    <Text style={estilos.totalTexto}>{numero(resultado.totais.resultado)}</Text>
                  </View>
                  {resultado.totais.posObra > 0 ? (
                    <>
                      <Linha rotulo="Gastos de pós-obra" valor={menos(resultado.totais.posObra)} />
                      <View style={estilos.total}>
                        <Text style={estilos.totalTexto}>Depois do pós-obra</Text>
                        <Text style={[estilos.totalTexto, { color: cor(resultado.totais.resultadoDepoisDoPosObra) }]}>{numero(resultado.totais.resultadoDepoisDoPosObra)}</Text>
                      </View>
                    </>
                  ) : null}
                </Quadro>
                {resultado.totais.aPagar > 0 ? (
                  <View style={estilos.aviso}>
                    <Linha rotulo="A pagar, já contado" valor={numero(resultado.totais.aPagar)} cor={tema.perigo} />
                  </View>
                ) : null}
                <Botao rotulo="Gerar PDF do resultado" variante="secundario" testID="gerar-pdf-resultado" onPress={() => void gerarPdf()} />
                <Quadro titulo="Por apartamento">
                  <View>
                    {resultado.unidades.map((item, indice) => <Unidade key={item.unidadeId} item={item} primeira={indice === 0} aberta={abertas.includes(item.unidadeId)} comTerreno={resultado.comTerreno} onAlternar={() => alternar(item.unidadeId)} />)}
                  </View>
                </Quadro>
                <Text style={estilos.rotulo}>O custo da obra e o terreno são divididos pela área privativa de cada unidade. O imposto incide só sobre o valor da Caixa. Despesas da empresa que não são de nenhuma obra ficam de fora. A comissão do corretor ainda sem conta entra como custo previsto.</Text>
              </>
            ) : null}
          </>
        )}
      </View>
    </Tela>
  )
}

function Linha({ rotulo, valor, cor: corDoValor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <View style={estilos.linha}>
      <Text style={[estilos.rotulo, { flex: 1 }, corDoValor ? { color: corDoValor } : null]}>{rotulo}</Text>
      <Text style={[estilos.valor, corDoValor ? { color: corDoValor } : null]}>{valor}</Text>
    </View>
  )
}

function Unidade({ item, primeira, aberta, comTerreno, onAlternar }: { item: ResultadoDaUnidade; primeira: boolean; aberta: boolean; comTerreno: boolean; onAlternar: () => void }) {
  return (
    <View style={!primeira && estilos.separador}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={onAlternar} style={[estilos.topo, aberta && estilos.topoAberto]}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.titulo}>{item.titulo}</Text>
          <Text style={estilos.rotulo}>{`${formatarNumero(item.area)} m²${item.vendida ? '' : ' · sem venda'}${item.margem !== null ? ` · margem ${formatarNumero(item.margem)}%` : ''}`}</Text>
        </View>
        <Text style={[estilos.valor, { color: cor(item.resultado) }]}>{numero(item.resultado)}</Text>
        <Text style={estilos.seta}>{aberta ? '▴' : '▾'}</Text>
      </Pressable>
      {aberta ? (
        <View style={estilos.detalhe}>
          <Linha rotulo="Valor da Caixa" valor={numero(item.receitaCaixa)} />
          <Linha rotulo="Valor extra do cliente" valor={numero(item.receitaExtra)} />
          {item.perdaComInadimplencia > 0 ? <Linha rotulo="Baixado sem pagamento" valor={numero(item.perdaComInadimplencia)} cor={tema.perigo} /> : null}
          <Linha rotulo={`Imposto (${item.rotuloDoImposto})`} valor={menos(item.imposto)} />
          <Linha rotulo={`Custo da obra (${formatarNumero(item.participacao * 100)}% da área)`} valor={menos(item.custoDaObra)} />
          {comTerreno ? <Linha rotulo="Terreno e taxas" valor={menos(item.terreno)} /> : null}
          <Linha rotulo="Custos da venda" valor={menos(item.custosDaVenda)} />
          <Linha rotulo="Já recebido" valor={numero(item.recebido)} />
        </View>
      ) : null}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  chave: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  opcao: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  opcaoMarcada: { backgroundColor: tema.primaria },
  opcaoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  grande: { ...tipografia.titulo, fontSize: 26 },
  total: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: tema.primaria, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 8 },
  totalTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 14 },
  aviso: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 10, paddingVertical: 6 },
  separador: { borderTopWidth: 1, borderTopColor: tema.fio },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 6 },
  topoAberto: { backgroundColor: tema.douradoFundo },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  seta: { fontSize: 12, color: tema.tinta },
  detalhe: { paddingLeft: 16, paddingRight: 6, paddingVertical: 6, gap: 2 },
}))
