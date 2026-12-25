import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda, formatarNumero, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { aprovarEstoqueInicial, cancelarTransferencia, reenviarTransferencia, devolverEstoqueInicial, excluirEstoqueInicial, lancarEstoqueInicial, podePedirEstoqueInicial, ultimoPrecoDoMaterial } from '@/domain/estoqueInicial'
import { estoqueDaObra, excluirSaida, podeMovimentarEstoque, podeVerEstoque, registrarSaida } from '@/domain/estoque'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { podeAprovarPedido, tituloDoPedido } from '@/domain/pedidos'
import type { EntradaDeEstoque } from '@/domain/tipos'
import { obrasVisiveis } from '@/domain/permissoes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoQuantidade, CampoValor, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
const OUTRA_OBRA = 'outra'
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "23 de dezembro"; com o ano, quando não é o atual. */
function diaPorExtenso(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  const texto = `${Number(dia)} de ${MESES[Number(mes) - 1]}`
  return ano === relogio.agora().slice(0, 4) ? texto : `${texto} de ${ano}`
}

/** Texto do campo de valor para número; em branco é nulo ("valor a definir"). */
function valorEmNumero(texto: string): number | null {
  const lido = interpretarNumero(texto)
  return typeof lido === 'number' ? lido : null
}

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
  const [incluindo, setIncluindo] = useState(false)
  const [materialInicial, setMaterialInicial] = useState<string | null>(null)
  const [quantidadeInicial, setQuantidadeInicial] = useState(0)
  const [valorInicial, setValorInicial] = useState('')
  const [dataInicial, setDataInicial] = useState(formatarDataIso(relogio.agora().slice(0, 10)))
  const [origemInicial, setOrigemInicial] = useState('')
  const [obraOrigem, setObraOrigem] = useState<string | null>(null)
  const [reenviando, setReenviando] = useState<string | null>(null)
  const [resposta, setResposta] = useState('')
  const [aba, setAba] = useState<'saldo' | 'movimentos'>('saldo')
  const [valorDaAprovacao, setValorDaAprovacao] = useState<Record<string, string>>({})
  const [motivoDevolucao, setMotivoDevolucao] = useState<Record<string, string>>({})
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Estoque da obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerEstoque(base, usuario.id, obraId)) return <SemPermissao />
  const estoque = estoqueDaObra(base, obraId)
  const podeSair = podeMovimentarEstoque(base, usuario.id, obraId)
  const podeExcluir = podeAprovarPedido(base, usuario.id, obraId)
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const nomeDaEtapa = (id: string | undefined) => base.etapas.find((item) => item.id === id)?.nome ?? 'Etapa'
  const alvo = estoque.saldos.find((item) => item.materialId === saindo) ?? null
  const comSaldo = estoque.saldos.filter((item) => item.quantidade > 0)
  const podePedir = podePedirEstoqueInicial(base, usuario.id, obraId)
  const decide = podeAprovarPedido(base, usuario.id, obraId)
  const materiais = base.materiais.filter((item) => !item.inativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const doInicial = base.entradasEstoque.filter((item) => item.obraId === obraId)
  const pendentes = doInicial.filter((item) => item.situacao === 'pendente')
  const devolvidas = doInicial.filter((item) => item.situacao === 'devolvida' && (item.pedidoPorId === usuario.id || decide))
  const sugestao = materialInicial ? ultimoPrecoDoMaterial(base, materialInicial) : null

  function escolherMaterialInicial(id: string | null) {
    setMaterialInicial(id)
    const preco = id ? ultimoPrecoDoMaterial(base!, id) : null
    setValorInicial(preco ? mascararValor(String(Math.round(preco * 100))) : '')
  }

  function limparFormulario() {
    setIncluindo(false); setReenviando(null); setResposta(''); setMaterialInicial(null); setQuantidadeInicial(0)
    setValorInicial(''); setOrigemInicial(''); setObraOrigem(null); setDataInicial(formatarDataIso(relogio.agora().slice(0, 10)))
  }

  function abrirReenvio(item: EntradaDeEstoque) {
    formulario.setErro(null)
    setReenviando(item.id)
    setIncluindo(true)
    setResposta('')
    setMaterialInicial(item.materialId)
    setQuantidadeInicial(item.quantidade)
    setValorInicial(item.valorUnitario ? mascararValor(String(Math.round(item.valorUnitario * 100))) : '')
    setDataInicial(formatarDataIso(item.data))
    setObraOrigem(item.obraOrigemId ?? OUTRA_OBRA)
    setOrigemInicial(item.obraOrigemId ? '' : item.origem)
  }

  async function incluirInicial() {
    const iso = interpretarData(dataInicial)
    const dados = { materialId: materialInicial ?? '', quantidade: quantidadeInicial, valorUnitario: valorEmNumero(valorInicial), data: iso && iso !== 'invalida' ? iso : '', origem: origemInicial, obraOrigemId: obraOrigem && obraOrigem !== OUTRA_OBRA ? obraOrigem : undefined }
    const resultado = reenviando
      ? reenviarTransferencia(base!, usuario!.id, reenviando, dados, resposta, relogio)
      : lancarEstoqueInicial(base!, usuario!.id, obraId, dados, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) limparFormulario()
  }

  async function cancelarPedido(id: string) {
    const sim = await confirmar('Cancelar este pedido?', 'A transferência deixa de aguardar aprovação.', 'Cancelar pedido', 'Voltar')
    if (sim) await formulario.executar(cancelarTransferencia(base!, usuario!.id, id), 'ficar')
  }

  async function excluirInicial(id: string) {
    const sim = await confirmar('Excluir esta transferência?', 'O material sai do saldo e o valor deixa de contar como custo da obra.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirEstoqueInicial(base!, usuario!.id, id), 'ficar')
  }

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
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setSaindo(null)
  }

  async function excluir(id: string) {
    const sim = await confirmar('Excluir esta saída?', 'O material volta para o saldo do estoque e deixa de contar como gasto da etapa.', 'Excluir', 'Cancelar')
    if (!sim) return
    await formulario.executar(excluirSaida(base!, usuario!.id, id), 'ficar')
  }

  return (
    <Tela
      titulo="Estoque"
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
      rodape={aba === 'saldo' && podePedir && !incluindo ? (
        <Pressable accessibilityRole="button" accessibilityLabel="+ Transferência de estoque" testID="incluir-estoque-inicial" onPress={() => { formulario.setErro(null); limparFormulario(); setIncluindo(true) }} style={({ pressed }) => [estilos.botaoDoPe, pressed && { opacity: 0.8 }]}>
          <Text style={estilos.botaoDoPeTexto}>+ Transferência de estoque</Text>
        </Pressable>
      ) : undefined}
    >
      <View style={{ gap: 10 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <View style={estilos.abas}>
          {([['saldo', `Em estoque (${comSaldo.length})`], ['movimentos', 'Movimentações']] as const).map(([valor, nome]) => (
            <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: aba === valor }} onPress={() => setAba(valor)} style={[estilos.aba, aba === valor && estilos.abaMarcada]}>
              <Text style={[estilos.abaTexto, aba === valor && estilos.abaTextoMarcado]}>{nome}</Text>
            </Pressable>
          ))}
        </View>
        {aba === 'saldo' ? (<>
        {incluindo ? (
          <View style={estilos.cartao}>
            <RolarParaOTopoQuando quando={reenviando ?? 'novo'} />
            <Text style={estilos.nome}>{reenviando ? 'Responder e reenviar' : 'Transferência de estoque'}</Text>
            {reenviando ? <Faixa texto={`Pergunta: ${doInicial.find((item) => item.id === reenviando)?.motivo ?? ''}`} /> : null}
            {reenviando ? <Campo rotulo="Resposta" valor={resposta} onChange={setResposta} erro={formulario.erros.resposta} multilinha /> : null}
            <Text style={estilos.detalhe}>{decide ? 'Vale na hora e já entra como custo de material da obra.' : 'O administrador precisa aprovar. Depois de aprovado, entra no estoque e conta como custo de material da obra.'}</Text>
            <Seletor rotulo="De qual obra veio" valor={obraOrigem} opcoes={[...obrasVisiveis(base, usuario, perfil).filter((item) => item.id !== obraId).map((item) => ({ valor: item.id, rotulo: item.nome })), { valor: OUTRA_OBRA, rotulo: 'Outra obra' }]} onChange={setObraOrigem} erro={obraOrigem === OUTRA_OBRA ? undefined : formulario.erros.origem} />
            {obraOrigem === OUTRA_OBRA ? <Campo rotulo="Nome da obra de origem" valor={origemInicial} onChange={setOrigemInicial} erro={formulario.erros.origem} /> : null}
            <Seletor rotulo="Material" valor={materialInicial} opcoes={materiais.map((item) => ({ valor: item.id, rotulo: `${item.nome} (${item.unidade.toLowerCase()})` }))} onChange={escolherMaterialInicial} erro={formulario.erros.materialId} />
            <CampoQuantidade semRolar rotulo="Quantidade contada" valor={quantidadeInicial} onChange={setQuantidadeInicial} erro={formulario.erros.quantidade} />
            <CampoValor rotulo="Valor médio por unidade (R$)" valor={valorInicial} onChange={setValorInicial} erro={formulario.erros.valorUnitario} />
            <Text style={estilos.detalhe}>{sugestao ? `Último preço pago por este material: ${formatarMoeda(sugestao)}.` : 'Se não souber, deixe em branco: o administrador define na aprovação.'}</Text>
            <CampoData rotulo="Data" valor={dataInicial} onChange={setDataInicial} erro={formulario.erros.data} />
            <Botao rotulo={reenviando ? 'Reenviar para aprovação' : decide ? 'Incluir no estoque' : 'Enviar para aprovação'} onPress={() => void incluirInicial()} desabilitado={formulario.salvando} testID="enviar-estoque-inicial" />
            <Botao rotulo="Fechar" variante="fantasma" onPress={limparFormulario} />
          </View>
        ) : null}
        {pendentes.map((item) => (
          <View key={item.id} style={estilos.cartao}>
            <View style={estilos.linha}>
              <Text style={[estilos.nome, { flex: 1 }]}>{item.nome}</Text>
              <Etiqueta texto="Aguardando aprovação" tom="atencao" />
            </View>
            <Text style={estilos.detalhe}>{[`${formatarNumero(item.quantidade)} ${item.unidade.toLowerCase()}`, item.valorUnitario === null ? 'valor a definir' : `${formatarMoeda(item.valorUnitario)} cada`, item.origem ? `de ${item.origem}` : '', `pedido por ${item.pedidoPorNome}`].filter(Boolean).join(' · ')}</Text>
            {(item.historico ?? []).map((passo) => <Text key={passo.em + passo.tipo} style={estilos.detalhe}>{`${passo.tipo === 'devolvida' ? 'Pergunta' : 'Resposta'} de ${passo.porNome}: ${passo.texto}`}</Text>)}
            {item.pedidoPorId === usuario.id ? <Botao pequeno rotulo="Cancelar pedido" variante="fantasma" onPress={() => void cancelarPedido(item.id)} desabilitado={formulario.salvando} /> : null}
            {decide ? (
              <View style={{ gap: 8 }}>
                <CampoValor rotulo="Valor médio por unidade (R$)" valor={valorDaAprovacao[item.id] ?? (item.valorUnitario ? mascararValor(String(Math.round(item.valorUnitario * 100))) : '')} onChange={(valor) => setValorDaAprovacao((atual) => ({ ...atual, [item.id]: valor }))} erro={formulario.erros.valorUnitario} />
                <Botao pequeno rotulo="Aprovar" onPress={() => void formulario.executar(aprovarEstoqueInicial(base!, usuario!.id, item.id, valorDaAprovacao[item.id] === undefined ? item.valorUnitario : valorEmNumero(valorDaAprovacao[item.id]!), relogio), 'ficar')} desabilitado={formulario.salvando} testID={`aprovar-estoque-${item.id}`} />
                <Campo rotulo="Motivo, para devolver" valor={motivoDevolucao[item.id] ?? ''} onChange={(texto) => setMotivoDevolucao((atual) => ({ ...atual, [item.id]: texto }))} erro={formulario.erros.motivo} />
                <Botao pequeno rotulo="Devolver" variante="fantasma" onPress={() => void formulario.executar(devolverEstoqueInicial(base!, usuario!.id, item.id, motivoDevolucao[item.id] ?? '', relogio), 'ficar')} desabilitado={formulario.salvando} />
              </View>
            ) : null}
          </View>
        ))}
        {devolvidas.map((item) => (
          <View key={item.id} style={estilos.cartao}>
            <View style={estilos.linha}>
              <Text style={[estilos.nome, { flex: 1 }]}>{item.nome}</Text>
              <Etiqueta texto="Devolvido" tom="ruim" />
            </View>
            <Text style={estilos.detalhe}>{`${formatarNumero(item.quantidade)} ${item.unidade.toLowerCase()} · de ${item.origem}`}</Text>
            <Text style={estilos.detalhe}>{`Pergunta de ${item.decididoPorNome ?? 'quem aprova'}: ${item.motivo ?? ''}`}</Text>
            {item.pedidoPorId === usuario.id ? (
              <View style={{ gap: 8 }}>
                {reenviando === item.id ? <Text style={estilos.detalhe}>Responda no formulário acima.</Text> : <Botao pequeno rotulo="Responder e reenviar" onPress={() => abrirReenvio(item)} testID={`reenviar-${item.id}`} />}
                <Botao pequeno rotulo="Cancelar pedido" variante="fantasma" onPress={() => void cancelarPedido(item.id)} desabilitado={formulario.salvando} />
              </View>
            ) : null}
          </View>
        ))}
        {comSaldo.length === 0 ? <Faixa texto="Não há material em estoque nesta obra. Ele entra por um pedido com destino &quot;Estoque da obra&quot; ou por transferência de outra obra." /> : null}
        {comSaldo.length > 0 ? (
          <View style={estilos.ficha}>
            <View style={estilos.cabecalhoDaFicha}>
              <Text style={[estilos.coluna, { flex: 1 }]}>Material</Text>
              <Text style={[estilos.coluna, estilos.colunaSaldo]}>Saldo</Text>
              <Text style={[estilos.coluna, estilos.colunaUnidade]}>Un.</Text>
            </View>
            {comSaldo.map((saldo) => (
              <View key={saldo.materialId} style={[estilos.item, saindo === saldo.materialId && estilos.itemAberto]}>
                <View style={estilos.linhaDoSaldo}>
                  <Text style={[estilos.material, { flex: 1 }]}>{saldo.nome}</Text>
                  <Text style={[estilos.quantidade, estilos.colunaSaldo]}>{formatarNumero(saldo.quantidade)}</Text>
                  <Text style={[estilos.unidade, estilos.colunaUnidade]}>{saldo.unidade.toLowerCase()}</Text>
                </View>
                {podeSair && saindo !== saldo.materialId ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Aplicar ${saldo.nome} em uma etapa`} testID={`usar-${saldo.materialId}`} hitSlop={8} onPress={() => abrir(saldo.materialId)} style={estilos.acao}>
                    <Text style={estilos.acaoTexto}>Aplicar em uma etapa ›</Text>
                  </Pressable>
                ) : null}
                {saindo === saldo.materialId && alvo ? (
                  <View style={{ gap: 10, paddingTop: 10 }}>
                <Seletor rotulo="Etapa que vai usar" valor={etapaId} opcoes={etapas.map((etapa) => ({ valor: etapa.id, rotulo: etapa.nome }))} onChange={setEtapaId} erro={formulario.erros.etapa} />
                <CampoQuantidade semRolar rotulo={`Quantidade (${alvo.unidade.toLowerCase()})`} valor={quantidade} onChange={setQuantidade} erro={formulario.erros.quantidade} dica={`Saldo: ${formatarNumero(alvo.quantidade)} ${alvo.unidade.toLowerCase()}`} />
                <CampoData rotulo="Data da saída" valor={data} onChange={setData} erro={formulario.erros.data} />
                <Campo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha />
                <Botao rotulo="Aplicar na etapa" onPress={() => void registrar()} desabilitado={formulario.salvando} testID="registrar-saida" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setSaindo(null)} />
                  </View>
                ) : null}
              </View>
            ))}
            <Text style={estilos.total}>{comSaldo.length} {comSaldo.length === 1 ? 'material' : 'materiais'}</Text>
          </View>
        ) : null}
        </>) : null}
        {aba === 'movimentos' && estoque.movimentos.length === 0 ? <Faixa texto="Nenhuma entrada ou saída registrada nesta obra." /> : null}
        {aba === 'movimentos' && estoque.movimentos.length > 0 ? (
          <View style={estilos.ficha}>
            {estoque.movimentos.map((movimento, indice) => (
              <View key={movimento.id}>
                {indice === 0 || estoque.movimentos[indice - 1]!.data !== movimento.data ? <Text style={estilos.dia}>{diaPorExtenso(movimento.data)}</Text> : null}
                <View style={estilos.item}>
                  <View style={estilos.linhaDoSaldo}>
                    <View style={{ flex: 1 }}>
                      <Text style={estilos.material}>{movimento.nome}</Text>
                      <Text style={estilos.detalhe}>{movimento.tipo === 'entrada' ? (movimento.origem ? `Transferência de ${movimento.origem}` : movimento.numeroPedido ? tituloDoPedido(movimento.numeroPedido) : '') : `para ${nomeDaEtapa(movimento.etapaId)}`}</Text>
                      {movimento.observacao ? <Text style={estilos.detalhe}>{movimento.observacao}</Text> : null}
                    </View>
                    <Text style={[estilos.movimentado, { color: movimento.tipo === 'entrada' ? tema.sucesso : tema.perigo }]}>{`${movimento.tipo === 'entrada' ? '+' : '−'}${formatarNumero(movimento.quantidade)} ${movimento.unidade.toLowerCase()}`}</Text>
                  </View>
                  {movimento.tipo === 'entrada' && movimento.origem !== undefined && podeExcluir ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="Excluir transferência" hitSlop={8} onPress={() => void excluirInicial(movimento.id)}><Text style={estilos.remover}>Excluir</Text></Pressable>
                  ) : null}
                  {movimento.tipo === 'saida' && podeExcluir ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="Excluir saída" hitSlop={8} onPress={() => void excluir(movimento.id)}><Text style={estilos.remover}>Excluir</Text></Pressable>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  // As abas e a ficha vão de ponta a ponta, por cima da margem do conteúdo da tela.
  abas: { flexDirection: 'row', gap: 22, marginHorizontal: -16, marginTop: -16, paddingHorizontal: 16, backgroundColor: tema.branco, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { paddingTop: 13, paddingBottom: 9, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.primaria },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 14 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  ficha: { marginHorizontal: -16, backgroundColor: tema.papel },
  cabecalhoDaFicha: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 6, borderBottomWidth: 1.5, borderBottomColor: tema.primaria },
  coluna: { ...tipografia.texto, color: tema.apagado, fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase' },
  colunaSaldo: { minWidth: 62, textAlign: 'right' },
  colunaUnidade: { width: 30, textAlign: 'right' },
  item: { paddingHorizontal: 14, paddingVertical: 12, gap: 4, borderBottomWidth: 1, borderBottomColor: tema.fio },
  itemAberto: { backgroundColor: tema.douradoFundo, borderLeftWidth: 4, borderLeftColor: tema.dourado, paddingLeft: 10 },
  linhaDoSaldo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  material: { ...tipografia.texto, color: tema.tinta, fontSize: 15, lineHeight: 20 },
  quantidade: { ...tipografia.titulo, color: tema.tinta, fontSize: 18, fontVariant: ['tabular-nums'] },
  unidade: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  acao: { alignSelf: 'flex-end', paddingTop: 2 },
  acaoTexto: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 14 },
  total: { ...tipografia.texto, color: tema.apagado, fontSize: 12, paddingHorizontal: 14, paddingVertical: 10 },
  dia: { ...tipografia.texto, color: tema.apagado, fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase', paddingHorizontal: 14, paddingTop: 16, paddingBottom: 6, borderBottomWidth: 1.5, borderBottomColor: tema.primaria },
  movimentado: { ...tipografia.titulo, fontSize: 14, fontVariant: ['tabular-nums'] },
  botaoDoPe: { minHeight: 50, borderRadius: 4, backgroundColor: tema.primaria, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  botaoDoPeTexto: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 15, textAlign: 'center' },
  cartao: { backgroundColor: tema.branco, borderRadius: 4, borderWidth: 1, borderColor: tema.fio, padding: 12, gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
}))
