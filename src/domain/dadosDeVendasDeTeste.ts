import { inicioDaSemana, salvarAvanco, somarDias } from '@/domain/avanco'
import { incluirCategoriasDeVendas, salvarCategoria, salvarGrupo } from '@/domain/categoriasDespesa'
import { formatarDataIso } from '@/domain/datas'
import { concluirObra } from '@/domain/encerramento'
import { confirmarPesos, criarEtapasDoModelo, etapasDaObra, salvarPesos, sugerirPesos } from '@/domain/etapas'
import { etapasAtivas } from '@/domain/empresas'
import { subetapasDaEtapa } from '@/domain/subetapas'
import { criarObra, type Resultado } from '@/domain/operacoes'
import type { BaseDados, Despesa, Empresa, Pessoa, Relogio, Unidade } from '@/domain/tipos'
import {
  definirAliquotaDoRet, dividirEmParcelas, gerarContaDaComissao, lancarCustoDaVenda, proximaEtapa, receberParcelaDoExtra, registrarEtapa, reservarUnidade,
  salvarExtraDoCliente, baixarParcelaDoExtra, type EntradaEtapa,
} from '@/domain/vendas'

export const MARCA_DE_VENDAS = '[teste vendas]'

export const obraDeVendasDeTeste = (base: BaseDados): boolean => base.obras.some((obra) => obra.nome.includes(MARCA_DE_VENDAS))

/** CPF válido a partir de nove dígitos, só para os compradores fictícios. */
function cpfDe(nove: string): string {
  const digitos = nove.split('').map(Number)
  const dv = (lista: number[]) => {
    const resto = (lista.reduce((soma, valor, i) => soma + valor * (lista.length + 1 - i), 0) * 10) % 11
    return resto === 10 ? 0 : resto
  }
  const d1 = dv(digitos)
  const d2 = dv([...digitos, d1])
  return `${nove}${d1}${d2}`
}

const br = (iso: string) => formatarDataIso(iso)

/**
 * Cria uma obra fictícia concluída, com seis apartamentos, vendas em várias situações, valor extra com parcelas recebidas, atrasada e baixada sem pagamento,
 * custos por etapa, terreno e custos de venda, para conferir o relatório de resultado. Só o administrador geral usa.
 */
export function criarObraDeVendasDeTeste(base: BaseDados, autorId: string, hoje: string, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor?.administradorGeral) return { ok: false, erro: 'Só o administrador geral cria dados de teste.' }
  if (obraDeVendasDeTeste(base)) return { ok: false, erro: 'A obra de teste de vendas já foi criada.' }

  let atual = base
  const aplicar = (resultado: Resultado): string | null => {
    if (!resultado.ok) return resultado.erro
    atual = resultado.base
    return null
  }
  const falhou = (resultado: Resultado): Resultado | null => {
    const erro = aplicar(resultado)
    return erro ? { ok: false, erro } : null
  }
  let erro: Resultado | null

  // --- empresas: a construtora (credora do valor extra) e a filial do RET, que vende a obra
  const construtora: Empresa = {
    id: relogio.novoId(), tipo: 'CONSTRUTORA', razaoSocial: 'Construtora Modelo Ltda (teste)', cnpj: '11222333000181',
    logradouro: 'Avenida Central', numero: '100', bairro: 'Centro', cidade: 'Goiânia', uf: 'GO', cep: '74000000',
    contas: [{ id: relogio.novoId(), apelido: 'Conta principal', banco: 'Caixa Econômica Federal', codigoBanco: '104', agencia: '1234', conta: '5678-9', tipoConta: 'CORRENTE', pix: 'financeiro@modelo.com.br' }],
  }
  const filial: Empresa = {
    id: relogio.novoId(), tipo: 'FILIAL_RET', razaoSocial: 'Construtora Modelo Ltda - Filial Residencial Resultado (teste)', cnpj: '34028316000103',
    logradouro: 'Rua das Flores', numero: '200', bairro: 'Jardim', cidade: 'Goiânia', uf: 'GO', cep: '74100000',
    contas: [{ id: relogio.novoId(), apelido: 'Conta da obra', banco: 'Caixa Econômica Federal', codigoBanco: '104', agencia: '1234', conta: '9999-0', tipoConta: 'CORRENTE', pix: '' }],
  }
  atual = { ...atual, empresas: [...atual.empresas, construtora, filial] }

  // --- obra, etapas e avanço de 100%
  const engenheiros = atual.usuarios.filter((usuario) => atual.perfis.find((perfil) => perfil.id === usuario.perfilId)?.codigo === 'engenheiro')
  const criada = criarObra(atual, autorId, {
    nome: `Residencial Resultado ${MARCA_DE_VENDAS}`, endereco: 'Rua das Palmeiras', cidade: 'Goiânia', uf: 'GO', status: 'EM EXECUÇÃO',
    inicio: formatarDataIso(somarDias(hoje, -420)), previsaoTermino: formatarDataIso(somarDias(hoje, -45)), dataInicioVendas: formatarDataIso(somarDias(hoje, -240)),
    areaTotal: '330,00', capitalInvestido: '', engenheiroId: null, observacoes: 'Obra fictícia, criada só para ver o resultado.', campos: [],
    estrutura: { blocos: ['A'], subsolos: '0', andares: '2', cobertura: false, andaresExtras: [] }, equipeIds: engenheiros.map((usuario) => usuario.id),
  }, relogio)
  if ((erro = falhou(criada))) return erro
  if (!criada.ok || !criada.id) return { ok: false, erro: 'Não foi possível criar a obra de teste.' }
  const obraId = criada.id
  atual = { ...atual, obras: atual.obras.map((item) => (item.id === obraId ? { ...item, numero: '10', bairro: 'Jardim Europa', quadra: '16', lote: '15', empresaDeVendasId: filial.id } : item)) }

  if ((erro = falhou(criarEtapasDoModelo(atual, autorId, obraId, relogio)))) return erro
  const etapas = etapasDaObra(atual, obraId)
  const sugestoes = sugerirPesos(etapas)
  if ((erro = falhou(salvarPesos(atual, autorId, obraId, Object.fromEntries(etapas.map((etapa) => [etapa.id, String(sugestoes[etapa.id] ?? 0).replace('.', ',')])))))) return erro
  if ((erro = falhou(confirmarPesos(atual, autorId, obraId, relogio)))) return erro
  if ((erro = falhou(salvarAvanco(atual, autorId, obraId, { semana: inicioDaSemana(hoje), percentuais: Object.fromEntries(etapas.flatMap((etapa) => [[etapa.id, 100], ...subetapasDaEtapa(etapa).map((sub) => [sub.id, 100])])), observacao: 'Avanço fictício de teste.', justificativa: '' }, hoje, relogio)))) return erro
  if ((erro = falhou(concluirObra(atual, autorId, obraId, hoje)))) return erro
  atual = { ...atual, dadosFiscaisObra: [...(atual.dadosFiscaisObra ?? []), { id: obraId, obraId, regime: 'ret' }] }

  // --- seis apartamentos
  const unidades: Unidade[] = [
    ['101', 42, 'A'], ['102', 45, 'A'], ['103', 45, 'A'], ['201', 48, 'A'], ['202', 48, 'A'], ['203', 52, 'A'],
  ].map(([numero, area, bloco]) => ({
    id: relogio.novoId(), obraId, bloco: bloco as string, andar: String(numero).startsWith('1') ? '1º' : '2º', numero: numero as string, caracteristicas: '2 quartos', andarOuBloco: bloco as string, tipologia: '2 quartos',
    area: area as number, valorPedido: 180000, dataDisponibilidade: null, valoresCampos: [],
  }))
  atual = { ...atual, unidades: [...atual.unidades, ...unidades] }

  // --- corretor
  const corretor: Pessoa = {
    id: relogio.novoId(), papeis: ['CORRETOR'], tipoPessoa: 'PF', nome: 'Carlos Corretor (teste)', cpf: cpfDe('123456789'), razaoSocial: '', nomeFantasia: '', cnpj: '', inscricao: '', contato: '', pix: '', banco: '', agencia: '', conta: '',
    servicosOuMateriais: '', emiteNf: false, usuarioId: null, comissaoPercentual: 3,
  }
  atual = { ...atual, pessoas: [...atual.pessoas, corretor] }

  // --- categorias: Vendas, Terreno e grupos de obra
  if ((erro = falhou(incluirCategoriasDeVendas(atual, autorId, relogio.novoId)))) return erro
  const categoriasDeObra: { grupo: string; categorias: string[] }[] = [
    { grupo: 'Fundação e estrutura', categorias: ['Concreto e aço', 'Mão de obra da estrutura', 'Formas e escoramento'] },
    { grupo: 'Instalações e alvenaria', categorias: ['Material hidráulico e elétrico', 'Mão de obra das instalações', 'Alvenaria e reboco'] },
    { grupo: 'Acabamento', categorias: ['Pisos e revestimentos', 'Pintura', 'Esquadrias', 'Louças e metais'] },
    { grupo: 'Projetos e taxas', categorias: ['Projetos e ART', 'Alvará e licenças', 'Ligações de água e energia'] },
  ]
  for (const modelo of categoriasDeObra) {
    if (!atual.gruposDespesa.some((item) => item.nome.trim().toLowerCase() === modelo.grupo.toLowerCase())) {
      if ((erro = falhou(salvarGrupo(atual, autorId, { nome: modelo.grupo, uso: 'obra' }, relogio.novoId)))) return erro
    }
    const grupo = atual.gruposDespesa.find((item) => item.nome.trim().toLowerCase() === modelo.grupo.toLowerCase())!
    for (const nome of modelo.categorias) {
      if (atual.categoriasDespesa.some((item) => item.grupoId === grupo.id && item.nome.toLowerCase() === nome.toLowerCase())) continue
      if ((erro = falhou(salvarCategoria(atual, autorId, { grupoId: grupo.id, nome }, relogio.novoId)))) return erro
    }
  }
  const categoriaPorNome = (nome: string) => atual.categoriasDespesa.find((item) => item.nome.toLowerCase() === nome.toLowerCase())!.id

  // --- custos da obra, espalhados pelas etapas
  const etapaDe = (indice: number) => etapas[indice % Math.max(etapas.length, 1)]?.id ?? null
  const custos: { categoria: string; valor: number; dias: number; aPagar?: boolean }[] = [
    { categoria: 'Valor do terreno', valor: 120000, dias: 430 }, { categoria: 'ITBI do terreno', valor: 3600, dias: 425 }, { categoria: 'Cartório do terreno', valor: 1900, dias: 420 },
    { categoria: 'Projetos e ART', valor: 11000, dias: 410 }, { categoria: 'Alvará e licenças', valor: 7000, dias: 400 },
    { categoria: 'Concreto e aço', valor: 78000, dias: 360 }, { categoria: 'Mão de obra da estrutura', valor: 48000, dias: 340 }, { categoria: 'Formas e escoramento', valor: 16000, dias: 330 },
    { categoria: 'Alvenaria e reboco', valor: 52000, dias: 280 }, { categoria: 'Material hidráulico e elétrico', valor: 41000, dias: 250 }, { categoria: 'Mão de obra das instalações', valor: 29000, dias: 230 },
    { categoria: 'Pisos e revestimentos', valor: 34000, dias: 170 }, { categoria: 'Esquadrias', valor: 25000, dias: 140 }, { categoria: 'Pintura', valor: 21000, dias: 90 },
    { categoria: 'Louças e metais', valor: 14000, dias: 70 }, { categoria: 'Ligações de água e energia', valor: 9000, dias: 60 },
    { categoria: 'Pintura', valor: 4000, dias: -15, aPagar: true },
  ]
  const despesas: Despesa[] = custos.map((custo, indice): Despesa => {
    const data = somarDias(hoje, -custo.dias)
    return {
      id: relogio.novoId(), obraId, categoriaId: categoriaPorNome(custo.categoria), descricao: `${custo.categoria} · lançamento de teste`, valor: custo.valor, data,
      recebedor: 'Fornecedor de teste', etapaId: etapaDe(indice), observacao: '', anexos: [], criadoEm: `${data}T10:00:00.000Z`, criadoPorId: autorId, criadoPorNome: autor.nome,
      ...(custo.aPagar ? { situacao: 'a_pagar' as const, vencimento: data } : {}),
    }
  })
  atual = { ...atual, despesas: [...atual.despesas, ...despesas] }

  // --- vendas
  const compradores = ['Maria', 'João', 'Ana', 'Pedro'].map((nome, i) => ({
    nome: `${nome} Comprador (teste)`, cpf: cpfDe(`2${i}0000000`.slice(0, 9)), telefone: '(62) 99999-0000', email: '', nacionalidade: 'brasileiro(a)', estadoCivil: 'solteiro(a)', profissao: 'autônomo(a)',
    identidade: '1.234.567 SSP/GO', endereco: `Rua ${i + 1}, quadra 5, lote ${10 + i}, Goiânia-GO`,
  }))
  const ativas = () => etapasAtivas(atual)
  const vendaDa = (unidadeId: string) => atual.vendasUnidade.find((item) => item.unidadeId === unidadeId && !item.desistiuEm)!
  const caixa = [168000, 165000, 172000, 170000]
  const diasDaVenda = [220, 200, 180, 100]
  const registrar = (unidadeId: string, indice: number, ate: 'fim' | 'minuta' | 'primeira'): string | null => {
    let passo = 0
    for (;;) {
      const venda = vendaDa(unidadeId)
      const chave = proximaEtapa(venda, ativas())
      if (!chave) return null
      // Com as etapas simples, a primeira é a minuta, que pede comprador e valor da Caixa: a quinta unidade fica só reservada.
      if (ate === 'primeira' && chave === 'minuta') return null
      const entrada: EntradaEtapa = { chave, data: br(somarDias(hoje, -(diasDaVenda[indice] ?? 100) + passo * 7)), observacao: 'Dado de teste.' }
      if (chave === 'minuta') { entrada.cliente = compradores[indice]; entrada.valorCaixa = caixa[indice] ?? null }
      if (chave === 'recebido') entrada.contaId = filial.contas[0]!.id
      const erroEtapa = aplicar(registrarEtapa(atual, autorId, venda.id, entrada, relogio))
      if (erroEtapa) return erroEtapa
      passo += 1
      if (ate === 'primeira') return null
      if (ate === 'minuta' && chave === 'minuta') return null
    }
  }
  const alvos: { indice: number; ate: 'fim' | 'minuta' | 'primeira' }[] = [
    { indice: 0, ate: 'fim' }, { indice: 1, ate: 'fim' }, { indice: 2, ate: 'fim' }, { indice: 3, ate: 'minuta' },
  ]
  for (const alvo of alvos) {
    const unidade = unidades[alvo.indice]!
    if ((erro = falhou(reservarUnidade(atual, autorId, unidade.id, { corretorId: corretor.id, interessado: compradores[alvo.indice]!.nome, observacao: '' }, relogio)))) return erro
    const falha = registrar(unidade.id, alvo.indice, alvo.ate)
    if (falha) return { ok: false, erro: falha }
  }
  // quinta unidade: venda que mal começou, sem valor da Caixa
  if ((erro = falhou(reservarUnidade(atual, autorId, unidades[4]!.id, { corretorId: corretor.id, interessado: 'Interessado (teste)', observacao: '' }, relogio)))) return erro
  const falhaInicio = registrar(unidades[4]!.id, 4, 'primeira')
  if (falhaInicio) return { ok: false, erro: falhaInicio }
  // sexta unidade: sem venda

  // --- RET 4% em uma venda
  if ((erro = falhou(definirAliquotaDoRet(atual, autorId, vendaDa(unidades[2]!.id).id, 4)))) return erro

  // --- valor extra: parcelas recebidas, uma atrasada e uma baixada sem pagamento
  const extra = (unidadeIndice: number, total: number, quantidade: number, primeiroDias: number) => {
    const venda = vendaDa(unidades[unidadeIndice]!.id)
    const parcelas = dividirEmParcelas(total, quantidade, somarDias(hoje, primeiroDias)).map((item) => ({ vencimento: br(item.vencimento), valor: item.valor }))
    return falhou(salvarExtraDoCliente(atual, autorId, venda.id, { valor: total, parcelas, credorId: construtora.id, contaId: construtora.contas[0]!.id, jurosMensalPercentual: 1, multaPercentual: 2, avalista: null }, relogio))
  }
  if ((erro = extra(0, 6000, 6, -150))) return erro
  if ((erro = extra(1, 5000, 5, -100))) return erro
  const parcelasDe = (indice: number) => vendaDa(unidades[indice]!.id).extraDoCliente!.parcelas
  for (const parcela of parcelasDe(0).slice(0, 3)) {
    if ((erro = falhou(receberParcelaDoExtra(atual, autorId, vendaDa(unidades[0]!.id).id, parcela.id, br(parcela.vencimento))))) return erro
  }
  for (const parcela of parcelasDe(1).slice(0, 2)) {
    if ((erro = falhou(receberParcelaDoExtra(atual, autorId, vendaDa(unidades[1]!.id).id, parcela.id, br(parcela.vencimento))))) return erro
  }
  if ((erro = falhou(baixarParcelaDoExtra(atual, autorId, vendaDa(unidades[1]!.id).id, parcelasDe(1)[2]!.id, { data: br(hoje), motivo: 'Cliente sem condições de pagar; combinado o cancelamento do saldo.' })))) return erro

  // --- custos da venda e comissões
  const custosDaVenda: { unidade: number; categoria: string; valor: number; pago: boolean }[] = []
  for (const indice of [0, 1, 2, 3]) {
    custosDaVenda.push({ unidade: indice, categoria: 'ITBI da venda', valor: 1500, pago: indice < 3 }, { unidade: indice, categoria: 'Cartório da venda', valor: 2200, pago: indice < 3 })
    custosDaVenda.push({ unidade: indice, categoria: 'Vistoria e laudo da Caixa', valor: 650, pago: true }, { unidade: indice, categoria: 'Seguro da Caixa', valor: 480, pago: indice < 3 })
  }
  for (const custo of custosDaVenda) {
    const dias = 150 - custo.unidade * 10
    if ((erro = falhou(lancarCustoDaVenda(atual, autorId, unidades[custo.unidade]!.id, {
      categoriaId: categoriaPorNome(custo.categoria), valor: custo.valor, detalhe: 'Lançamento de teste', vencimento: br(somarDias(hoje, custo.pago ? -dias : 20)),
      jaPago: custo.pago, ...(custo.pago ? { dataPagamento: br(somarDias(hoje, -dias)) } : {}), guia: [], comprovante: [],
    }, relogio)))) return erro
  }
  for (const indice of [0, 1, 2]) {
    if ((erro = falhou(gerarContaDaComissao(atual, autorId, vendaDa(unidades[indice]!.id).id, { vencimento: br(somarDias(hoje, -(120 - indice * 10))), adiantamento: false }, relogio)))) return erro
  }
  return { ok: true, base: atual }
}
