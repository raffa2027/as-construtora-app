import { MARCADORES_DA_PROMISSORIA, marcadoresDesconhecidos } from '@/domain/marcadoresContrato'
import { documentoEmUso } from '@/domain/documentos'
import type { Resultado } from '@/domain/operacoes'
import { cnpjValido, formatarCep, formatarCnpj, soDigitos } from '@/domain/pessoa'
import {
  ETAPAS_DA_VENDA, ROTULO_TIPO_DE_CONTA, TIPOS_DE_CONTA_DA_EMPRESA, TIPOS_DE_EMPRESA,
  UFS, type BaseDados, type ChaveEtapaVenda, type ConfiguracaoDeVendas, type ContaDaEmpresa, type Empresa, type Obra, type Relogio, type TipoDeContaDaEmpresa, type TipoDeEmpresa,
} from '@/domain/tipos'

/**
 * Empresas que vendem e recebem (construtora, SPEs, filiais do RET) e as contas bancárias de cada uma. Só o administrador cadastra.
 * Delas saem o credor e a conta de destino do valor extra do cliente.
 */

export const SO_ADMIN_EMPRESAS = 'Só o administrador cadastra empresas, contas e as configurações de vendas.'
export const ID_CONFIGURACAO_DE_VENDAS = 'padrao'

export const ehAdministradorGeral = (base: Pick<BaseDados, 'usuarios'>, usuarioId: string) => Boolean(base.usuarios.find((item) => item.id === usuarioId)?.administradorGeral)
export const podeGerirEmpresas = ehAdministradorGeral

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR')

export const nomeDaEmpresa = (empresa: Pick<Empresa, 'razaoSocial' | 'cnpj'>) => `${empresa.razaoSocial} · ${formatarCnpj(empresa.cnpj)}`

/** "104 · Caixa Econômica Federal", só com o que existir. */
export function descricaoDoBanco(conta: { banco: string; codigoBanco?: string }): string {
  return [conta.codigoBanco, conta.banco].filter(Boolean).join(' · ')
}

export function rotuloDaConta(conta: Pick<ContaDaEmpresa, 'apelido' | 'banco' | 'codigoBanco' | 'agencia' | 'conta'>): string {
  const dados = [conta.banco || conta.codigoBanco, conta.agencia ? `ag. ${conta.agencia}` : '', conta.conta ? `conta ${conta.conta}` : ''].filter(Boolean).join(' ')
  return dados ? `${conta.apelido} (${dados})` : conta.apelido
}

/** Para escolher a conta de uma empresa já escolhida: banco, agência e conta, sem repetir o nome da empresa. */
export function rotuloDaContaParaEscolher(conta: Pick<ContaDaEmpresa, 'apelido' | 'banco' | 'codigoBanco' | 'agencia' | 'conta' | 'tipoConta'>): string {
  const partes = [descricaoDoBanco(conta) ? `Banco ${descricaoDoBanco(conta)}` : '', conta.agencia ? `agência ${conta.agencia}` : '', conta.conta ? `${ROTULO_TIPO_DE_CONTA[conta.tipoConta].toLowerCase()} ${conta.conta}` : ''].filter(Boolean)
  return partes.join(' · ') || conta.apelido
}

export const empresasAtivas = (base: Pick<BaseDados, 'empresas'>): Empresa[] =>
  base.empresas.filter((item) => !item.inativa).sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR'))

export type EntradaConta = { id?: string; apelido: string; banco: string; codigoBanco?: string; agencia: string; conta: string; tipoConta: TipoDeContaDaEmpresa; pix: string }
export type EntradaEmpresa = { id?: string | null; tipo: TipoDeEmpresa; razaoSocial: string; nomeAbreviado?: string; cnpj: string; logradouro?: string; numero?: string; bairro?: string; cidade?: string; uf?: string; cep?: string; contas: EntradaConta[] }

/** Endereço da sede em uma linha, para o contrato. */
/** "conta corrente", "conta poupança", "conta de pagamento": alguns rótulos já começam com "Conta", a poupança não. */
const tipoPorExtenso = (tipo: ContaDaEmpresa['tipoConta']) => {
  const rotulo = ROTULO_TIPO_DE_CONTA[tipo].toLowerCase()
  return rotulo.startsWith('conta') ? rotulo : `conta ${rotulo}`
}

/** Para o cliente pagar: titular, banco, agência, conta e PIX. Vazio se a conta não foi escolhida. */
export function dadosParaPagamento(empresa: Pick<Empresa, 'razaoSocial' | 'cnpj'>, conta: Pick<ContaDaEmpresa, 'banco' | 'codigoBanco' | 'agencia' | 'conta' | 'tipoConta' | 'pix'> | undefined): string {
  if (!conta) return ''
  const banco = [descricaoDoBanco(conta) ? `Banco ${descricaoDoBanco(conta)}` : '', conta.agencia ? `agência ${conta.agencia}` : '', conta.conta ? `${tipoPorExtenso(conta.tipoConta)} ${conta.conta}` : ''].filter(Boolean).join(', ')
  const pix = conta.pix ? `PIX (chave): ${conta.pix}` : ''
  return [`Favorecido: ${empresa.razaoSocial}, CNPJ ${formatarCnpj(empresa.cnpj)}`, banco, pix].filter(Boolean).join('. ')
}

export function enderecoDaEmpresa(empresa: Pick<Empresa, 'logradouro' | 'numero' | 'bairro' | 'cidade' | 'uf' | 'cep'>): string {
  const rua = [empresa.logradouro, empresa.numero].filter(Boolean).join(', ')
  const cidade = [empresa.cidade, empresa.uf].filter(Boolean).join('-')
  return [rua, empresa.bairro, cidade, empresa.cep ? `CEP ${formatarCep(empresa.cep)}` : ''].filter(Boolean).join(', ')
}

export function salvarEmpresa(base: BaseDados, autorId: string, entrada: EntradaEmpresa, relogio: Relogio): Resultado {
  if (!podeGerirEmpresas(base, autorId)) return { ok: false, erro: SO_ADMIN_EMPRESAS }
  const atual = entrada.id ? base.empresas.find((item) => item.id === entrada.id) : undefined
  if (entrada.id && !atual) return { ok: false, erro: 'Empresa não encontrada.' }
  const erros: Record<string, string> = {}
  const uf = (entrada.uf ?? '').trim().toUpperCase()
  if (uf && !(UFS as readonly string[]).includes(uf)) erros.uf = 'Escolha a UF.'
  const cep = soDigitos(entrada.cep ?? '')
  if (cep && cep.length !== 8) erros.cep = 'CEP com 8 números.'
  const razao = entrada.razaoSocial.trim().replace(/\s+/g, ' ')
  if (!razao) erros.razaoSocial = 'Informe a razão social.'
  if (!(TIPOS_DE_EMPRESA as readonly string[]).includes(entrada.tipo)) erros.tipo = 'Escolha o tipo da empresa.'
  const abreviado = (entrada.nomeAbreviado ?? '').trim().replace(/\s+/g, ' ').slice(0, LIMITE_DO_NOME_ABREVIADO).trim()
  const cnpj = soDigitos(entrada.cnpj)
  if (!cnpj) erros.cnpj = 'Informe o CNPJ.'
  else if (!cnpjValido(cnpj)) erros.cnpj = 'CNPJ inválido.'
  else if (base.empresas.some((item) => item.id !== atual?.id && item.cnpj === cnpj)) erros.cnpj = 'Já existe uma empresa com este CNPJ.'
  const contas: ContaDaEmpresa[] = []
  entrada.contas.forEach((conta, i) => {
    if (!conta.apelido.trim()) erros[`conta${i}apelido`] = `Dê um nome para a conta ${i + 1}.`
    else if (entrada.contas.some((outra, j) => j < i && semAcento(outra.apelido.trim()) === semAcento(conta.apelido.trim()))) erros[`conta${i}apelido`] = 'Já existe uma conta com este nome nesta empresa.'
    if (!(TIPOS_DE_CONTA_DA_EMPRESA as readonly string[]).includes(conta.tipoConta)) erros[`conta${i}tipo`] = 'Escolha o tipo da conta.'
    const codigo = (conta.codigoBanco ?? '').trim()
    if (codigo && !/^\d{1,4}$/.test(codigo)) erros[`conta${i}codigo`] = 'O código do banco tem só números (por exemplo, 104).'
    contas.push({
      id: conta.id && atual?.contas.some((item) => item.id === conta.id) ? conta.id : relogio.novoId(), apelido: conta.apelido.trim(), banco: conta.banco.trim(), ...(codigo ? { codigoBanco: codigo } : {}),
      agencia: conta.agencia.trim(), conta: conta.conta.trim(), tipoConta: conta.tipoConta, pix: conta.pix.trim(),
    })
  })
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const empresa: Empresa = {
    id: atual?.id ?? relogio.novoId(), tipo: entrada.tipo, razaoSocial: razao, cnpj,
    ...(abreviado ? { nomeAbreviado: abreviado } : {}),
    logradouro: (entrada.logradouro ?? '').trim(), numero: (entrada.numero ?? '').trim(), bairro: (entrada.bairro ?? '').trim(), cidade: (entrada.cidade ?? '').trim(), uf, cep, contas, ...(atual?.inativa ? { inativa: true } : {}) }
  return { ok: true, id: empresa.id, base: { ...base, empresas: atual ? base.empresas.map((item) => (item.id === empresa.id ? empresa : item)) : [...base.empresas, empresa] } }
}

/** Onde a empresa está em uso: obras que vendem por ela e valores extras que a têm como credor. */
export function usoDaEmpresa(base: Pick<BaseDados, 'obras' | 'vendasUnidade' | 'documentos' | 'revisoes' | 'despesas' | 'contasRecorrentes'>, empresaId: string): number {
  const daqui = (item: { empresaId?: string }) => item.empresaId === empresaId
  return base.obras.filter((item) => item.empresaDeVendasId === empresaId || item.matrizId === empresaId).length
    + base.vendasUnidade.filter((item) => item.extraDoCliente?.credorId === empresaId).length
    + base.documentos.filter((item) => daqui(item) && documentoEmUso(base, item.id)).length
    + base.despesas.filter(daqui).length
    + base.contasRecorrentes.filter(daqui).length
}

export function definirEmpresaAtiva(base: BaseDados, autorId: string, empresaId: string, ativa: boolean): Resultado {
  if (!podeGerirEmpresas(base, autorId)) return { ok: false, erro: SO_ADMIN_EMPRESAS }
  const empresa = base.empresas.find((item) => item.id === empresaId)
  if (!empresa) return { ok: false, erro: 'Empresa não encontrada.' }
  const { inativa: _antiga, ...resto } = empresa
  return { ok: true, id: empresaId, base: { ...base, empresas: base.empresas.map((item) => (item.id === empresaId ? (ativa ? resto : { ...resto, inativa: true }) : item)) } }
}

export function excluirEmpresa(base: BaseDados, autorId: string, empresaId: string): Resultado {
  if (!podeGerirEmpresas(base, autorId)) return { ok: false, erro: SO_ADMIN_EMPRESAS }
  if (!base.empresas.some((item) => item.id === empresaId)) return { ok: false, erro: 'Empresa não encontrada.' }
  if (usoDaEmpresa(base, empresaId) > 0) return { ok: false, erro: 'Esta empresa já está em uso (obra, venda, documento ou despesa). Inative em vez de excluir.' }
  return { ok: true, base: { ...base, empresas: base.empresas.filter((item) => item.id !== empresaId) } }
}

/** A empresa que vende a obra. Só o administrador define; ela vira o credor padrão do valor extra do cliente. */
/** A outra obra que já usa esta SPE: cada SPE é aberta para uma obra só. Nulo se está livre ou não é SPE. */
export function obraDaSpe(base: Pick<BaseDados, 'empresas' | 'obras'>, empresaId: string, ignorarObraId?: string): Obra | null {
  if (!base.empresas.some((item) => item.id === empresaId && item.tipo === 'SPE')) return null
  return base.obras.find((item) => item.empresaDeVendasId === empresaId && item.id !== ignorarObraId) ?? null
}

export function definirEmpresaDaObra(base: BaseDados, autorId: string, obraId: string, empresaId: string | null): Resultado {
  if (!podeGerirEmpresas(base, autorId)) return { ok: false, erro: SO_ADMIN_EMPRESAS }
  if (!base.obras.some((item) => item.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  if (empresaId && !base.empresas.some((item) => item.id === empresaId && !item.inativa)) return { ok: false, erro: 'Escolha uma empresa ativa da lista.' }
  const ocupada = empresaId ? obraDaSpe(base, empresaId, obraId) : null
  if (ocupada) return { ok: false, erro: `Esta SPE já é da obra ${ocupada.nome}. Cada SPE tem uma obra só.` }
  return { ok: true, id: obraId, base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? { ...item, empresaDeVendasId: empresaId } : item)) } }
}

/** Etapas que toda empresa usa: nelas entram o comprador e o valor da Caixa, e é nela que a venda termina. */
export const ETAPAS_OBRIGATORIAS: ChaveEtapaVenda[] = ['minuta', 'recebido']

/** As etapas do processo que a empresa usa, na ordem. */
export const etapasAtivas = (base: Pick<BaseDados, 'configuracoesVendas'>): ChaveEtapaVenda[] => {
  const desligadas = base.configuracoesVendas.find((item) => item.id === ID_CONFIGURACAO_DE_VENDAS)?.etapasDesligadas ?? []
  return ETAPAS_DA_VENDA.filter((chave) => ETAPAS_OBRIGATORIAS.includes(chave) || !desligadas.includes(chave))
}

/**
 * A empresa que compra o material e recebe o dinheiro da obra. É a responsável pela obra, menos na filial do RET:
 * lá a filial só registra o CNPJ, e quem compra e recebe é a matriz (a construtora). Vazio quando não dá para saber qual é.
 */
export function empresaQueMovimenta(base: Pick<BaseDados, 'empresas'>, obra: Pick<Obra, 'empresaDeVendasId' | 'matrizId'> | undefined): Empresa | null {
  const daObra = base.empresas.find((item) => item.id === obra?.empresaDeVendasId)
  if (daObra?.tipo !== 'FILIAL_RET') return daObra ?? null
  const construtoras = base.empresas.filter((item) => item.tipo === 'CONSTRUTORA' && !item.inativa)
  return construtoras.find((item) => item.id === obra?.matrizId) ?? (construtoras.length === 1 ? construtoras[0]! : null)
}

/** Quem aparece como credor do valor extra quando ninguém escolheu: quem recebe o dinheiro da obra. */
export function credorPadraoDoExtra(base: Pick<BaseDados, 'empresas'>, obra: Pick<Obra, 'empresaDeVendasId' | 'matrizId'>): string | null {
  return empresaQueMovimenta(base, obra)?.id ?? obra.empresaDeVendasId ?? null
}

/** Qual construtora é a matriz desta obra. Só o administrador; usado quando há mais de uma. */
export function definirMatrizDaObra(base: BaseDados, autorId: string, obraId: string, empresaId: string | null): Resultado {
  if (!podeGerirEmpresas(base, autorId)) return { ok: false, erro: SO_ADMIN_EMPRESAS }
  if (!base.obras.some((item) => item.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  if (empresaId && !base.empresas.some((item) => item.id === empresaId && item.tipo === 'CONSTRUTORA' && !item.inativa)) return { ok: false, erro: 'Escolha uma construtora ativa.' }
  return { ok: true, id: obraId, base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? { ...item, matrizId: empresaId } : item)) } }
}

export const HONORARIOS_PADRAO = 20

export const LIMITE_DO_NOME_ABREVIADO = 16

/** Honorários do contrato: o que as configurações dizem, ou 20%. */
export const honorariosDoContrato = (base: Pick<BaseDados, 'configuracoesVendas'>): number => configuracaoDeVendas(base).honorariosPercentual ?? HONORARIOS_PADRAO

/** O foro do contrato: o da obra, senão o padrão das configurações, senão a cidade da obra. */
export const comarcaDaObra = (base: Pick<BaseDados, 'configuracoesVendas'>, obra: Pick<Obra, 'comarca' | 'cidade'>): string =>
  obra.comarca?.trim() || configuracaoDeVendas(base).comarcaPadrao?.trim() || obra.cidade

export const configuracaoDeVendas = (base: Pick<BaseDados, 'configuracoesVendas'>): ConfiguracaoDeVendas =>
  base.configuracoesVendas.find((item) => item.id === ID_CONFIGURACAO_DE_VENDAS) ?? { id: ID_CONFIGURACAO_DE_VENDAS, jurosMensalPercentual: null, multaPercentual: null }

export function salvarConfiguracaoDeVendas(base: BaseDados, autorId: string, entrada: { jurosMensalPercentual: number | null; multaPercentual: number | null; etapasDesligadas?: ChaveEtapaVenda[]; honorariosPercentual?: number | null; comarcaPadrao?: string; modeloDoContrato?: string; modeloDaPromissoria?: string }): Resultado {
  if (!podeGerirEmpresas(base, autorId)) return { ok: false, erro: SO_ADMIN_EMPRESAS }
  const erros: Record<string, string> = {}
  if (entrada.jurosMensalPercentual !== null && !(entrada.jurosMensalPercentual >= 0 && entrada.jurosMensalPercentual <= 100)) erros.juros = 'Juros: informe de 0 a 100.'
  if (entrada.multaPercentual !== null && !(entrada.multaPercentual >= 0 && entrada.multaPercentual <= 100)) erros.multa = 'Multa: informe de 0 a 100.'
  if (entrada.honorariosPercentual !== undefined && entrada.honorariosPercentual !== null && !(entrada.honorariosPercentual >= 0 && entrada.honorariosPercentual <= 100)) erros.honorarios = 'Honorários: informe de 0 a 100.'
  const desconhecidos = entrada.modeloDoContrato ? marcadoresDesconhecidos(entrada.modeloDoContrato) : []
  if (desconhecidos.length > 0) erros.modelo = `O modelo tem marcadores que o app não conhece: ${desconhecidos.map((nome) => `{{${nome}}}`).join(', ')}.`
  const desconhecidosNota = entrada.modeloDaPromissoria ? marcadoresDesconhecidos(entrada.modeloDaPromissoria, MARCADORES_DA_PROMISSORIA) : []
  if (desconhecidosNota.length > 0) erros.modeloPromissoria = `O modelo da nota tem marcadores que o app não conhece: ${desconhecidosNota.map((nome) => `{{${nome}}}`).join(', ')}.`
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const antiga = configuracaoDeVendas(base)
  const honorarios = entrada.honorariosPercentual === undefined ? antiga.honorariosPercentual ?? null : entrada.honorariosPercentual
  const comarca = (entrada.comarcaPadrao ?? antiga.comarcaPadrao ?? '').trim()
  const modelo = (entrada.modeloDoContrato ?? antiga.modeloDoContrato ?? '').trim()
  const modeloNota = (entrada.modeloDaPromissoria ?? antiga.modeloDaPromissoria ?? '').trim()
  const desligadas = (entrada.etapasDesligadas ?? configuracaoDeVendas(base).etapasDesligadas ?? []).filter((chave) => !ETAPAS_OBRIGATORIAS.includes(chave))
  const nova: ConfiguracaoDeVendas = { id: ID_CONFIGURACAO_DE_VENDAS, jurosMensalPercentual: entrada.jurosMensalPercentual, multaPercentual: entrada.multaPercentual, ...(desligadas.length > 0 ? { etapasDesligadas: desligadas } : {}), ...(honorarios !== null ? { honorariosPercentual: honorarios } : {}), ...(comarca ? { comarcaPadrao: comarca } : {}), ...(modelo ? { modeloDoContrato: modelo } : {}), ...(modeloNota ? { modeloDaPromissoria: modeloNota } : {}) }
  return { ok: true, id: nova.id, base: { ...base, configuracoesVendas: [...base.configuracoesVendas.filter((item) => item.id !== nova.id), nova] } }
}

