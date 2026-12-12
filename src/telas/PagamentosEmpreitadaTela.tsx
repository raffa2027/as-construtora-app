import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero } from '@/domain/datas'
import { empreitadasDaObra, excluirPagamentoEmpreitada, podePagarEmpreitada, podeVerPagamentos, registrarPagamentoEmpreitada, type LinhaDeEmpreitada } from '@/domain/empreitadas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis } from '@/domain/permissoes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Empreitadas de mão de obra da obra: o valor combinado no orçamento aprovado, o que já foi pago e o que falta. Só o administrador lança. */
export function PagamentosDeEmpreitada({ obraId }: { obraId: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [pagando, setPagando] = useState<string | null>(null)
  const [valor, setValor] = useState('')
  const [data, setData] = useState(formatarDataIso(relogio.agora().slice(0, 10)))
  const [observacao, setObservacao] = useState('')
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Empreitadas"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerPagamentos(base, usuario.id, obraId)) return <SemPermissao />
  const podePagar = podePagarEmpreitada(base, usuario.id, obraId)
  const empreitadas = empreitadasDaObra(base, obraId)

  function abrir(empreitadaId: string) {
    setPagando(empreitadaId)
    setValor('')
    setObservacao('')
    setData(formatarDataIso(relogio.agora().slice(0, 10)))
    formulario.setErro(null)
  }

  async function registrar() {
    if (!pagando) return
    const iso = interpretarData(data)
    const numero = interpretarNumero(valor)
    const resultado = registrarPagamentoEmpreitada(
      base!, usuario!.id, obraId,
      { empreitadaId: pagando, data: iso && iso !== 'invalida' ? iso : '', valor: typeof numero === 'number' ? numero : 0, observacao }, relogio,
    )
    await formulario.executar(resultado, 'ficar')
    if (resultado.ok) setPagando(null)
  }

  async function excluir(id: string) {
    const sim = await confirmar('Excluir este pagamento?', 'O valor deixa de contar como pago na empreitada e no orçado × realizado.', 'Excluir', 'Cancelar')
    if (!sim) return
    await formulario.executar(excluirPagamentoEmpreitada(base!, usuario!.id, id), 'ficar')
  }

  return (
    <Tela
      titulo="Mão de obra"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 10 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Text style={estilos.detalhe}>
          As empreitadas vêm dos orçamentos aprovados. {podePagar ? 'Registre aqui o que já foi pago: é só o registro, o app não faz pagamento.' : 'Os pagamentos são registrados pelo administrador.'}
        </Text>
        {empreitadas.length === 0 ? <Faixa texto="Nenhum orçamento aprovado desta obra tem empreitada." /> : null}
        {empreitadas.length > 0 ? (
          <View style={[estilos.cartao, estilos.total]}>
            <Text style={estilos.nome}>Total da obra</Text>
            <View style={estilos.valores}>
              <View style={estilos.valor}><Text style={estilos.legenda}>Orçado</Text><Text style={estilos.numero}>{formatarMoeda(somar(empreitadas, 'orcado'))}</Text></View>
              <View style={estilos.valor}><Text style={estilos.legenda}>Pago</Text><Text style={estilos.numero}>{formatarMoeda(somar(empreitadas, 'pago'))}</Text></View>
              <View style={estilos.valor}>
                <Text style={estilos.legenda}>{somar(empreitadas, 'falta') < 0 ? 'Acima' : 'Falta'}</Text>
                <Text style={[estilos.numero, somar(empreitadas, 'falta') < 0 && { color: tema.perigo }]}>{formatarMoeda(Math.abs(somar(empreitadas, 'falta')))}</Text>
              </View>
            </View>
          </View>
        ) : null}
        {empreitadas.map((linha, indice) => (
          <View key={linha.empreitadaId} style={{ gap: 8 }}>
            {indice === 0 || empreitadas[indice - 1]!.etapa.id !== linha.etapa.id ? (
              <View style={estilos.linha}>
                <Text style={[estilos.secao, { flex: 1 }]}>{linha.etapa.nome}</Text>
                <Text style={estilos.detalhe}>
                  {formatarMoeda(somar(empreitadas.filter((outra) => outra.etapa.id === linha.etapa.id), 'pago'))} de {formatarMoeda(somar(empreitadas.filter((outra) => outra.etapa.id === linha.etapa.id), 'orcado'))}
                </Text>
              </View>
            ) : null}
          <View style={estilos.cartao}>
            <Text style={estilos.nome}>{linha.atividade}</Text>
            {linha.empreiteiro ? <Text style={estilos.detalhe}>{linha.empreiteiro}</Text> : null}
            <View style={estilos.valores}>
              <View style={estilos.valor}><Text style={estilos.legenda}>Orçado</Text><Text style={estilos.numero}>{formatarMoeda(linha.orcado)}</Text></View>
              <View style={estilos.valor}><Text style={estilos.legenda}>Pago</Text><Text style={estilos.numero}>{formatarMoeda(linha.pago)}</Text></View>
              <View style={estilos.valor}>
                <Text style={estilos.legenda}>{linha.falta < 0 ? 'Acima' : 'Falta'}</Text>
                <Text style={[estilos.numero, linha.falta < 0 && { color: tema.perigo }]}>{formatarMoeda(Math.abs(linha.falta))}</Text>
              </View>
            </View>
            {linha.falta < 0 ? <View style={{ flexDirection: 'row' }}><Etiqueta texto="Pago acima do orçado" tom="ruim" /></View> : null}
            {linha.pagamentos.map((pagamento) => (
              <View key={pagamento.id} style={estilos.pagamento}>
                <View style={estilos.linha}>
                  <Text style={[estilos.nomePagamento, { flex: 1 }]}>{formatarMoeda(pagamento.valor)} · {formatarDataIso(pagamento.data)}</Text>
                  {podePagar ? <Pressable accessibilityRole="button" accessibilityLabel="Excluir pagamento" hitSlop={8} onPress={() => void excluir(pagamento.id)}><Text style={estilos.remover}>Excluir</Text></Pressable> : null}
                </View>
                <Text style={estilos.detalhe}>registrado por {pagamento.criadoPorNome}{pagamento.observacao ? ` · ${pagamento.observacao}` : ''}</Text>
              </View>
            ))}
            {podePagar && pagando !== linha.empreitadaId ? <Botao pequeno rotulo="Registrar pagamento" variante="secundario" onPress={() => abrir(linha.empreitadaId)} testID={`pagar-${linha.empreitadaId}`} /> : null}
            {pagando === linha.empreitadaId ? (
              <View style={{ gap: 10 }}>
                <CampoValor semRolar rotulo="Valor pago (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valor} />
                <CampoData rotulo="Data do pagamento" valor={data} onChange={setData} erro={formulario.erros.data} />
                <Campo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha />
                <Botao rotulo="Registrar pagamento" onPress={() => void registrar()} desabilitado={formulario.salvando} testID="registrar-pagamento" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setPagando(null)} />
              </View>
            ) : null}
          </View>
          </View>
        ))}
      </View>
    </Tela>
  )
}

function somar(linhas: LinhaDeEmpreitada[], campo: 'orcado' | 'pago' | 'falta'): number {
  return Math.round(linhas.reduce((soma, linha) => soma + linha[campo], 0) * 100) / 100
}

const estilos = StyleSheet.create({
  total: { borderColor: tema.tinta },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 17, marginTop: 6 },
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  valores: { flexDirection: 'row', gap: 8 },
  valor: { flex: 1, gap: 2 },
  legenda: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  pagamento: { gap: 2, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  nomePagamento: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 13 },
})
