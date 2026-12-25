import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { desfazerPagamento } from '@/domain/baixa'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { desfazerBaixa as desfazerBaixaDaDespesa, nomeDoMes } from '@/domain/despesas'
import { daObra, linhasDoFinanceiro, resumoDoFinanceiro, type AbaFinanceiro, type LinhaFinanceira, type QuadroFinanceiro } from '@/domain/financeiro'
import { relogioReal } from '@/domain/operacoes'
import { receberParcelaDoExtra } from '@/domain/vendas'
import { FiltroDePeriodo, limitesDoMes, usePeriodo } from '@/telas/periodo'
import { useFormulario } from '@/telas/usarFormulario'
import { abrirUnidadeNaVenda } from '@/telas/VendasTelas'
import { Botao, Campo, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
/** A partir desta largura (computador), o resumo vai para o lado e a lista vira colunas. */
const LARGURA_DE_COMPUTADOR = 900

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR')
const semCifrao = (valor: number) => formatarMoeda(valor).replace(/^R\$\s?/, '')

type Acao = { rotulo: string; principal?: boolean; aoTocar: () => void }

/** Contas a pagar e a receber numa tela só, das obras e da empresa. Só o administrador. */
export function FinanceiroTela({ abaInicial }: { abaInicial: 'pagar' | 'receber' }) {
  const { base, usuario, executar, erro, salvando } = useFormulario()
  const router = useRouter()
  const largo = useWindowDimensions().width >= LARGURA_DE_COMPUTADOR
  const hoje = relogio.agora().slice(0, 10)
  const [aba, setAba] = useState<AbaFinanceiro>(abaInicial)
  const [busca, setBusca] = useState('')
  const [obra, setObra] = useState('')
  const [abertas, setAbertas] = useState<string[]>([])
  const [verPeriodo, setVerPeriodo] = useState(false)
  const [verMeses, setVerMeses] = useState(false)
  // O em aberto começa sem limite de datas; o pago e o recebido, no ano, para não acumular.
  const periodoAberto = usePeriodo(hoje, 'tudo')
  const periodoFeito = usePeriodo(hoje, 'ano')
  if (!base || !usuario) return null
  if (!podeGerirCategorias(base, usuario.id)) return <SemPermissao />

  const linhas = linhasDoFinanceiro(base, usuario.id, hoje)
  const resumo = resumoDoFinanceiro(linhas, obra, periodoFeito.dentro)
  const emAberto = aba === 'pagar' || aba === 'receber'
  const periodo = emAberto ? periodoAberto : periodoFeito
  const daAba = linhas.filter((item) => item.aba === aba && daObra(item, obra))
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean)
  const filtradas = daAba
    // O vencido e o reembolso pendente aparecem sempre, de qualquer data.
    .filter((item) => item.vencida || aba === 'reembolsar' || periodo.dentro(item.data))
    .filter((item) => {
      const texto = semAcento([item.nome, item.obra, item.detalhe, item.nota, item.mais].join(' '))
      return palavras.every((palavra) => texto.includes(palavra))
    })
    .sort((a, b) => (aba === 'pagos' || aba === 'recebidos' ? b.data.localeCompare(a.data) : (a.data || '9999').localeCompare(b.data || '9999') || a.obra.localeCompare(b.obra)))
  const total = filtradas.reduce((soma, item) => soma + item.valor, 0)
  const porMes = new Map<string, number>()
  if (emAberto) for (const item of daAba) if (item.data) porMes.set(item.data.slice(0, 7), (porMes.get(item.data.slice(0, 7)) ?? 0) + item.valor)
  const meses = [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b))
  const maiorMes = Math.max(0, ...meses.map(([, valor]) => valor))
  const reembolsos = linhas.filter((item) => item.aba === 'reembolsar')

  const trocarAba = (nova: AbaFinanceiro) => { setAba(nova); setAbertas([]); setVerMeses(false) }
  const alternar = (chave: string) => setAbertas((lista) => (lista.includes(chave) ? lista.filter((item) => item !== chave) : [...lista, chave]))
  const obraSemGritar = (id: string) => linhas.find((item) => item.obraId === id)?.obra

  async function desfazer(item: LinhaFinanceira) {
    const alvo = item.alvo
    if (alvo.tipo === 'pagamento') {
      const sim = await confirmar('Desfazer este pagamento?', `${item.nome} · ${item.detalhe}: o pagamento de ${formatarMoeda(alvo.valor)} de ${formatarDataIso(item.data)} é apagado, com os comprovantes dele, e o valor volta a ficar em aberto.`, 'Desfazer a baixa', 'Cancelar')
      if (sim) await executar(desfazerPagamento(base!, usuario!.id, alvo.chave), 'ficar')
    } else if (alvo.tipo === 'despesa') {
      const despesa = base!.despesas.find((d) => d.id === alvo.despesaId)
      if (!despesa) return
      const sim = await confirmar('Desfazer a baixa?', `${despesa.descricao} volta a ficar a pagar, vencendo em ${formatarDataIso(despesa.vencimento ?? despesa.data)}${despesa.valorOriginal ? `, com o valor combinado de ${formatarMoeda(despesa.valorOriginal)}` : ''}. Os arquivos anexados ficam.`, 'Desfazer a baixa', 'Cancelar')
      if (sim) await executar(desfazerBaixaDaDespesa(base!, usuario!.id, despesa.id), 'ficar')
    } else if (alvo.tipo === 'venda' && alvo.parcelaId) {
      const sim = await confirmar('Desfazer a baixa?', `${item.nome} · ${item.detalhe}: a parcela volta a ficar em aberto.`, 'Desfazer a baixa', 'Cancelar')
      if (sim) await executar(receberParcelaDoExtra(base!, usuario!.id, alvo.vendaId, alvo.parcelaId, null), 'ficar')
    }
  }

  function acoes(item: LinhaFinanceira): Acao[] {
    const alvo = item.alvo
    if (alvo.tipo === 'contrato') return [
      { rotulo: alvo.material ? 'Ver pedido' : 'Ver contrato', aoTocar: () => router.push(alvo.rota) },
      { rotulo: 'Dar baixa', principal: true, aoTocar: () => router.push({ pathname: '/baixa', params: { chave: alvo.chave } }) },
    ]
    if (alvo.tipo === 'pagamento') return [
      { rotulo: alvo.material ? 'Ver pedido' : 'Ver contrato', aoTocar: () => router.push(alvo.rota) },
      { rotulo: 'Desfazer baixa', principal: true, aoTocar: () => void desfazer(item) },
    ]
    if (alvo.tipo === 'despesa') {
      if (item.aba === 'pagar') return [{ rotulo: 'Abrir e dar baixa', principal: true, aoTocar: () => router.push(alvo.rota) }]
      const abrir = { rotulo: 'Abrir', aoTocar: () => router.push(alvo.rota) }
      return item.aba === 'pagos' ? [abrir, { rotulo: 'Desfazer baixa', principal: true, aoTocar: () => void desfazer(item) }] : [abrir]
    }
    const abrirVenda = () => { abrirUnidadeNaVenda(); router.push(`/andamento/${alvo.obraId}/vendas/${alvo.unidadeId}`) }
    if (!alvo.parcelaId) return [{ rotulo: item.aba === 'receber' ? 'Abrir a venda e receber' : 'Abrir venda', principal: true, aoTocar: abrirVenda }]
    return [
      { rotulo: 'Abrir venda', aoTocar: abrirVenda },
      item.aba === 'receber'
        ? { rotulo: 'Dar baixa', principal: true, aoTocar: () => router.push({ pathname: '/receber', params: { id: item.chave.slice('receber-'.length) } }) }
        : { rotulo: 'Desfazer baixa', principal: true, aoTocar: () => void desfazer(item) },
    ]
  }

  const dataCurta = (item: LinhaFinanceira) => {
    if (!item.data) return item.aba === 'receber' ? 's/ data' : 'entrega'
    const completa = formatarDataIso(item.data)
    if (largo) return completa
    return item.data.startsWith(hoje.slice(0, 4)) ? completa.slice(0, 5) : `${completa.slice(0, 6)}${completa.slice(8)}`
  }

  const quadro = (titulo: string, dados: QuadroFinanceiro, aberta: AbaFinanceiro, feita: AbaFinanceiro, rotuloFeito: string) => (
    <View style={[estilos.quadro, !largo && { flex: 1, flexBasis: 0 }]}>
      <Pressable accessibilityRole="button" onPress={() => trocarAba(aberta)}>
        <Text style={estilos.quadroTitulo}>{titulo}</Text>
        {([['Vencidos', dados.vencidos, estilos.vermelho], ['A vencer', dados.aVencer, null], ['Total', dados.total, null]] as const).map(([rotulo, valor, cor]) => (
          <View key={rotulo} style={[estilos.quadroLinha, rotulo === 'Total' && estilos.quadroTotal]}>
            <Text style={[estilos.quadroRotulo, cor]}>{rotulo}</Text>
            <Text style={[estilos.quadroValor, cor]} numberOfLines={1} adjustsFontSizeToFit>{semCifrao(valor)}</Text>
          </View>
        ))}
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => trocarAba(feita)} style={[estilos.quadroLinha, estilos.quadroFeito]}>
        <Text style={estilos.quadroRotulo}>{rotuloFeito}</Text>
        <Text style={estilos.quadroValor} numberOfLines={1} adjustsFontSizeToFit>{semCifrao(dados.feito)}</Text>
      </Pressable>
    </View>
  )

  const quadros = (
    <View style={largo ? { width: 250, gap: 10 } : { flexDirection: 'row', gap: 7 }}>
      {quadro('A pagar', resumo.pagar, 'pagar', 'pagos', 'Pagos')}
      {quadro('A receber', resumo.receber, 'receber', 'recebidos', 'Recebidos')}
    </View>
  )

  const contagem = (quem: AbaFinanceiro) => linhas.filter((item) => item.aba === quem && daObra(item, obra)).length
  const opcoesDeAba: [AbaFinanceiro, string][] = [
    ['pagar', `A pagar (${contagem('pagar')})`], ['pagos', 'Pagos'], ['receber', `A receber (${contagem('receber')})`], ['recebidos', 'Recebidos'],
    ...(aba === 'reembolsar' ? [['reembolsar', 'A reembolsar'] as [AbaFinanceiro, string]] : []),
  ]
  const nomeDoPeriodo = periodo.atalho === 'tudo' ? 'todas as datas' : periodo.atalho === 'ano' ? 'este ano' : periodo.atalho === 'passado' ? 'ano passado' : `${periodo.de || '…'} a ${periodo.ate || '…'}`

  const lista = (
    <View style={{ gap: 8, flex: largo ? 1 : undefined }}>
      <View style={estilos.abas}>
        {opcoesDeAba.map(([valor, nome]) => (
          <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: aba === valor }} onPress={() => trocarAba(valor)} style={[estilos.aba, aba === valor && estilos.abaMarcada]}>
            <Text style={[estilos.abaTexto, aba === valor && estilos.abaTextoMarcado]}>{nome}</Text>
          </Pressable>
        ))}
      </View>
      {aba === 'pagar' && reembolsos.length > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => trocarAba('reembolsar')} style={estilos.avisoReembolso} testID="ver-reembolsos">
          <Text style={estilos.avisoReembolsoTexto}>{`${reembolsos.length} ${reembolsos.length === 1 ? 'reembolso' : 'reembolsos'} a fazer a engenheiros · ${formatarMoeda(reembolsos.reduce((soma, item) => soma + item.valor, 0))}. Toque para ver.`}</Text>
        </Pressable>
      ) : null}
      <View style={largo ? { flexDirection: 'row', gap: 8 } : { gap: 6 }}>
        <View style={largo ? { width: 260 } : null}>
          <Seletor
            compacto rotulo="Obra" valor={obra || null} permitirVazio rotuloVazio="Todas e a empresa" comBusca onChange={(valor) => setObra(valor ?? '')}
            opcoes={[{ valor: 'empresa', rotulo: 'Empresa' }, ...base.obras.map((item) => ({ valor: item.id, rotulo: obraSemGritar(item.id) ?? item.nome }))]}
          />
        </View>
        <View style={largo ? { flex: 1 } : null}><Campo rotulo="Buscar por nome ou descrição" valor={busca} onChange={setBusca} /></View>
      </View>
      {aba === 'reembolsar' ? null : (
        <View style={estilos.ligacoes}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: verPeriodo }} hitSlop={8} onPress={() => setVerPeriodo((v) => !v)}>
            <Text style={estilos.ligacao}>{`Período: ${nomeDoPeriodo} ${verPeriodo ? '▴' : '▾'}`}</Text>
          </Pressable>
          {emAberto && meses.length > 0 ? (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: verMeses }} hitSlop={8} onPress={() => setVerMeses((v) => !v)}>
              <Text style={estilos.ligacao}>{`Ver por mês ${verMeses ? '▴' : '▾'}`}</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      {verPeriodo && aba !== 'reembolsar' ? <FiltroDePeriodo periodo={periodo} /> : null}
      {verMeses && emAberto ? (
        <View style={estilos.tabela}>
          {meses.map(([mes, valor]) => (
            <Pressable key={mes} accessibilityRole="button" onPress={() => { const limites = limitesDoMes(mes); periodoAberto.definir(limites.de, limites.ate); setVerMeses(false) }} style={[estilos.linha, estilos.linhaMes]}>
              <Text style={estilos.mesNome}>{nomeDoMes(mes)}</Text>
              <View style={estilos.mesFaixa}><View style={[estilos.mesBarra, { width: `${maiorMes > 0 ? Math.max(4, (valor / maiorMes) * 100) : 0}%` }]} /></View>
              <Text style={estilos.quadroValor}>{semCifrao(valor)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      {filtradas.length === 0 ? <Faixa texto={daAba.length > 0 ? 'Nenhuma conta com esses filtros.' : aba === 'pagos' ? 'Nenhuma conta paga ainda.' : aba === 'recebidos' ? 'Nada recebido ainda.' : aba === 'receber' ? 'Nada a receber no momento.' : aba === 'reembolsar' ? 'Nenhum reembolso pendente.' : 'Nenhuma conta a pagar.'} /> : (
        <View style={estilos.tabela}>
          {largo ? (
            <View style={[estilos.linha, estilos.colunas, estilos.cabecalhoDaTabela]}>
              <Text style={[estilos.titulinho, estilos.colData]}>{emAberto ? 'Vencimento' : 'Data'}</Text>
              <Text style={[estilos.titulinho, estilos.colNome]}>Nome</Text>
              <Text style={[estilos.titulinho, estilos.colObra]}>Obra</Text>
              <Text style={[estilos.titulinho, estilos.colDetalhe]}>Parcela / tipo</Text>
              <Text style={[estilos.titulinho, estilos.colValor]}>Valor</Text>
              <View style={estilos.colAcao} />
            </View>
          ) : null}
          {filtradas.map((item, indice) => {
            const aberta = abertas.includes(item.chave)
            const cor = item.vencida ? estilos.vermelho : null
            const botoes = acoes(item)
            const principal = botoes.find((b) => b.principal)
            // Na venda, a unidade só se entende junto da obra.
            const venda = item.alvo.tipo === 'venda'
            return (
              <View key={item.chave} style={[estilos.separador, indice % 2 === 1 && estilos.zebra]}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(item.chave)} style={[estilos.linha, estilos.colunas]} testID={`conta-${item.chave}`}>
                  {largo ? (
                    <>
                      <Text style={[estilos.texto, estilos.colData, cor]}>{dataCurta(item)}</Text>
                      <View style={estilos.colNome}>
                        <Text style={[estilos.texto, cor]}>{item.nome}</Text>
                        {item.nota ? <Text style={estilos.parcial}>{item.nota}</Text> : null}
                      </View>
                      <Text style={[estilos.texto, estilos.colObra, cor]}>{item.obra}</Text>
                      <Text style={[estilos.texto, estilos.colDetalhe, cor]}>{item.detalhe}</Text>
                      <Text style={[estilos.valor, estilos.colValor, cor]}>{semCifrao(item.valor)}</Text>
                      <View style={estilos.colAcao}>
                        {principal ? <Pressable accessibilityRole="button" onPress={principal.aoTocar} disabled={salvando} hitSlop={6}><Text style={estilos.ligacao}>{principal.rotulo}</Text></Pressable> : null}
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={[estilos.data, cor]}>{dataCurta(item)}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[estilos.nome, cor]} numberOfLines={aberta ? 3 : 1}>{venda ? `${item.obra} · ${item.nome}` : item.nome}</Text>
                        <Text style={[estilos.sub, cor]} numberOfLines={aberta ? 3 : 1}>{venda ? item.detalhe : `${item.obra} · ${item.detalhe}`}</Text>
                        {item.nota ? <Text style={estilos.parcial}>{item.nota}</Text> : null}
                      </View>
                      <Text style={[estilos.valor, cor]}>{semCifrao(item.valor)}</Text>
                    </>
                  )}
                </Pressable>
                {aberta ? (
                  <View style={estilos.aberta}>
                    {item.mais ? <Text style={estilos.sub}>{item.mais}</Text> : null}
                    <View style={[estilos.botoes, largo && { maxWidth: 420 }]}>
                      {botoes.map((b) => (
                        <View key={b.rotulo} style={{ flex: 1 }}><Botao pequeno rotulo={b.rotulo} variante={b.principal ? 'primario' : 'secundario'} onPress={b.aoTocar} desabilitado={salvando} /></View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            )
          })}
          <View style={estilos.rodape}>
            <Text style={estilos.rodapeTexto}>{`${filtradas.length} ${filtradas.length === 1 ? 'conta' : 'contas'}`}</Text>
            <Text style={estilos.rodapeTexto}>{semCifrao(total)}</Text>
          </View>
        </View>
      )}
      {aba === 'receber' ? <Text style={estilos.sub}>O valor da Caixa é recebido na venda, na etapa Dinheiro recebido.</Text> : null}
    </View>
  )

  return (
    <Tela titulo="Financeiro" subtitulo="Obras e empresa" tituloMenor subtituloDiscreto compacto={false} filete larga>
      <View style={largo ? { flexDirection: 'row', alignItems: 'flex-start', gap: 12 } : { gap: 8 }}>
        {quadros}
        {lista}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  vermelho: { color: tema.perigo },
  quadro: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  quadroTitulo: { ...tipografia.titulo, color: tema.branco, backgroundColor: tema.tinta, fontSize: 13, textAlign: 'center', paddingVertical: 6 },
  quadroLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  quadroTotal: { borderTopWidth: 2, borderTopColor: tema.tinta },
  quadroFeito: { backgroundColor: tema.douradoFundo },
  quadroRotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  quadroValor: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, flexShrink: 1, textAlign: 'right' },
  abas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { minHeight: 40, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.tinta },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  avisoReembolso: { backgroundColor: tema.contaProximaFundo, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, padding: 10 },
  avisoReembolsoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  ligacoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  ligacao: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  tabela: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  linha: { paddingHorizontal: 10, paddingVertical: 6, minHeight: 44 },
  colunas: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cabecalhoDaTabela: { backgroundColor: tema.douradoFundo, minHeight: 32 },
  separador: { borderBottomWidth: 1, borderBottomColor: tema.fio },
  zebra: { backgroundColor: tema.papel },
  titulinho: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  texto: { ...tipografia.texto, color: tema.tinta, fontSize: 13 },
  colData: { width: 84 },
  colNome: { flex: 3 },
  colObra: { flex: 2 },
  colDetalhe: { flex: 2 },
  colValor: { width: 100, textAlign: 'right' },
  colAcao: { width: 112 },
  data: { ...tipografia.texto, color: tema.apagado, fontSize: 11, width: 50 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  sub: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  parcial: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 11 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  aberta: { backgroundColor: tema.douradoFundo, paddingHorizontal: 10, paddingBottom: 9, paddingTop: 4, gap: 6 },
  botoes: { flexDirection: 'row', gap: 8 },
  linhaMes: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mesNome: { ...tipografia.texto, color: tema.tinta, fontSize: 13, width: 112 },
  mesFaixa: { flex: 1, height: 10, borderRadius: 3, backgroundColor: tema.suave },
  mesBarra: { height: 10, borderRadius: 3, backgroundColor: tema.info },
  rodape: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: tema.tinta, paddingHorizontal: 10, paddingVertical: 7 },
  rodapeTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 13 },
})
