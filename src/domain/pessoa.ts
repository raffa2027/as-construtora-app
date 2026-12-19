import { interpretarNumero, formatarNumero } from '@/domain/datas'
import { ROTULO_PAPEL, ROTULO_TIPO_PESSOA, type PapelPessoa, type Pessoa, type TipoPessoa, type Usuario, type Perfil } from '@/domain/tipos'

export type IdCampoPessoa =
  | 'nome'
  | 'cpf'
  | 'razaoSocial'
  | 'nomeFantasia'
  | 'cnpj'
  | 'inscricao'
  | 'contato'
  | 'pix'
  | 'banco'
  | 'agencia'
  | 'conta'
  | 'servicosOuMateriais'
  | 'emiteNf'
  | 'usuarioId'
  | 'email'
  | 'creci'
  | 'comissaoPercentual'

export type CampoPessoa = {
  id: IdCampoPessoa
  obrigatorio: boolean
  grupo: 'identidade' | 'contato' | 'pagamento' | 'outros' | 'vinculo'
}

const PAGAMENTO: CampoPessoa[] = [
  { id: 'pix', obrigatorio: false, grupo: 'pagamento' },
  { id: 'banco', obrigatorio: false, grupo: 'pagamento' },
  { id: 'agencia', obrigatorio: false, grupo: 'pagamento' },
  { id: 'conta', obrigatorio: false, grupo: 'pagamento' },
]

const COMUNS: CampoPessoa[] = [
  { id: 'contato', obrigatorio: false, grupo: 'contato' },
  ...PAGAMENTO,
  { id: 'servicosOuMateriais', obrigatorio: false, grupo: 'outros' },
  { id: 'emiteNf', obrigatorio: false, grupo: 'outros' },
]

/** Corretor e correspondente da Caixa não se misturam com nenhum outro tipo de parceiro: cada um tem o seu cadastro. */
export const PAPEIS_EXCLUSIVOS: PapelPessoa[] = ['CORRETOR', 'CORRESPONDENTE']
export const ERRO_PAPEL_EXCLUSIVO = 'Corretor e correspondente da Caixa não se misturam com outros tipos. Faça um cadastro para cada um.'

/** Marca ou desmarca um tipo de parceiro respeitando os exclusivos: ao marcar um exclusivo sobra só ele; ao marcar outro tipo, os exclusivos saem. */
export function alternarPapel(papeis: PapelPessoa[], papel: PapelPessoa): PapelPessoa[] {
  if (papeis.includes(papel)) return papeis.filter((item) => item !== papel)
  if (PAPEIS_EXCLUSIVOS.includes(papel)) return [papel]
  return [...papeis.filter((item) => !PAPEIS_EXCLUSIVOS.includes(item)), papel]
}

export function papelExigeUsuario(papel: PapelPessoa): boolean {
  return papel === 'ENGENHEIRO' || papel === 'ENCARREGADO'
}

export function papeisExigemVinculo(papeis: PapelPessoa[]): boolean {
  return papeis.some(papelExigeUsuario)
}

/** O formulário muda com o tipo de pessoa. Pix e banco entram em todos os papéis. O login do engenheiro ou encarregado é opcional. */
export function camposDoCadastro(tipo: TipoPessoa, papeis: PapelPessoa[]): CampoPessoa[] {
  const identidade: CampoPessoa[] =
    tipo === 'PF'
      ? [
          { id: 'nome', obrigatorio: true, grupo: 'identidade' },
          { id: 'cpf', obrigatorio: true, grupo: 'identidade' },
        ]
      : [
          { id: 'razaoSocial', obrigatorio: true, grupo: 'identidade' },
          { id: 'nomeFantasia', obrigatorio: true, grupo: 'identidade' },
          { id: 'cnpj', obrigatorio: true, grupo: 'identidade' },
          { id: 'inscricao', obrigatorio: false, grupo: 'identidade' },
        ]
  const vinculo: CampoPessoa[] = papeisExigemVinculo(papeis)
    ? [{ id: 'usuarioId', obrigatorio: false, grupo: 'vinculo' }]
    : []
  const venda: CampoPessoa[] = [
    ...(papeis.includes('CORRETOR') || papeis.includes('CORRESPONDENTE') ? [{ id: 'email' as const, obrigatorio: false, grupo: 'contato' as const }] : []),
    ...(papeis.includes('CORRETOR') ? [{ id: 'creci' as const, obrigatorio: false, grupo: 'outros' as const }, { id: 'comissaoPercentual' as const, obrigatorio: false, grupo: 'outros' as const }] : []),
  ]
  return [...identidade, ...COMUNS, ...venda, ...vinculo]
}

/** E-mail simples: texto@texto.texto, sem espaços. */
export const emailValido = (valor: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim())

export function soDigitos(valor: string): string {
  return valor.replace(/\D/g, '')
}

/** 000.000.000-00, preenchido enquanto digita. */
export function formatarCpf(valor: string): string {
  const d = soDigitos(valor).slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

/** 00.000.000/0000-00, preenchido enquanto digita. */
export function formatarCnpj(valor: string): string {
  const d = soDigitos(valor).slice(0, 14)
  if (d.length <= 2) return d
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

/** 00000-000, preenchido enquanto digita. */
export function formatarCep(valor: string): string {
  const d = soDigitos(valor).slice(0, 8)
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`
}

/** Celular (11 dígitos): (11) 91234-5678. Fixo (10 dígitos): (11) 1234-5678. */
export function formatarTelefone(valor: string): string {
  const d = soDigitos(valor).slice(0, 11)
  if (d.length === 0) return ''
  if (d.length <= 2) return `(${d}`
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function telefoneValido(valor: string): boolean {
  const d = soDigitos(valor)
  if (d.length !== 10 && d.length !== 11) return false
  if (d[0] === '0' || d[1] === '0') return false
  return d.length === 10 || d[2] === '9'
}

export function cpfValido(valor: string): boolean {
  const d = soDigitos(valor)
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const digito = (tamanho: number) => {
    let soma = 0
    for (let i = 0; i < tamanho; i += 1) soma += Number(d[i]) * (tamanho + 1 - i)
    const mod = (soma * 10) % 11
    return mod === 10 ? 0 : mod
  }
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10])
}

export function cnpjValido(valor: string): boolean {
  const d = soDigitos(valor)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const digito = (tamanho: number) => {
    const pesos = tamanho === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    let soma = 0
    for (let i = 0; i < tamanho; i += 1) soma += Number(d[i]) * pesos[i]!
    const mod = soma % 11
    return mod < 2 ? 0 : 11 - mod
  }
  return digito(12) === Number(d[12]) && digito(13) === Number(d[13])
}

export function nomeExibicaoPessoa(pessoa: Pick<Pessoa, 'tipoPessoa' | 'nome' | 'nomeFantasia' | 'razaoSocial'>): string {
  if (pessoa.tipoPessoa === 'PF') return pessoa.nome.trim()
  return pessoa.nomeFantasia.trim() || pessoa.razaoSocial.trim()
}

export type RascunhoPessoa = {
  papeis: PapelPessoa[]
  tipoPessoa: TipoPessoa
  nome: string
  cpf: string
  razaoSocial: string
  nomeFantasia: string
  cnpj: string
  inscricao: string
  contato: string
  pix: string
  banco: string
  agencia: string
  conta: string
  servicosOuMateriais: string
  atividadeIds: string[]
  emiteNf: boolean
  usuarioId: string | null
  email: string
  creci: string
  comissaoPercentual: string
}

export function rascunhoVazio(): RascunhoPessoa {
  return {
    papeis: ['EMPREITEIRO'],
    tipoPessoa: 'PF',
    nome: '',
    cpf: '',
    razaoSocial: '',
    nomeFantasia: '',
    cnpj: '',
    inscricao: '',
    contato: '',
    pix: '',
    banco: '',
    agencia: '',
    conta: '',
    servicosOuMateriais: '',
    atividadeIds: [],
    emiteNf: false,
    usuarioId: null,
    email: '',
    creci: '',
    comissaoPercentual: '',
  }
}

export function pessoaParaRascunho(pessoa: Pessoa): RascunhoPessoa {
  return {
    papeis: pessoa.papeis,
    tipoPessoa: pessoa.tipoPessoa,
    nome: pessoa.nome,
    cpf: formatarCpf(pessoa.cpf),
    razaoSocial: pessoa.razaoSocial,
    nomeFantasia: pessoa.nomeFantasia,
    cnpj: formatarCnpj(pessoa.cnpj),
    inscricao: pessoa.inscricao,
    contato: pessoa.contato,
    pix: pessoa.pix,
    banco: pessoa.banco,
    agencia: pessoa.agencia,
    conta: pessoa.conta,
    servicosOuMateriais: pessoa.servicosOuMateriais,
    atividadeIds: pessoa.atividadeIds ?? [],
    emiteNf: pessoa.emiteNf,
    usuarioId: pessoa.usuarioId,
    email: pessoa.email ?? '',
    creci: pessoa.creci ?? '',
    comissaoPercentual: pessoa.comissaoPercentual === null || pessoa.comissaoPercentual === undefined ? '' : formatarNumero(pessoa.comissaoPercentual),
  }
}

export function usuarioCompativelComPapeis(usuario: Usuario, perfil: Perfil | undefined, papeis: PapelPessoa[]): boolean {
  if (!papeisExigemVinculo(papeis)) return false
  if (!usuario.ativo || usuario.administradorGeral || !perfil) return false
  if (perfil.codigo === null) return true
  if (papeis.includes('ENGENHEIRO') && perfil.codigo === 'engenheiro') return true
  if (papeis.includes('ENCARREGADO') && perfil.codigo === 'encarregado') return true
  return false
}

export function dadosParaPagamento(pessoa: Pick<Pessoa, 'pix' | 'banco' | 'agencia' | 'conta'>): { ok: true } | { ok: false; erro: string } {
  const temPix = pessoa.pix.trim().length > 0
  const temBanco = Boolean(pessoa.banco.trim() && pessoa.agencia.trim() && pessoa.conta.trim())
  if (temPix || temBanco) return { ok: true }
  return { ok: false, erro: 'Para solicitar pagamento, informe o Pix ou o banco, a agência e a conta.' }
}

export function validarPessoa(rascunho: RascunhoPessoa): { ok: true; valor: Omit<Pessoa, 'id'> } | { ok: false; erros: Record<string, string> } {
  const erros: Record<string, string> = {}
  const campos = camposDoCadastro(rascunho.tipoPessoa, rascunho.papeis)
  const ids = new Set(campos.map((campo) => campo.id))

  if (ids.has('nome') && !rascunho.nome.trim()) erros.nome = 'Informe o nome.'
  if (ids.has('cpf')) {
    if (!rascunho.cpf.trim()) erros.cpf = 'Informe o CPF.'
    else if (!cpfValido(rascunho.cpf)) erros.cpf = 'CPF inválido.'
  }
  if (ids.has('razaoSocial') && !rascunho.razaoSocial.trim()) erros.razaoSocial = 'Informe a razão social.'
  if (ids.has('nomeFantasia') && !rascunho.nomeFantasia.trim()) erros.nomeFantasia = 'Informe o nome fantasia.'
  if (ids.has('cnpj')) {
    if (!rascunho.cnpj.trim()) erros.cnpj = 'Informe o CNPJ.'
    else if (!cnpjValido(rascunho.cnpj)) erros.cnpj = 'CNPJ inválido.'
  }
  if (rascunho.contato.trim() && !telefoneValido(rascunho.contato)) erros.contato = 'Telefone inválido. Use DDD e 8 ou 9 dígitos.'
  if (rascunho.papeis.length === 0) erros.papeis = 'Escolha ao menos um parceiro.'
  else if (rascunho.papeis.length > 1 && rascunho.papeis.some((papel) => PAPEIS_EXCLUSIVOS.includes(papel))) erros.papeis = ERRO_PAPEL_EXCLUSIVO
  if (ids.has('email') && rascunho.email.trim() && !emailValido(rascunho.email)) erros.email = 'E-mail inválido.'
  let comissao: number | null = null
  if (ids.has('comissaoPercentual') && rascunho.comissaoPercentual.trim()) {
    const numero = interpretarNumero(rascunho.comissaoPercentual)
    if (typeof numero !== 'number' || numero < 0 || numero > 100) erros.comissaoPercentual = 'Informe um percentual de 0 a 100.'
    else comissao = numero
  }

  if (Object.keys(erros).length > 0) return { ok: false, erros }

  const pf = rascunho.tipoPessoa === 'PF'
  return {
    ok: true,
    valor: {
      papeis: rascunho.papeis,
      tipoPessoa: rascunho.tipoPessoa,
      nome: pf ? rascunho.nome.trim() : '',
      cpf: pf ? soDigitos(rascunho.cpf) : '',
      razaoSocial: pf ? '' : rascunho.razaoSocial.trim(),
      nomeFantasia: pf ? '' : rascunho.nomeFantasia.trim(),
      cnpj: pf ? '' : soDigitos(rascunho.cnpj),
      inscricao: pf ? '' : rascunho.inscricao.trim(),
      contato: formatarTelefone(rascunho.contato),
      pix: rascunho.pix.trim(),
      banco: rascunho.banco.trim(),
      agencia: rascunho.agencia.trim(),
      conta: rascunho.conta.trim(),
      servicosOuMateriais: rascunho.servicosOuMateriais.trim(),
      atividadeIds: rascunho.papeis.some((papel) => papel === 'EMPREITEIRO' || papel === 'PRESTADOR') ? [...new Set(rascunho.atividadeIds)] : [],
      emiteNf: rascunho.emiteNf,
      usuarioId: papeisExigemVinculo(rascunho.papeis) ? rascunho.usuarioId : null,
      ...(ids.has('email') ? { email: rascunho.email.trim() } : {}),
      ...(ids.has('creci') ? { creci: rascunho.creci.trim() } : {}),
      ...(ids.has('comissaoPercentual') ? { comissaoPercentual: comissao } : {}),
    },
  }
}

/** Engenheiro e encarregado são terceirizados ligados a um usuário do app: só o administrador cadastra e edita. */
export const PAPEIS_SO_ADMINISTRADOR: PapelPessoa[] = ['ENGENHEIRO', 'ENCARREGADO']
export const SO_ADMIN_CADASTRA_ENGENHEIRO = 'Só o administrador cadastra ou edita parceiro do tipo Engenheiro ou Encarregado.'

export function temPapelSoAdministrador(papeis: PapelPessoa[]): boolean {
  return papeis.some((papel) => PAPEIS_SO_ADMINISTRADOR.includes(papel))
}

const ROTULO_MUDANCA: Partial<Record<keyof Omit<Pessoa, 'id'>, string>> = {
  tipoPessoa: 'tipo de pessoa', nome: 'nome', cpf: 'CPF', razaoSocial: 'razão social', nomeFantasia: 'nome fantasia', cnpj: 'CNPJ', inscricao: 'inscrição',
  contato: 'telefone', email: 'e-mail', creci: 'CRECI', comissaoPercentual: 'percentual de comissão', servicosOuMateriais: 'serviços ou materiais', usuarioId: 'usuário do app',
}

const texto = (valor: string) => (valor.trim() ? `"${valor.trim()}"` : 'vazio')

/** O que mudou entre o cadastro gravado e o novo, em frases curtas. Dados de pagamento aparecem sem os valores. */
export function mudancasDoParceiro(antes: Pessoa, depois: Omit<Pessoa, 'id'>, nomeDaAtividade: (id: string) => string): string[] {
  const mudancas: string[] = []
  for (const [campo, rotulo] of Object.entries(ROTULO_MUDANCA) as [keyof Omit<Pessoa, 'id'>, string][]) {
    const a = String(antes[campo] ?? '')
    const b = String(depois[campo] ?? '')
    if (a !== b) mudancas.push(campo === 'usuarioId' ? `${rotulo} alterado` : `${rotulo} (de ${texto(a)} para ${texto(b)})`)
  }
  if (antes.emiteNf !== depois.emiteNf) mudancas.push(`emite nota fiscal (${depois.emiteNf ? 'passou a emitir' : 'deixou de emitir'})`)
  const papeisAntes = antes.papeis.join(',')
  if (papeisAntes !== depois.papeis.join(',')) {
    const tira = antes.papeis.filter((papel) => !depois.papeis.includes(papel)).map((papel) => ROTULO_PAPEL[papel])
    const poe = depois.papeis.filter((papel) => !antes.papeis.includes(papel)).map((papel) => ROTULO_PAPEL[papel])
    mudancas.push(`tipos de parceiro (${[poe.length ? `incluiu ${poe.join(', ')}` : '', tira.length ? `tirou ${tira.join(', ')}` : ''].filter(Boolean).join('; ')})`)
  }
  const antigas = antes.atividadeIds ?? []
  const novas = depois.atividadeIds ?? []
  const incluidas = novas.filter((id) => !antigas.includes(id)).map(nomeDaAtividade)
  const tiradas = antigas.filter((id) => !novas.includes(id)).map(nomeDaAtividade)
  if (incluidas.length || tiradas.length) {
    mudancas.push(`atividades (${[incluidas.length ? `incluiu ${incluidas.join(', ')}` : '', tiradas.length ? `tirou ${tiradas.join(', ')}` : ''].filter(Boolean).join('; ')})`)
  }
  if (antes.pix !== depois.pix || antes.banco !== depois.banco || antes.agencia !== depois.agencia || antes.conta !== depois.conta) mudancas.push('dados de pagamento alterados')
  return mudancas
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')

/**
 * Busca livre na lista de parceiros: cada palavra digitada precisa combinar com algum dado do cadastro
 * (nome, tipos, pessoa física ou jurídica, atividades, documentos, telefone, serviços). Sem dados de pagamento.
 */
export function parceiroCombinaComBusca(pessoa: Pessoa, nomesDasAtividades: string[], busca: string): boolean {
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean)
  if (palavras.length === 0) return true
  const executa = pessoa.papeis.includes('EMPREITEIRO') || pessoa.papeis.includes('PRESTADOR')
  const campos = [
    nomeExibicaoPessoa(pessoa), pessoa.nome, pessoa.razaoSocial, pessoa.nomeFantasia, pessoa.servicosOuMateriais,
    ...pessoa.papeis.map((papel) => ROTULO_PAPEL[papel]), ROTULO_TIPO_PESSOA[pessoa.tipoPessoa], ...(executa ? nomesDasAtividades : []),
  ].map((valor) => semAcento(valor ?? ''))
  const numeros = [pessoa.cpf, pessoa.cnpj, pessoa.contato].map((valor) => (valor ?? '').replace(/\D/g, ''))
  return palavras.every((palavra) => {
    const digitos = palavra.replace(/\D/g, '')
    return campos.some((campo) => campo.includes(palavra)) || (digitos.length > 0 && digitos === palavra.replace(/[.\-/()]/g, '') && numeros.some((n) => n.includes(digitos)))
  })
}
