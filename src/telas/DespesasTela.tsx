import { useBaseDaEmpresa, useEmpresaDoLancamento, useNomeDaEmpresaEscolhida } from '@/telas/SeletorDeEmpresa'
import { semAdministrativoDeOutraEmpresa } from '@/domain/empresaEscolhida'
import { CampoContaPagadora } from '@/telas/CampoContaPagadora'
import { comContaPagadora } from '@/domain/contaPagadora'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { atendimentosDaObra } from '@/domain/posObra'
import { AbasDeDespesas } from '@/telas/AbasDeDespesas'
import { useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, View } from 'react-native'
import { categoriasParaLancar, gruposOrdenados } from '@/domain/categoriasDespesa'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, formatarNumero, mascararValor } from '@/domain/datas'
import { ehCustoDeVenda, ehCategoriaDeVenda, semCustosDeVenda } from '@/domain/custosDeVenda'
import { diasParaOPrazo } from '@/domain/empreitadas'
import {
  anexarADespesa, contaAPagar, definirLimiteMensal, definirVisaoDasContas, limiteMensalDoEngenheiro, reembolsoPendente, usadoNoMes, destaqueDaConta, podeVerContaAPagar, visaoDasContas, type VisaoDasContas, despesasDaObra, dispensarComprovante, excluirDespesa, filtrarDespesas, podeCorrigirDespesaEm, podeLancarDespesaEm, podeVerDespesasEm,
  mesDaDespesa, mesesComDespesa, textoDoVencimento, nomeDoMes, removerAnexoDaDespesa, salvarDespesa, somarMeses, ultimaDaCategoria, despesaDoMesNaCategoria, nomesDeDiaria, diariaDePosObra, ehDiaria, ID_CATEGORIA_DIARIAS, type FiltroDeDespesas,
} from '@/domain/despesas'
import { ID_CATEGORIA_MATERIAL_AVULSO } from '@/domain/materialAvulso'
import { itensDoMenuDaObra } from '@/domain/menu'
import { materiaisOrdenados, rotuloDoDestino } from '@/domain/pedidos'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis } from '@/domain/permissoes'
import type { ArquivoRevisao, BaseDados, CategoriaDespesa, Despesa, DestinoPedido } from '@/domain/tipos'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { NovaCategoria } from '@/telas/NovaCategoria'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoQuantidade, CampoValor, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta, Filtros } from '@/ui/lista'
import { Quadro, Secao } from '@/ui/quadro'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

const valorParaCampo = (valor: number) => mascararValor(String(Math.round(valor * 100)))

type LinhaDeMaterial = { materialId: string | null; quantidade: number; valor: string; destino: string | null }
const LINHA_VAZIA: LinhaDeMaterial = { materialId: null, quantidade: 0, valor: '', destino: null }
const chaveDoDestino = (destino: DestinoPedido) => (destino.tipo === 'etapa' ? `etapa:${destino.etapaId}` : destino.tipo)
const destinoDaChave = (chave: string | null): DestinoPedido | null =>
  chave === 'estoque' ? { tipo: 'estoque' } : chave === 'pos_obra' ? { tipo: 'pos_obra' } : chave?.startsWith('etapa:') ? { tipo: 'etapa', etapaId: chave.slice(6) } : null

/** Formulário de despesa: serve para lançar (com anexos) e para o administrador corrigir. */
function FormularioDespesa({ base, obraId, despesa, doAtendimento, aoConcluir, aoCancelar }: { base: BaseDados; obraId: string | null; despesa?: Despesa; /** Lançamento aberto a partir de um atendimento de pós-obra: vem sugerido como mão de obra, e tudo pode ser trocado. */ doAtendimento?: string | null; aoConcluir: (id: string) => void; aoCancelar: () => void }) {
  const formulario = useFormulario()
  const usuario = formulario.usuario
  const router = useRouter()
  // O engenheiro só lança o que pagou do próprio bolso: não há o que perguntar.
  const soDoBolso = !despesa && Boolean(obraId && usuario) && !podeCorrigirDespesaEm(base, usuario!.id, obraId)
  const [materiais, setMateriais] = useState<LinhaDeMaterial[]>(despesa?.materiais?.map((item) => ({ materialId: item.materialId, quantidade: item.quantidade, valor: valorParaCampo(item.valor), destino: chaveDoDestino(item.destino) })) ?? [LINHA_VAZIA])
  const sugerida = doAtendimento ? base.categoriasDespesa.find((item) => item.id === ID_CATEGORIA_DIARIAS) : undefined
  const [categoriaId, setCategoriaId] = useState<string | null>(despesa?.categoriaId ?? sugerida?.id ?? null)
  const [grupoEscolhido, setGrupoEscolhido] = useState<string | null>(base.categoriasDespesa.find((item) => item.id === despesa?.categoriaId)?.grupoId ?? sugerida?.grupoId ?? null)
  const [comDetalhe, setComDetalhe] = useState(Boolean(despesa?.detalhe ?? despesa?.descricao))
  const [comObservacao, setComObservacao] = useState(Boolean(despesa?.observacao))
  const [descricao, setDescricao] = useState(despesa ? (despesa.detalhe ?? despesa.descricao) : '')
  // Sem escolha do mês, ele acompanha a data da despesa.
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(despesa ? mesDaDespesa(despesa) : null)
  const [valor, setValor] = useState(despesa ? valorParaCampo(despesa.valor) : '')
  const [data, setData] = useState(despesa && !contaAPagar(despesa) ? formatarDataIso(despesa.data) : '')
  const [aPagar, setAPagar] = useState(despesa ? contaAPagar(despesa) : false)
  // Ao lançar, nada vem marcado: quem lança tem de dizer se já pagou ou se é a pagar, para não registrar como paga uma conta que não foi.
  const [situacaoEscolhida, setSituacaoEscolhida] = useState(Boolean(despesa) || soDoBolso)
  const [pagoPeloEngenheiro, setPagoPeloEngenheiro] = useState(Boolean(despesa?.pagoPorEngenheiro) || soDoBolso)
  const [pagadorId, setPagadorId] = useState<string | null>(despesa?.pagoPorEngenheiro?.id ?? null)
  const [vencimento, setVencimento] = useState(despesa?.vencimento ? formatarDataIso(despesa.vencimento) : '')
  const [contaId, setContaId] = useState<string | null>(despesa?.contaPagaId ?? null)
  // Sem obra, a despesa é da empresa escolhida na tela inicial; na correção dá para trocar.
  const dona = useEmpresaDoLancamento(despesa)
  const daDona = obraId || !dona.empresaId ? base : semAdministrativoDeOutraEmpresa(base, dona.empresaId)
  const [parcelas, setParcelas] = useState('1')
  const [linhasDeParcela, setLinhasDeParcela] = useState<{ vencimento: string; valor: string }[]>([])
  const [recebedor, setRecebedor] = useState(despesa?.recebedor ?? '')
  const [etapaId, setEtapaId] = useState<string | null>(despesa?.etapaId ?? null)
  const [atendimentoId, setAtendimentoId] = useState<string | null>(despesa?.atendimentoId ?? doAtendimento ?? null)
  const [observacao, setObservacao] = useState(despesa?.observacao ?? '')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  const escolherCriada = useCallback((categoria: CategoriaDespesa) => { setGrupoEscolhido(categoria.grupoId); setCategoriaId(categoria.id) }, [])
  if (!usuario) return null
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const atendimentosPosObra = obraId ? atendimentosDaObra(base, obraId) : []
  const diaria = Boolean(obraId) && categoriaId === ID_CATEGORIA_DIARIAS
  const jaReceberam = diaria && obraId ? nomesDeDiaria(base, obraId) : []
  const diariaSemEtapa = Boolean(diaria && obraId && diariaDePosObra(base, obraId, atendimentoId, despesa))
  const grupos = gruposOrdenados(base)
  // Custo de venda se lança em Vendas. Só quem corrige um já lançado continua vendo o grupo.
  const lancaveis = categoriasParaLancar(base, obraId ? 'obra' : 'empresa').filter((item) => !obraId || (despesa && ehCustoDeVenda(base, despesa)) || !ehCategoriaDeVenda(base, item.categoria.id))
  const opcoesGrupo = grupos.filter((grupo) => lancaveis.some((item) => item.grupo.id === grupo.id) || grupo.id === grupoEscolhido).map((grupo) => ({ valor: grupo.id, rotulo: grupo.nome }))
  const opcoesCategoria = lancaveis.filter((item) => item.grupo.id === grupoEscolhido).map(({ categoria }) => ({ valor: categoria.id, rotulo: categoria.nome }))
  if (despesa && grupoEscolhido === base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)?.grupoId && !opcoesCategoria.some((item) => item.valor === despesa.categoriaId)) {
    const atual = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)
    if (atual) opcoesCategoria.push({ valor: atual.id, rotulo: atual.nome })
  }

  const podeContaAPagar = podeLancarDespesaEm(base, usuario.id, obraId)
  const precisaEscolher = !despesa && podeContaAPagar && !situacaoEscolhida
  const ehAdmin = podeCorrigirDespesaEm(base, usuario.id, obraId)
  const engenheirosDaObra = obraId ? base.usuarios.filter((item) => !item.administradorGeral && item.obraIds.includes(obraId)).map((item) => ({ valor: item.id, rotulo: item.nome })) : []
  const diaPago = interpretarData(data)
  const mesDoPagamento = diaPago && diaPago !== 'invalida' ? diaPago.slice(0, 7) : relogio.agora().slice(0, 7)
  const limiteDoMes = obraId ? limiteMensalDoEngenheiro(base, obraId) : 0
  const usadoDoMes = obraId ? usadoNoMes(base, obraId, usuario.id, mesDoPagamento) : 0
  const quantidadeDeParcelas = Number(parcelas) || 1
  const comMateriais = Boolean(obraId) && !despesa?.unidadeId && categoriaId === ID_CATEGORIA_MATERIAL_AVULSO && (!despesa || Boolean(despesa.materiais))
  const varias = !despesa && aPagar && !comMateriais && quantidadeDeParcelas > 1
  const obraConcluida = ['OBRA CONCLUÍDA', 'EMPREENDIMENTO FINALIZADO'].includes(base.obras.find((item) => item.id === obraId)?.status ?? '')
  const noPosObra = despesa ? Boolean(despesa.posObra) : obraConcluida
  const opcoesDeDestino = noPosObra ? [{ valor: 'pos_obra', rotulo: 'Pós-obra' }] : [{ valor: 'estoque', rotulo: 'Estoque da obra' }, ...etapas.map((item) => ({ valor: `etapa:${item.id}`, rotulo: `Etapa: ${item.nome}` }))]
  const opcoesDeMaterial = materiaisOrdenados(base).filter((item) => !item.inativo || materiais.some((linha) => linha.materialId === item.id)).map((item) => ({ valor: item.id, rotulo: `${item.nome} (${item.unidade.toLowerCase()})` }))
  const numeroDe = (texto: string) => { const n = interpretarNumero(texto); return typeof n === 'number' ? n : 0 }
  const totalDosMateriais = Math.round(materiais.reduce((soma, linha) => soma + numeroDe(linha.valor), 0) * 100) / 100
  const mudarMaterial = (indice: number, mudanca: Partial<LinhaDeMaterial>) => setMateriais((atual) => atual.map((linha, i) => (i === indice ? { ...linha, ...mudanca } : linha)))

  const totalDigitado = interpretarNumero(valor)
  const somaDasParcelas = Math.round(linhasDeParcela.reduce((total, linha) => { const n = interpretarNumero(linha.valor); return total + (typeof n === 'number' ? n : 0) }, 0) * 100) / 100
  const totalNumero = typeof totalDigitado === 'number' ? totalDigitado : 0
  const diferenca = Math.round((totalNumero - somaDasParcelas) * 100) / 100
  const conferencia = totalNumero <= 0
    ? { bate: false, texto: 'Informe o valor total acima para conferir a soma das parcelas.' }
    : diferenca === 0
      ? { bate: true, texto: `Soma das parcelas: ${formatarMoeda(somaDasParcelas)}. Confere com o valor total.` }
      : diferenca > 0
        ? { bate: false, texto: `Soma das parcelas: ${formatarMoeda(somaDasParcelas)} de ${formatarMoeda(totalNumero)}. Faltam ${formatarMoeda(diferenca)}.` }
        : { bate: false, texto: `Soma das parcelas: ${formatarMoeda(somaDasParcelas)} de ${formatarMoeda(totalNumero)}. Passou ${formatarMoeda(-diferenca)}.` }

  function mudarParcelas(texto: string) {
    const limpo = texto.replace(/\D/g, '').slice(0, 2)
    setParcelas(limpo)
    const n = Math.min(Number(limpo) || 1, 60)
    setLinhasDeParcela((atual) => Array.from({ length: n }, (_, i) => atual[i] ?? { vencimento: '', valor: '' }))
  }
  function mudarLinha(indice: number, campo: 'vencimento' | 'valor', texto: string) {
    setLinhasDeParcela((atual) => atual.map((linha, i) => (i === indice ? { ...linha, [campo]: texto } : linha)))
  }
  const diaDigitado = interpretarData(aPagar ? vencimento : data)
  const mesDaData = diaDigitado && diaDigitado !== 'invalida' ? diaDigitado.slice(0, 7) : relogio.agora().slice(0, 7)
  const mes = mesEscolhido ?? mesDaData
  const anterior = !despesa && categoriaId && !comMateriais ? ultimaDaCategoria(daDona, obraId, categoriaId) : null

  function repetirAnterior() {
    if (!anterior) return
    setValor(valorParaCampo(anterior.valor))
    setRecebedor(anterior.recebedor)
    setObservacao(anterior.observacao)
    setDescricao(anterior.detalhe ?? '')
    if (anterior.detalhe) setComDetalhe(true)
    if (anterior.observacao) setComObservacao(true)
    setEtapaId(anterior.etapaId)
    setMesEscolhido(somarMeses(mesDaDespesa(anterior), 1))
  }

  const resposta = situacaoEscolhida ? (aPagar ? 'a_pagar' : pagoPeloEngenheiro ? 'engenheiro' : 'paga') : ''
  const respostas = [
    ...(ehAdmin ? [{ valor: 'paga', nome: 'Já foi paga' }] : []),
    { valor: 'a_pagar', nome: 'A pagar' },
    ...(obraId ? [{ valor: 'engenheiro', nome: ehAdmin ? 'Engenheiro pagou' : 'Eu paguei' }] : []),
  ]

  async function salvar() {
    const numero = interpretarNumero(valor)
    const dia = interpretarData(data)
    const venc = interpretarData(vencimento)
    const lista = aPagar && varias ? linhasDeParcela.map((linha) => {
      const dia = interpretarData(linha.vencimento)
      const numero = interpretarNumero(linha.valor)
      return { vencimento: dia && dia !== 'invalida' ? dia : '', valor: typeof numero === 'number' ? numero : 0 }
    }) : undefined
    const repetida = categoriaId && !comMateriais && !(aPagar && varias) ? despesaDoMesNaCategoria(daDona, obraId, categoriaId, mes, despesa?.id) : null
    if (repetida && !(await confirmar('Já existe uma despesa neste mês', `Já há "${repetida.descricao}" de ${formatarMoeda(repetida.valor)} com ref. a ${nomeDoMes(mes)} nesta categoria. Lançar mais uma?`, 'Lançar mesmo assim', 'Voltar'))) return
    const salvo = salvarDespesa(base, usuario!.id, obraId, despesa?.id ?? null, {
      ...(!obraId && dona.empresaId ? { empresaId: dona.empresaId } : {}),
      categoriaId: categoriaId ?? '', mesReferencia: mes, descricao, valor: comMateriais ? totalDosMateriais : typeof numero === 'number' ? numero : 0, data: dia && dia !== 'invalida' ? dia : '',
      ...(comMateriais ? { materiais: materiais.map((linha) => ({ materialId: linha.materialId ?? '', quantidade: linha.quantidade, valor: numeroDe(linha.valor), destino: destinoDaChave(linha.destino) })) } : {}),
      aPagar, pagoPorEngenheiro: pagoPeloEngenheiro, ...(pagadorId ? { pagadorId } : {}), vencimento: venc && venc !== 'invalida' ? venc : '', parcelasLista: lista, recebedor, etapaId, atendimentoId, observacao, anexos,
    }, relogio)
    const resultado = resposta === 'paga' ? comContaPagadora(salvo, 'despesa', obraId, contaId) : salvo
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok && resultado.id) aoConcluir(resultado.id)
  }

  return (
    <View style={{ gap: 8 }}>
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {!despesa && podeContaAPagar && soDoBolso ? <Text style={estilos.detalhe}>{`Do seu bolso. Neste mês: ${formatarMoeda(usadoDoMes)} de ${formatarMoeda(limiteDoMes)}. O administrador devolve depois.`}</Text> : null}
      {!despesa && podeContaAPagar && !soDoBolso ? (
        <View style={{ gap: 4 }}>
          {precisaEscolher ? <Text style={estilos.rotuloMes}>Essa despesa já foi paga?</Text> : null}
          <View style={estilos.faixaPagamento}>
            {respostas.map((item, indice) => (
              <Pressable key={item.valor} accessibilityRole="radio" accessibilityState={{ selected: resposta === item.valor }} onPress={() => { setAPagar(item.valor === 'a_pagar'); setPagoPeloEngenheiro(item.valor === 'engenheiro'); setSituacaoEscolhida(true) }} style={[estilos.resposta, indice > 0 && estilos.divisa, resposta === item.valor && estilos.respostaMarcada]} testID={`situacao-${item.valor}`}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[estilos.respostaTexto, resposta === item.valor && { color: tema.sobrePrimaria }]}>{item.nome}</Text>
              </Pressable>
            ))}
          </View>
          {situacaoEscolhida && pagoPeloEngenheiro ? (
            ehAdmin ? <Seletor baixo rotulo="Engenheiro que pagou" valor={pagadorId} opcoes={engenheirosDaObra} onChange={setPagadorId} erro={formulario.erros.pagadorId} mensagemVazia="Nenhum engenheiro está nesta obra." /> : <Text style={estilos.detalhe}>{`Do seu bolso. Neste mês: ${formatarMoeda(usadoDoMes)} de ${formatarMoeda(limiteDoMes)}. O administrador devolve depois.`}</Text>
          ) : null}
        </View>
      ) : despesa && aPagar ? <Text style={estilos.detalhe}>Conta a pagar. A situação muda ao dar baixa.</Text> : null}
      {precisaEscolher ? null : (
      <>
      <Quadro titulo="O que é">
      {!obraId && despesa && dona.opcoes.length > 1 ? <Seletor baixo rotulo="Empresa" valor={dona.empresaId} opcoes={dona.opcoes} onChange={dona.trocar} /> : null}
      <Seletor baixo rotulo="Grupo" valor={grupoEscolhido} opcoes={opcoesGrupo} comBusca onChange={(valor) => { setGrupoEscolhido(valor); setCategoriaId(null) }} />
      {grupoEscolhido ? (
        <Seletor baixo rotulo="Categoria" valor={categoriaId} opcoes={opcoesCategoria} comBusca onChange={setCategoriaId} erro={formulario.erros.categoriaId} mensagemVazia="Este grupo não tem categoria disponível." />
      ) : <Text style={formulario.erros.categoriaId ? estilos.erroTexto : estilos.detalhe}>{formulario.erros.categoriaId ?? 'Escolha o grupo para ver as categorias dele.'}</Text>}
      <NovaCategoria uso={obraId ? 'obra' : 'empresa'} grupoId={grupoEscolhido} onCriada={escolherCriada} />
      {anterior ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={repetirAnterior} testID="repetir-despesa">
          <Text style={estilos.link}>{`Repetir a última: ${formatarMoeda(anterior.valor)} · ref. ${nomeDoMes(mesDaDespesa(anterior))}`}</Text>
        </Pressable>
      ) : null}
      <Campo baixo semRolar rotulo={comMateriais ? (pagoPeloEngenheiro && !despesa ? 'Fornecedor (obrigatório)' : 'Fornecedor (opcional)') : diaria || (pagoPeloEngenheiro && !despesa) ? 'Quem recebeu (obrigatório)' : 'Quem recebeu (opcional)'} valor={recebedor} onChange={setRecebedor} erro={formulario.erros.recebedor} />
      {jaReceberam.length > 0 ? (
        <View style={estilos.nomes}>
          {jaReceberam.map((nome) => (
            <Pressable key={nome} accessibilityRole="button" accessibilityLabel={`Preencher com ${nome}`} onPress={() => setRecebedor(nome)} style={[estilos.nomeUsado, recebedor === nome && estilos.nomeMarcado]}>
              <Text style={[estilos.nomeUsadoTexto, recebedor === nome && { color: tema.sobrePrimaria }]}>{nome}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {obraId && atendimentosPosObra.length > 0 ? <Seletor baixo rotulo="Atendimento de pós-obra (opcional)" valor={atendimentoId} opcoes={atendimentosPosObra.map((item) => ({ valor: item.id, rotulo: `${item.local} · ${formatarDataIso(item.data)}` }))} onChange={setAtendimentoId} permitirVazio rotuloVazio="Nenhum" erro={formulario.erros.atendimentoId} /> : null}
      {obraId && !diariaSemEtapa && !comMateriais ? <Seletor baixo rotulo={diaria ? 'Etapa da diária' : 'Etapa (opcional)'} valor={etapaId} opcoes={etapas.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={setEtapaId} permitirVazio={!diaria} rotuloVazio={diaria ? undefined : 'Geral da obra'} erro={formulario.erros.etapaId} /> : null}
      {comDetalhe || formulario.erros.descricao ? <Campo baixo semRolar rotulo="Detalhe (opcional)" valor={descricao} onChange={setDescricao} erro={formulario.erros.descricao} /> : null}
      {comObservacao ? <Campo baixo semRolar rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha /> : null}
      {!comDetalhe || !comObservacao ? (
        <View style={{ flexDirection: 'row', gap: 18 }}>
          {!comDetalhe ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setComDetalhe(true)} testID="abrir-detalhe"><Text style={estilos.link}>+ Detalhe</Text></Pressable> : null}
          {!comObservacao ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setComObservacao(true)} testID="abrir-observacao"><Text style={estilos.link}>+ Observação</Text></Pressable> : null}
        </View>
      ) : null}
      </Quadro>
      {comMateriais ? (
        <Quadro titulo="Materiais comprados">
          {formulario.erros.materiais ? <Text style={estilos.erroTexto}>{formulario.erros.materiais}</Text> : null}
          {materiais.map((linha, i) => (
            <View key={i} style={estilos.parcela}>
              <View style={[estilos.parcelaLinha, { justifyContent: 'space-between' }]}>
                <Text style={estilos.titulo}>Material {i + 1}</Text>
                {materiais.length > 1 ? <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setMateriais((atual) => atual.filter((_, n) => n !== i))}><Text style={estilos.link}>Tirar</Text></Pressable> : null}
              </View>
              <Seletor baixo rotulo="Material" valor={linha.materialId} opcoes={opcoesDeMaterial} comBusca onChange={(valor) => mudarMaterial(i, { materialId: valor })} erro={formulario.erros[`material${i}`]} mensagemVazia="Nenhum material cadastrado." />
              <View style={estilos.parcelaLinha}>
                <View style={{ flex: 1 }}><CampoQuantidade baixo semRolar rotulo="Quantidade" valor={linha.quantidade} onChange={(quantidade) => mudarMaterial(i, { quantidade })} erro={formulario.erros[`material${i}quantidade`]} /></View>
                <View style={{ flex: 1 }}><CampoValor baixo semRolar rotulo="Valor (R$)" valor={linha.valor} onChange={(texto) => mudarMaterial(i, { valor: texto })} erro={formulario.erros[`material${i}valor`]} /></View>
              </View>
              <Seletor baixo rotulo="Destino" valor={linha.destino} opcoes={opcoesDeDestino} onChange={(valor) => mudarMaterial(i, { destino: valor })} erro={formulario.erros[`material${i}destino`]} />
            </View>
          ))}
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setMateriais((atual) => [...atual, LINHA_VAZIA])} testID="outro-material"><Text style={estilos.link}>+ Outro material</Text></Pressable>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/cadastros/materiais?novo=1')}><Text style={estilos.link}>O material não está na lista? Cadastre aqui.</Text></Pressable>
          <Text style={estilos.titulo}>{`Total: ${formatarMoeda(totalDosMateriais)}`}</Text>
          {formulario.erros.valor ? <Text style={estilos.erroTexto}>{formulario.erros.valor}</Text> : null}
        </Quadro>
      ) : null}
      <Quadro titulo={comMateriais ? 'Data' : 'Valor e data'}>
      {/* Um embaixo do outro: lado a lado o rótulo da data quebrava e desalinhava os campos. */}
      {comMateriais ? null : <CampoValor baixo semRolar rotulo={varias ? 'Valor total (R$)' : 'Valor (R$)'} valor={valor} onChange={setValor} erro={formulario.erros.valor} />}
      {varias ? null : aPagar
        ? <CampoData baixo semRolar rotulo="Vencimento" valor={vencimento} onChange={setVencimento} erro={formulario.erros.vencimento} dica="" />
        : <CampoData baixo semRolar rotulo="Data em que foi paga" valor={data} onChange={setData} erro={formulario.erros.data} dica="" />}
      {resposta === 'paga' ? <CampoContaPagadora base={base} obraId={obraId} empresaId={dona.empresaId} daMatriz={despesa ? despesa.daMatriz : Boolean(base.obras.find((item) => item.id === obraId)?.speBaixadaEm)} valor={contaId} onChange={setContaId} /> : null}
      {aPagar && !despesa && !comMateriais ? (
        <Campo baixo semRolar rotulo="Número de parcelas (1 = um pagamento só)" valor={parcelas} onChange={mudarParcelas} teclado="number-pad" erro={formulario.erros.parcelas} />
      ) : null}
      {varias ? (
        <>
          {linhasDeParcela.map((linha, i) => (
            <View key={i} style={estilos.parcela}>
              <Text style={estilos.titulo}>Parcela {i + 1} de {linhasDeParcela.length}</Text>
              <View style={estilos.parcelaLinha}>
                <View style={{ flex: 1 }}>
                  <CampoData baixo semRolar rotulo="Vencimento" valor={linha.vencimento} onChange={(texto) => mudarLinha(i, 'vencimento', texto)} erro={formulario.erros[`parcela${i}vencimento`]} dica="" />
                </View>
                <View style={{ flex: 1 }}>
                  <CampoValor baixo semRolar rotulo="Valor (R$)" valor={linha.valor} onChange={(texto) => mudarLinha(i, 'valor', texto)} erro={formulario.erros[`parcela${i}valor`]} />
                </View>
              </View>
            </View>
          ))}
          <Text style={[estilos.soma, conferencia.bate ? estilos.somaOk : estilos.somaErro]}>{conferencia.texto}</Text>
          <Text style={estilos.detalhe}>O mês de referência de cada parcela é o mês do vencimento dela.</Text>
        </>
      ) : (
        <View style={{ gap: 2 }}>
          <Text style={estilos.rotuloMes}>Mês de referência</Text>
          <View style={estilos.navegadorMes}>
            <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => setMesEscolhido(somarMeses(mes, -1))} hitSlop={8} style={estilos.seta} testID="referencia-anterior"><Text style={estilos.setaTexto}>‹</Text></Pressable>
            <Text style={[estilos.nomeMes, { flex: 1 }]}>{nomeDoMes(mes)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => setMesEscolhido(somarMeses(mes, 1))} hitSlop={8} style={estilos.seta} testID="referencia-seguinte"><Text style={estilos.setaTexto}>›</Text></Pressable>
          </View>
          {formulario.erros.mesReferencia ? <Text style={estilos.erroTexto}>{formulario.erros.mesReferencia}</Text> : null}
        </View>
      )}
      </Quadro>
      {!despesa ? (
        <Quadro titulo={pagoPeloEngenheiro ? 'Nota ou recibo (opcional)' : 'Notas, boletos e comprovantes'}>
          {formulario.erros.anexos ? <Text style={estilos.erroTexto}>{formulario.erros.anexos}</Text> : null}
          <Text style={estilos.detalhe}>Pode anexar depois.</Text>
          {anexos.map((anexo, indice) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${indice}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, i) => i !== indice))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
        </Quadro>
      ) : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      </>
      )}
      <View style={estilos.parcelaLinha}>
        <View style={{ flex: 1 }}><Botao pequeno umaLinha rotulo="Cancelar" variante="secundario" onPress={aoCancelar} /></View>
        {precisaEscolher ? null : <View style={{ flex: 1.6 }}><Botao pequeno umaLinha rotulo="Salvar despesa" onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-despesa" /></View>}
      </View>
    </View>
  )
}

/** Lista das despesas da obra, com busca, filtros e total. */
export function DespesasDaObra({ obraId, atendimentoId }: { obraId: string | null; atendimentoId?: string | null }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [novo, setNovo] = useState(Boolean(atendimentoId))
  const [comprovante, setComprovante] = useState<FiltroDeDespesas['comprovante']>('todos')
  const [busca, setBusca] = useState('')
  const [grupoId, setGrupoId] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [etapaId, setEtapaId] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const [doEngenheiro, setDoEngenheiro] = useState(false)
  const [mes, setMes] = useState('')
  const [limite, setLimite] = useState<string | null>(null)
  const [avisoDoQuadro, setAvisoDoQuadro] = useState<string | null>(null)
  const daEmpresa = useBaseDaEmpresa()
  const empresa = useNomeDaEmpresaEscolhida()
  if (!base || !daEmpresa || !usuario || !perfil) return null
  const obra = obraId ? obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId) : null
  const titulo = obraId ? 'Despesas da obra' : 'Despesas administrativas'
  const raiz = obraId ? `/andamento/${obraId}/despesas` : '/empresa/despesas'
  if (obraId && !obra) return <Tela titulo="Despesas da obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerDespesasEm(base, usuario.id, obraId)) return <SemPermissao />
  // Quem veio de um atendimento volta para ele ao salvar ou cancelar, e vê o custo atualizado.
  const fecharNovo = () => (atendimentoId ? router.back() : setNovo(false))
  const admin = podeCorrigirDespesaEm(base, usuario.id, obraId)
  const hoje = relogio.agora().slice(0, 10)
  // O engenheiro só lança enquanto tiver saldo do limite no mês.
  const saldoDoMes = { limite: obraId ? limiteMensalDoEngenheiro(base, obraId) : 0, usado: obraId ? usadoNoMes(base, obraId, usuario.id, hoje.slice(0, 7)) : 0 }
  const semSaldo = Boolean(obraId) && !admin && podeLancarDespesaEm(base, usuario.id, obraId) && saldoDoMes.limite - saldoDoMes.usado <= 0.004
  const todas = despesasDaObra(semCustosDeVenda(daEmpresa, obraId), obraId, true).filter((linha) => !contaAPagar(linha.despesa) || podeVerContaAPagar(base, usuario.id, linha.despesa))
  const visao = obraId ? visaoDasContas(base, obraId) : 'todas'
  const dataDe = interpretarData(de)
  const dataAte = interpretarData(ate)
  const lista = filtrarDespesas(todas, { comprovante, busca, grupoId, categoriaId, etapaId, mes, de: dataDe && dataDe !== 'invalida' ? dataDe : '', ate: dataAte && dataAte !== 'invalida' ? dataAte : '' })
  const etapas = obraId ? base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem) : []
  const total = lista.filter((item) => !contaAPagar(item.despesa)).reduce((soma, item) => soma + item.despesa.valor, 0)
  const totalAPagar = lista.filter((item) => contaAPagar(item.despesa)).reduce((soma, item) => soma + item.despesa.valor, 0)
  const abertas = todas.filter((item) => contaAPagar(item.despesa)).length
  const sem = todas.filter((item) => !contaAPagar(item.despesa) && item.despesa.anexos.length === 0).length
  const meses = mesesComDespesa(todas)
  const posicao = meses.indexOf(mes)
  const doMes = mes ? filtrarDespesas(todas, { comprovante: 'todos', busca: '', grupoId: '', categoriaId: '', etapaId: '', mes, de: '', ate: '' }) : todas
  const somar = (itens: typeof todas) => itens.reduce((soma, item) => soma + item.despesa.valor, 0)
  const pagoNoMes = somar(doMes.filter((item) => !contaAPagar(item.despesa)))
  const aPagarNoMes = somar(doMes.filter((item) => contaAPagar(item.despesa)))
  const semNoMes = doMes.filter((item) => !contaAPagar(item.despesa) && item.despesa.anexos.length === 0).length
  const semCifrao = (valor: number) => formatarMoeda(valor).replace(/^R\$\s?/, '')
  const filtrosAtivos = [grupoId, categoriaId, etapaId, mes ? '' : de, mes ? '' : ate].filter(Boolean).length
  // Das setas: com "todos os meses", ‹ vai ao mês mais recente e › ao mais antigo; no resto, anda um mês para trás ou para a frente.
  const irParaOMesAnterior = () => setMes(posicao > 0 ? meses[posicao - 1] : posicao === -1 ? (meses.at(-1) ?? '') : mes)
  const irParaOProximoMes = () => setMes(posicao >= 0 && posicao < meses.length - 1 ? meses[posicao + 1] : posicao === -1 ? (meses[0] ?? '') : mes)
  // Só os grupos de onde se está: da obra, ou da empresa.
  const grupos = gruposOrdenados(base).filter((item) => item.uso === 'ambos' || item.uso === (obraId ? 'obra' : 'empresa'))
  const categoriasDoFiltro = base.categoriasDespesa.filter((item) => (grupoId ? item.grupoId === grupoId : grupos.some((grupo) => grupo.id === item.grupoId))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  return (
    <Tela
      titulo={novo ? 'Nova despesa' : titulo}
      subtitulo={obra ? semGritar(obra.nome) : empresa || 'Empresa'}
      tituloMenor subtituloDiscreto compacto={false} filete
      lateral={obraId ? <MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} /> : undefined}
    >
      <RolarParaOTopoQuando quando={novo} />
      <View style={{ gap: 8 }}>
        {!novo ? <AbasDeDespesas ativa="lancamentos" obraId={obraId} /> : null}
        {novo ? (
          <FormularioDespesa base={base} obraId={obraId} doAtendimento={atendimentoId} aoConcluir={fecharNovo} aoCancelar={fecharNovo} />
        ) : semSaldo ? <Faixa texto={saldoDoMes.limite > 0 ? `Sem saldo: você já usou o limite deste mês (${formatarMoeda(saldoDoMes.limite)}).` : 'Sem valor disponível para você pagar despesas nesta obra.'} />
          : podeLancarDespesaEm(base, usuario.id, obraId) ? <Botao rotulo="Nova despesa" onPress={() => setNovo(true)} testID="nova-despesa" /> : null}
        {!novo ? (
          <View style={estilos.quadroDoMes}>
            <View style={estilos.mesDoQuadro}>
              <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={irParaOMesAnterior} disabled={meses.length === 0 || posicao === 0} hitSlop={8} style={[estilos.seta, (meses.length === 0 || posicao === 0) && estilos.setaOff]} testID="mes-anterior"><Text style={estilos.setaTexto}>‹</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={mes ? 'Ver todos os meses' : 'Todos os meses'} onPress={() => setMes('')} style={{ flex: 1 }}>
                <Text style={estilos.nomeMes}>{mes ? nomeDoMes(mes) : 'Todos os meses'}</Text>
                {mes ? <Text style={estilos.mesDica}>toque para ver todos</Text> : null}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={irParaOProximoMes} disabled={meses.length === 0 || posicao === meses.length - 1} hitSlop={8} style={[estilos.seta, (meses.length === 0 || posicao === meses.length - 1) && estilos.setaOff]} testID="mes-seguinte"><Text style={estilos.setaTexto}>›</Text></Pressable>
            </View>
            <View style={estilos.linhaDoQuadro}><Text style={estilos.detalhe}>Pago</Text><Text style={estilos.linhaValor}>{semCifrao(pagoNoMes)}</Text></View>
            <View style={estilos.linhaDoQuadro}><Text style={estilos.detalhe}>A pagar</Text><Text style={estilos.linhaValor}>{semCifrao(aPagarNoMes)}</Text></View>
            <View style={estilos.linhaDoQuadro}><Text style={[estilos.detalhe, semNoMes > 0 && { color: tema.perigo }]}>Sem comprovante</Text><Text style={[estilos.linhaValor, semNoMes > 0 && { color: tema.perigo }]}>{semNoMes}</Text></View>
          </View>
        ) : null}
        {!novo && obraId && admin ? (
          <Secao titulo="Engenheiro: o que vê e pode pagar" detalhe={`limite ${formatarMoeda(limiteMensalDoEngenheiro(base, obraId))}`} aberta={doEngenheiro} onAlternar={() => setDoEngenheiro((v) => !v)}>
            <Filtros
              valor={visao}
              onChange={(valor) => { setAvisoDoQuadro(null); void formulario.executar(definirVisaoDasContas(base, usuario.id, obraId, valor as VisaoDasContas), 'ficar') }}
              opcoes={[{ valor: 'todas', nome: 'Todas da obra' }, { valor: 'lancadas', nome: 'Só as que ele lançou' }]}
            />
            <CampoValor semRolar rotulo="Limite mensal que o engenheiro pode pagar do bolso (R$)" valor={limite ?? valorParaCampo(limiteMensalDoEngenheiro(base, obraId))} onChange={setLimite} />
            <Text style={estilos.detalhe}>Zero: o engenheiro não paga nada por conta própria. Vale para cada engenheiro desta obra, por mês, e não conta o que você lança em nome dele.</Text>
            <Text style={estilos.detalhe}>{`Limite que está valendo agora: ${formatarMoeda(limiteMensalDoEngenheiro(base, obraId))} por mês.`}</Text>
            <Botao
              rotulo="Salvar o limite"
              variante="secundario"
              onPress={async () => {
                const n = interpretarNumero(limite ?? valorParaCampo(limiteMensalDoEngenheiro(base, obraId)))
                const resultado = definirLimiteMensal(base, usuario.id, obraId, typeof n === 'number' ? n : 0)
                setAvisoDoQuadro(null)
                const salvou = await formulario.executar(resultado, 'ficar')
                if (salvou && resultado.ok) { setLimite(null); setAvisoDoQuadro(`Limite salvo: ${formatarMoeda(typeof n === 'number' ? n : 0)} por mês.`) }
              }}
              desabilitado={formulario.salvando}
              testID="salvar-limite"
            />
            {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
            {avisoDoQuadro && !formulario.erro ? <Faixa tom="info" texto={avisoDoQuadro} /> : null}
            <Text style={estilos.detalhe}>{visao === 'todas' ? 'O engenheiro vê e recebe alertas de todas as contas a pagar desta obra. Baixa, correção e exclusão continuam só suas.' : 'O engenheiro vê e recebe alertas só das contas que ele mesmo lançou.'}</Text>
          </Secao>
        ) : null}
        {!novo ? (
          <>
        <View style={estilos.quadros}>
          {([['todos', 'Todas as despesas', todas.length], ['a_pagar', 'A pagar', abertas], ['com', 'Com comprovante', todas.length - sem - abertas], ['sem', 'Sem comprovante', sem]] as const).map(([valor, nome, quantidade]) => {
            const marcado = comprovante === valor
            return (
              <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: marcado }} accessibilityLabel={`${nome}, ${quantidade}`} onPress={() => setComprovante(valor)} style={[estilos.opcao, marcado && estilos.opcaoMarcada]} testID={`filtro-${valor}`}>
                <Text style={[estilos.quantidade, marcado && estilos.claro]}>{quantidade}</Text>
                <Text numberOfLines={2} style={[estilos.opcaoNome, marcado && estilos.claro]}>{nome}</Text>
              </Pressable>
            )
          })}
        </View>
        <Campo baixo semRolar rotulo="Buscar" exemplo="Descrição, categoria, quem recebeu…" valor={busca} onChange={setBusca} />
        <Pressable accessibilityRole="button" onPress={() => setFiltrosAbertos((atual) => !atual)} hitSlop={8} testID="filtros-despesas">
          <Text style={estilos.link}>{filtrosAbertos ? 'Fechar filtros' : `Filtros${filtrosAtivos ? ` (${filtrosAtivos})` : ''}`}</Text>
        </Pressable>
        {filtrosAbertos ? (
          <View style={estilos.filtros}>
            <Seletor compacto rotulo="Grupo" valor={grupoId || null} opcoes={grupos.map((item) => ({ valor: item.id, rotulo: item.nome }))} comBusca onChange={(valor) => { setGrupoId(valor ?? ''); setCategoriaId('') }} permitirVazio rotuloVazio="Todos os grupos" />
            <Seletor compacto rotulo="Categoria" valor={categoriaId || null} opcoes={categoriasDoFiltro.map((item) => ({ valor: item.id, rotulo: item.nome }))} comBusca onChange={(valor) => setCategoriaId(valor ?? '')} permitirVazio rotuloVazio="Todas as categorias" />
            {obraId ? <Seletor compacto rotulo="Etapa" valor={etapaId || null} opcoes={[{ valor: 'geral', rotulo: 'Geral da obra' }, ...etapas.map((item) => ({ valor: item.id, rotulo: item.nome }))]} onChange={(valor) => setEtapaId(valor ?? '')} permitirVazio rotuloVazio="Todas as etapas" /> : null}
            {mes ? <Text style={estilos.detalhe}>Com um mês escolhido, De e Até não valem. Toque no mês para ver todos.</Text> : null}
            <CampoData rotulo="De" valor={de} onChange={setDe} dica="" />
            <CampoData rotulo="Até" valor={ate} onChange={setAte} dica="" />
          </View>
        ) : null}
        {todas.length === 0 ? <Faixa texto={obraId ? 'Nenhuma despesa lançada nesta obra ainda.' : 'Nenhuma despesa da empresa lançada ainda.'} /> : null}
        {todas.length > 0 && lista.length === 0 ? <Faixa texto="Nenhuma despesa com esses filtros." /> : null}
        {lista.length > 0 ? (
          <View style={estilos.lista}>
            {lista.map((linha, indice) => {
              const despesa = linha.despesa
              const emAberto = contaAPagar(despesa)
              const vencimento = despesa.vencimento ?? despesa.data
              const destaque = emAberto ? destaqueDaConta(diasParaOPrazo(vencimento, hoje)) : null
              const cor = destaque === 'vencida' ? { color: tema.perigo } : null
              const semComprovante = !emAberto && despesa.anexos.length === 0 && !despesa.dispensaComprovanteEm
              const data = formatarDataIso(emAberto ? vencimento : despesa.data)
              const situacao = [
                emAberto ? (destaque === 'vencida' ? 'vencida' : 'a pagar') : '', reembolsoPendente(despesa) ? 'a reembolsar' : '', despesa.posObra ? 'pós-obra' : '',
                despesa.anexos.length > 0 ? `${despesa.anexos.length} 📎` : '',
              ]
              return (
                <Pressable key={despesa.id} accessibilityRole="button" onPress={() => router.push(`${raiz}/${despesa.id}`)} style={[estilos.linha, indice > 0 && estilos.separador, indice % 2 === 1 && estilos.zebra, destaque === 'proxima' && { backgroundColor: tema.contaProximaFundo }]} testID={`despesa-${despesa.id}`}>
                  <Text style={[estilos.linhaData, cor]}>{despesa.data.startsWith(hoje.slice(0, 4)) || emAberto ? data.slice(0, 5) : `${data.slice(0, 6)}${data.slice(8)}`}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[estilos.linhaTitulo, cor]} numberOfLines={1}>{despesa.descricao}</Text>
                    <Text style={[estilos.linhaDetalhe, cor]} numberOfLines={2}>
                      {[linha.categoria, despesa.recebedor, ...situacao].filter(Boolean).join(' · ')}
                      {semComprovante ? <Text style={estilos.semComprovante}> · sem comprovante</Text> : null}
                    </Text>
                  </View>
                  <Text style={[estilos.linhaValor, cor]}>{semCifrao(despesa.valor)}</Text>
                </Pressable>
              )
            })}
            <View style={estilos.rodapeDaLista}>
              <Text style={estilos.rodapeTexto}>{`${lista.length} ${lista.length === 1 ? 'despesa' : 'despesas'}${totalAPagar > 0 ? ` · a pagar ${semCifrao(totalAPagar)}` : ''}`}</Text>
              <Text style={estilos.rodapeTexto}>{semCifrao(total + totalAPagar)}</Text>
            </View>
          </View>
        ) : null}
        {obraId ? <Text style={estilos.detalhe}>Mão de obra por contrato e material por pedido entram sozinhos no resumo.</Text> : null}
          </>
        ) : null}
      </View>
    </Tela>
  )
}

/** Uma despesa: dados, arquivos, e, para o administrador, correção, dispensa do comprovante e exclusão. */
export function DespesaDetalhe({ obraId, despesaId }: { obraId: string | null; despesaId: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [editando, setEditando] = useState(false)
  if (!base || !usuario || !perfil) return null
  if (!podeVerDespesasEm(base, usuario.id, obraId)) return <SemPermissao />
  const encontrada = base.despesas.find((item) => item.id === despesaId && item.obraId === obraId)
  // Conta a pagar: o administrador vê todas; o engenheiro, as da obra dele conforme a opção da obra.
  const despesa = encontrada && contaAPagar(encontrada) && !podeVerContaAPagar(base, usuario.id, encontrada) ? undefined : encontrada
  const raiz = obraId ? `/andamento/${obraId}/despesas` : '/empresa/despesas'
  const lista = raiz
  if (!despesa) return <Tela titulo="Despesa" tituloMenor subtituloDiscreto compacto={false} filete><Faixa tom="erro" texto="Despesa não encontrada." /></Tela>
  const admin = podeCorrigirDespesaEm(base, usuario.id, obraId)
  const categoria = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)
  const grupo = base.gruposDespesa.find((item) => item.id === categoria?.grupoId)
  const etapa = base.etapas.find((item) => item.id === despesa.etapaId)
  const aberta = contaAPagar(despesa)
  const diasAteVencer = aberta ? diasParaOPrazo(despesa.vencimento ?? despesa.data, relogio.agora().slice(0, 10)) : 0

  async function anexar(arquivos: ArquivoRevisao[]) {
    await formulario.executar(anexarADespesa(base!, usuario!.id, despesaId, arquivos, relogio), 'ficar')
  }
  async function remover(anexoId: string) {
    const sim = await confirmar('Remover este arquivo?', 'O arquivo deixa de ficar guardado nesta despesa.', 'Remover', 'Cancelar')
    if (sim) await formulario.executar(removerAnexoDaDespesa(base!, usuario!.id, despesaId, anexoId), 'ficar')
  }
  async function dispensar(valor: boolean) {
    await formulario.executar(dispensarComprovante(base!, usuario!.id, despesaId, valor, relogio), 'ficar')
  }
  async function excluir() {
    const sim = await confirmar('Excluir esta despesa?', 'A despesa e os arquivos dela saem do aplicativo. Não dá para desfazer.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirDespesa(base!, usuario!.id, despesaId), lista)
  }

  const obraDaDespesa = obraId ? base.obras.find((item) => item.id === obraId) : null
  const situacao = aberta
    ? { texto: diasAteVencer < 0 ? 'Vencida' : 'A pagar', tom: diasAteVencer < 0 ? 'ruim' as const : 'atencao' as const }
    : reembolsoPendente(despesa) ? { texto: 'A reembolsar', tom: 'atencao' as const } : { texto: 'Paga', tom: 'bom' as const }

  return (
    <Tela titulo={editando ? 'Corrigir despesa' : 'Despesa'} subtitulo={obraDaDespesa ? semGritar(obraDaDespesa.nome) : 'Empresa'} tituloMenor subtituloDiscreto compacto={false} filete>
      <RolarParaOTopoQuando quando={editando} />
      <View style={{ gap: 8 }}>
        {formulario.erro && !editando ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {editando ? (
          <FormularioDespesa base={base} obraId={obraId} despesa={despesa} aoConcluir={() => setEditando(false)} aoCancelar={() => setEditando(false)} />
        ) : (
          <Quadro titulo={despesa.descricao} direita={<Etiqueta texto={situacao.texto} tom={situacao.tom} />}>
            <View>
              <Text style={estilos.total}>{formatarMoeda(despesa.valor)}</Text>
              {aberta ? <Text style={[estilos.detalhe, diasAteVencer < 0 && { color: tema.perigo }]}>{`Vence em ${formatarDataIso(despesa.vencimento ?? despesa.data)} · ${textoDoVencimento(diasAteVencer)}`}</Text> : <Text style={estilos.detalhe}>{`Paga em ${formatarDataIso(despesa.data)}`}</Text>}
            </View>
            <View style={{ gap: 2 }}>
              <Text style={estilos.detalhe}>{[grupo?.nome, categoria?.nome].filter(Boolean).join(' · ')}</Text>
              <Text style={estilos.detalhe}>{`Ref.: ${nomeDoMes(mesDaDespesa(despesa))}${despesa.parcelaTotal ? ` · parcela ${despesa.parcelaNumero} de ${despesa.parcelaTotal}` : ''}`}</Text>
              {despesa.valorOriginal ? <Text style={estilos.detalhe}>Valor combinado: {formatarMoeda(despesa.valorOriginal)} · valor pago: {formatarMoeda(despesa.valor)}</Text> : null}
              {obraId && ehDiaria(despesa) ? <Text style={estilos.detalhe}>Pagamento de diária</Text> : null}
              {despesa.recebedor ? <Text style={estilos.detalhe}>{despesa.materiais ? 'Fornecedor' : 'Quem recebeu'}: {despesa.recebedor}</Text> : null}
              {despesa.materiais?.map((item) => <Text key={item.id} style={estilos.detalhe}>{`${formatarNumero(item.quantidade)} ${item.unidade.toLowerCase()} de ${item.nome} · ${formatarMoeda(item.valor)} · ${rotuloDoDestino(base, item.destino)}`}</Text>)}
              {despesa.pagoPorEngenheiro ? <Text style={estilos.detalhe}>Paga por {despesa.pagoPorEngenheiro.nome}, do bolso. {despesa.reembolso?.situacao === 'reembolsada' ? `Reembolsada em ${formatarDataIso(despesa.reembolso.data ?? '')}${despesa.reembolso.porNome ? ` por ${despesa.reembolso.porNome}` : ''}.` : 'Reembolso pendente.'}</Text> : null}
              {obraId && !despesa.materiais && !(ehDiaria(despesa) && despesa.posObra) ? <Text style={estilos.detalhe}>Etapa: {etapa?.nome ?? 'Geral da obra'}</Text> : null}
              {despesa.observacao ? <Text style={estilos.detalhe}>{despesa.observacao}</Text> : null}
              <Text style={estilos.detalhe}>Lançada por {despesa.criadoPorNome}{despesa.corrigidoPorNome ? ` · corrigida por ${despesa.corrigidoPorNome}` : ''}</Text>
            </View>
            {admin ? <Botao pequeno rotulo="Corrigir" variante="secundario" onPress={() => setEditando(true)} /> : null}
          </Quadro>
        )}
        {admin && !editando && (aberta || reembolsoPendente(despesa)) ? (
          <Text style={estilos.detalhe}>{aberta ? 'O pagamento é registrado em Contas a pagar.' : `A empresa deve ${formatarMoeda(despesa.valor)} a ${despesa.pagoPorEngenheiro?.nome ?? 'o engenheiro'}. O reembolso é registrado em Contas a pagar, em A reembolsar.`}</Text>
        ) : null}
        <Quadro titulo="Notas, boletos e comprovantes">
          {despesa.anexos.length === 0 && !aberta ? (
            despesa.dispensaComprovanteEm
              ? <Faixa texto={`Sem comprovante, dispensado por ${despesa.dispensaComprovantePorNome ?? 'o administrador'}.`} />
              : <Faixa tom="alerta" texto="Sem comprovante. O administrador recebe um alerta até haver um arquivo." />
          ) : null}
          {despesa.anexos.map((anexo) => (
            <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`${raiz}/anexo/${anexo.id}`)} onRemover={admin ? () => void remover(anexo.id) : undefined} />
          ))}
          {podeLancarDespesaEm(base, usuario.id, obraId) || admin ? <EscolherAnexo aoEscolher={(arquivos) => void anexar(arquivos)} desabilitado={formulario.salvando} /> : null}
          {admin && despesa.anexos.length === 0 && !aberta ? (
            <Botao rotulo={despesa.dispensaComprovanteEm ? 'Voltar a exigir o comprovante' : 'Sem comprovante, e está tudo certo'} variante="secundario" onPress={() => void dispensar(!despesa.dispensaComprovanteEm)} desabilitado={formulario.salvando} />
          ) : null}
        </Quadro>
        {admin && !editando ? <Pressable accessibilityRole="button" accessibilityLabel="Excluir despesa" hitSlop={8} onPress={() => void excluir()} disabled={formulario.salvando}><Text style={estilos.excluir}>Excluir despesa</Text></Pressable> : null}
      </View>
    </Tela>
  )
}

export function VerAnexoDaDespesa({ obraId, anexoId }: { obraId: string | null; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const registro = base.despesas.find((item) => item.obraId === obraId && item.anexos.some((anexo) => anexo.id === anexoId))
  return <VisorDeAnexo anexo={registro?.anexos.find((item) => item.id === anexoId)} subtitulo={registro?.descricao ?? ''} permitido={podeVerDespesasEm(base, usuario.id, obraId)} />
}

const estilos = estilosDoTema(() => ({
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  total: { ...tipografia.titulo, color: tema.tinta, fontSize: 22 },
  excluir: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderRadius: 4, borderWidth: 1, borderColor: tema.borda, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  soma: { ...tipografia.titulo, fontSize: 13, lineHeight: 18 },
  somaOk: { color: tema.sucesso },
  somaErro: { color: tema.perigo },
  parcelaLinha: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  parcela: { gap: 6, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  nomes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  nomeUsado: { borderWidth: 1, borderColor: tema.borda, borderRadius: 14, backgroundColor: tema.branco, paddingHorizontal: 10, paddingVertical: 5 },
  nomeMarcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  nomeUsadoTexto: { ...tipografia.texto, color: tema.tinta, fontSize: 12 },
  rotuloMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  filtros: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 8, gap: 4 },
  faixaPagamento: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  resposta: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  divisa: { borderLeftWidth: 1, borderLeftColor: tema.primaria },
  respostaMarcada: { backgroundColor: tema.primaria },
  respostaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textAlign: 'center' },
  quadroDoMes: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  mesDoQuadro: { flexDirection: 'row', alignItems: 'center', backgroundColor: tema.douradoFundo, paddingHorizontal: 6 },
  linhaDoQuadro: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 4 },
  quadros: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  opcao: { flexGrow: 1, flexBasis: '45%', alignItems: 'center', backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.borda, borderRadius: 6, paddingVertical: 7, paddingHorizontal: 4 },
  opcaoMarcada: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  quantidade: { ...tipografia.titulo, color: tema.tinta, fontSize: 19 },
  opcaoNome: { ...tipografia.texto, color: tema.tinta, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  claro: { color: tema.sobrePrimaria },
  zebra: { backgroundColor: tema.papel },
  linhaData: { ...tipografia.texto, color: tema.apagado, fontSize: 11, width: 46 },
  semComprovante: { ...tipografia.titulo, color: tema.perigo, fontSize: 12 },
  rodapeDaLista: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, backgroundColor: tema.primaria, paddingHorizontal: 10, paddingVertical: 7 },
  rodapeTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 13 },
  lista: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 6, minHeight: 44 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
  linhaTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  linhaDetalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  linhaValor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  selo: { ...tipografia.texto, color: tema.perigo, fontSize: 11, borderWidth: 1, borderColor: tema.perigoBorda, backgroundColor: tema.perigoFundo, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  erroTexto: { ...tipografia.texto, color: tema.perigo, fontSize: 13, lineHeight: 18 },
}))
