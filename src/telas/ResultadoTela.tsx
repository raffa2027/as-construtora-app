import { estilosDoTema } from '@/ui/estilosDoTema'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarMoeda, formatarNumero } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { hojeLocal } from '@/telas/hoje'
import { resultadoEmHtml } from '@/domain/relatorioResultado'
import { resultadoCompleto, type CenarioDoResultado, type ResultadoCompleto, type ResultadoDaUnidade } from '@/domain/resultado'
import { obraConcluida } from '@/domain/tipos'
import { useContaDaEmpresa, useNomeDaEmpresaEscolhida, useObraPropria } from '@/telas/SeletorDeEmpresa'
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
  const daEmpresa = useContaDaEmpresa()
  const empresa = useNomeDaEmpresaEscolhida()
  const daPropria = useObraPropria()
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const obras = base.obras.filter((item) => obraConcluida(item) && daEmpresa(item.id) && daPropria(item))
  const escolhida = obras.find((item) => item.id === obraId) ?? obras[0]
  const completo = escolhida ? resultadoCompleto(base, escolhida.id) : null
  const gerarPdf = async () => {
    const html = escolhida ? resultadoEmHtml(base, escolhida.id, hojeLocal()) : null
    if (!html) return
    try { await entregarPdf(html, `Resultado - ${escolhida?.nome ?? 'obra'}`) } catch (e) { formulario.setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.') }
  }
  const alternar = (id: string) => setAbertas((lista) => (lista.includes(id) ? lista.filter((item) => item !== id) : [...lista, id]))

  return (
    <Tela titulo="Resultado das obras" subtitulo={[empresa, 'Obras concluídas'].filter(Boolean).join(' · ')} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="alerta" texto={formulario.erro} /> : null}
        {obras.length === 0 ? <Faixa texto="Nenhuma obra concluída." /> : (
          <>
            <Seletor rotulo="Obra" valor={escolhida?.id ?? null} opcoes={obras.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => setObraId(valor ?? '')} />
            {completo && !completo.pronto ? (
              <View style={{ gap: 6 }}>{completo.motivos.map((motivo) => <Faixa key={motivo} tom="alerta" texto={motivo} />)}</View>
            ) : null}
            {completo?.pronto ? (
              <>
                <View style={[estilos.situacao, { backgroundColor: completo.com.totais.parcial ? '#8A5A12' : tema.sucesso }]}>
                  <Text style={estilos.situacaoTexto}>{completo.com.totais.parcial ? 'RESULTADO PARCIAL' : 'RESULTADO FINAL'}</Text>
                  <Text style={estilos.situacaoDetalhe}>{`${completo.com.totais.unidadesVendidas} de ${completo.com.totais.unidades} apartamentos concretizados`}</Text>
                </View>
                {completo.com.totais.parcial ? <Parcial completo={completo} /> : completo.temTerreno ? (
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
                {completo.com.totais.parcial ? null : (
                <Quadro titulo="Resumo">
                  <Linha rotulo="Receita da Caixa" valor={numero(completo.com.totais.receitaCaixa)} />
                  <Linha rotulo="Valor extra dos clientes (sem imposto)" valor={numero(completo.com.totais.receitaExtra)} />
                  {completo.com.totais.perdaComInadimplencia > 0 ? <Linha rotulo="Baixado sem pagamento (não entra)" valor={numero(completo.com.totais.perdaComInadimplencia)} cor={tema.perigo} /> : null}
                  <Linha rotulo="Já recebido da receita" valor={numero(completo.com.totais.recebido)} />
                  <Linha rotulo="Imposto sobre o valor da Caixa" valor={menos(completo.com.totais.imposto)} />
                  <Linha rotulo="Custo da obra" valor={menos(completo.com.totais.custoDaObra)} />
                  {completo.com.totais.administrativo > 0 ? <Linha rotulo="Administrativo da SPE" valor={menos(completo.com.totais.administrativo)} /> : null}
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
                      {completo.com.totais.posObraDaMatriz > 0 ? <Linha rotulo="Desses, pagos pela matriz" valor={numero(completo.com.totais.posObraDaMatriz)} /> : null}
                      <Total rotulo="Depois do pós-obra" valor={completo.com.totais.resultadoDepoisDoPosObra} />
                    </>
                  ) : null}
                </Quadro>
                )}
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
                <Text style={estilos.rotulo}>O custo da obra e o terreno são divididos pela área privativa de cada unidade. O imposto incide só sobre o valor da Caixa. Despesas da empresa que não são de nenhuma obra ficam de fora. A comissão do corretor ainda sem conta entra como custo previsto. A venda só entra no resultado depois do pagamento da Caixa.</Text>
              </>
            ) : null}
          </>
        )}
      </View>
    </Tela>
  )
}

const NOME_NO_RESULTADO = { concretizada: '', aguardando: ' · aguardando a Caixa', reservada: ' · reservada', a_venda: ' · à venda' } as const

/** Enquanto falta a Caixa pagar alguma unidade: o que já está no resultado, o que está a caminho e o que falta recuperar. */
function Parcial({ completo }: { completo: Extract<ResultadoCompleto, { pronto: true }> }) {
  const { temTerreno } = completo
  const s = completo.sem.totais
  const t = completo.com.totais
  const linha = (rotulo: string, semValor: string, comValor: string, forte = false) => (
    <View style={[estilos.colunas, forte && estilos.forte]}>
      <Text style={[estilos.rotulo, estilos.colunaNome, forte && estilos.titulo]}>{rotulo}</Text>
      <Text style={estilos.celula} numberOfLines={1} adjustsFontSizeToFit>{semValor}</Text>
      {temTerreno ? <Text style={estilos.celula} numberOfLines={1} adjustsFontSizeToFit>{comValor}</Text> : null}
    </View>
  )
  const valores = (rotulo: string, semValor: number, comValor: number, forte = false) => linha(rotulo, numero(semValor), numero(comValor), forte)
  const cabecalho = temTerreno ? linha('', 'Sem terreno', 'Com terreno') : null
  const percentual = (valor: number | null) => (valor !== null ? `${formatarNumero(valor)}%` : '—')
  return (
    <>
      <Quadro titulo="Resumo">
        <View>
          {cabecalho}
          {valores(`Vendas concretizadas (${t.unidadesVendidas})`, completo.cenarioSem.venda, completo.cenarioCom.venda)}
          {valores('Imposto e custos dessas vendas', -(s.imposto + s.custosDaVenda), -(t.imposto + t.custosDaVenda))}
          {valores('Custo da obra', -s.custoDaObra, -t.custoDaObra)}
          {temTerreno ? linha('Terreno', '—', numero(-t.terreno)) : null}
          {t.administrativo > 0 ? valores('Administrativo da SPE', -s.administrativo, -t.administrativo) : null}
          {valores('Resultado parcial', s.resultado, t.resultado, true)}
          {t.unidadesAguardando > 0 ? (
            <>
              {valores(`Aguardando o pagamento da Caixa (${t.unidadesAguardando})`, s.resultadoQuandoPagar - s.resultado, t.resultadoQuandoPagar - t.resultado)}
              {valores('Resultado quando a Caixa pagar', s.resultadoQuandoPagar, t.resultadoQuandoPagar, true)}
            </>
          ) : null}
          {t.posObra > 0 ? (
            <>
              {valores('Gastos de pós-obra', -s.posObra, -t.posObra)}
              {t.posObraDaMatriz > 0 ? valores('Desses, pagos pela matriz', s.posObraDaMatriz, t.posObraDaMatriz) : null}
              {valores('Parcial depois do pós-obra', s.resultadoDepoisDoPosObra, t.resultadoDepoisDoPosObra, true)}
            </>
          ) : null}
        </View>
      </Quadro>
      <Quadro titulo="Ganho e a recuperar">
        <View>
          {cabecalho}
          {valores(`Lucro dos concretizados (${t.unidadesVendidas})`, s.lucroDasConcretizadas, t.lucroDasConcretizadas)}
          {valores(`Custo dos ainda não recebidos (${t.unidades - t.unidadesVendidas})`, s.resultadoDasDemais, t.resultadoDasDemais)}
          {valores('Resultado parcial', s.resultado, t.resultado, true)}
          {linha('Margem dos concretizados', percentual(s.margemDasConcretizadas), percentual(t.margemDasConcretizadas))}
        </View>
      </Quadro>
    </>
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
          <Text style={estilos.rotulo}>{`${formatarNumero(item.area)} m²${NOME_NO_RESULTADO[item.situacao]}${item.margem !== null ? ` · margem ${formatarNumero(item.margem)}%` : ''}`}</Text>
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
          {item.administrativo > 0 ? <Linha rotulo="Administrativo da SPE" valor={menos(item.administrativo)} /> : null}
          <Linha rotulo="Custos da venda" valor={menos(item.custosDaVenda)} />
          {item.situacao === 'aguardando' ? <Linha rotulo="A somar quando a Caixa pagar" valor={numero(item.aConfirmar)} /> : null}
          <Linha rotulo="Já recebido" valor={numero(item.recebido)} />
        </View>
      ) : null}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  lado: { flexDirection: 'row', gap: 8 },
  situacao: { borderRadius: 4, paddingHorizontal: 10, paddingVertical: 8 },
  situacaoTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 13 },
  situacaoDetalhe: { ...tipografia.texto, color: tema.branco, fontSize: 12 },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: tema.fio },
  forte: { backgroundColor: tema.fio, borderRadius: 4 },
  colunaNome: { flex: 1.6 },
  celula: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, flex: 1, textAlign: 'right' },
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
