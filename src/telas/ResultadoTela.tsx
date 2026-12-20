import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarMoeda, formatarNumero } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { hojeLocal } from '@/telas/hoje'
import { resultadoEmHtml } from '@/domain/relatorioResultado'
import { resultadoDaObra, type ResultadoDaUnidade } from '@/domain/resultado'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { entregarPdf } from '@/ui/pdf'
import { Filtros } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const cor = (valor: number) => (valor < 0 ? tema.perigo : tema.sucesso)
const sinal = (valor: number) => `${valor < 0 ? '−' : ''}${formatarMoeda(Math.abs(valor))}`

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
    try { await entregarPdf(html, `Resultado - ${escolhida?.nome ?? 'obra'}`) } catch (e) { formulario.setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.') }
  }
  const alternar = (id: string) => setAbertas((lista) => (lista.includes(id) ? lista.filter((item) => item !== id) : [...lista, id]))

  return (
    <Tela titulo="Resultado das obras" subtitulo="Receita, imposto e custos de cada apartamento e da obra inteira.">
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="alerta" texto={formulario.erro} /> : null}
        {obras.length === 0 ? <Faixa texto="Nenhuma obra com unidades cadastradas." /> : (
          <>
            {obras.length > 1 ? <Seletor rotulo="Obra" valor={escolhida?.id ?? null} opcoes={obras.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => setObraId(valor ?? '')} /> : null}
            <Filtros valor={terreno} onChange={(valor) => setTerreno(valor as 'com' | 'sem')} opcoes={[{ valor: 'com', nome: 'Com terreno' }, { valor: 'sem', nome: 'Sem terreno' }]} />
            {resultado && !resultado.pronto ? (
              <View style={{ gap: 6 }}>{resultado.motivos.map((motivo) => <Faixa key={motivo} tom="alerta" texto={motivo} />)}</View>
            ) : null}
            {resultado?.pronto ? (
              <>
                <View style={estilos.cartao}>
                  <Text style={estilos.rotulo}>{`Resultado da obra · ${resultado.comTerreno ? 'com' : 'sem'} terreno`}</Text>
                  <Text style={[estilos.grande, { color: cor(resultado.totais.resultado) }]}>{sinal(resultado.totais.resultado)}</Text>
                  <Text style={estilos.rotulo}>{`${resultado.totais.margem !== null ? `Margem de ${formatarNumero(resultado.totais.margem)}% sobre a receita · ` : ''}${resultado.totais.unidadesVendidas} de ${resultado.totais.unidades} unidades vendidas`}</Text>
                </View>
                <View style={estilos.cartao}>
                  <Linha rotulo="Receita da Caixa" valor={formatarMoeda(resultado.totais.receitaCaixa)} />
                  <Linha rotulo="Valor extra dos clientes (sem imposto)" valor={formatarMoeda(resultado.totais.receitaExtra)} />
                  {resultado.totais.perdaComInadimplencia > 0 ? <Linha rotulo="Baixado sem pagamento (não entra)" valor={formatarMoeda(resultado.totais.perdaComInadimplencia)} cor={tema.perigo} /> : null}
                  <Linha rotulo="Imposto sobre o valor da Caixa" valor={`− ${formatarMoeda(resultado.totais.imposto)}`} />
                  <Linha rotulo="Custo da obra" valor={`− ${formatarMoeda(resultado.totais.custoDaObra)}`} />
                  {resultado.comTerreno ? <Linha rotulo="Terreno e taxas da compra" valor={`− ${formatarMoeda(resultado.totais.terreno)}`} /> : null}
                  <Linha rotulo="Custos das vendas" valor={`− ${formatarMoeda(resultado.totais.custosDaVenda)}`} />
                  <Linha rotulo="Resultado" valor={sinal(resultado.totais.resultado)} cor={cor(resultado.totais.resultado)} forte />
                  <Text style={estilos.rotulo}>{`Já recebido da receita: ${formatarMoeda(resultado.totais.recebido)}. Contas da obra ainda a pagar, já contadas nos custos: ${formatarMoeda(resultado.totais.aPagar)}.`}</Text>
                </View>
                <Botao rotulo="Gerar PDF do resultado" variante="secundario" testID="gerar-pdf-resultado" onPress={() => void gerarPdf()} />
                <Text style={estilos.secao}>Por apartamento</Text>
                {resultado.unidades.map((item) => <Unidade key={item.unidadeId} item={item} aberta={abertas.includes(item.unidadeId)} comTerreno={resultado.comTerreno} onAlternar={() => alternar(item.unidadeId)} />)}
                <Text style={estilos.rotulo}>O custo da obra e o terreno são divididos pela área privativa de cada unidade. O imposto incide só sobre o valor da Caixa. Despesas da empresa que não são de nenhuma obra ficam de fora. A comissão do corretor ainda sem conta entra como custo previsto.</Text>
              </>
            ) : null}
          </>
        )}
      </View>
    </Tela>
  )
}

function Linha({ rotulo, valor, cor: corDoValor, forte }: { rotulo: string; valor: string; cor?: string; forte?: boolean }) {
  return (
    <View style={estilos.linha}>
      <Text style={[estilos.rotulo, { flex: 1 }, forte ? { color: tema.tinta, fontWeight: '700' } : null]}>{rotulo}</Text>
      <Text style={[estilos.valor, corDoValor ? { color: corDoValor } : null, forte ? { fontSize: 15 } : null]}>{valor}</Text>
    </View>
  )
}

function Unidade({ item, aberta, comTerreno, onAlternar }: { item: ResultadoDaUnidade; aberta: boolean; comTerreno: boolean; onAlternar: () => void }) {
  return (
    <View style={estilos.cartao}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={onAlternar} style={estilos.topo}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.titulo}>{item.titulo}</Text>
          <Text style={estilos.rotulo}>{`${formatarNumero(item.area)} m²${item.vendida ? '' : ' · sem venda'}${item.margem !== null ? ` · margem ${formatarNumero(item.margem)}%` : ''}`}</Text>
        </View>
        <Text style={[estilos.valor, { color: cor(item.resultado) }]}>{sinal(item.resultado)}</Text>
        <Text style={estilos.seta}>{aberta ? '▴' : '▾'}</Text>
      </Pressable>
      {aberta ? (
        <View style={{ gap: 4 }}>
          <Linha rotulo="Valor da Caixa" valor={formatarMoeda(item.receitaCaixa)} />
          <Linha rotulo="Valor extra do cliente" valor={formatarMoeda(item.receitaExtra)} />
          {item.perdaComInadimplencia > 0 ? <Linha rotulo="Baixado sem pagamento" valor={formatarMoeda(item.perdaComInadimplencia)} cor={tema.perigo} /> : null}
          <Linha rotulo={`Imposto (${item.rotuloDoImposto})`} valor={`− ${formatarMoeda(item.imposto)}`} />
          <Linha rotulo={`Custo da obra (${formatarNumero(item.participacao * 100)}% da área)`} valor={`− ${formatarMoeda(item.custoDaObra)}`} />
          {comTerreno ? <Linha rotulo="Terreno e taxas" valor={`− ${formatarMoeda(item.terreno)}`} /> : null}
          <Linha rotulo="Custos da venda" valor={`− ${formatarMoeda(item.custosDaVenda)}`} />
          <Linha rotulo="Já recebido" valor={formatarMoeda(item.recebido)} />
        </View>
      ) : null}
    </View>
  )
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 6 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  grande: { ...tipografia.titulo, fontSize: 22 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  seta: { fontSize: 14, color: tema.tinta },
})
