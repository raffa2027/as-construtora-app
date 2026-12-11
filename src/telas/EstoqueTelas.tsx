import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda, formatarNumero, interpretarData } from '@/domain/datas'
import { estoqueDaObra, excluirSaida, podeMovimentarEstoque, podeVerEstoque, registrarSaida } from '@/domain/estoque'
import { itensDoMenuDaObra } from '@/domain/menu'
import { relogioReal } from '@/domain/operacoes'
import { podeAprovarPedido, tituloDoPedido } from '@/domain/pedidos'
import { obrasVisiveis } from '@/domain/permissoes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoQuantidade, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Estoque da obra: o saldo de cada material com preço médio, a saída para uma etapa e o histórico de entradas e saídas. */
export function EstoqueDaObra({ obraId }: { obraId: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [saindo, setSaindo] = useState<string | null>(null)
  const [etapaId, setEtapaId] = useState<string | null>(null)
  const [quantidade, setQuantidade] = useState(0)
  const [data, setData] = useState(formatarDataIso(relogio.agora().slice(0, 10)))
  const [observacao, setObservacao] = useState('')
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Estoque"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerEstoque(base, usuario.id, obraId)) return <SemPermissao />
  const estoque = estoqueDaObra(base, obraId)
  const podeSair = podeMovimentarEstoque(base, usuario.id, obraId)
  const podeExcluir = podeAprovarPedido(base, usuario.id, obraId)
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const nomeDaEtapa = (id: string | undefined) => base.etapas.find((item) => item.id === id)?.nome ?? 'Etapa'
  const alvo = estoque.saldos.find((item) => item.materialId === saindo) ?? null
  const comSaldo = estoque.saldos.filter((item) => item.quantidade > 0)

  function abrir(materialId: string) {
    setSaindo(materialId)
    setEtapaId(null)
    setQuantidade(0)
    setObservacao('')
    setData(formatarDataIso(relogio.agora().slice(0, 10)))
    formulario.setErro(null)
  }

  async function registrar() {
    if (!saindo) return
    const iso = interpretarData(data)
    const resultado = registrarSaida(base!, usuario!.id, obraId, { materialId: saindo, etapaId, quantidade, data: iso && iso !== 'invalida' ? iso : '', observacao }, relogio)
    await formulario.executar(resultado, 'ficar')
    if (resultado.ok) setSaindo(null)
  }

  async function excluir(id: string) {
    const sim = await confirmar('Excluir esta saída?', 'O material volta para o saldo do estoque e deixa de contar como gasto da etapa.', 'Excluir', 'Cancelar')
    if (!sim) return
    await formulario.executar(excluirSaida(base!, usuario!.id, id), 'ficar')
  }

  return (
    <Tela
      titulo="Estoque"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 10 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Text style={estilos.detalhe}>O material entra aqui quando um pedido com destino &quot;Estoque da obra&quot; é recebido. Cada saída para uma etapa vale o preço médio do momento.</Text>
        {comSaldo.length === 0 ? <Faixa texto="Não há material em estoque nesta obra." /> : null}
        {comSaldo.map((saldo) => (
          <View key={saldo.materialId} style={estilos.cartao}>
            <Text style={estilos.nome}>{saldo.nome}</Text>
            <Text style={estilos.detalhe}>{formatarNumero(saldo.quantidade)} {saldo.unidade.toLowerCase()} · preço médio {formatarMoeda(saldo.precoMedio)} · {formatarMoeda(saldo.valor)}</Text>
            {podeSair && saindo !== saldo.materialId ? <Botao pequeno rotulo="Usar em uma etapa" variante="secundario" onPress={() => abrir(saldo.materialId)} testID={`usar-${saldo.materialId}`} /> : null}
            {saindo === saldo.materialId && alvo ? (
              <View style={{ gap: 10 }}>
                <Seletor rotulo="Etapa que vai usar" valor={etapaId} opcoes={etapas.map((etapa) => ({ valor: etapa.id, rotulo: etapa.nome }))} onChange={setEtapaId} erro={formulario.erros.etapa} />
                <CampoQuantidade semRolar rotulo={`Quantidade (${alvo.unidade.toLowerCase()})`} valor={quantidade} onChange={setQuantidade} erro={formulario.erros.quantidade} dica={quantidade > 0 ? `Vale ${formatarMoeda(Math.round(quantidade * alvo.precoMedio * 100) / 100)} pelo preço médio.` : `Saldo: ${formatarNumero(alvo.quantidade)}`} />
                <CampoData rotulo="Data da saída" valor={data} onChange={setData} erro={formulario.erros.data} />
                <Campo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha />
                <Botao rotulo="Registrar saída" onPress={() => void registrar()} desabilitado={formulario.salvando} testID="registrar-saida" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setSaindo(null)} />
              </View>
            ) : null}
          </View>
        ))}
        {estoque.movimentos.length > 0 ? <Text style={estilos.secao}>Movimentações</Text> : null}
        {estoque.movimentos.length > 0 ? (
          <View style={estilos.lista}>
            {estoque.movimentos.map((movimento, indice) => (
              <View key={movimento.id} style={[estilos.movimento, indice > 0 && estilos.separado]}>
                <View style={estilos.linha}>
                  <Text style={[estilos.nomeMovimento, { flex: 1 }]}>{movimento.nome}</Text>
                  <Etiqueta texto={movimento.tipo === 'entrada' ? 'Entrada' : 'Saída'} tom={movimento.tipo === 'entrada' ? 'bom' : 'atencao'} />
                </View>
                <Text style={estilos.detalhe}>
                  {[
                    formatarDataIso(movimento.data),
                    `${movimento.tipo === 'entrada' ? '+' : '−'}${formatarNumero(movimento.quantidade)} ${movimento.unidade.toLowerCase()}`,
                    formatarMoeda(movimento.valor),
                    movimento.tipo === 'entrada' && movimento.numeroPedido ? tituloDoPedido(movimento.numeroPedido) : `para ${nomeDaEtapa(movimento.etapaId)}`,
                  ].join(' · ')}
                </Text>
                {movimento.observacao ? <Text style={estilos.detalhe}>{movimento.observacao}</Text> : null}
                {movimento.tipo === 'saida' && podeExcluir ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Excluir saída" hitSlop={8} onPress={() => void excluir(movimento.id)}><Text style={estilos.remover}>Excluir</Text></Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  lista: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  movimento: { paddingHorizontal: 12, paddingVertical: 10, gap: 3 },
  separado: { borderTopWidth: 1, borderTopColor: tema.borda },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  nomeMovimento: { ...tipografia.texto, color: tema.tinta, fontSize: 14, lineHeight: 18 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
})
