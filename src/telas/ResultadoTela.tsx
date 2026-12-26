import { estilosDoTema } from '@/ui/estilosDoTema'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarMoeda, formatarNumero } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { hojeLocal } from '@/telas/hoje'
import { resultadoEmHtml } from '@/domain/relatorioResultado'
import { resultadoCompleto, type CenarioDoResultado, type ResultadoDaUnidade } from '@/domain/resultado'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { QuadroDoPainel } from '@/ui/painelDaObra'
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
  const [abertas, setAbertas] = useState<string[]>([])
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const obras = base.obras.filter((obra) => base.unidades.some((item) => item.obraId === obra.id))
  const escolhida = obras.find((item) => item.id === obraId) ?? obras[0]
  const completo = escolhida ? resultadoCompleto(base, escolhida.id) : null
  const gerarPdf = async () => {
    const html = escolhida ? resultadoEmHtml(base, escolhida.id, hojeLocal()) : null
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
            {completo && !completo.pronto ? (
              <View style={{ gap: 6 }}>{completo.motivos.map((motivo) => <Faixa key={motivo} tom="alerta" texto={motivo} />)}</View>
            ) : null}
            {completo?.pronto ? (
              <>
                {completo.temTerreno ? (
                  <View style={estilos.lado}>
                    <Cenario titulo="Sem terreno" cenario={completo.cenarioSem} />
                    <Cenario titulo="Com terreno" cenario={completo.cenarioCom} />
                  </View>
                ) : (
                  <>
                    <Faixa texto="Nenhum terreno lançado nesta obra." />
                    <View style={estilos.lado}><Cenario titulo="Resultado da obra" cenario={completo.cenarioSem} /></View>
                  </>
                )}
                <View style={estilos.lado}>
                  <MetroQuadrado titulo="Custo por m² construído" m2={completo.m2Construido} legenda="de área total" />
                  <MetroQuadrado titulo="Custo por m² privativo" m2={completo.m2Privativo} legenda="de apartamentos" />
                </View>
                <Text style={[estilos.rotulo, { textAlign: 'center' }]}>{`${completo.com.totais.unidadesVendidas} de ${completo.com.totais.unidades} unidades vendidas`}</Text>
                <Quadro titulo="Resumo">
                  <Linha rotulo="Receita da Caixa" valor={numero(completo.com.totais.receitaCaixa)} />
                  <Linha rotulo="Valor extra dos clientes (sem imposto)" valor={numero(completo.com.totais.receitaExtra)} />
                  {completo.com.totais.perdaComInadimplencia > 0 ? <Linha rotulo="Baixado sem pagamento (não entra)" valor={numero(completo.com.totais.perdaComInadimplencia)} cor={tema.perigo} /> : null}
                  <Linha rotulo="Já recebido da receita" valor={numero(completo.com.totais.recebido)} />
                  <Linha rotulo="Imposto sobre o valor da Caixa" valor={menos(completo.com.totais.imposto)} />
                  <Linha rotulo="Custo da obra" valor={menos(completo.com.totais.custoDaObra)} />
                  <Linha rotulo="Custos das vendas" valor={menos(completo.com.totais.custosDaVenda)} />
                  {completo.temTerreno ? (
                    <>
                      <Total rotulo="Resultado sem terreno" valor={completo.sem.totais.resultado} />
                      <Linha rotulo="Terreno e taxas da compra" valor={menos(completo.com.totais.terreno)} />
                    </>
                  ) : null}
                  <Total rotulo={completo.temTerreno ? 'Resultado com terreno' : 'Resultado da obra'} valor={completo.com.totais.resultado} />
                  {completo.com.totais.posObra > 0 ? (
                    <>
                      <Linha rotulo="Gastos de pós-obra" valor={menos(completo.com.totais.posObra)} />
                      <Total rotulo="Depois do pós-obra" valor={completo.com.totais.resultadoDepoisDoPosObra} />
                    </>
                  ) : null}
                </Quadro>
                {completo.com.totais.aPagar > 0 ? (
                  <View style={estilos.aviso}>
                    <Linha rotulo="A pagar, já contado" valor={numero(completo.com.totais.aPagar)} cor={tema.perigo} />
                  </View>
                ) : null}
                <Botao rotulo="Gerar PDF do resultado" variante="secundario" testID="gerar-pdf-resultado" onPress={() => void gerarPdf()} />
                <Quadro titulo="Resultado de venda por apartamento">
                  <View>
                    {completo.com.unidades.map((item, indice) => <Unidade key={item.unidadeId} item={item} semTerreno={completo.temTerreno ? completo.sem.unidades[indice]!.resultado : null} primeira={indice === 0} aberta={abertas.includes(item.unidadeId)} onAlternar={() => alternar(item.unidadeId)} />)}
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

function Cenario({ titulo, cenario }: { titulo: string; cenario: CenarioDoResultado }) {
  return (
    <QuadroDoPainel style={{ flex: 1 }}>
      <Text style={estilos.titulo}>{titulo}</Text>
      <Text style={estilos.rotulo}>Venda</Text>
      <Text style={estilos.valor} numberOfLines={1} adjustsFontSizeToFit>{numero(cenario.venda)}</Text>
      <Text style={estilos.rotulo}>Custo</Text>
      <Text style={estilos.valor} numberOfLines={1} adjustsFontSizeToFit>{numero(cenario.custo)}</Text>
      <Text style={estilos.rotulo}>Resultado</Text>
      <Text style={[estilos.grande, { color: cor(cenario.resultado) }]} numberOfLines={1} adjustsFontSizeToFit>{numero(cenario.resultado)}</Text>
      <Text style={estilos.rotulo}>Margem</Text>
      <Text style={estilos.valor}>{cenario.margem !== null ? `${formatarNumero(cenario.margem)}%` : '—'}</Text>
    </QuadroDoPainel>
  )
}

function MetroQuadrado({ titulo, m2, legenda }: { titulo: string; m2: { area: number; custo: number } | null; legenda: string }) {
  return (
    <QuadroDoPainel style={{ flex: 1 }}>
      <Text style={estilos.titulo}>{titulo}</Text>
      {m2 ? <Text style={estilos.grande} numberOfLines={1} adjustsFontSizeToFit>{numero(m2.custo)}</Text> : null}
      <Text style={estilos.rotulo}>{m2 ? `${formatarNumero(m2.area)} m² ${legenda}` : 'Preencha a área total no cadastro da obra.'}</Text>
    </QuadroDoPainel>
  )
}

function Total({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <View style={estilos.total}>
      <Text style={estilos.totalTexto}>{rotulo}</Text>
      <Text style={estilos.totalTexto}>{numero(valor)}</Text>
    </View>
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

function Unidade({ item, semTerreno, primeira, aberta, onAlternar }: { item: ResultadoDaUnidade; semTerreno: number | null; primeira: boolean; aberta: boolean; onAlternar: () => void }) {
  return (
    <View style={!primeira && estilos.separador}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={onAlternar} style={[estilos.topo, aberta && estilos.topoAberto]}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.titulo}>{item.titulo}</Text>
          <Text style={estilos.rotulo}>{`${formatarNumero(item.area)} m²${item.vendida ? '' : ' · sem venda'}${item.margem !== null ? ` · margem ${formatarNumero(item.margem)}%` : ''}`}</Text>
          {semTerreno !== null ? <Text style={estilos.rotulo}>{`sem terreno ${numero(semTerreno)}`}</Text> : null}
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
          {semTerreno !== null ? <Linha rotulo="Terreno e taxas" valor={menos(item.terreno)} /> : null}
          <Linha rotulo="Custos da venda" valor={menos(item.custosDaVenda)} />
          <Linha rotulo="Já recebido" valor={numero(item.recebido)} />
        </View>
      ) : null}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  lado: { flexDirection: 'row', gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  grande: { ...tipografia.titulo, fontSize: 20 },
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
