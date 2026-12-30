import { estilosDoTema } from '@/ui/estilosDoTema'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { vendaComContrato } from '@/domain/garantia'
import { EntregaDasChaves } from '@/telas/Garantia'
import { formatarDataIso, formatarMoeda, formatarNumero, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { configuracaoDeVendas, credorPadraoDoExtra, descricaoDoBanco, empresaQueMovimenta, empresasAtivas, etapasAtivas, nomeDaEmpresa, rotuloDaConta, rotuloDaContaParaEscolher } from '@/domain/empresas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { nomeExibicaoPessoa, formatarCpf, formatarTelefone } from '@/domain/pessoa'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { ESTADOS_CIVIS, ETAPAS_DA_VENDA, type ArquivoRevisao, type BaseDados, type ClienteDaVenda, type Obra, type Unidade, type VendaUnidade } from '@/domain/tipos'
import {
  anexarNaVenda, completarRecebimentoDaCaixa, tituloDaUnidade, compradoresDaVenda, documentosDeVendas, GRUPOS_DE_DOCUMENTO, TIPOS_DE_DOCUMENTO_DA_VENDA, salvarMatricula, diferencaDaVenda, dividirEmParcelas, documentosQueFaltam, parcelasDoExtraEmAtraso, receberParcelaDoExtra, baixarParcelaDoExtra, totalBaixadoDoExtra, removerExtraDoCliente, definirCredorDoExtra, definirAliquotaDoRet, salvarExtraDoCliente, totalRecebidoDoExtra, definirCorretorDaVenda, definirValorDaUnidade, iniciarVenda, AVISO_ADIANTAMENTO, categoriasDeCustoDaVenda, comissaoDaVenda, custosDaUnidade, gerarContaDaComissao, lancarCustoDaVenda, totalDeCustosDaUnidade, definirComissaoDaVenda, definirValorDaCaixa, desfazerUltimaEtapa, desistenciasDaUnidade, desistirDaVenda, ehAdministrador, linhasDeVendas, podeLancarVendas, podeVerVendas, proximaEtapa,
  registrarEtapa, reservarUnidade, resumoDeVendas, ROTULO_ETAPA, ROTULO_SITUACAO_LAUDO, ROTULO_SITUACAO_VENDA, ROTULO_CURTO_DA_SITUACAO, textoDaEtapaAtual, salvarClienteDaVenda, salvarLaudo, situacaoDaVenda, situacaoDoLaudo, vendaAtiva,
  type EntradaCliente, type EntradaLaudo, type SituacaoDaVenda, type SituacaoDoLaudo,
} from '@/domain/vendas'
import { categoriasDeVendaGerais, custosGeraisDeVenda } from '@/domain/custosDeVenda'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { entregarPdf } from '@/ui/pdf'
import { contratoEmHtml, montarContrato } from '@/domain/contratoDivida'
import { carneEmHtml, montarCarne } from '@/domain/carne'
import { montarPromissorias, promissoriasEmHtml } from '@/domain/promissorias'
import { Botao, Campo, CampoData, CampoDecimal, CampoValor, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta, Lista, type Tom } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
const hojeIso = () => relogio.agora().slice(0, 10)
const valorParaCampo = (valor: number) => mascararValor(String(Math.round(valor * 100)))

const TOM_VENDA: Record<SituacaoDaVenda, Tom> = { livre: 'neutro', reservada: 'info', em_andamento: 'atencao', concluida: 'bom' }
const TOM_LAUDO: Record<SituacaoDoLaudo, Tom> = { sem_laudo: 'neutro', valido: 'bom', vencendo: 'atencao', vencido: 'ruim' }

const nomeDoCorretor = (base: BaseDados, id: string | null) => {
  const pessoa = base.pessoas.find((item) => item.id === id)
  return pessoa ? nomeExibicaoPessoa(pessoa) : ''
}

// ---------------------------------------------------------------- lista da obra

export function VendasDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Vendas"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerVendas(base, usuario.id, obraId)) return <SemPermissao />
  const linhas = linhasDeVendas(base, obraId, hojeIso())
  const resumo = resumoDeVendas(linhas)
  return (
    <Tela
      titulo="Vendas da obra"
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={ficha.folha}>
        <View style={estilos.totais}>
          {(['livre', 'reservada', 'em_andamento', 'concluida'] as SituacaoDaVenda[]).map((chave, indice) => (
            <View key={chave} style={[estilos.total, indice > 0 && estilos.totalSeparado]}>
              <Text style={estilos.numero}>{resumo[chave]}</Text>
              <Text style={estilos.rotuloResumo} numberOfLines={1} adjustsFontSizeToFit>{ROTULO_CURTO_DA_SITUACAO[chave]}</Text>
            </View>
          ))}
        </View>
        {ehAdministrador(base, usuario.id) ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/cadastros/vendas')} hitSlop={8} testID="abrir-config-vendas" style={ficha.bloco}>
            <Text style={estilos.configuracoes}>Configurações de vendas (etapas, juros e multa) ›</Text>
          </Pressable>
        ) : null}
        {ehAdministrador(base, usuario.id) ? (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/andamento/${obraId}/vendas/custos-gerais`)} hitSlop={8} testID="abrir-custos-gerais" style={ficha.bloco}>
            <Text style={estilos.configuracoes}>Custos gerais de venda ›</Text>
          </Pressable>
        ) : null}
        {linhas.length === 0 ? <View style={ficha.bloco}><Faixa texto="Esta obra ainda não tem unidades cadastradas. Cadastre os apartamentos em Dados da obra." /></View> : <SecaoDaFicha titulo="Unidades" direita={String(linhas.length)} />}
        {linhas.map((linha) => (
          <Pressable
            key={linha.unidade.id}
            accessibilityRole="button"
            accessibilityLabel={tituloDaUnidade(linha.unidade)}
            onPress={() => router.push(`/andamento/${obraId}/vendas/${linha.unidade.id}`)}
            style={({ pressed }) => [ficha.bloco, ficha.linha, pressed && { opacity: 0.7 }]}
          >
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={estilos.titulo}>{tituloDaUnidade(linha.unidade)}</Text>
              <View style={estilos.linha}>
                <Etiqueta texto={ROTULO_SITUACAO_VENDA[linha.situacaoVenda]} tom={TOM_VENDA[linha.situacaoVenda]} />
                <Etiqueta texto={ROTULO_SITUACAO_LAUDO[linha.situacaoLaudo]} tom={TOM_LAUDO[linha.situacaoLaudo]} />
              </View>
              {textoDaEtapaAtual(linha.venda, etapasAtivas(base)) ? <Text style={ficha.detalhe}>{textoDaEtapaAtual(linha.venda, etapasAtivas(base))}</Text> : null}
            </View>
            <Text style={estilos.abrirUnidade}>›</Text>
          </Pressable>
        ))}
      </View>
    </Tela>
  )
}

/** Gastos de venda que não são de um apartamento. Só o administrador. */
export function CustosGeraisDeVendaTela({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Custos gerais de venda"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!ehAdministrador(base, usuario.id)) return <SemPermissao />
  return (
    <Tela titulo="Custos gerais de venda" tituloMenor subtitulo={semGritar(obra.nome)} subtituloDiscreto compacto={false} filete lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}>
      <View style={ficha.folha}>
        <SecaoCustos base={base} obraId={obraId} podeLancar />
      </View>
    </Tela>
  )
}

// ---------------------------------------------------------------- ficha da unidade

type ChaveDaAba = 'venda' | 'custos' | 'documentos' | 'imovel'
const ABAS_DA_UNIDADE: { chave: ChaveDaAba; rotulo: string }[] = [{ chave: 'venda', rotulo: 'Venda' }, { chave: 'custos', rotulo: 'Custos' }, { chave: 'documentos', rotulo: 'Documentos' }, { chave: 'imovel', rotulo: 'Imóvel' }]
/** A última aba aberta, para voltar onde estava na próxima unidade. */
let ultimaAba: ChaveDaAba = 'venda'

/** Para quem chega de outra tela querendo a venda, e não a última aba vista. */
export function abrirUnidadeNaVenda() {
  ultimaAba = 'venda'
}

export function VendaDaUnidade({ obraId, unidadeId }: { obraId: string; unidadeId: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [aba, setAba] = useState<ChaveDaAba>(ultimaAba)
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  const unidade = base.unidades.find((item) => item.id === unidadeId && item.obraId === obraId)
  if (!obra || !unidade) return <Tela titulo="Venda"><Faixa tom="erro" texto="Unidade não encontrada." /></Tela>
  if (!podeVerVendas(base, usuario.id, obraId)) return <SemPermissao />
  const podeLancar = podeLancarVendas(base, usuario.id, obraId)
  const admin = ehAdministrador(base, usuario.id)
  const venda = vendaAtiva(base, unidadeId)
  const situacao = situacaoDaVenda(venda)
  const laudo = base.laudosUnidade.find((item) => item.unidadeId === unidadeId)
  const situacaoLaudo = situacaoDoLaudo(laudo, hojeIso())
  const totalCustos = totalDeCustosDaUnidade(base, unidadeId)
  const quantidadeDeDocumentos = documentosDeVendas(base, obraId, unidadeId).length
  return (
    <Tela
      titulo={tituloDaUnidade(unidade)}
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <RolarParaOTopoQuando quando={venda?.id ?? 'livre'} />
      <View style={ficha.folha}>
        {formulario.erro ? <View style={ficha.bloco}><Faixa tom="erro" texto={formulario.erro} /></View> : null}
        <View style={ficha.bloco}>
          <View style={estilos.linha}>
            <Etiqueta texto={ROTULO_SITUACAO_VENDA[situacao]} tom={TOM_VENDA[situacao]} />
            <Etiqueta texto={ROTULO_SITUACAO_LAUDO[situacaoLaudo]} tom={TOM_LAUDO[situacaoLaudo]} />
          </View>
          <Text style={ficha.detalhe}>{[unidade.andar, unidade.area !== null ? `${formatarNumero(unidade.area)} m²` : 'sem área privativa', unidade.caracteristicas].filter(Boolean).join(' · ')}</Text>
        </View>
        <View style={estilos.totais}>
          {[
            { rotulo: 'Valor', numero: unidade.valorPedido ? semCifrao(unidade.valorPedido) : '—' },
            { rotulo: 'Caixa', numero: venda?.valorCaixa ? semCifrao(venda.valorCaixa) : '—' },
            { rotulo: 'Custos', numero: semCifrao(totalCustos) },
            { rotulo: 'Docs.', numero: String(quantidadeDeDocumentos) },
          ].map((item, indice) => (
            <View key={item.rotulo} style={[estilos.total, indice > 0 && estilos.totalSeparado]}>
              <Text style={estilos.numeroDaUnidade} numberOfLines={1} adjustsFontSizeToFit>{item.numero}</Text>
              <Text style={estilos.rotuloResumo}>{item.rotulo}</Text>
            </View>
          ))}
        </View>
        <View style={estilos.abas}>
          {ABAS_DA_UNIDADE.map((item) => (
            <Pressable key={item.chave} accessibilityRole="tab" accessibilityState={{ selected: aba === item.chave }} onPress={() => { ultimaAba = item.chave; setAba(item.chave) }} style={[estilos.aba, aba === item.chave && estilos.abaAtiva]} testID={`aba-${item.chave}`}>
              <Text style={[estilos.abaTexto, aba === item.chave && estilos.abaTextoAtivo]} numberOfLines={1}>{item.rotulo}</Text>
            </Pressable>
          ))}
        </View>
        {aba === 'venda' ? <SecaoVenda base={base} unidade={unidade} obra={obra} venda={venda} podeLancar={podeLancar} admin={admin} parte="venda" /> : null}
        {aba === 'custos' ? <SecaoCustos base={base} obraId={obraId} unidade={unidade} podeLancar={podeLancar} /> : null}
        {aba === 'documentos' ? (
          <>
            <SecaoVenda base={base} unidade={unidade} obra={obra} venda={venda} podeLancar={podeLancar} admin={admin} parte="documentos" />
            {venda ? <SecaoDaFicha titulo="Gerar documentos" /> : null}
            {venda ? <SecaoContrato base={base} venda={venda} podeLancar={podeLancar} /> : null}
            {venda ? <SecaoPromissorias base={base} venda={venda} podeLancar={podeLancar} /> : null}
            {venda ? <SecaoCarne base={base} venda={venda} podeLancar={podeLancar} /> : null}
            <SecaoTodosOsDocumentos base={base} unidade={unidade} obra={obra} />
          </>
        ) : null}
        {aba === 'imovel' ? (
          <>
            <SecaoValorDaUnidade base={base} unidade={unidade} />
            <SecaoMatricula base={base} unidade={unidade} obra={obra} />
            <SecaoLaudo base={base} unidade={unidade} obra={obra} podeLancar={podeLancar} situacaoLaudo={situacaoLaudo} />
          </>
        ) : null}
        <Historico base={base} unidadeId={unidadeId} />
      </View>
    </Tela>
  )
}

const semCifrao = (valor: number) => formatarMoeda(valor).replace(/^R\$\s*/, '')

const valorDigitado = (texto: string): number | null => {
  const numero = interpretarNumero(texto)
  return typeof numero === 'number' ? numero : null
}

/** O motivo de o app não ter gravado. Cada parte da ficha tem o seu formulário, então cada uma precisa mostrar o próprio aviso. */
function AvisoDoErro({ texto }: { texto: string | null }) {
  return texto ? <View style={ficha.bloco}><Faixa tom="erro" texto={texto} /></View> : null
}

/** Uma parte da ficha: o título com o traço e o conteúdo embaixo. */
function ParteDaFicha({ titulo, direita, children }: { titulo: string; direita?: string; children: ReactNode }) {
  return (
    <>
      <SecaoDaFicha titulo={titulo} direita={direita} />
      <View style={ficha.bloco}>{children}</View>
    </>
  )
}

/** Uma informação por linha: o nome à esquerda, o valor à direita. */
function Informacao({ nome, valor, falta }: { nome: string; valor: string; falta?: boolean }) {
  return (
    <View style={estilos.dado}>
      <Text style={estilos.detalhe}>{nome}</Text>
      <Text style={[estilos.valor, { flex: 1, textAlign: 'right' }, falta && { color: tema.apagado }]}>{valor}</Text>
    </View>
  )
}

/** O valor de venda do apartamento: existe antes de qualquer reserva. */
function SecaoValorDaUnidade({ base, unidade }: { base: BaseDados; unidade: Unidade }) {
  const formulario = useFormulario()
  const { usuario } = formulario
  const [valor, setValor] = useState(unidade.valorPedido ? valorParaCampo(unidade.valorPedido) : '')
  if (!usuario) return null
  const concluida = situacaoDaVenda(vendaAtiva(base, unidade.id)) === 'concluida'
  const edita = !concluida && definirValorDaUnidade(base, usuario.id, unidade.id, unidade.valorPedido ?? 1).ok
  return (
    <ParteDaFicha titulo="Valor de venda do apartamento">
      <Text style={estilos.detalhe}>{unidade.valorPedido ? `Valor definido: ${formatarMoeda(unidade.valorPedido)}.` : 'Ainda sem valor definido.'} É o preço total do apartamento, com ou sem reserva. O valor da Caixa é informado na aba Venda.</Text>
      {edita ? (
        <View style={{ gap: 8 }}>
          <CampoValor rotulo="Valor de venda (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valorUnidade} />
          <Botao pequeno rotulo="Salvar o valor" variante="secundario" desabilitado={formulario.salvando} testID="salvar-valor-unidade" onPress={() => { const n = interpretarNumero(valor); void formulario.executar(definirValorDaUnidade(base, usuario.id, unidade.id, typeof n === 'number' ? n : null), 'ficar') }} />
        </View>
      ) : null}
      <AvisoDoErro texto={formulario.erro} />
    </ParteDaFicha>
  )
}

function SecaoLaudo({ base, unidade, obra, podeLancar, situacaoLaudo }: { base: BaseDados; unidade: Unidade; obra: Obra; podeLancar: boolean; situacaoLaudo: SituacaoDoLaudo }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { usuario } = formulario
  const laudo = base.laudosUnidade.find((item) => item.unidadeId === unidade.id)
  const [editando, setEditando] = useState(false)
  const [entrada, setEntrada] = useState<EntradaLaudo>(() => entradaDoLaudo(laudo))
  const atualizar = <K extends keyof EntradaLaudo>(campo: K, valor: EntradaLaudo[K]) => setEntrada((atual) => ({ ...atual, [campo]: valor }))
  const [valorLaudo, setValorLaudo] = useState('')
  if (!usuario) return null
  const linhas = [
    { titulo: 'Vistoria pedida', valor: laudo?.vistoriaSolicitadaEm },
    { titulo: 'Guia paga', valor: laudo?.guiaPagaEm },
    { titulo: 'Vistoria feita', valor: laudo?.vistoriaEm },
    { titulo: 'Laudo emitido', valor: laudo?.laudoEm },
    { titulo: 'Laudo vale até', valor: laudo?.validadeAte },
  ]
  return (
    <ParteDaFicha titulo="Vistoria e laudo da Caixa">
      {situacaoLaudo === 'vencido' ? <Faixa tom="erro" texto="O laudo venceu. Peça uma nova vistoria antes de seguir com a venda." /> : null}
      {situacaoLaudo === 'vencendo' ? <Faixa tom="alerta" texto={`O laudo vence em ${formatarDataIso(laudo?.validadeAte)}.`} /> : null}
      {!editando ? (
        <>
          <View>
            {linhas.map((item) => <Informacao key={item.titulo} nome={item.titulo} valor={item.valor ? formatarDataIso(item.valor) : 'Não informado'} falta={!item.valor} />)}
            <Informacao nome="Valor da avaliação" valor={laudo?.valor ? formatarMoeda(laudo.valor) : 'Não informado'} falta={!laudo?.valor} />
            {laudo?.acompanhouNome ? <Informacao nome="Acompanhou" valor={laudo.acompanhouNome} /> : null}
          </View>
          {laudo?.observacao ? <Text style={estilos.detalhe}>{laudo.observacao}</Text> : null}
          {(laudo?.anexos ?? []).map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`/andamento/${obra.id}/vendas/anexo/${anexo.id}`)} />)}
          {podeLancar ? <Botao pequeno rotulo={laudo ? 'Atualizar vistoria e laudo' : 'Registrar vistoria e laudo'} variante="secundario" onPress={() => { setEntrada(entradaDoLaudo(laudo)); setValorLaudo(laudo?.valor ? valorParaCampo(laudo.valor) : ''); setEditando(true) }} testID="editar-laudo" /> : null}
        </>
      ) : (
        <View style={{ gap: 10 }}>
          <CampoData rotulo="Vistoria pedida em" valor={entrada.vistoriaSolicitadaEm} onChange={(v) => atualizar('vistoriaSolicitadaEm', v)} erro={formulario.erros.vistoriaSolicitadaEm} />
          <CampoData rotulo="Guia paga em" valor={entrada.guiaPagaEm} onChange={(v) => atualizar('guiaPagaEm', v)} erro={formulario.erros.guiaPagaEm} />
          <CampoData rotulo="Vistoria feita em" valor={entrada.vistoriaEm} onChange={(v) => atualizar('vistoriaEm', v)} erro={formulario.erros.vistoriaEm} />
          <Campo rotulo="Quem da empresa acompanhou" valor={entrada.acompanhouNome} onChange={(v) => atualizar('acompanhouNome', v)} />
          <CampoData rotulo="Laudo emitido em" valor={entrada.laudoEm} onChange={(v) => atualizar('laudoEm', v)} erro={formulario.erros.laudoEm} />
          <Text style={estilos.detalhe}>O laudo vale seis meses a partir da data em que foi emitido. O app calcula a validade.</Text>
          <CampoValor rotulo="Valor da avaliação (R$)" valor={valorLaudo} onChange={setValorLaudo} erro={formulario.erros.valorLaudo} />
          <Campo rotulo="Observação" valor={entrada.observacao} onChange={(v) => atualizar('observacao', v)} multilinha />
          {entrada.anexosNovos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => atualizar('anexosNovos', entrada.anexosNovos.filter((_, j) => j !== i))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => atualizar('anexosNovos', [...entrada.anexosNovos, ...arquivos])} desabilitado={formulario.salvando} />
          <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar vistoria e laudo'} desabilitado={formulario.salvando} testID="salvar-laudo" onPress={() => void formulario.executar(salvarLaudo(base, usuario.id, unidade.id, { ...entrada, valor: valorDigitado(valorLaudo) }, relogio), 'ficar').then((ok) => { if (ok) setEditando(false) })} />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEditando(false)} />
        </View>
      )}
      <AvisoDoErro texto={formulario.erro} />
    </ParteDaFicha>
  )
}

/** Cartão que se recolhe: fechado mostra só o título e um resumo; ao tocar, abre. */
function PainelRecolhivel({ titulo, resumo, aberto: abertoInicial = false, cartao = false, children }: { titulo: string; resumo?: string; aberto?: boolean; cartao?: boolean; children: ReactNode }) {
  const [aberto, setAberto] = useState(abertoInicial)
  return (
    <View style={cartao ? estilos.painel : ficha.bloco}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} accessibilityLabel={titulo} onPress={() => setAberto((v) => !v)} hitSlop={6} style={estilos.cabecalhoRecolhivel}>
        <View style={{ flex: 1 }}>
          <Text style={estilos.titulo}>{titulo}</Text>
          {!aberto && resumo ? <Text style={estilos.detalhe} numberOfLines={2}>{resumo}</Text> : null}
        </View>
        <Text style={estilos.seta}>{aberto ? '▴' : '▾'}</Text>
      </Pressable>
      {aberto ? children : null}
    </View>
  )
}

/** Busca nos documentos das vendas da obra: por unidade, tipo, origem ou nome do arquivo. */
export function DocumentosDeVendasDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState<string | null>(null)
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Documentos de vendas"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerVendas(base, usuario.id, obraId)) return <SemPermissao />
  const limpo = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR')
  const palavras = limpo(busca).split(/\s+/).filter(Boolean)
  const todos = documentosDeVendas(base, obraId)
  const achados = todos.filter((doc) => (!grupo || doc.grupo === grupo) && palavras.every((palavra) => limpo(`apto ${doc.unidade} ${doc.tipo} ${doc.origem} ${doc.grupo} ${doc.nomeArquivo}`).includes(palavra)))
  const filtrando = palavras.length > 0 || Boolean(grupo)
  const agrupados = new Map<string, typeof achados>()
  for (const doc of achados) agrupados.set(doc.unidade, [...(agrupados.get(doc.unidade) ?? []), doc])
  const porUnidade = [...agrupados.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR', { numeric: true }))
  return (
    <Tela
      titulo="Documentos de vendas"
      tituloMenor
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={ficha.folha}>
        <View style={estilos.filtros}>
          <Campo rotulo="Buscar" valor={busca} onChange={setBusca} dica='Por exemplo: "ITBI 101", "comprovante" ou o nome do arquivo.' />
          <Seletor rotulo="Tipo de documento" valor={grupo} permitirVazio rotuloVazio="Todos" opcoes={GRUPOS_DE_DOCUMENTO.map((item) => ({ valor: item, rotulo: item }))} onChange={setGrupo} />
        </View>
        <SecaoDaFicha titulo="Por apartamento" direita={filtrando ? `${achados.length} de ${todos.length}` : `${todos.length} ${todos.length === 1 ? 'documento' : 'documentos'}`} />
        {achados.length === 0 ? <View style={ficha.bloco}><Faixa texto={todos.length === 0 ? 'Nenhum documento de venda guardado ainda.' : 'Nada encontrado com esta busca.'} /></View> : porUnidade.map(([numero, docs]) => (
          <PainelRecolhivel key={`${numero}-${filtrando ? 'a' : 'f'}`} titulo={`Apto ${numero}`} aberto={filtrando} resumo={`${docs.length} ${docs.length === 1 ? 'documento' : 'documentos'}`}>
            <View style={estilos.documentos}>
              {docs.map((doc) => (
                <Pressable key={doc.id} accessibilityRole="button" onPress={() => router.push(doc.alvo === 'despesa' ? `/andamento/${obraId}/despesas/anexo/${doc.id}` : `/andamento/${obraId}/vendas/anexo/${doc.id}`)} style={({ pressed }) => [estilos.dado, pressed && { opacity: 0.7 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={estilos.valor}>{doc.tipo}</Text>
                    <Text style={ficha.detalhe}>{`${doc.nomeArquivo} · ${doc.grupo} · ${doc.origem}`}</Text>
                  </View>
                  <Text style={estilos.seta}>›</Text>
                </Pressable>
              ))}
            </View>
          </PainelRecolhivel>
        ))}
      </View>
    </Tela>
  )
}

/** Tudo o que pertence à venda desta unidade, num lugar só: matrícula, laudo, documentos da venda, guias e comprovantes dos custos e da comissão. */
/** Gera o contrato de confissão de dívida em PDF com os dados da venda. Sem dados completos, diz o que falta. */
function SecaoContrato({ base, venda, podeLancar }: { base: BaseDados; venda: VendaUnidade; podeLancar: boolean }) {
  const [erro, setErro] = useState('')
  const [gerando, setGerando] = useState(false)
  if (!venda.extraDoCliente || venda.extraDoCliente.parcelas.length === 0) {
    return (
      <PainelRecolhivel titulo="Contrato de confissão de dívida" resumo="Sem valor extra a confessar">
        <Text style={estilos.detalhe}>O contrato nasce do valor extra do cliente. Quando houver parcelas lançadas, ele pode ser gerado aqui.</Text>
      </PainelRecolhivel>
    )
  }
  const preparado = montarContrato(base, venda.id, hojeIso())
  async function gerar() {
    if (!preparado.ok) return
    setErro('')
    setGerando(true)
    try {
      await entregarPdf(contratoEmHtml(preparado.contrato), 'Contrato de confissão de dívida')
    } catch (falha) {
      setErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível gerar o PDF.')
    } finally {
      setGerando(false)
    }
  }
  return (
    <PainelRecolhivel titulo="Contrato de confissão de dívida" aberto resumo={preparado.ok ? 'Pronto para gerar' : `Faltam ${preparado.faltas.length} informações`}>
      {preparado.ok ? (
        <Text style={estilos.detalhe}>Os dados do comprador, das parcelas, do imóvel e da empresa já estão completos. O texto vem do modelo das Configurações de vendas.</Text>
      ) : (
        <View style={{ gap: 4 }}>
          <Faixa texto="Para gerar o contrato, complete:" />
          {preparado.faltas.map((falta) => <Text key={falta} style={estilos.detalhe}>{`• ${falta}`}</Text>)}
        </View>
      )}
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      {podeLancar ? <Botao rotulo={gerando ? 'Gerando…' : 'Gerar contrato (PDF)'} desabilitado={!preparado.ok || gerando} onPress={() => void gerar()} testID="gerar-contrato" /> : null}
      <Text style={estilos.detalhe}>Depois de assinado, guarde o contrato no cartão Incluir documento, no alto, com o tipo Contrato de confissão de dívida (assinado).</Text>
    </PainelRecolhivel>
  )
}

/** Gera as notas promissórias em PDF: uma por parcela escolhida, quatro por folha. */
function SecaoPromissorias({ base, venda, podeLancar }: { base: BaseDados; venda: VendaUnidade; podeLancar: boolean }) {
  const parcelas = venda.extraDoCliente?.parcelas ?? []
  const [escolhidas, setEscolhidas] = useState<string[] | null>(null)
  const [assinatura, setAssinatura] = useState(formatarDataIso(hojeIso()))
  const [erro, setErro] = useState('')
  const [gerando, setGerando] = useState(false)
  if (parcelas.length === 0) return null
  const ordenadas = [...parcelas].sort((a, b) => a.numero - b.numero)
  const abertas = ordenadas.filter((item) => !item.recebidaEm && !item.baixa).map((item) => item.id)
  const marcadas = escolhidas ?? abertas
  const alternar = (id: string) => setEscolhidas(marcadas.includes(id) ? marcadas.filter((item) => item !== id) : [...marcadas, id])
  const dataAssinatura = interpretarData(assinatura)
  const preparado = montarPromissorias(base, venda.id, marcadas, typeof dataAssinatura === 'string' ? dataAssinatura : '')
  async function gerar() {
    if (!preparado.ok) return
    setErro('')
    setGerando(true)
    try {
      await entregarPdf(promissoriasEmHtml(preparado.notas, Platform.OS === 'web' ? 1 : 1.18), 'Notas promissórias', { margemMm: 6, larguraA4Real: true })
    } catch (falha) {
      setErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível gerar o PDF.')
    } finally {
      setGerando(false)
    }
  }
  return (
    <PainelRecolhivel titulo="Notas promissórias" resumo={`${marcadas.length} de ${parcelas.length} parcelas escolhidas`}>
      <Text style={estilos.detalhe}>Uma nota por parcela, quatro por folha, com linha de corte. O vencimento de cada nota é o da parcela. A cidade e a data de baixo são as da assinatura. Escolha as parcelas.</Text>
      <View style={estilos.linha}>
        <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo="Todas" variante="secundario" onPress={() => setEscolhidas(ordenadas.map((item) => item.id))} testID="promissorias-todas" /></View>
        <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo="A receber" variante="secundario" onPress={() => setEscolhidas(abertas)} testID="promissorias-abertas" /></View>
      </View>
      {ordenadas.map((parcela) => {
        const ligada = marcadas.includes(parcela.id)
        return (
          <Pressable key={parcela.id} accessibilityRole="checkbox" accessibilityState={{ checked: ligada }} onPress={() => alternar(parcela.id)} testID={`promissoria-${parcela.numero}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
            <Text style={[estilos.valor, { width: 20, color: ligada ? tema.sucesso : tema.apagado }]}>{ligada ? '✓' : '○'}</Text>
            <Text style={[estilos.detalhe, { flex: 1 }]}>{`Parcela ${parcela.numero} · vence em ${formatarDataIso(parcela.vencimento)} · ${formatarMoeda(parcela.valor)}${parcela.recebidaEm ? ' · recebida' : parcela.baixa ? ' · baixada' : ''}`}</Text>
          </Pressable>
        )
      })}
      <CampoData rotulo="Data da assinatura" valor={assinatura} onChange={setAssinatura} />
      {!preparado.ok ? <View style={{ gap: 4 }}>{preparado.faltas.map((falta) => <Text key={falta} style={estilos.detalhe}>{`• ${falta}`}</Text>)}</View> : null}
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      {podeLancar ? <Botao rotulo={gerando ? 'Gerando…' : 'Gerar notas promissórias (PDF)'} desabilitado={!preparado.ok || gerando} onPress={() => void gerar()} testID="gerar-promissorias" /> : null}
      <Text style={estilos.detalhe}>Depois de assinadas, guarde no cartão Incluir documento, no alto, com o tipo Promissórias (assinadas).</Text>
    </PainelRecolhivel>
  )
}

/** O cronograma de pagamento (carnê) que o cliente leva para saber o que paga e quando. */
function SecaoCarne({ base, venda, podeLancar }: { base: BaseDados; venda: VendaUnidade; podeLancar: boolean }) {
  const [erro, setErro] = useState('')
  const [gerando, setGerando] = useState(false)
  if (!venda.extraDoCliente || venda.extraDoCliente.parcelas.length === 0) return null
  const preparado = montarCarne(base, venda.id)
  async function gerar() {
    if (!preparado.ok) return
    setErro('')
    setGerando(true)
    try {
      await entregarPdf(carneEmHtml(preparado.carne), 'Cronograma de pagamento')
    } catch (falha) {
      setErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível gerar o PDF.')
    } finally {
      setGerando(false)
    }
  }
  return (
    <PainelRecolhivel titulo="Carnê do cliente" resumo={preparado.ok ? 'Cronograma de pagamento' : `Faltam ${preparado.faltas.length} informações`}>
      <Text style={estilos.detalhe}>Uma folha para o cliente levar: as parcelas com as datas e os valores, como pagar (conta e PIX) e o que acontece no atraso. As parcelas já recebidas aparecem como pagas.</Text>
      {!preparado.ok ? <View style={{ gap: 4 }}>{preparado.faltas.map((falta) => <Text key={falta} style={estilos.detalhe}>{`• ${falta}`}</Text>)}</View> : null}
      {preparado.ok ? preparado.avisos.map((aviso) => <Faixa key={aviso} tom="alerta" texto={aviso} />) : null}
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      {podeLancar ? <Botao rotulo={gerando ? 'Gerando…' : 'Gerar carnê (PDF)'} desabilitado={!preparado.ok || gerando} onPress={() => void gerar()} testID="gerar-carne" /> : null}
    </PainelRecolhivel>
  )
}

function SecaoTodosOsDocumentos({ base, unidade, obra }: { base: BaseDados; unidade: Unidade; obra: Obra }) {
  const router = useRouter()
  const documentos = documentosDeVendas(base, obra.id, unidade.id)
  return (
    <>
      <SecaoDaFicha titulo="Todos os documentos desta venda" direita={String(documentos.length)} />
      {documentos.length === 0 ? <View style={ficha.bloco}><Text style={estilos.detalhe}>Nenhum documento ainda.</Text></View> : (
        <View>
          {documentos.map((doc) => (
            <Pressable key={doc.id} accessibilityRole="button" onPress={() => router.push(doc.alvo === 'despesa' ? `/andamento/${obra.id}/despesas/anexo/${doc.id}` : `/andamento/${obra.id}/vendas/anexo/${doc.id}`)} style={({ pressed }) => [ficha.bloco, ficha.linha, pressed && { opacity: 0.7 }]}>
              <View style={{ flex: 1 }}>
                <Text style={ficha.forte}>{`${doc.tipo} · ${doc.nomeArquivo}`}</Text>
                <Text style={ficha.detalhe}>{`${doc.grupo} · ${doc.origem} · ${formatarDataIso(doc.criadoEm.slice(0, 10))}`}</Text>
              </View>
              <Text style={estilos.seta}>›</Text>
            </Pressable>
          ))}
        </View>
      )}
    </>
  )
}

/** Matrícula do imóvel no cartório, com a cópia anexada. Todos veem; só o administrador registra. */
function SecaoMatricula({ base, unidade, obra }: { base: BaseDados; unidade: Unidade; obra: Obra }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { usuario } = formulario
  const matricula = base.matriculasUnidade.find((item) => item.unidadeId === unidade.id)
  const [editando, setEditando] = useState(false)
  const [numero, setNumero] = useState('')
  const [cartorio, setCartorio] = useState('')
  const [novos, setNovos] = useState<ArquivoRevisao[]>([])
  if (!usuario) return null
  const admin = ehAdministrador(base, usuario.id)
  return (
    <ParteDaFicha titulo="Matrícula do imóvel">
      {!editando ? (
        <>
          <View>
            <Informacao nome="Matrícula nº" valor={matricula?.numero || 'Não informada'} falta={!matricula} />
            <Informacao nome="Cartório" valor={matricula?.cartorio || 'Não informado'} falta={!matricula} />
          </View>
          {(matricula?.anexos.slice(-1) ?? []).map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`/andamento/${obra.id}/vendas/anexo/${anexo.id}`)} />)}
          {admin ? <Botao pequeno rotulo={matricula ? 'Atualizar matrícula' : 'Registrar matrícula'} variante="secundario" onPress={() => { setNumero(matricula?.numero ?? ''); setCartorio(matricula?.cartorio ?? ''); setNovos([]); setEditando(true) }} testID="editar-matricula" /> : <Text style={estilos.detalhe}>Só o administrador registra a matrícula.</Text>}
        </>
      ) : (
        <View style={{ gap: 10 }}>
          <Campo rotulo="Número da matrícula" valor={numero} onChange={setNumero} erro={formulario.erros.matricula} />
          <Campo rotulo="Cartório de registro de imóveis" valor={cartorio} onChange={setCartorio} erro={formulario.erros.cartorio} dica='Por exemplo: "Cartório de Registro de Imóveis da 1ª Circunscrição de Luziânia-GO".' />
          {novos.length ? <LinhaDeAnexo anexo={novos[0]!} onRemover={() => setNovos([])} /> : matricula?.anexos.length ? <LinhaDeAnexo anexo={matricula.anexos[matricula.anexos.length - 1]!} /> : null}
          <Text style={estilos.detalhe}>A matrícula tem um arquivo só (PDF ou uma foto). Se escolher outro, ele substitui o atual.</Text>
          <EscolherAnexo aoEscolher={(arquivos) => setNovos(arquivos.slice(0, 1))} desabilitado={formulario.salvando} />
          {formulario.erros.anexo ? <Faixa tom="erro" texto={formulario.erros.anexo} /> : null}
          <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar matrícula'} desabilitado={formulario.salvando} testID="salvar-matricula" onPress={async () => { if (await formulario.executar(salvarMatricula(base, usuario.id, unidade.id, { numero, cartorio, anexosNovos: novos }, relogio), 'ficar')) setEditando(false) }} />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={() => { setEditando(false); formulario.setErro(null) }} />
        </View>
      )}
      <AvisoDoErro texto={formulario.erro} />
    </ParteDaFicha>
  )
}

const entradaDoComprador = (comprador?: ClienteDaVenda | null): EntradaCliente => ({
  nome: comprador?.nome ?? '', cpf: comprador ? formatarCpf(comprador.cpf) : '', telefone: comprador?.telefone ?? '', email: comprador?.email ?? '',
  nacionalidade: comprador?.nacionalidade ?? '', estadoCivil: comprador?.estadoCivil ?? '', profissao: comprador?.profissao ?? '', identidade: comprador?.identidade ?? '', endereco: comprador?.endereco ?? '',
})

/** Dados de um comprador. Os do contrato (nacionalidade em diante) podem ficar para depois. */
function CamposDoComprador({ valor, onChange, erros, prefixo = '' }: { valor: EntradaCliente; onChange: (novo: EntradaCliente) => void; erros: Record<string, string>; prefixo?: string }) {
  const mudar = (campo: keyof EntradaCliente, texto: string) => onChange({ ...valor, [campo]: texto })
  return (
    <View style={{ gap: 8 }}>
      <Campo rotulo="Nome" valor={valor.nome} onChange={(v) => mudar('nome', v)} erro={erros[`${prefixo}nome`]} />
      <Campo rotulo="CPF" valor={valor.cpf} onChange={(v) => mudar('cpf', formatarCpf(v))} teclado="number-pad" erro={erros[`${prefixo}cpf`]} />
      <Campo rotulo="Telefone" valor={valor.telefone} onChange={(v) => mudar('telefone', formatarTelefone(v))} teclado="phone-pad" erro={erros[`${prefixo}telefone`]} />
      <Campo rotulo="E-mail (opcional)" valor={valor.email} onChange={(v) => mudar('email', v)} teclado="email-address" erro={erros[`${prefixo}email`]} />
      <Text style={estilos.detalhe}>Dados para o contrato (pode completar depois):</Text>
      <Campo rotulo="Nacionalidade" valor={valor.nacionalidade ?? ''} onChange={(v) => mudar('nacionalidade', v)} dica='Por exemplo: "brasileiro(a)".' />
      <Seletor rotulo="Estado civil" valor={valor.estadoCivil || null} permitirVazio rotuloVazio="Não informado" opcoes={ESTADOS_CIVIS.map((item) => ({ valor: item, rotulo: item }))} onChange={(v) => mudar('estadoCivil', v ?? '')} />
      <Campo rotulo="Profissão" valor={valor.profissao ?? ''} onChange={(v) => mudar('profissao', v)} />
      <Campo rotulo="Identidade (número e órgão)" valor={valor.identidade ?? ''} onChange={(v) => mudar('identidade', v)} dica='Por exemplo: "1.521.945 SSP/DF".' />
      <Campo rotulo="Endereço onde mora" valor={valor.endereco ?? ''} onChange={(v) => mudar('endereco', v)} multilinha />
    </View>
  )
}

function entradaDoLaudo(laudo: BaseDados['laudosUnidade'][number] | undefined): EntradaLaudo {
  return {
    vistoriaSolicitadaEm: formatarDataIso(laudo?.vistoriaSolicitadaEm), guiaPagaEm: formatarDataIso(laudo?.guiaPagaEm), vistoriaEm: formatarDataIso(laudo?.vistoriaEm),
    acompanhouNome: laudo?.acompanhouNome ?? '', laudoEm: formatarDataIso(laudo?.laudoEm), observacao: laudo?.observacao ?? '', anexosNovos: [],
  }
}

function SecaoVenda({ base, unidade, obra, venda, podeLancar, admin, parte }: { base: BaseDados; unidade: Unidade; obra: Obra; venda: VendaUnidade | undefined; podeLancar: boolean; admin: boolean; parte: 'venda' | 'documentos' }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { usuario } = formulario
  const [corretorId, setCorretorId] = useState<string | null>(null)
  const [interessado, setInteressado] = useState('')
  const [observacao, setObservacao] = useState('')
  const [dataEtapa, setDataEtapa] = useState(formatarDataIso(hojeIso()))
  const [notaEtapa, setNotaEtapa] = useState('')
  const [comObservacao, setComObservacao] = useState(false)
  const [desfazendoRecebimento, setDesfazendoRecebimento] = useState(false)
  const [motivoDesfazer, setMotivoDesfazer] = useState('')
  const [opcaoComissao, setOpcaoComissao] = useState<'cancelar' | 'adiantamento' | null>(null)
  const [contaRecebida, setContaRecebida] = useState<string | null>(null)
  const [comprovanteRecebido, setComprovanteRecebido] = useState<ArquivoRevisao[]>([])
  const empresaDaObra = empresaQueMovimenta(base, obra)
  const contasDaEmpresa = empresaDaObra?.contas ?? []
  const [cliente, setCliente] = useState<EntradaCliente>(() => entradaDoComprador(venda?.cliente))
  const [segundo, setSegundo] = useState<EntradaCliente | null>(() => (venda?.segundoComprador ? entradaDoComprador(venda.segundoComprador) : null))
  const [valorCaixa, setValorCaixa] = useState(venda?.valorCaixa ? valorParaCampo(venda.valorCaixa) : '')
  const [comissao, setComissao] = useState({ percentual: venda?.comissaoPercentual != null ? formatarNumero(venda.comissaoPercentual) : '', extra: valorParaCampo(venda?.comissaoExtra ?? 0), motivo: venda?.motivoDoExtra ?? '' })
  const [motivoDesistencia, setMotivoDesistencia] = useState('')
  const [tipoDoc, setTipoDoc] = useState<string>(TIPOS_DE_DOCUMENTO_DA_VENDA[0])
  // Corretores que já existiam quando se abriu o cadastro: na volta, o que for novo é escolhido.
  const antesDoCadastro = useRef<{ ids: string[]; vendaId: string | null } | null>(null)
  useFocusEffect(useCallback(() => {
    const antes = antesDoCadastro.current
    if (!antes || !usuario) return
    antesDoCadastro.current = null
    const novo = base.pessoas.find((item) => item.papeis.includes('CORRETOR') && !antes.ids.includes(item.id))
    if (!novo) return
    if (antes.vendaId) escolherCorretor(antes.vendaId, novo.id)
    else setCorretorId(novo.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]))
  if (!usuario) return null
  const corretores = base.pessoas.filter((item) => item.papeis.includes('CORRETOR'))
  function escolherCorretor(vendaId: string, escolhido: string) {
    // O percentual do cadastro do corretor vem junto, também no campo da comissão.
    const percentual = base.pessoas.find((item) => item.id === escolhido)?.comissaoPercentual
    void formulario.executar(definirCorretorDaVenda(base, usuario!.id, vendaId, escolhido), 'ficar').then((ok) => { if (ok) setComissao((a) => ({ ...a, percentual: percentual != null ? formatarNumero(percentual) : '' })) })
  }
  const perfil = base.perfis.find((item) => item.id === usuario.perfilId)
  const permiteParceiro = (acao: 'ver' | 'lancar') => Boolean(perfil) && pode(usuario, perfil!, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', acao)
  const botaoDeCorretor = (vendaId: string | null) => (permiteParceiro('ver') && permiteParceiro('lancar') ? (
    <Pressable accessibilityRole="button" hitSlop={8} testID="incluir-corretor" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
      onPress={() => { antesDoCadastro.current = { ids: corretores.map((item) => item.id), vendaId }; router.push('/cadastros/pessoas/nova?corretor=1') }}>
      <Text style={[ficha.forte, { textDecorationLine: 'underline' }]}>+ Incluir corretor</Text>
    </Pressable>
  ) : null)

  if (!venda) {
    if (parte === 'documentos') return <View style={ficha.bloco}><Text style={estilos.detalhe}>Os documentos da venda ficam disponíveis depois que a venda for iniciada. A matrícula e o laudo estão na aba Imóvel.</Text></View>
    return (
      <ParteDaFicha titulo="Venda do apartamento">
        <AvisoDoErro texto={formulario.erro} />
        <Text style={estilos.detalhe}>A reserva é só uma informação e é opcional. Dá para registrar uma pré-reserva ou começar a venda direto, quando ela acontecer.</Text>
        {!podeLancar ? <Faixa texto="Seu perfil só consulta as vendas." /> : (
          <View style={{ gap: 10 }}>
            <Seletor rotulo="Corretor (pode ficar para depois)" valor={corretorId} permitirVazio rotuloVazio="Definir depois" opcoes={corretores.map((item) => ({ valor: item.id, rotulo: nomeExibicaoPessoa(item) }))} onChange={setCorretorId} erro={formulario.erros.corretorId} />
            {botaoDeCorretor(null)}
            <Campo rotulo="Nome do interessado ou comprador" valor={interessado} onChange={setInteressado} erro={formulario.erros.interessado} />
            <Campo rotulo="Observação" valor={observacao} onChange={setObservacao} multilinha />
            <Botao rotulo="Iniciar a venda" desabilitado={formulario.salvando} testID="iniciar-venda" onPress={() => void formulario.executar(iniciarVenda(base, usuario.id, unidade.id, { corretorId, interessado, observacao }, relogio), 'ficar')} />
            <Botao variante="secundario" rotulo="Registrar só a pré-reserva" desabilitado={formulario.salvando} testID="reservar-unidade" onPress={() => void formulario.executar(reservarUnidade(base, usuario.id, unidade.id, { corretorId, interessado, observacao }, relogio), 'ficar')} />
          </View>
        )}
      </ParteDaFicha>
    )
  }

  const situacao = situacaoDaVenda(venda)
  if (situacao === 'reservada') {
    return (
      <ParteDaFicha titulo="Pré-reserva">
        <AvisoDoErro texto={formulario.erro} />
        <Text style={estilos.detalhe}>{`Corretor: ${nomeDoCorretor(base, venda.corretorId) || 'não informado'} · reservado em ${formatarDataIso(venda.reservadaEm)}${venda.interessado ? ` para ${venda.interessado}` : ''}`}</Text>
        {venda.observacao ? <Text style={estilos.detalhe}>{venda.observacao}</Text> : null}
        {podeLancar ? (
          <View style={{ gap: 8 }}>
            <Botao rotulo="Iniciar a venda" desabilitado={formulario.salvando} testID="iniciar-venda" onPress={() => void formulario.executar(iniciarVenda(base, usuario.id, unidade.id, { corretorId: venda.corretorId, interessado: venda.interessado, observacao: venda.observacao }, relogio), 'ficar')} />
            <Botao pequeno rotulo="Cancelar a reserva" variante="fantasma" desabilitado={formulario.salvando} testID="cancelar-reserva" onPress={async () => {
              if (await confirmar('Cancelar a reserva?', 'A unidade volta a ficar livre.', 'Cancelar a reserva', 'Voltar')) await formulario.executar(desistirDaVenda(base, usuario.id, venda.id, 'Reserva cancelada', relogio), 'ficar')
            }} />
          </View>
        ) : null}
      </ParteDaFicha>
    )
  }
  const ativas = etapasAtivas(base)
  const proxima = proximaEtapa(venda, ativas)
  const naMinuta = proxima === 'minuta'
  const pedeComprador = naMinuta && !venda.cliente
  const camposDoComprador = (
    <View style={{ gap: 8 }}>
      <CamposDoComprador valor={cliente} onChange={setCliente} erros={formulario.erros} />
      {segundo ? (
        <View style={{ gap: 8 }}>
          <Text style={estilos.subtitulo}>Segundo comprador</Text>
          <CamposDoComprador valor={segundo} onChange={setSegundo} erros={formulario.erros} prefixo="segundo." />
          <Botao pequeno rotulo="Tirar o segundo comprador" variante="fantasma" onPress={() => setSegundo(null)} />
        </View>
      ) : <Botao pequeno rotulo="Incluir segundo comprador (cônjuge)" variante="secundario" onPress={() => setSegundo(entradaDoComprador(undefined))} testID="incluir-segundo-comprador" />}
    </View>
  )
  const calculo = comissaoDaVenda(venda)
  const contaDaComissao = venda.comissaoDespesaId ? base.despesas.find((item) => item.id === venda.comissaoDespesaId) : undefined
  const aberta = situacao !== 'concluida'

  async function registrar(chave: Parameters<typeof registrarEtapa>[3]['chave']) {
    const salvou = await formulario.executar(registrarEtapa(base, usuario!.id, venda!.id, { chave, data: dataEtapa, observacao: notaEtapa, ...(chave === 'minuta' ? { ...(venda!.cliente ? {} : { cliente, segundoComprador: segundo }), valorCaixa: (() => { const n = interpretarNumero(valorCaixa); return typeof n === 'number' ? n : null })() } : {}), ...(chave === 'recebido' ? { contaId: contaRecebida, comprovante: comprovanteRecebido } : {}) }, relogio), 'ficar')
    if (salvou) { setNotaEtapa(''); setComObservacao(false); setContaRecebida(null); setComprovanteRecebido([]) }
  }

  const painelDeDocumentos = (
      <ParteDaFicha titulo="Incluir documento" direita={String(venda.anexos.length)}>
        <AvisoDoErro texto={formulario.erro} />
        <Text style={estilos.detalhe}>Escolha o tipo e anexe. Tudo o que for guardado aparece em Todos os documentos desta venda.</Text>
        {podeLancar ? (
          <View style={{ gap: 8 }}>
            <Seletor rotulo="Tipo do documento" valor={tipoDoc} opcoes={TIPOS_DE_DOCUMENTO_DA_VENDA.map((item) => ({ valor: item, rotulo: item }))} onChange={(v) => setTipoDoc(v ?? 'Outros')} />
            <EscolherAnexo aoEscolher={(arquivos: ArquivoRevisao[]) => void formulario.executar(anexarNaVenda(base, usuario.id, venda.id, arquivos, relogio, tipoDoc), 'ficar')} desabilitado={formulario.salvando} />
          </View>
        ) : null}
      </ParteDaFicha>
  )
  if (parte === 'documentos') return painelDeDocumentos

  return (
    <View>
      <AvisoDoErro texto={formulario.erro} />
      {aberta && podeLancar ? (
        <ParteDaFicha titulo="Registrar etapa">
          <View style={{ gap: 8 }}>
            <Text style={estilos.destaque}>{proxima ? ROTULO_ETAPA[proxima] : 'Todas as etapas foram registradas.'}</Text>
            {proxima === 'recebido' ? (
              <View style={{ gap: 8 }}>
                {documentosQueFaltam(base, unidade.id) ? <Faixa tom="alerta" texto={documentosQueFaltam(base, unidade.id)!} /> : null}
                {contasDaEmpresa.length > 0 ? (
                  <Seletor rotulo="Conta que recebeu (opcional)" valor={contaRecebida} permitirVazio rotuloVazio="Informar depois" opcoes={contasDaEmpresa.map((conta) => ({ valor: conta.id, rotulo: rotuloDaConta(conta) }))} onChange={setContaRecebida} erro={formulario.erros.contaId} />
                ) : <Text style={estilos.detalhe}>Informe a empresa responsável pela obra para escolher a conta que recebeu.</Text>}
                <Text style={estilos.subtitulo}>Comprovante do recebimento (opcional)</Text>
                {comprovanteRecebido.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setComprovanteRecebido(comprovanteRecebido.filter((_, j) => j !== i))} />)}
                <EscolherAnexo aoEscolher={(arquivos) => setComprovanteRecebido([...comprovanteRecebido, ...arquivos])} desabilitado={formulario.salvando} />
              </View>
            ) : null}
            {naMinuta ? (
              <View style={{ gap: 6 }}>
                {pedeComprador ? <Text style={estilos.subtitulo}>Dados do comprador (vêm no contrato assinado)</Text> : null}
                {pedeComprador ? camposDoComprador : null}
                <CampoValor rotulo="Valor que a Caixa vai pagar, conforme o contrato (R$)" valor={valorCaixa} onChange={setValorCaixa} erro={formulario.erros.valorCaixa} />
              </View>
            ) : null}
            <CampoData rotulo="Data em que aconteceu" valor={dataEtapa} onChange={setDataEtapa} erro={formulario.erros.data} />
            {proxima ? <Botao rotulo="Registrar" desabilitado={formulario.salvando} onPress={() => void registrar(proxima)} testID="registrar-etapa" /> : null}
            {comObservacao || notaEtapa ? (
              <Campo rotulo="Observação" valor={notaEtapa} onChange={setNotaEtapa} multilinha erro={formulario.erros.observacao} />
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setComObservacao(true)} hitSlop={8} testID="incluir-observacao"><Text style={estilos.linkAjuda}>Incluir observação ▾</Text></Pressable>
            )}
            <Botao pequeno rotulo="A Caixa devolveu com pendência" variante="secundario" desabilitado={formulario.salvando} onPress={() => { setComObservacao(true); void registrar('pendencia') }} testID="registrar-pendencia" />
            {admin && venda.etapas.length > 0 ? <Botao pequeno rotulo="Desfazer a última etapa" variante="fantasma" desabilitado={formulario.salvando} onPress={async () => { if (await confirmar('Desfazer a última etapa?', 'Use só se foi marcada por engano.', 'Desfazer', 'Cancelar')) await formulario.executar(desfazerUltimaEtapa(base, usuario.id, venda.id), 'ficar') }} /> : null}
          </View>
        </ParteDaFicha>
      ) : null}

      <SecaoDaFicha titulo="Detalhes da venda" />
      <PainelRecolhivel titulo="Andamento" resumo={textoDaEtapaAtual(venda, ativas) || 'Processo ainda não começou'}>
        
        {ETAPAS_DA_VENDA.filter((chave) => ativas.includes(chave) || venda.etapas.some((item) => item.chave === chave)).map((chave) => {
          const feita = [...venda.etapas].reverse().find((item) => item.chave === chave)
          const eProxima = !feita && chave === proxima
          return (
            <View key={chave} style={estilos.passo}>
              <Text style={[estilos.passoMarca, feita ? { color: tema.sucesso } : null]}>{feita ? '✓' : eProxima ? '›' : '○'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[estilos.valor, !feita && !eProxima ? { color: tema.apagado, fontFamily: tipografia.texto.fontFamily } : null]}>{ROTULO_ETAPA[chave]}</Text>
                {feita ? <Text style={estilos.detalhe}>{`${formatarDataIso(feita.data)} · ${feita.porNome}${feita.observacao ? ` · ${feita.observacao}` : ''}`}</Text> : null}
              </View>
            </View>
          )
        })}
        {venda.etapas.filter((item) => item.chave === 'pendencia').map((item) => (
          <View key={item.id} style={estilos.passo}>
            <Text style={[estilos.passoMarca, { color: tema.perigo }]}>!</Text>
            <View style={{ flex: 1 }}>
              <Text style={estilos.valor}>{ROTULO_ETAPA.pendencia}</Text>
              <Text style={estilos.detalhe}>{`${formatarDataIso(item.data)} · ${item.porNome}${item.observacao ? ` · ${item.observacao}` : ''}`}</Text>
            </View>
          </View>
        ))}
        {(venda.etapasDesfeitas ?? []).map((item, indice) => (
          <View key={`${item.em}-${indice}`} style={estilos.passo}>
            <Text style={[estilos.passoMarca, { color: tema.apagado }]}>↶</Text>
            <View style={{ flex: 1 }}>
              <Text style={estilos.valor}>{`${ROTULO_ETAPA[item.chave as keyof typeof ROTULO_ETAPA] ?? item.chave} desfeito`}</Text>
              <Text style={estilos.detalhe}>{`${formatarDataIso(item.em)} · ${item.porNome} · ${item.motivo}${item.comissao === 'cancelada' ? ' · conta da comissão cancelada' : item.comissao === 'adiantamento' ? ' · comissão mantida como pagamento antes do depósito' : ''}`}</Text>
            </View>
          </View>
        ))}
        {admin && podeLancar && venda.etapas.length > 0 && !aberta ? (
          desfazendoRecebimento ? (
            <View style={{ gap: 8 }}>
              <Faixa tom="alerta" texto="Use só se o recebimento foi marcado por engano. A venda volta a ficar em andamento e o valor da Caixa volta a ser a receber." />
              {contaDaComissao ? (
                <>
                  <Text style={estilos.detalhe}>{`A comissão já tem conta: ${formatarMoeda(contaDaComissao.valor)}, ${contaDaComissao.situacao === 'a_pagar' ? 'ainda a pagar' : `paga em ${formatarDataIso(contaDaComissao.data)}`}.`}</Text>
                  <Seletor rotulo="O que fazer com a comissão" valor={opcaoComissao} opcoes={[
                    { valor: 'cancelar', rotulo: 'Cancelar a conta da comissão' },
                    { valor: 'adiantamento', rotulo: 'Manter, como pagamento antes do depósito da Caixa' },
                  ]} onChange={(valor) => setOpcaoComissao(valor as 'cancelar' | 'adiantamento' | null)} permitirVazio rotuloVazio="Escolha" erro={formulario.erros.comissao} />
                </>
              ) : null}
              <Campo rotulo="Motivo" valor={motivoDesfazer} onChange={setMotivoDesfazer} multilinha erro={formulario.erros.motivo} />
              <Botao pequeno rotulo="Desfazer o recebimento" variante="perigo" desabilitado={formulario.salvando} testID="confirmar-desfazer-recebimento"
                onPress={async () => { if (await formulario.executar(desfazerUltimaEtapa(base, usuario.id, venda.id, { motivo: motivoDesfazer, ...(opcaoComissao ? { comissao: opcaoComissao } : {}) }, relogio), 'ficar')) { setDesfazendoRecebimento(false); setMotivoDesfazer(''); setOpcaoComissao(null) } }} />
              <Botao pequeno rotulo="Cancelar" variante="fantasma" onPress={() => setDesfazendoRecebimento(false)} />
            </View>
          ) : (
            <Botao pequeno rotulo="Desfazer o recebimento" variante="fantasma" testID="desfazer-etapa-concluida" onPress={() => setDesfazendoRecebimento(true)} />
          )
        ) : null}
      </PainelRecolhivel>

      {vendaComContrato(venda) ? (
        <PainelRecolhivel titulo="Chaves e garantia" resumo={venda.chavesEm ? `Chaves em ${formatarDataIso(venda.chavesEm)}` : 'Chaves não entregues'}>
          <EntregaDasChaves vendaId={venda.id} podeLancar={podeLancar} />
        </PainelRecolhivel>
      ) : null}

      <PainelRecolhivel titulo="Valor da Caixa" resumo={venda.valorCaixa ? formatarMoeda(venda.valorCaixa) : 'Não informado'}>
        
        <Text style={estilos.detalhe}>{venda.valorCaixa ? `A Caixa paga ${formatarMoeda(venda.valorCaixa)} por esta unidade${venda.recebidoEm ? ` · recebido em ${formatarDataIso(venda.recebidoEm)}` : ''}.` : 'Informe quanto a Caixa vai pagar por esta unidade.'}</Text>
        {venda.recebidoEm && venda.recebidoConta ? <Text style={estilos.detalhe}>{`Caiu na conta: ${venda.recebidoConta}`}</Text> : null}
        {venda.recebidoEm && !venda.recebidoContaId && admin ? (
          <View style={{ gap: 8 }}>
            {contasDaEmpresa.length > 0 ? <Seletor rotulo="Conta que recebeu" valor={contaRecebida} permitirVazio rotuloVazio="Escolha a conta" opcoes={contasDaEmpresa.map((conta) => ({ valor: conta.id, rotulo: rotuloDaConta(conta) }))} onChange={setContaRecebida} erro={formulario.erros.contaId} /> : null}
            <Text style={estilos.subtitulo}>Comprovante do recebimento (opcional)</Text>
            {comprovanteRecebido.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setComprovanteRecebido(comprovanteRecebido.filter((_, j) => j !== i))} />)}
            <EscolherAnexo aoEscolher={(arquivos) => setComprovanteRecebido([...comprovanteRecebido, ...arquivos])} desabilitado={formulario.salvando} />
            <Botao pequeno rotulo="Completar o recebimento" variante="secundario" desabilitado={formulario.salvando} testID="completar-recebimento" onPress={async () => { if (await formulario.executar(completarRecebimentoDaCaixa(base, usuario.id, venda.id, contaRecebida, comprovanteRecebido, relogio), 'ficar')) { setContaRecebida(null); setComprovanteRecebido([]) } }} />
          </View>
        ) : null}
        {podeLancar && aberta ? (
          <View style={{ gap: 8 }}>
            <CampoValor rotulo="Valor que a Caixa paga (R$)" valor={valorCaixa} onChange={setValorCaixa} erro={formulario.erros.valorCaixa} />
            <Botao pequeno rotulo="Salvar o valor" variante="secundario" desabilitado={formulario.salvando} testID="salvar-valor-caixa" onPress={() => { const n = interpretarNumero(valorCaixa); void formulario.executar(definirValorDaCaixa(base, usuario.id, venda.id, typeof n === 'number' ? n : null), 'ficar') }} />
          </View>
        ) : null}
        {admin && (base.dadosFiscaisObra ?? []).find((item) => item.obraId === venda.obraId)?.regime === 'ret' ? (
          <Seletor rotulo="Alíquota do RET desta venda (conforme a renda do comprador)" valor={String(venda.aliquotaRet ?? 1)} opcoes={[{ valor: '1', rotulo: '1% (padrão)' }, { valor: '4', rotulo: '4%' }]} onChange={(valor) => void formulario.executar(definirAliquotaDoRet(base, usuario!.id, venda.id, valor === '4' ? 4 : 1), 'ficar')} />
        ) : null}
      </PainelRecolhivel>

      <PainelRecolhivel titulo="Corretagem" resumo={`Corretor: ${nomeDoCorretor(base, venda.corretorId) || 'não informado'}`}>
        
        <Text style={estilos.detalhe}>{`Corretor: ${nomeDoCorretor(base, venda.corretorId) || 'não informado'}${venda.reservada ? ` · reservado em ${formatarDataIso(venda.reservadaEm)}` : ` · venda iniciada em ${formatarDataIso(venda.iniciadaEm ?? venda.reservadaEm)}`}${venda.interessado ? ` · ${venda.interessado}` : ''}`}</Text>
        {venda.observacao ? <Text style={estilos.detalhe}>{venda.observacao}</Text> : null}
        {(aberta ? podeLancar : admin) && !contaDaComissao ? (
          <View style={{ gap: 8 }}>
            <Seletor rotulo="Corretor da venda" valor={venda.corretorId} permitirVazio rotuloVazio="Definir depois" opcoes={corretores.map((item) => ({ valor: item.id, rotulo: nomeExibicaoPessoa(item) }))} onChange={(valor) => { if (valor) escolherCorretor(venda.id, valor) }} erro={formulario.erros.corretorId} />
            {botaoDeCorretor(venda.id)}
            {!venda.corretorId ? <Text style={estilos.detalhe}>Sem corretor ainda. Defina antes de gerar a conta da comissão.</Text> : null}
          </View>
        ) : null}
      </PainelRecolhivel>

      {admin ? (
        <PainelRecolhivel titulo="Comissão do corretor" resumo={calculo.total > 0 ? formatarMoeda(calculo.total) : 'Não definida'}>
          
          <Text style={estilos.detalhe}>{`Pelo percentual: ${formatarMoeda(calculo.porPercentual)} · extra: ${formatarMoeda(calculo.extra)} · total: ${formatarMoeda(calculo.total)}`}</Text>
          {contaDaComissao ? null : (
            <>
              <CampoDecimal rotulo="Percentual (%)" valor={comissao.percentual} onChange={(v) => setComissao((a) => ({ ...a, percentual: v }))} erro={formulario.erros.percentual} dica="Já vem do cadastro do corretor. Dá para ajustar só para esta venda." />
              <CampoValor rotulo="Valor extra combinado (R$)" valor={comissao.extra} onChange={(v) => setComissao((a) => ({ ...a, extra: v }))} erro={formulario.erros.extra} dica="Sempre um acréscimo à comissão." />
              <Campo rotulo="Motivo do extra" valor={comissao.motivo} onChange={(v) => setComissao((a) => ({ ...a, motivo: v }))} erro={formulario.erros.motivoDoExtra} />
            </>
          )}
          <ComissaoConta base={base} venda={venda} concluida={situacao === 'concluida'} />
          {contaDaComissao ? null : (
            <Botao pequeno rotulo="Salvar a comissão" variante="secundario" desabilitado={formulario.salvando} testID="salvar-comissao" onPress={() => {
              const percentual = interpretarNumero(comissao.percentual)
              const extra = interpretarNumero(comissao.extra)
              void formulario.executar(definirComissaoDaVenda(base, usuario.id, venda.id, { percentual: typeof percentual === 'number' ? percentual : null, extra: typeof extra === 'number' ? extra : 0, motivoDoExtra: comissao.motivo }), 'ficar')
            }} />
          )}
        </PainelRecolhivel>
      ) : null}

      <PainelRecolhivel titulo={venda.segundoComprador ? 'Compradores' : 'Cliente'} resumo={compradoresDaVenda(venda).map((item) => item.nome).join(' e ') || 'Preenchido junto com o contrato assinado'}>
        
        {compradoresDaVenda(venda).map((comprador) => (
          <Text key={comprador.cpf} style={estilos.detalhe}>{[comprador.nome, formatarCpf(comprador.cpf), comprador.telefone, comprador.email].filter(Boolean).join(' · ')}</Text>
        ))}
        {!venda.cliente ? <Faixa texto="Os dados do comprador são preenchidos junto com o contrato assinado, na etapa acima." /> : null}
        {venda.cliente && podeLancar ? (
          <View style={{ gap: 8 }}>
            {camposDoComprador}
            <Botao rotulo="Salvar os dados dos compradores" desabilitado={formulario.salvando} testID="salvar-cliente" onPress={() => void formulario.executar(salvarClienteDaVenda(base, usuario.id, venda.id, cliente, segundo), 'ficar')} />
          </View>
        ) : null}
      </PainelRecolhivel>

      <SecaoExtra base={base} venda={venda} podeLancar={podeLancar} admin={admin} preco={unidade.valorPedido} empresaPadraoId={credorPadraoDoExtra(base, obra)} />


      {podeLancar && aberta ? (
        <PainelRecolhivel titulo="O cliente desistiu?" resumo={'Registrar a desistência'}>
          
          <Campo rotulo="Motivo" valor={motivoDesistencia} onChange={setMotivoDesistencia} multilinha />
          <Botao pequeno rotulo="Registrar a desistência" variante="perigo" desabilitado={formulario.salvando} testID="desistir-venda" onPress={async () => {
            if (await confirmar('Registrar a desistência?', 'A unidade volta a ficar livre. O histórico desta tentativa fica guardado.', 'Registrar', 'Cancelar')) await formulario.executar(desistirDaVenda(base, usuario.id, venda.id, motivoDesistencia, relogio), 'ficar')
          }} />
        </PainelRecolhivel>
      ) : null}
    </View>
  )
}

type ParcelaEmEdicao = { vencimento: string; valor: string }

/** Valor extra combinado com o cliente, além da Caixa, em parcelas livres. Não entra no cálculo do RET. */
function SecaoExtra({ base, venda, podeLancar, admin, preco, empresaPadraoId }: { base: BaseDados; venda: VendaUnidade; podeLancar: boolean; admin: boolean; preco: number | null; empresaPadraoId: string | null }) {
  const diferenca = diferencaDaVenda(preco, venda.valorCaixa)
  const formulario = useFormulario()
  const { usuario } = formulario
  const extra = venda.extraDoCliente
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState(extra ? valorParaCampo(extra.valor) : '')
  const [quantidade, setQuantidade] = useState(extra ? String(extra.parcelas.length) : '')
  const [primeiro, setPrimeiro] = useState('')
  const [parcelas, setParcelas] = useState<ParcelaEmEdicao[]>(extra ? extra.parcelas.map((item) => ({ vencimento: formatarDataIso(item.vencimento), valor: valorParaCampo(item.valor) })) : [])
  const padraoDeVendas = configuracaoDeVendas(base)
  const padraoValido = empresaPadraoId && base.empresas.some((item) => item.id === empresaPadraoId && !item.inativa) ? empresaPadraoId : null
  const credorInicial = extra ? extra.credorId ?? padraoValido : padraoValido
  const contaUnica = (empresaId: string | null) => { const contas = base.empresas.find((item) => item.id === empresaId)?.contas ?? []; return contas.length === 1 ? contas[0]!.id : null }
  const [credorId, setCredorId] = useState<string | null>(credorInicial)
  const [contaId, setContaId] = useState<string | null>(extra ? extra.contaId ?? null : contaUnica(credorInicial))
  const jurosInicial = extra ? extra.jurosMensalPercentual : padraoDeVendas.jurosMensalPercentual
  const multaInicial = extra ? extra.multaPercentual : padraoDeVendas.multaPercentual
  const [juros, setJuros] = useState(jurosInicial != null ? formatarNumero(jurosInicial) : '')
  const [multa, setMulta] = useState(multaInicial != null ? formatarNumero(multaInicial) : '')
  const [avalista, setAvalista] = useState({ nome: extra?.avalista?.nome ?? '', cpf: extra?.avalista ? formatarCpf(extra.avalista.cpf) : '', telefone: extra?.avalista?.telefone ?? '', endereco: extra?.avalista?.endereco ?? '' })
  const [recebidaEm, setRecebidaEm] = useState(formatarDataIso(hojeIso()))
  const [motivoBaixa, setMotivoBaixa] = useState('')
  const [dataBaixa, setDataBaixa] = useState(formatarDataIso(hojeIso()))
  const [baixando, setBaixando] = useState(false)
  const [parcelaDaBaixa, setParcelaDaBaixa] = useState<string | null>(null)
  if (!usuario) return null

  function abrir() {
    setValor(extra ? valorParaCampo(extra.valor) : diferenca && diferenca > 0 ? valorParaCampo(diferenca) : '')
    setQuantidade(extra ? String(extra.parcelas.length) : '')
    setParcelas(extra ? extra.parcelas.map((item) => ({ vencimento: formatarDataIso(item.vencimento), valor: valorParaCampo(item.valor) })) : [])
    setEditando(true)
  }
  function gerar() {
    const total = interpretarNumero(valor)
    const n = Number(quantidade)
    const data = interpretarData(primeiro)
    if (typeof total !== 'number' || !(n >= 1) || typeof data !== 'string') {
      formulario.setErro('Informe o valor extra, a quantidade de parcelas e o primeiro vencimento para gerar as parcelas.')
      return
    }
    formulario.setErro(null)
    setParcelas(dividirEmParcelas(total, Math.floor(n), data).map((item) => ({ vencimento: formatarDataIso(item.vencimento), valor: valorParaCampo(item.valor) })))
  }
  const alterar = (indice: number, campo: keyof ParcelaEmEdicao, texto: string) => setParcelas((lista) => lista.map((item, i) => (i === indice ? { ...item, [campo]: texto } : item)))
  const soma = parcelas.reduce((total, item) => { const n = interpretarNumero(item.valor); return total + (typeof n === 'number' ? n : 0) }, 0)
  async function salvar() {
    const total = interpretarNumero(valor)
    const lista = parcelas.map((item) => { const n = interpretarNumero(item.valor); return { vencimento: item.vencimento, valor: typeof n === 'number' ? n : 0 } })
    const j = interpretarNumero(juros)
    const m = interpretarNumero(multa)
    const salvou = await formulario.executar(salvarExtraDoCliente(base, usuario!.id, venda.id, {
      valor: typeof total === 'number' ? total : 0, parcelas: lista, credorId, contaId,
      jurosMensalPercentual: typeof j === 'number' ? j : null, multaPercentual: typeof m === 'number' ? m : null, avalista,
    }, relogio), 'ficar')
    if (salvou) setEditando(false)
  }

  const contasDoCredor = base.empresas.find((item) => item.id === credorId)?.contas ?? []
  const contaEscolhida = contasDoCredor.find((item) => item.id === contaId)
  const seletores = (
    <>
      <Seletor rotulo="Credor (quem recebe)" valor={credorId} permitirVazio rotuloVazio="Escolher a empresa" opcoes={empresasAtivas(base).map((item) => ({ valor: item.id, rotulo: nomeDaEmpresa(item) }))} onChange={(valor) => { setCredorId(valor); setContaId(contaUnica(valor)) }} erro={formulario.erros.credorId} />
      {credorId ? (
        contasDoCredor.length === 0 ? (
          <Faixa tom="alerta" texto="Esta empresa não tem conta cadastrada. Cadastre em Financeiro > Empresas e contas, com o PIX." />
        ) : (
          <>
            {contasDoCredor.length > 1 ? <Text style={estilos.detalhe}>{`Esta empresa tem ${contasDoCredor.length} contas. Escolha qual vai no carnê e no contrato.`}</Text> : null}
            <Seletor rotulo="Escolher conta para recebimento" valor={contaId} permitirVazio rotuloVazio="Escolher a conta" opcoes={contasDoCredor.map((item) => ({ valor: item.id, rotulo: rotuloDaContaParaEscolher(item) }))} onChange={setContaId} erro={formulario.erros.contaId} />
            <Text style={estilos.detalhe}>Observação: a conta escolhida aparece no carnê e no contrato.</Text>
            {contaEscolhida ? <Text style={estilos.detalhe}>{`${descricaoDoBanco(contaEscolhida)}, agência ${contaEscolhida.agencia}, conta ${contaEscolhida.conta}${contaEscolhida.pix ? ` · PIX: ${contaEscolhida.pix}` : ' · sem PIX cadastrado'}`}</Text> : null}
          </>
        )
      ) : null}
    </>
  )
  return (
    <PainelRecolhivel titulo="Valor extra do cliente" resumo={extra ? `${formatarMoeda(extra.valor)} em ${extra.parcelas.length} ${extra.parcelas.length === 1 ? 'parcela' : 'parcelas'}` : 'Nenhum'}>
      
      <Text style={estilos.detalhe}>O que o cliente combinou pagar além da Caixa, em parcelas. Não entra no cálculo do RET.</Text>
      {diferenca !== null && preco ? (
        <Text style={estilos.detalhe}>{diferenca > 0 ? `Preço do apartamento ${formatarMoeda(preco)} menos Caixa ${formatarMoeda(venda.valorCaixa ?? 0)}: sobram ${formatarMoeda(diferenca)} para o cliente pagar à parte, se for combinado.` : 'A Caixa cobre o preço do apartamento: não há diferença para o cliente.'}</Text>
      ) : null}
      {!extra && !editando ? <Text style={estilos.detalhe}>Nenhum valor extra nesta venda. É opcional: a venda pode fechar só pelo valor da Caixa.</Text> : null}
      {extra && !editando ? (
        <View style={{ gap: 8 }}>
          <Text style={estilos.subtitulo}>{`${formatarMoeda(extra.valor)} em ${extra.parcelas.length} ${extra.parcelas.length === 1 ? 'parcela' : 'parcelas'} · recebido ${formatarMoeda(totalRecebidoDoExtra(extra))}${totalBaixadoDoExtra(extra) > 0 ? ` · baixado sem pagamento ${formatarMoeda(totalBaixadoDoExtra(extra))}` : ''}`}</Text>
          {parcelasDoExtraEmAtraso(extra, hojeIso()).length > 0 ? <Faixa tom="alerta" texto={`${parcelasDoExtraEmAtraso(extra, hojeIso()).length} parcela(s) em atraso.`} /> : null}
          {admin ? <CampoData rotulo="Data do recebimento" valor={recebidaEm} onChange={setRecebidaEm} erro={formulario.erros.recebidaEm} /> : null}
          {podeLancar ? (
            <View style={{ gap: 6 }}>
              {base.empresas.length === 0 ? <Faixa texto="Nenhuma empresa cadastrada. O administrador cadastra no menu Financeiro > Empresas e contas." /> : null}
              {seletores}
              <Botao pequeno rotulo="Salvar credor e conta" variante="secundario" desabilitado={formulario.salvando || (credorId === (extra.credorId ?? null) && contaId === (extra.contaId ?? null))} onPress={() => void formulario.executar(definirCredorDoExtra(base, usuario!.id, venda.id, { credorId, contaId }, relogio), 'ficar')} testID="salvar-credor-extra" />
            </View>
          ) : null}
          <PainelRecolhivel cartao titulo="Parcelas" resumo={`${extra.parcelas.filter((item) => item.recebidaEm).length} recebidas · ${extra.parcelas.filter((item) => item.baixa).length} baixadas · ${extra.parcelas.filter((item) => !item.recebidaEm && !item.baixa).length} a receber`} aberto>
          <Lista>
            {extra.parcelas.map((parcela, indice) => (
              <View key={parcela.id}>
              <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 4, borderTopWidth: indice === 0 ? 0 : 1, borderTopColor: tema.borda }}>
                {(() => {
                  const situacao = parcela.recebidaEm ? { texto: 'Recebida', cor: tema.sucesso, fundo: tema.sucessoFundo }
                    : parcela.baixa ? { texto: 'Baixada', cor: tema.apagado, fundo: tema.suave }
                    : parcela.vencimento < hojeIso() ? { texto: 'Vencida', cor: tema.perigo, fundo: tema.perigoFundo }
                    : { texto: 'A receber', cor: tema.info, fundo: tema.infoFundo }
                  return (
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={[estilos.subtitulo, { flex: 1 }]}>{`${parcela.numero}ª parcela · ${formatarMoeda(parcela.valor)}`}</Text>
                      <View style={{ backgroundColor: situacao.fundo, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}>
                        <Text style={{ color: situacao.cor, fontWeight: '700', fontSize: 12 }}>{situacao.texto}</Text>
                      </View>
                    </View>
                  )
                })()}
                {[
                  `Vencimento: ${formatarDataIso(parcela.vencimento)}`,
                  parcela.recebidaEm ? `Recebida em ${formatarDataIso(parcela.recebidaEm)}` : '',
                  parcela.baixa ? `Baixada sem pagamento em ${formatarDataIso(parcela.baixa.em)}\nMotivo: ${parcela.baixa.motivo}` : '',
                ].filter(Boolean).map((linha) => <Text key={linha} style={estilos.detalhe}>{linha}</Text>)}
                {admin ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                    {parcela.baixa ? (
                      <Botao pequeno rotulo="Desfazer baixa" variante="fantasma" desabilitado={formulario.salvando} onPress={() => void formulario.executar(baixarParcelaDoExtra(base, usuario.id, venda.id, parcela.id, null), 'ficar')} />
                    ) : (
                      <>
                        <Botao pequeno rotulo={parcela.recebidaEm ? 'Desfazer' : 'Recebida'} variante={parcela.recebidaEm ? 'fantasma' : 'secundario'} desabilitado={formulario.salvando} onPress={() => void formulario.executar(receberParcelaDoExtra(base, usuario.id, venda.id, parcela.id, parcela.recebidaEm ? null : recebidaEm), 'ficar')} />
                        {parcela.recebidaEm ? null : <Botao pequeno rotulo="Baixar" variante="secundario" desabilitado={formulario.salvando} onPress={() => { setParcelaDaBaixa(parcela.id); setBaixando(true) }} testID={`baixar-${parcela.numero}`} />}
                      </>
                    )}
                  </View>
                ) : null}
              </View>
              {baixando && parcelaDaBaixa === parcela.id ? (
                <View style={{ gap: 8, padding: 10, backgroundColor: tema.fundo }}>
                  <Text style={estilos.subtitulo}>{`Baixa sem pagamento da ${parcela.numero}ª parcela`}</Text>
                  <Text style={estilos.detalhe}>A parcela inteira deixa de ser cobrada e fica registrada com o motivo.</Text>
                  <CampoData rotulo="Data da baixa" valor={dataBaixa} onChange={setDataBaixa} erro={formulario.erros.recebidaEm} />
                  <Campo rotulo="Motivo" valor={motivoBaixa} onChange={setMotivoBaixa} erro={formulario.erros.motivoBaixa} dica="Por que esta parcela deixa de ser cobrada?" multilinha />
                  <Botao rotulo="Confirmar baixa" desabilitado={formulario.salvando} testID="confirmar-baixa" onPress={async () => {
                    const salvou = await formulario.executar(baixarParcelaDoExtra(base, usuario.id, venda.id, parcela.id, { data: dataBaixa, motivo: motivoBaixa }), 'ficar')
                    if (salvou) { setMotivoBaixa(''); setParcelaDaBaixa(null); setBaixando(false) }
                  }} />
                  <Botao pequeno rotulo="Cancelar" variante="fantasma" onPress={() => { setBaixando(false); setParcelaDaBaixa(null); setMotivoBaixa('') }} />
                </View>
              ) : null}
              </View>
            ))}
          </Lista>
          </PainelRecolhivel>
          <Text style={estilos.detalhe}>{[extra.credor ? `Credor: ${extra.credor}` : '', extra.contaDeDestino ? `Conta: ${extra.contaDeDestino}` : '', extra.jurosMensalPercentual != null ? `Juros: ${formatarNumero(extra.jurosMensalPercentual)}% ao mês` : '', extra.multaPercentual != null ? `Multa: ${formatarNumero(extra.multaPercentual)}%` : '', extra.avalista ? `Avalista: ${extra.avalista.nome}` : 'Sem avalista'].filter(Boolean).join(' · ')}</Text>
          {podeLancar ? (
            <View style={{ gap: 6 }}>
              <Botao pequeno rotulo="Editar o valor extra" variante="secundario" onPress={abrir} testID="editar-extra" />
              <Botao pequeno rotulo="Remover o valor extra" variante="fantasma" desabilitado={formulario.salvando} onPress={async () => { if (await confirmar('Remover o valor extra?', 'As parcelas deste cliente serão apagadas.', 'Remover', 'Cancelar')) await formulario.executar(removerExtraDoCliente(base, usuario.id, venda.id), 'ficar') }} />
            </View>
          ) : null}
        </View>
      ) : null}
      {!extra && !editando && podeLancar ? <Botao pequeno rotulo="Incluir valor extra" variante="secundario" onPress={abrir} testID="incluir-extra" /> : null}
      {editando ? (
        <View style={{ gap: 8 }}>
          {base.empresas.length === 0 ? <Faixa texto="Nenhuma empresa cadastrada. O administrador cadastra no menu Financeiro > Empresas e contas." /> : null}
          {seletores}
          <CampoValor rotulo="Valor extra (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valorExtra} />
          <Campo rotulo="Quantidade de parcelas" valor={quantidade} onChange={(v) => setQuantidade(v.replace(/\D/g, ''))} teclado="number-pad" />
          <CampoData rotulo="Primeiro vencimento" valor={primeiro} onChange={setPrimeiro} />
          <Botao pequeno rotulo="Gerar parcelas iguais" variante="secundario" onPress={gerar} testID="gerar-parcelas" />
          {parcelas.length > 0 ? (
            <View style={{ gap: 4 }}>
              <View style={estilos.parcelaLinha}>
                <Text style={[estilos.detalhe, { width: 26 }]}>Nº</Text>
                <Text style={[estilos.detalhe, { flex: 1 }]}>Vencimento</Text>
                <Text style={[estilos.detalhe, { flex: 1 }]}>Valor (R$)</Text>
              </View>
              {parcelas.map((parcela, indice) => (
                <View key={indice} style={estilos.parcelaLinha}>
                  <Text style={[estilos.valor, { width: 26 }]}>{indice + 1}</Text>
                  <View style={{ flex: 1 }}><CampoData rotulo={`Vencimento da parcela ${indice + 1}`} valor={parcela.vencimento} onChange={(v) => alterar(indice, 'vencimento', v)} celula /></View>
                  <View style={{ flex: 1 }}><CampoValor rotulo={`Valor da parcela ${indice + 1}`} valor={parcela.valor} onChange={(v) => alterar(indice, 'valor', v)} celula /></View>
                </View>
              ))}
              {Object.entries(formulario.erros).filter(([chave]) => /^parcela\d+/.test(chave)).slice(0, 3).map(([chave, texto]) => (
                <Text key={chave} style={{ color: tema.perigo, fontSize: 12 }}>{`Parcela ${Number(chave.match(/\d+/)![0]) + 1}: ${texto}`}</Text>
              ))}
            </View>
          ) : null}
          {parcelas.length > 0 ? <Text style={estilos.detalhe}>{`Soma das parcelas: ${formatarMoeda(soma)}`}</Text> : null}
          {admin ? (
            <>
              <CampoDecimal rotulo="Juros por atraso (% ao mês)" valor={juros} onChange={setJuros} erro={formulario.erros.juros} />
              <CampoDecimal rotulo="Multa por atraso (%)" valor={multa} onChange={setMulta} erro={formulario.erros.multa} />
            </>
          ) : <Text style={estilos.detalhe}>{`Juros e multa por atraso: ${juros ? `${juros}% ao mês` : 'não definido'} · ${multa ? `${multa}%` : 'não definida'} (padrão das vendas, ajustado só pelo administrador).`}</Text>}
          <Text style={estilos.subtitulo}>Avalista (opcional)</Text>
          <Campo rotulo="Nome" valor={avalista.nome} onChange={(v) => setAvalista((a) => ({ ...a, nome: v }))} erro={formulario.erros.avalistaNome} />
          <Campo rotulo="CPF" valor={avalista.cpf} onChange={(v) => setAvalista((a) => ({ ...a, cpf: formatarCpf(v) }))} teclado="number-pad" erro={formulario.erros.avalistaCpf} />
          <Campo rotulo="Telefone" valor={avalista.telefone} onChange={(v) => setAvalista((a) => ({ ...a, telefone: formatarTelefone(v) }))} teclado="phone-pad" erro={formulario.erros.avalistaTelefone} />
          <Campo rotulo="Endereço" valor={avalista.endereco} onChange={(v) => setAvalista((a) => ({ ...a, endereco: v }))} />
          <Botao rotulo="Salvar o valor extra" desabilitado={formulario.salvando} onPress={() => void salvar()} testID="salvar-extra" />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEditando(false)} />
        </View>
      ) : null}
      <AvisoDoErro texto={formulario.erro} />
    </PainelRecolhivel>
  )
}

/** Gera a conta a pagar da comissão (percentual mais extra). Com a venda concluída é o caminho normal; antes, só como adiantamento. */
function ComissaoConta({ base, venda, concluida }: { base: BaseDados; venda: VendaUnidade; concluida: boolean }) {
  const formulario = useFormulario()
  const { usuario } = formulario
  const [vencimento, setVencimento] = useState('')
  if (!usuario) return null
  const conta = venda.comissaoDespesaId ? base.despesas.find((item) => item.id === venda.comissaoDespesaId) : undefined
  if (conta) {
    return <Faixa texto={`Conta da comissão gerada: ${formatarMoeda(conta.valor)}, ${conta.situacao === 'a_pagar' ? `vence em ${formatarDataIso(conta.vencimento ?? conta.data)}` : `paga em ${formatarDataIso(conta.data)}`}${venda.comissaoAdiantada ? ` · ${AVISO_ADIANTAMENTO}` : ''}.`} />
  }
  async function gerar(adiantamento: boolean) {
    if (adiantamento && !(await confirmar('Pagar a comissão antes do depósito da Caixa?', 'É uma exceção. A conta fica marcada como "pagamento antes do depósito da Caixa".', 'Gerar mesmo assim', 'Cancelar'))) return
    await formulario.executar(gerarContaDaComissao(base, usuario!.id, venda.id, { vencimento, adiantamento }, relogio), 'ficar')
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={estilos.subtitulo}>Conta a pagar da comissão</Text>
      <Text style={estilos.detalhe}>{concluida ? 'A Caixa já depositou: a comissão está liberada.' : 'A comissão só é liberada depois que a Caixa deposita.'}</Text>
      <CampoData rotulo="Vencimento" valor={vencimento} onChange={setVencimento} erro={formulario.erros.vencimento} />
      {concluida ? (
        <Botao pequeno rotulo="Gerar a conta a pagar da comissão" variante="secundario" desabilitado={formulario.salvando} testID="gerar-conta-comissao" onPress={() => void gerar(false)} />
      ) : (
        <Botao pequeno rotulo="Adiantar a comissão (exceção)" variante="fantasma" desabilitado={formulario.salvando} testID="adiantar-comissao" onPress={() => void gerar(true)} />
      )}
      <AvisoDoErro texto={formulario.erro} />
    </View>
  )
}

/** Custos de um apartamento ou, sem `unidade`, os de venda da obra toda. */
function SecaoCustos({ base, obraId, unidade, podeLancar }: { base: BaseDados; obraId: string; unidade?: Unidade; podeLancar: boolean }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { usuario } = formulario
  const [categoriaId, setCategoriaId] = useState<string | null>(null)
  const [valor, setValor] = useState('')
  const [vencimento, setVencimento] = useState('')
  const [detalhe, setDetalhe] = useState('')
  const [guia, setGuia] = useState<ArquivoRevisao[]>([])
  const [comprovante, setComprovante] = useState<ArquivoRevisao[]>([])
  const [jaPago, setJaPago] = useState<boolean | null>(null)
  const [ajuda, setAjuda] = useState(false)
  const [verPagos, setVerPagos] = useState(false)
  const [confirmacao, setConfirmacao] = useState('')
  const [dataPagamento, setDataPagamento] = useState(formatarDataIso(hojeIso()))
  if (!usuario) return null
  const admin = ehAdministrador(base, usuario.id)
  const categorias = unidade ? categoriasDeCustoDaVenda(base) : categoriasDeVendaGerais(base)
  const custos = unidade ? custosDaUnidade(base, unidade.id) : custosGeraisDeVenda(base, obraId)
  const totalDosCustos = Math.round(custos.reduce((soma, conta) => soma + conta.valor, 0) * 100) / 100
  const pendentes = custos.filter((conta) => conta.situacao === 'a_pagar')
  const pagos = custos.filter((conta) => conta.situacao !== 'a_pagar')
  const listaDeCustos = (contas: typeof custos) => (
    <View style={{ gap: 6 }}>
      {contas.map((conta) => (
        <Pressable key={conta.id} accessibilityRole="button" onPress={() => router.push(`/andamento/${obraId}/despesas/${conta.id}`)} style={({ pressed }) => [estilos.dado, pressed && { opacity: 0.7 }]}>
          <View style={{ flex: 1 }}>
            <Text style={ficha.texto}>{conta.descricao}</Text>
            <Text style={ficha.detalhe}>{`${conta.situacao === 'a_pagar' ? `A pagar · vence em ${formatarDataIso(conta.vencimento ?? conta.data)}` : `Paga em ${formatarDataIso(conta.data)}`}${conta.observacao ? ` · ${conta.observacao}` : ''}`}</Text>
          </View>
          <Text style={ficha.valor}>{formatarMoeda(conta.valor)}</Text>
        </Pressable>
      ))}
      {contas.flatMap((conta) => conta.anexos.map((anexo) => (
        <Pressable key={anexo.id} accessibilityRole="button" onPress={() => router.push(`/andamento/${obraId}/despesas/anexo/${anexo.id}`)}>
          <Text style={estilos.detalhe} numberOfLines={1}>{`${anexo.tipoDoc === 'guia' ? 'Guia' : anexo.tipoDoc === 'comprovante' ? 'Comprovante' : 'Anexo'} · ${conta.descricao} · ${anexo.nomeArquivo}`}</Text>
        </Pressable>
      )))}
    </View>
  )
  async function lancar() {
    const n = interpretarNumero(valor)
    const salvou = await formulario.executar(lancarCustoDaVenda(base, usuario!.id, unidade ? unidade.id : { obraId }, { categoriaId: categoriaId ?? '', valor: typeof n === 'number' ? n : 0, vencimento, detalhe, guia, comprovante, jaPago: admin ? jaPago : false, dataPagamento }, relogio), 'ficar')
    if (salvou) {
      const nomeDoTipo = categorias.find((item) => item.id === categoriaId)?.nome ?? 'Custo'
      const pago = admin && jaPago === true
      setConfirmacao(`${pago ? '✓ Pagamento registrado' : '✓ Conta a pagar lançada'}: ${nomeDoTipo}, ${formatarMoeda(typeof n === 'number' ? n : 0)}.${pago ? ' Ele está na lista "Já pagos", logo abaixo.' : ' Ele está na lista "A pagar", logo abaixo.'}`)
      if (pago) setVerPagos(true)
      setCategoriaId(null); setValor(''); setVencimento(''); setDetalhe(''); setGuia([]); setComprovante([]); setJaPago(null) }
  }
  return (
    <ParteDaFicha titulo={unidade ? 'Custos da venda' : 'Custos gerais de venda'} direita={custos.length > 0 ? formatarMoeda(totalDosCustos) : undefined}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: ajuda }} onPress={() => setAjuda((v) => !v)} hitSlop={8} testID="ajuda-custos">
        <Text style={estilos.linkAjuda}>{ajuda ? 'Esconder explicação ▴' : unidade ? 'O que são os custos da venda? ▾' : 'O que entra aqui? ▾'}</Text>
      </Pressable>
      {ajuda ? <Text style={estilos.detalhe}>{unidade ? 'ITBI, cartório e taxas da Caixa deste apartamento. Cada custo fica ligado à obra e à unidade.' : 'Gastos de venda da obra toda, que não são de um apartamento, como placa e anúncio. Novos tipos são criados em Categorias de despesa, no grupo Custos de vendas.'} Se ainda vai pagar, vira conta a pagar; se já pagou, entra como pago, e o comprovante pode ser anexado agora ou depois.</Text> : null}
      {podeLancar && admin ? (
        categorias.length === 0 ? <Faixa texto="Faltam as categorias de Vendas. O administrador cria em Categorias de despesa, no botão Incluir os grupos de Vendas e Terreno." /> : (
          <View style={{ gap: 8 }}>
            <Seletor rotulo="Tipo do custo" valor={categoriaId} permitirVazio rotuloVazio="Escolha o tipo" opcoes={categorias.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={setCategoriaId} erro={formulario.erros.categoriaId} />
            <CampoValor rotulo="Valor (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valor} />
            {admin ? (
              <View style={{ gap: 6 }}>
                <Text style={estilos.subtitulo}>Este custo já foi pago?</Text>
                <View style={estilos.linha}>
                  <View style={{ flex: 1, flexBasis: 0 }}><Botao rotulo="Já paguei" variante={jaPago === true ? 'primario' : 'secundario'} onPress={() => { setJaPago(true); setConfirmacao('') }} testID="custo-ja-paguei" /></View>
                  <View style={{ flex: 1, flexBasis: 0 }}><Botao rotulo="A pagar" variante={jaPago === false ? 'primario' : 'secundario'} onPress={() => { setJaPago(false); setConfirmacao('') }} testID="custo-vou-pagar" /></View>
                </View>
                {jaPago === null ? <Text style={estilos.detalhe}>Escolha uma das duas opções para continuar.</Text> : null}
                {formulario.erros.situacao ? <Faixa tom="erro" texto={formulario.erros.situacao} /> : null}
              </View>
            ) : null}
            {jaPago === true && admin ? (
              <CampoData rotulo="Data do pagamento" valor={dataPagamento} onChange={setDataPagamento} erro={formulario.erros.dataPagamento} />
            ) : (
              <CampoData rotulo="Vencimento" valor={vencimento} onChange={setVencimento} erro={formulario.erros.vencimento} />
            )}
            <Campo rotulo="Detalhe (opcional)" valor={detalhe} onChange={setDetalhe} />
            <Text style={estilos.subtitulo}>Guia ou boleto (opcional)</Text>
            {guia.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setGuia(guia.filter((_, j) => j !== i))} />)}
            <EscolherAnexo aoEscolher={(arquivos) => setGuia([...guia, ...arquivos])} desabilitado={formulario.salvando} />
            {jaPago === true && admin ? (
              <>
                <Text style={estilos.subtitulo}>Comprovante do pagamento (opcional; pode ser o print)</Text>
                {comprovante.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setComprovante(comprovante.filter((_, j) => j !== i))} />)}
                <EscolherAnexo aoEscolher={(arquivos) => setComprovante([...comprovante, ...arquivos])} desabilitado={formulario.salvando} />
              </>
            ) : null}
            <Botao rotulo={jaPago === null && admin ? 'Escolha se já pagou' : jaPago && admin ? 'Lançar custo pago' : 'Lançar conta a pagar'} desabilitado={formulario.salvando} testID="lancar-custo" onPress={() => void lancar()} />
            {confirmacao ? <Faixa texto={confirmacao} /> : null}
          </View>
        )
      ) : null}
      {custos.length === 0 ? <Text style={estilos.detalhe}>Nenhum custo lançado ainda.</Text> : null}
      {pendentes.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text style={estilos.subtitulo}>{`A pagar (${pendentes.length})`}</Text>
          {listaDeCustos(pendentes)}
        </View>
      ) : null}
      {pagos.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: verPagos }} onPress={() => setVerPagos((v) => !v)} hitSlop={8} testID="ver-custos-pagos">
            <Text style={estilos.subtitulo}>{`Já pagos (${pagos.length}) ${verPagos ? '▴' : '▾'}`}</Text>
          </Pressable>
          {verPagos ? listaDeCustos(pagos) : null}
        </View>
      ) : null}
      <AvisoDoErro texto={formulario.erro} />
    </ParteDaFicha>
  )
}

function Historico({ base, unidadeId }: { base: BaseDados; unidadeId: string }) {
  const lista = desistenciasDaUnidade(base, unidadeId)
  if (lista.length === 0) return null
  return (
    <ParteDaFicha titulo="Tentativas anteriores">
      {lista.map((item) => (
        <Text key={item.id} style={estilos.detalhe}>{`${item.interessado} · corretor ${nomeDoCorretor(base, item.corretorId) || '—'} · desistiu em ${formatarDataIso(item.desistiuEm)}${item.motivoDaDesistencia ? `: ${item.motivoDaDesistencia}` : ''}`}</Text>
      ))}
    </ParteDaFicha>
  )
}

/** Abre um anexo do laudo ou da venda. */
export function VerAnexoDeVenda({ obraId, anexoId }: { obraId: string; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const anexo = [...base.laudosUnidade.filter((item) => item.obraId === obraId).flatMap((item) => item.anexos), ...base.matriculasUnidade.filter((item) => item.obraId === obraId).flatMap((item) => item.anexos), ...base.vendasUnidade.filter((item) => item.obraId === obraId).flatMap((item) => item.anexos)].find((item) => item.id === anexoId)
  return <VisorDeAnexo anexo={anexo} subtitulo="Vendas" permitido={Boolean(anexo) && podeVerVendas(base, usuario.id, obraId)} />
}

const estilos = estilosDoTema(() => ({
  totais: { flexDirection: 'row', backgroundColor: tema.branco, borderBottomWidth: 1, borderBottomColor: tema.fio },
  total: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 2, alignItems: 'center', gap: 2 },
  totalSeparado: { borderLeftWidth: 1, borderLeftColor: tema.fio },
  configuracoes: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 12 },
  abrirUnidade: { color: tema.douradoTexto, fontSize: 22 },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 22 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  linha: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  painel: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 10 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  subtitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  dado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: tema.fio },
  filtros: { paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  documentos: { paddingLeft: 12 },
  numeroDaUnidade: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, fontVariant: ['tabular-nums'] },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  destaque: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  passo: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  passoMarca: { ...tipografia.titulo, color: tema.apagado, fontSize: 15, width: 16, textAlign: 'center' },
  cabecalhoRecolhivel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rotuloResumo: { ...tipografia.texto, color: tema.apagado, fontSize: 12, textAlign: 'center' },
  seta: { color: tema.douradoTexto, fontSize: 20 },
  linkAjuda: { ...tipografia.texto, color: tema.apagado, fontSize: 13, textDecorationLine: 'underline' },
  abas: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, backgroundColor: tema.branco, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { minHeight: 42, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaAtiva: { borderBottomColor: tema.primaria },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  abaTextoAtivo: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  parcelaLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  etapa: { gap: 2, borderLeftWidth: 3, borderLeftColor: tema.primaria, paddingLeft: 10 },
}))
