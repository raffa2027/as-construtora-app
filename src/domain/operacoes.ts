import { marcarTrocas } from '@/domain/logoVersoes'
import { AVISO_PADRAO_DIAS, marcarVigente, proximoNumeroRevisao, validarAntecedencia, validarValidade } from '@/domain/documentos'
import { formatarNumero, interpretarData, interpretarNumero } from '@/domain/datas'
import { permissoesVazias, pode, podeCriarObra, podeEditarObra, obrasVisiveis } from '@/domain/permissoes'
import { mudancasDoParceiro, nomeExibicaoPessoa, soDigitos, papeisExigemVinculo, SO_ADMIN_CADASTRA_ENGENHEIRO, temPapelSoAdministrador, usuarioCompativelComPapeis, validarPessoa, type RascunhoPessoa } from '@/domain/pessoa'
import { chaveBlocoNumero, decidirRemocao, usosDaUnidade, rotuloUnidade } from '@/domain/unidades'
import { lerEstrutura, opcoesDeAndar, opcoesDeBloco, estruturaVazia, textoOficial, type EntradaEstrutura } from '@/domain/estrutura'
import { problemaDaSenha } from '@/domain/senha'
import { podeAlterarFoto } from '@/domain/imagens'
import type {
  Acao,
  AmbitoDocumento,
  ArquivoRevisao,
  BaseDados,
  EfeitoOverride,
  EscopoRevogacao,
  ImagemGuardada,
  ImagemPronta,
  LogoEmpresa,
  Modulo,
  Obra,
  Perfil,
  Relogio,
  RevogacaoDocumento,
  StatusEmpreendimento,
  Unidade,
  Usuario,
} from '@/domain/tipos'
import { STATUS_EDITAVEIS_ETAPA1, UFS } from '@/domain/tipos'

export type Falha = { ok: false; erro: string; erros?: Record<string, string> }
export type Sucesso = { ok: true; base: BaseDados; id?: string }
export type Resultado = Sucesso | Falha

const SEM_PERMISSAO = 'Sem permissão para esta ação.'

function ator(base: BaseDados, usuarioId: string): { usuario: Usuario; perfil: Perfil } | null {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  if (!usuario) return null
  const perfil = base.perfis.find((item) => item.id === usuario.perfilId)
  if (!perfil) return null
  return { usuario, perfil }
}

function autorizado(
  base: BaseDados,
  usuarioId: string,
  modulo: Modulo,
  acao: Acao,
  contexto?: { obraId?: string | null; tipoDocumentoId?: string | null },
): { usuario: Usuario; perfil: Perfil } | null {
  const atual = ator(base, usuarioId)
  if (!atual) return null
  if (!pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, acao, contexto)) return null
  return atual
}

function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

function dataOpcional(texto: string, rotulo: string, erros: Record<string, string>, campo: string): string | null | undefined {
  const valor = interpretarData(texto)
  if (valor === 'invalida') {
    erros[campo] = `${rotulo}: use dia/mês/ano.`
    return undefined
  }
  return valor
}

function numeroOpcional(
  texto: string,
  erros: Record<string, string>,
  campo: string,
  mensagem: string,
  minimo: number,
): number | null | undefined {
  const valor = interpretarNumero(texto)
  if (valor === 'invalido') {
    erros[campo] = mensagem
    return undefined
  }
  if (valor !== null && valor < minimo) {
    erros[campo] = mensagem
    return undefined
  }
  return valor
}

export function autenticar(base: BaseDados, email: string, senhaHash: string): Usuario | null {
  const normalizado = email.trim().toLowerCase()
  const usuario = base.usuarios.find((item) => item.email === normalizado && item.senhaHash === senhaHash)
  if (!usuario) return null
  if (!usuario.ativo && !usuario.administradorGeral) return null
  return usuario
}

export type EntradaUsuario = {
  nome: string
  email: string
  senha: string
  perfilId: string
  ativo: boolean
  obraIds: string[]
  parceiroId: string | null
  overrides: { modulo: Modulo; acao: Acao; efeito: EfeitoOverride }[]
  fazVisitas?: boolean
}

function validarUsuario(base: BaseDados, entrada: EntradaUsuario, ignorarId?: string): { erros: Record<string, string>; email: string } {
  const erros: Record<string, string> = {}
  const email = entrada.email.trim().toLowerCase()
  if (!entrada.nome.trim()) erros.nome = 'Informe o nome.'
  if (!emailValido(email)) erros.email = 'Informe um e-mail válido.'
  else if (base.usuarios.some((item) => item.email === email && item.id !== ignorarId)) erros.email = 'Já existe usuário com este e-mail.'
  if (!base.perfis.some((perfil) => perfil.id === entrada.perfilId)) erros.perfilId = 'Escolha um perfil.'
  if (!ignorarId && !entrada.senha) erros.senha = 'Informe uma senha.'
  const problema = entrada.senha ? problemaDaSenha(entrada.senha, entrada.nome, email) : null
  if (problema) erros.senha = problema
  const chaves = new Set<string>()
  for (const extra of entrada.overrides) {
    const chave = `${extra.modulo}:${extra.acao}`
    if (chaves.has(chave)) erros.overrides = 'Há duas regras para a mesma ação. Deixe só uma.'
    chaves.add(chave)
  }
  return { erros, email }
}

const SEM_PERMISSAO_ATIVAR = 'Seu perfil não pode ativar ou inativar usuários.'

function podeAtivarUsuarios(base: BaseDados, autor: { usuario: Usuario; perfil: Perfil }): boolean {
  return pode(autor.usuario, autor.perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'aprovar')
}

/** Por que o autor não pode mudar o Ativo deste usuário. Nulo quando pode. */
export function bloqueioDeAtivacao(base: BaseDados, autorId: string, alvoId: string): string | null {
  const autor = ator(base, autorId)
  const alvo = base.usuarios.find((item) => item.id === alvoId)
  if (!autor || !alvo) return SEM_PERMISSAO_ATIVAR
  if (alvo.administradorGeral) return 'O administrador geral não pode ser desativado.'
  if (!podeAtivarUsuarios(base, autor)) return SEM_PERMISSAO_ATIVAR
  if (autorId === alvoId) return 'Ninguém ativa ou inativa o próprio acesso.'
  const alvoAdmin = base.perfis.find((perfil) => perfil.id === alvo.perfilId)?.codigo === 'admin'
  if (alvoAdmin && !autor.usuario.administradorGeral) return 'Só o administrador geral ativa ou inativa outro administrador.'
  return null
}

export function definirAtivo(base: BaseDados, autorId: string, usuarioId: string, ativo: boolean): Resultado {
  const bloqueio = bloqueioDeAtivacao(base, autorId, usuarioId)
  if (bloqueio) return { ok: false, erro: bloqueio }
  return { ok: true, id: usuarioId, base: { ...base, usuarios: base.usuarios.map((item) => (item.id === usuarioId ? { ...item, ativo } : item)) } }
}

/** O administrador geral e quem está no perfil de administrador são os únicos que distribuem permissões. */
const mandaNasPermissoes = (autor: { usuario: Usuario; perfil: Perfil }): boolean => autor.usuario.administradorGeral || autor.perfil.codigo === 'admin'

export function criarUsuario(base: BaseDados, autorId: string, entrada: EntradaUsuario, senhaHash: string, relogio: Relogio): Resultado {
  const autor = ator(base, autorId)
  if (!autor || !pode(autor.usuario, autor.perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')) {
    return { ok: false, erro: SEM_PERMISSAO }
  }
  const perfilAlvo = base.perfis.find((perfil) => perfil.id === entrada.perfilId)
  if (perfilAlvo?.codigo === 'admin' && !autor.usuario.administradorGeral) {
    return { ok: false, erro: 'Só o administrador master cria outro administrador.' }
  }
  if (!entrada.ativo && !podeAtivarUsuarios(base, autor)) return { ok: false, erro: SEM_PERMISSAO_ATIVAR }
  const { erros, email } = validarUsuario(base, entrada)
  if (Object.keys(erros).length) return { ok: false, erro: 'Revise o usuário.', erros }
  if (!mandaNasPermissoes(autor) && entrada.overrides.some((extra) => extra.efeito === 'conceder')) {
    return { ok: false, erro: 'Só o administrador concede permissão extra.' }
  }
  const id = relogio.novoId()
  const usuario: Usuario = {
    id,
    nome: entrada.nome.trim(),
    email,
    senhaHash,
    perfilId: entrada.perfilId,
    ativo: entrada.ativo,
    administradorGeral: false,
    obraIds: [...new Set(entrada.obraIds)],
    fornecedorId: null,
    foto: null,
    apagarFoto: false,
    trocaSenhaObrigatoria: true,
    bloqueado: false,
    tentativasFalhas: 0,
    bloqueioAte: null,
    sessaoVersao: 0,
  }
  const overrides = entrada.overrides.map((extra) => ({ id: relogio.novoId(), usuarioId: id, ...extra }))
  const ligado = aplicarVinculoParceiro(
    { ...base, usuarios: [...base.usuarios, usuario], overridesPermissao: [...base.overridesPermissao, ...overrides] },
    id,
    entrada.parceiroId,
  )
  if (!ligado.ok) return ligado
  return { ok: true, id, base: ligado.base }
}

export function atualizarUsuario(
  base: BaseDados,
  autorId: string,
  usuarioId: string,
  entrada: EntradaUsuario,
  senhaHash: string | null,
  relogio: Relogio,
): Resultado {
  const atual = base.usuarios.find((item) => item.id === usuarioId)
  if (!atual) return { ok: false, erro: 'Usuário não encontrado.' }
  const autor = ator(base, autorId)
  if (!autor) return { ok: false, erro: SEM_PERMISSAO }
  const editandoASi = autorId === usuarioId
  const podeGerir = pode(autor.usuario, autor.perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  if (!podeGerir && !editandoASi) return { ok: false, erro: SEM_PERMISSAO }
  if (entrada.ativo !== atual.ativo) {
    const bloqueio = bloqueioDeAtivacao(base, autorId, usuarioId)
    if (bloqueio) return { ok: false, erro: bloqueio }
  }
  if (editandoASi && !podeGerir) {
    if (entrada.perfilId !== atual.perfilId || entrada.ativo !== atual.ativo || entrada.obraIds.join() !== atual.obraIds.join()) {
      return { ok: false, erro: 'Você só pode alterar o próprio nome, e-mail e senha.' }
    }
  }
  const { erros, email } = validarUsuario(base, { ...entrada, senha: entrada.senha }, usuarioId)
  if (Object.keys(erros).length) return { ok: false, erro: 'Revise o usuário.', erros }
  if (atual.administradorGeral) {
    if (entrada.perfilId !== atual.perfilId) return { ok: false, erro: 'O administrador geral permanece no perfil de acesso total.' }
  }
  const usuario: Usuario = {
    ...atual,
    nome: entrada.nome.trim(),
    email,
    senhaHash: senhaHash ?? atual.senhaHash,
    perfilId: atual.administradorGeral ? atual.perfilId : entrada.perfilId,
    ativo: atual.administradorGeral ? true : entrada.ativo,
    administradorGeral: atual.administradorGeral,
    fazVisitas: atual.administradorGeral ? (entrada.fazVisitas ?? atual.fazVisitas) : undefined,
    obraIds: atual.administradorGeral ? atual.obraIds : [...new Set(entrada.obraIds)],
  }
  if (!autor.usuario.administradorGeral && entrada.perfilId !== atual.perfilId) {
    if (editandoASi) return { ok: false, erro: 'Só o administrador muda o seu perfil.' }
    if (base.perfis.find((item) => item.id === entrada.perfilId)?.codigo === 'admin') return { ok: false, erro: 'Só o administrador master cria outro administrador.' }
  }
  const restantes = base.overridesPermissao.filter((item) => item.usuarioId !== usuarioId)
  const anteriores = base.overridesPermissao.filter((item) => item.usuarioId === usuarioId)
  // A regra que não mudou fica como estava: regravar com outro código pareceria uma concessão nova.
  const igual = (extra: EntradaUsuario['overrides'][number]) => anteriores.find((item) => item.modulo === extra.modulo && item.acao === extra.acao && item.efeito === extra.efeito)
  const overrides = atual.administradorGeral
    ? []
    : entrada.overrides.map((extra) => igual(extra) ?? { id: relogio.novoId(), usuarioId, ...extra })
  if (!mandaNasPermissoes(autor)) {
    if (overrides.some((item) => item.efeito === 'conceder' && !anteriores.includes(item))) return { ok: false, erro: 'Só o administrador concede permissão extra.' }
    if (editandoASi && anteriores.some((item) => item.efeito === 'revogar' && !overrides.includes(item))) return { ok: false, erro: 'Só o administrador tira uma restrição sua.' }
  }
  const ligado = aplicarVinculoParceiro(
    {
      ...base,
      usuarios: base.usuarios.map((item) => (item.id === usuarioId ? usuario : item)),
      overridesPermissao: [...restantes, ...overrides],
    },
    usuarioId,
    podeGerir ? entrada.parceiroId : atual.fornecedorId,
  )
  if (!ligado.ok) return ligado
  return { ok: true, id: usuarioId, base: ligado.base }
}

export function criarPerfil(base: BaseDados, autorId: string, nome: string, relogio: Relogio): Resultado {
  if (!autorizado(base, autorId, 'usuarios', 'lancar')) return { ok: false, erro: SEM_PERMISSAO }
  const nomeLimpo = nome.trim()
  if (!nomeLimpo) return { ok: false, erro: 'Informe o nome do perfil.', erros: { nome: 'Informe o nome do perfil.' } }
  if (base.perfis.some((perfil) => perfil.nome.localeCompare(nomeLimpo, 'pt-BR', { sensitivity: 'base' }) === 0)) {
    return { ok: false, erro: 'Já existe um perfil com este nome.', erros: { nome: 'Já existe um perfil com este nome.' } }
  }
  const id = relogio.novoId()
  const perfil: Perfil = { id, nome: nomeLimpo, codigo: null, sistema: false, acessoTotal: false, permissoes: permissoesVazias() }
  return { ok: true, id, base: { ...base, perfis: [...base.perfis, perfil] } }
}

export function atualizarPerfil(base: BaseDados, autorId: string, perfilId: string, nome: string, permissoes: Perfil['permissoes']): Resultado {
  if (!autorizado(base, autorId, 'usuarios', 'lancar')) return { ok: false, erro: SEM_PERMISSAO }
  const perfil = base.perfis.find((item) => item.id === perfilId)
  if (!perfil) return { ok: false, erro: 'Perfil não encontrado.' }
  if (perfil.acessoTotal || perfil.codigo === 'admin') {
    return { ok: false, erro: 'O perfil de administrador geral permanece com acesso total.' }
  }
  const autor = ator(base, autorId)!
  const ligouAlguma = Object.entries(permissoes).some(([modulo, acoes]) => Object.entries(acoes).some(([acao, ligada]) => ligada && !perfil.permissoes[modulo as Modulo]?.[acao as Acao]))
  if (ligouAlguma && !mandaNasPermissoes(autor)) return { ok: false, erro: 'Só o administrador liga permissões em um perfil.' }
  const nomeLimpo = perfil.sistema ? perfil.nome : nome.trim()
  if (!nomeLimpo) return { ok: false, erro: 'Informe o nome do perfil.', erros: { nome: 'Informe o nome do perfil.' } }
  if (base.perfis.some((item) => item.id !== perfilId && item.nome.localeCompare(nomeLimpo, 'pt-BR', { sensitivity: 'base' }) === 0)) {
    return { ok: false, erro: 'Já existe um perfil com este nome.', erros: { nome: 'Já existe um perfil com este nome.' } }
  }
  const atualizado: Perfil = { ...perfil, nome: nomeLimpo, permissoes, acessoTotal: false }
  return { ok: true, id: perfilId, base: { ...base, perfis: base.perfis.map((item) => (item.id === perfilId ? atualizado : item)) } }
}

export function excluirPerfil(base: BaseDados, autorId: string, perfilId: string): Resultado {
  if (!autorizado(base, autorId, 'usuarios', 'excluir')) return { ok: false, erro: SEM_PERMISSAO }
  const perfil = base.perfis.find((item) => item.id === perfilId)
  if (!perfil) return { ok: false, erro: 'Perfil não encontrado.' }
  if (perfil.sistema || perfil.acessoTotal) return { ok: false, erro: 'Os perfis iniciais não podem ser excluídos.' }
  if (base.usuarios.some((usuario) => usuario.perfilId === perfilId)) {
    return { ok: false, erro: 'Há usuários neste perfil. Mude o perfil deles antes de excluir.' }
  }
  return {
    ok: true,
    base: {
      ...base,
      perfis: base.perfis.filter((item) => item.id !== perfilId),
      revogacoesDocumento: base.revogacoesDocumento.filter((item) => !(item.alvoTipo === 'perfil' && item.alvoId === perfilId)),
    },
  }
}

export type EntradaObra = {
  nome: string
  endereco: string
  numero?: string
  quadra?: string
  lote?: string
  bairro?: string
  cep?: string
  comarca?: string
  cidade: string
  uf: string
  status: StatusEmpreendimento
  inicio: string
  previsaoTermino: string
  dataInicioVendas: string
  areaTotal: string
  capitalInvestido: string
  engenheiroId: string | null
  observacoes: string
  campos: { id?: string; nome: string }[]
  estrutura: EntradaEstrutura
  equipeIds: string[]
}

function lerObra(base: BaseDados, entrada: EntradaObra, atual?: Obra): { erros: Record<string, string>; obra: Omit<Obra, 'id'> | null } {
  const erros: Record<string, string> = {}
  if (!entrada.nome.trim()) erros.nome = 'Informe o nome da obra.'
  const uf = entrada.uf.trim().toUpperCase()
  if (uf && !UFS.includes(uf as (typeof UFS)[number])) erros.uf = 'Escolha a UF.'
  const statusEditavel = (STATUS_EDITAVEIS_ETAPA1 as readonly string[]).includes(entrada.status)
  if (!atual && !statusEditavel) erros.status = 'Obra concluída e empreendimento finalizado são registrados na etapa de encerramento.'
  if (atual && entrada.status !== atual.status && !statusEditavel) {
    erros.status = 'Obra concluída e empreendimento finalizado são registrados na etapa de encerramento.'
  }
  const inicio = dataOpcional(entrada.inicio, 'Início', erros, 'inicio')
  const previsao = dataOpcional(entrada.previsaoTermino, 'Previsão de término', erros, 'previsaoTermino')
  const vendas = dataOpcional(entrada.dataInicioVendas, 'Início de vendas', erros, 'dataInicioVendas')
  const area = numeroOpcional(entrada.areaTotal, erros, 'areaTotal', 'Área total inválida.', 0.01)
  const capital = numeroOpcional(entrada.capitalInvestido, erros, 'capitalInvestido', 'Capital previsto inválido.', 0)
  if (entrada.engenheiroId) {
    const engenheiro = base.pessoas.find((pessoa) => pessoa.id === entrada.engenheiroId)
    if (!engenheiro || !engenheiro.papeis.includes('ENGENHEIRO')) erros.engenheiroId = 'Escolha um engenheiro do cadastro único.'
  }
  const estruturaLida = lerEstrutura(entrada.estrutura)
  if (!estruturaLida.ok) erros.estrutura = estruturaLida.erro
  const nomesCampo = new Set<string>()
  const campos: { id: string; nome: string }[] = []
  entrada.campos.forEach((campo, indice) => {
    const nome = campo.nome.trim()
    if (!nome) return
    const chave = nome.toLocaleLowerCase('pt-BR')
    if (nomesCampo.has(chave)) erros.campos = 'Há dois campos com o mesmo nome nesta obra.'
    nomesCampo.add(chave)
    if (!campo.id) erros[`campo-${indice}`] = 'Não foi possível identificar o campo.'
    else campos.push({ id: campo.id, nome })
  })
  if (Object.keys(erros).length || inicio === undefined || previsao === undefined || vendas === undefined || area === undefined || capital === undefined) {
    return { erros, obra: null }
  }
  const status = atual && !(STATUS_EDITAVEIS_ETAPA1 as readonly string[]).includes(atual.status) && entrada.status === atual.status
    ? atual.status
    : entrada.status
  return {
    erros,
    obra: {
      nome: entrada.nome.trim(),
      endereco: entrada.endereco.trim(),
      numero: (entrada.numero ?? '').trim(),
      quadra: (entrada.quadra ?? '').trim(),
      lote: (entrada.lote ?? '').trim(),
      bairro: (entrada.bairro ?? '').trim(),
      cep: soDigitos(entrada.cep ?? ''),
      comarca: (entrada.comarca ?? '').trim(),
      cidade: entrada.cidade.trim(),
      uf,
      status,
      inicio,
      previsaoTermino: previsao,
      dataRealTermino: atual?.dataRealTermino ?? null,
      dataFinalizacaoEmpreendimento: atual?.dataFinalizacaoEmpreendimento ?? null,
      ...(atual?.habiteSeEm !== undefined ? { habiteSeEm: atual.habiteSeEm } : {}),
      ...(atual?.speBaixadaEm !== undefined ? { speBaixadaEm: atual.speBaixadaEm } : {}),
      dataInicioVendas: vendas,
      areaTotal: area,
      capitalInvestido: capital,
      engenheiroId: entrada.engenheiroId,
      observacoes: entrada.observacoes.trim(),
      dataPesosDefinidos: atual?.dataPesosDefinidos ?? null,
      diaAvanco: atual?.diaAvanco,
      metaVisitas: atual?.metaVisitas,
      ...(atual?.contasAPagarDoEngenheiro ? { contasAPagarDoEngenheiro: atual.contasAPagarDoEngenheiro } : {}),
      ...(atual?.limiteMensalEngenheiro !== undefined ? { limiteMensalEngenheiro: atual.limiteMensalEngenheiro } : {}),
      ...(atual?.empresaDeVendasId !== undefined ? { empresaDeVendasId: atual.empresaDeVendasId } : {}),
      ...(atual?.matrizId !== undefined ? { matrizId: atual.matrizId } : {}),
      campos,
      estrutura: estruturaLida.ok ? estruturaLida.estrutura : estruturaVazia(),
    },
  }
}

export function criarObra(base: BaseDados, autorId: string, entrada: EntradaObra, relogio: Relogio): Resultado {
  const atual = ator(base, autorId)
  if (!atual || !podeCriarObra(atual.usuario, atual.perfil, base)) return { ok: false, erro: SEM_PERMISSAO }
  const lido = lerObra(base, entrada)
  if (!lido.obra) return { ok: false, erro: 'Revise a obra.', erros: lido.erros }
  const id = relogio.novoId()
  const comObra = { ...base, obras: [...base.obras, { id, ...lido.obra }] }
  return { ok: true, id, base: aplicarEquipe(comObra, atual, id, entrada.equipeIds) }
}

export function atualizarObra(base: BaseDados, autorId: string, obraId: string, entrada: EntradaObra): Resultado {
  const atual = ator(base, autorId)
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  if (!atual || !podeEditarObra(base, atual.usuario, atual.perfil, obraId)) return { ok: false, erro: SEM_PERMISSAO }
  const lido = lerObra(base, entrada, obra)
  if (!lido.obra) return { ok: false, erro: 'Revise a obra.', erros: lido.erros }
  const comObra = { ...base, obras: base.obras.map((item) => (item.id === obraId ? { id: obraId, ...lido.obra! } : item)) }
  return { ok: true, id: obraId, base: aplicarEquipe(comObra, atual, obraId, entrada.equipeIds) }
}

/** A equipe é a lista obraIds de cada usuário. Quem não gerencia usuários não altera essa lista. */
function aplicarEquipe(base: BaseDados, autor: { usuario: Usuario; perfil: Perfil }, obraId: string, equipeIds: string[]): BaseDados {
  const gereUsuarios = pode(autor.usuario, autor.perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  if (!gereUsuarios) return base
  const marcados = new Set(equipeIds)
  return {
    ...base,
    usuarios: base.usuarios.map((usuario) => {
      if (usuario.administradorGeral) return usuario
      const participa = marcados.has(usuario.id) && base.usuarios.some((item) => item.id === usuario.id)
      const ja = usuario.obraIds.includes(obraId)
      if (participa === ja) return usuario
      return {
        ...usuario,
        obraIds: participa ? [...usuario.obraIds, obraId] : usuario.obraIds.filter((id) => id !== obraId),
      }
    }),
  }
}

export type EntradaUnidade = {
  bloco: string
  andar: string
  numero: string
  caracteristicas: string
  area: string
  valorPedido: string
  dataDisponibilidade: string
  valoresCampos: { campoId: string; valor: string }[]
}

function lerUnidade(base: BaseDados, obraId: string, entrada: EntradaUnidade, _relogio: Relogio, ignorarId?: string, outrasLinhas: Pick<EntradaUnidade, 'bloco' | 'numero'>[] = []): { erros: Record<string, string>; unidade: Omit<Unidade, 'id' | 'obraId'> | null } {
  const erros: Record<string, string> = {}
  const estrutura = base.obras.find((obra) => obra.id === obraId)?.estrutura
  const anterior = ignorarId ? base.unidades.find((unidade) => unidade.id === ignorarId) : undefined
  const andarOficial = textoOficial(opcoesDeAndar(estrutura), entrada.andar)
  const andarAntigo = Boolean(anterior && anterior.andar.trim() && anterior.andar.trim() === entrada.andar.trim())
  if (!entrada.andar.trim()) erros.andar = 'Informe o andar.'
  else if (!andarOficial && !andarAntigo) erros.andar = 'Escolha o andar da lista. Para um andar novo, cadastre-o na estrutura do prédio.'
  const blocosDaObra = opcoesDeBloco(estrutura)
  const blocoOficial = textoOficial(blocosDaObra, entrada.bloco)
  const blocoAntigo = Boolean(anterior && anterior.bloco.trim() && anterior.bloco.trim() === entrada.bloco.trim())
  if (blocosDaObra.length > 0) {
    if (!entrada.bloco.trim()) erros.bloco = 'Escolha o bloco.'
    else if (!blocoOficial && !blocoAntigo) erros.bloco = 'Escolha o bloco da lista. Para um bloco novo, cadastre-o na estrutura do prédio.'
  } else if (entrada.bloco.trim() && !blocoAntigo) {
    erros.bloco = 'Esta obra não tem blocos. Cadastre-os na estrutura do prédio.'
  }
  if (!entrada.numero.trim()) erros.numero = 'Informe o número do apartamento.'
  const area = numeroOpcional(entrada.area, erros, 'area', 'Área inválida.', 0.01)
  if (area === null) erros.area = 'Informe a área privativa (m²). Sem ela não dá para dividir o custo da obra.'
  const valor = numeroOpcional(entrada.valorPedido, erros, 'valorPedido', 'Valor pedido inválido.', 0)
  const data = dataOpcional(entrada.dataDisponibilidade, 'Disponibilidade', erros, 'dataDisponibilidade')
  const definicoes = base.obras.find((obra) => obra.id === obraId)?.campos ?? []
  const valores = definicoes.map((campo) => ({
    campoId: campo.id,
    valor: entrada.valoresCampos.find((item) => item.campoId === campo.id)?.valor.trim() ?? '',
  }))
  const blocoFinal = blocoOficial ?? entrada.bloco.trim()
  const chave = chaveBlocoNumero(blocoFinal, entrada.numero)
  const duplicada = entrada.numero.trim() && (
    base.unidades.some((unidade) => {
      if (unidade.obraId !== obraId || unidade.id === ignorarId) return false
      return chaveBlocoNumero(unidade.bloco ?? '', unidade.numero) === chave
    })
    || outrasLinhas.some((linha) => linha.numero.trim() && chaveBlocoNumero(textoOficial(blocosDaObra, linha.bloco) ?? linha.bloco, linha.numero) === chave)
  )
  if (duplicada) erros.numero = 'Já existe outra unidade com este bloco e número nesta obra.'
  if (Object.keys(erros).length || area === undefined || valor === undefined || data === undefined) return { erros, unidade: null }
  const bloco = blocoOficial ?? entrada.bloco.trim()
  const andar = andarOficial ?? entrada.andar.trim()
  const caracteristicas = entrada.caracteristicas.trim()
  return {
    erros,
    unidade: {
      bloco,
      andar,
      numero: entrada.numero.trim(),
      caracteristicas,
      andarOuBloco: [bloco, andar].filter(Boolean).join(' · '),
      tipologia: caracteristicas,
      area,
      valorPedido: valor,
      dataDisponibilidade: data,
      valoresCampos: valores,
    },
  }
}

function obraVisivel(base: BaseDados, usuario: Usuario, perfil: Perfil, obraId: string): boolean {
  return obrasVisiveis(base, usuario, perfil).some((obra) => obra.id === obraId)
}

export function criarUnidade(base: BaseDados, autorId: string, obraId: string, entrada: EntradaUnidade, relogio: Relogio): Resultado {
  const atual = ator(base, autorId)
  if (!atual || !pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar')) {
    return { ok: false, erro: SEM_PERMISSAO }
  }
  if (!base.obras.some((obra) => obra.id === obraId) || !obraVisivel(base, atual.usuario, atual.perfil, obraId)) {
    return { ok: false, erro: 'Obra não encontrada.' }
  }
  const lido = lerUnidade(base, obraId, entrada, relogio)
  if (!lido.unidade) return { ok: false, erro: 'Revise a unidade.', erros: lido.erros }
  const id = relogio.novoId()
  return { ok: true, id, base: { ...base, unidades: [...base.unidades, { id, obraId, ...lido.unidade }] } }
}

export function atualizarUnidade(base: BaseDados, autorId: string, unidadeId: string, entrada: EntradaUnidade, relogio: Relogio): Resultado {
  const unidade = base.unidades.find((item) => item.id === unidadeId)
  if (!unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const atual = ator(base, autorId)
  if (!atual || !pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar')) {
    return { ok: false, erro: SEM_PERMISSAO }
  }
  if (!obraVisivel(base, atual.usuario, atual.perfil, unidade.obraId)) return { ok: false, erro: SEM_PERMISSAO }
  const lido = lerUnidade(base, unidade.obraId, entrada, relogio, unidadeId)
  if (!lido.unidade) return { ok: false, erro: 'Revise a unidade.', erros: lido.erros }
  return {
    ok: true,
    id: unidadeId,
    base: { ...base, unidades: base.unidades.map((item) => (item.id === unidadeId ? { id: unidadeId, obraId: unidade.obraId, ...lido.unidade! } : item)) },
  }
}

export function removerUnidade(base: BaseDados, autorId: string, unidadeId: string): Resultado {
  const unidade = base.unidades.find((item) => item.id === unidadeId)
  if (!unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const atual = ator(base, autorId)
  if (!atual || !pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar')) {
    return { ok: false, erro: SEM_PERMISSAO }
  }
  if (!obraVisivel(base, atual.usuario, atual.perfil, unidade.obraId)) return { ok: false, erro: SEM_PERMISSAO }
  const decisao = decidirRemocao(usosDaUnidade(base, unidadeId))
  if (decisao.acao === 'bloquear') return { ok: false, erro: decisao.motivo }
  return { ok: true, id: unidadeId, base: { ...base, unidades: base.unidades.filter((item) => item.id !== unidadeId) } }
}

function aplicarVinculoParceiro(base: BaseDados, usuarioId: string, parceiroId: string | null): Resultado {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  if (!usuario) return { ok: false, erro: 'Usuário não encontrado.' }
  if (!parceiroId) {
    return {
      ok: true,
      base: {
        ...base,
        usuarios: base.usuarios.map((item) => (item.id === usuarioId ? { ...item, fornecedorId: null } : item)),
        pessoas: base.pessoas.map((pessoa) => (pessoa.usuarioId === usuarioId ? { ...pessoa, usuarioId: null } : pessoa)),
      },
    }
  }
  const pessoa = base.pessoas.find((item) => item.id === parceiroId)
  if (!pessoa) return { ok: false, erro: 'Parceiro não encontrado.', erros: { parceiroId: 'Parceiro não encontrado.' } }
  const perfil = base.perfis.find((item) => item.id === usuario.perfilId)
  if (papeisExigemVinculo(pessoa.papeis) && !usuarioCompativelComPapeis(usuario, perfil, pessoa.papeis)) {
    const erro = 'O login, quando houver, usa o perfil de engenheiro ou de encarregado correspondente e vê só as obras vinculadas.'
    return { ok: false, erro, erros: { parceiroId: erro } }
  }
  if (pessoa.usuarioId && pessoa.usuarioId !== usuarioId) {
    const erro = 'Este parceiro já está vinculado a outro usuário.'
    return { ok: false, erro, erros: { parceiroId: erro } }
  }
  return {
    ok: true,
    base: {
      ...base,
      usuarios: base.usuarios.map((item) => {
        if (item.id === usuarioId) return { ...item, fornecedorId: parceiroId }
        if (item.fornecedorId === parceiroId) return { ...item, fornecedorId: null }
        return item
      }),
      pessoas: base.pessoas.map((item) => {
        if (item.id === parceiroId) return { ...item, usuarioId }
        if (item.usuarioId === usuarioId) return { ...item, usuarioId: null }
        return item
      }),
    },
  }
}

function ligarPessoaUsuario(base: BaseDados, pessoaId: string, usuarioId: string | null, anterior: string | null): BaseDados['usuarios'] {
  return base.usuarios.map((usuario) => {
    if (usuarioId && usuario.id === usuarioId) return { ...usuario, fornecedorId: pessoaId }
    if (usuario.fornecedorId === pessoaId && usuario.id !== usuarioId) return { ...usuario, fornecedorId: null }
    if (anterior && usuario.id === anterior && usuario.id !== usuarioId) return { ...usuario, fornecedorId: null }
    return usuario
  })
}

export function salvarPessoa(
  base: BaseDados,
  autorId: string,
  pessoaId: string | null,
  rascunho: RascunhoPessoa,
  verDadosBancarios: boolean,
  relogio: Relogio,
): Resultado {
  const atual = autorizado(base, autorId, 'fornecedores', 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO }
  const existente = pessoaId ? base.pessoas.find((pessoa) => pessoa.id === pessoaId) : undefined
  if (pessoaId && !existente) return { ok: false, erro: 'Parceiro não encontrado.' }
  const administrador = pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'aprovar')
  if (!administrador && (temPapelSoAdministrador(rascunho.papeis) || (existente && temPapelSoAdministrador(existente.papeis)))) return { ok: false, erro: SO_ADMIN_CADASTRA_ENGENHEIRO, erros: { papeis: SO_ADMIN_CADASTRA_ENGENHEIRO } }
  const semBanco = verDadosBancarios || !existente
    ? rascunho
    : { ...rascunho, pix: existente.pix, banco: existente.banco, agencia: existente.agencia, conta: existente.conta }
  // A comissão do corretor é só do administrador geral: quem não é mantém o que já estava gravado.
  const rascunhoEfetivo = atual.usuario.administradorGeral
    ? semBanco
    : { ...semBanco, comissaoPercentual: existente?.comissaoPercentual != null ? formatarNumero(existente.comissaoPercentual) : '' }
  const validado = validarPessoa(rascunhoEfetivo)
  if (!validado.ok) return { ok: false, erro: 'Revise o cadastro.', erros: validado.erros }
  const vinculo = validarVinculo(base, validado.valor.papeis, validado.valor.usuarioId, pessoaId)
  if (vinculo) return { ok: false, erro: vinculo, erros: { usuarioId: vinculo } }
  const id = existente?.id ?? relogio.novoId()
  const pessoas = base.pessoas
    .filter((pessoa) => pessoa.id !== id)
    .map((pessoa) => (pessoa.usuarioId && pessoa.usuarioId === validado.valor.usuarioId ? { ...pessoa, usuarioId: null } : pessoa))
  const agora = relogio.agora()
  const mudancas = existente ? mudancasDoParceiro(existente, validado.valor, (atividadeId) => base.atividadesEmpreitada.find((item) => item.id === atividadeId)?.nome ?? 'atividade') : []
  const marca = mudancas.length
    ? { modificadoEm: agora, modificadoPorNome: atual.usuario.nome }
    : existente?.modificadoEm ? { modificadoEm: existente.modificadoEm, modificadoPorNome: existente.modificadoPorNome } : {}
  // Edição feita por quem não é administrador vira alerta para o administrador.
  const alteracoesParceiro = mudancas.length && !administrador
    ? [...base.alteracoesParceiro, { id: relogio.novoId(), pessoaId: id, pessoaNome: nomeExibicaoPessoa(validado.valor), porId: atual.usuario.id, porNome: atual.usuario.nome, em: agora, mudancas, vistoEm: null, vistoPorNome: null }]
    : base.alteracoesParceiro
  const proxima = { ...base, alteracoesParceiro, pessoas: [...pessoas, { id, ...validado.valor, ...marca }] }
  return {
    ok: true,
    id,
    base: { ...proxima, usuarios: ligarPessoaUsuario(proxima, id, validado.valor.usuarioId, existente?.usuarioId ?? null) },
  }
}

function validarVinculo(base: BaseDados, papeis: RascunhoPessoa['papeis'], usuarioId: string | null, pessoaId: string | null): string | null {
  if (!usuarioId) return null
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  if (!usuario) return 'Usuário não encontrado.'
  const perfil = base.perfis.find((item) => item.id === usuario.perfilId)
  if (!usuarioCompativelComPapeis(usuario, perfil, papeis)) {
    return 'O login, quando houver, usa o perfil de engenheiro ou de encarregado correspondente e vê só as obras vinculadas.'
  }
  if (base.pessoas.some((pessoa) => pessoa.usuarioId === usuarioId && pessoa.id !== pessoaId)) {
    return 'Este usuário já está vinculado a outro cadastro. Abra o outro cadastro e retire o vínculo antes.'
  }
  return null
}

export type EntradaTipoDocumento = {
  nome: string
  ambito: AmbitoDocumento
  temValidade: boolean
  antecedencia: string
  ativo: boolean
  porUnidade: boolean
}

export function salvarTipoDocumento(base: BaseDados, autorId: string, tipoId: string | null, entrada: EntradaTipoDocumento, relogio: Relogio): Resultado {
  if (!autorizado(base, autorId, 'tipos_documento', 'lancar')) return { ok: false, erro: SEM_PERMISSAO }
  const existente = tipoId ? base.tiposDocumento.find((tipo) => tipo.id === tipoId) : undefined
  if (tipoId && !existente) return { ok: false, erro: 'Tipo não encontrado.' }
  const erros: Record<string, string> = {}
  if (!entrada.nome.trim()) erros.nome = 'Informe o nome do tipo.'
  const antecedencia = validarAntecedencia(entrada.temValidade, entrada.antecedencia)
  if (!antecedencia.ok) erros.antecedencia = antecedencia.erro
  if (Object.keys(erros).length || !antecedencia.ok) return { ok: false, erro: 'Revise o tipo.', erros }
  const id = existente?.id ?? relogio.novoId()
  const porUnidade = entrada.ambito === 'OBRA' && entrada.porUnidade
  if (existente && existente.porUnidade !== porUnidade && base.documentos.some((documento) => documento.tipoDocumentoId === id)) {
    const erro = 'Este tipo já tem documentos. Não dá para mudar entre "por unidade" e "geral".'
    return { ok: false, erro, erros: { porUnidade: erro } }
  }
  const tipo = {
    id,
    nome: entrada.nome.trim(),
    ambito: entrada.ambito,
    temValidade: entrada.temValidade,
    antecedenciaDias: antecedencia.dias,
    ativo: entrada.ativo,
    porUnidade,
  }
  const tipos = existente
    ? base.tiposDocumento.map((item) => (item.id === id ? tipo : item))
    : [...base.tiposDocumento, tipo]
  return { ok: true, id, base: { ...base, tiposDocumento: tipos } }
}

export type EntradaDocumento = {
  ambito: AmbitoDocumento
  /** Só no documento da empresa: de qual empresa é. */
  empresaId?: string
  obraId: string | null
  tipoDocumentoId: string
  titulo: string
  validade: string
  /** Opcional: há documento que fica com o órgão, como a vistoria da Caixa. */
  arquivo: ArquivoRevisao | null
  unidadeId?: string | null
  /** Dias de aviso, só para documento sem tipo. Vazio: vale o padrão. */
  antecedencia?: string
}

export function criarDocumento(base: BaseDados, autorId: string, entrada: EntradaDocumento, relogio: Relogio): Resultado {
  const preparado = prepararDocumento(base, autorId, null, entrada, relogio)
  if (!preparado.ok) return preparado
  return { ok: true, id: preparado.id, base: preparado.base }
}

export function novaRevisao(base: BaseDados, autorId: string, documentoId: string, entrada: Pick<EntradaDocumento, 'validade' | 'arquivo'>, relogio: Relogio): Resultado {
  const documento = base.documentos.find((item) => item.id === documentoId)
  if (!documento) return { ok: false, erro: 'Documento não encontrado.' }
  const preparado = prepararDocumento(base, autorId, documentoId, { ...entrada, ambito: documento.ambito, obraId: documento.obraId, unidadeId: documento.unidadeId, tipoDocumentoId: documento.tipoDocumentoId, titulo: documento.titulo }, relogio)
  if (!preparado.ok) return preparado
  return { ok: true, id: documentoId, base: preparado.base }
}

function prepararDocumento(base: BaseDados, autorId: string, documentoId: string | null, entrada: EntradaDocumento, relogio: Relogio): Sucesso & { id: string } | Falha {
  const tipo = base.tiposDocumento.find((item) => item.id === entrada.tipoDocumentoId)
  // Documento novo não tem tipo. Numa nova revisão o tipo antigo não impõe mais nada.
  const revisando = documentoId !== null
  if (entrada.tipoDocumentoId && !revisando && (!tipo || !tipo.ativo)) return { ok: false, erro: 'Escolha um tipo de documento ativo.', erros: { tipoDocumentoId: 'Escolha um tipo de documento ativo.' } }
  if (tipo && !revisando && tipo.ambito !== entrada.ambito) return { ok: false, erro: 'O tipo não pertence a este âmbito.', erros: { tipoDocumentoId: 'O tipo não pertence a este âmbito.' } }
  const modulo: Modulo = entrada.ambito === 'EMPRESA' ? 'documentos_empresa' : 'documentos_obra'
  const atual = ator(base, autorId)
  if (!atual) return { ok: false, erro: SEM_PERMISSAO }
  if (entrada.ambito === 'OBRA') {
    if (!entrada.obraId || !base.obras.some((obra) => obra.id === entrada.obraId)) return { ok: false, erro: 'Escolha a obra.', erros: { obraId: 'Escolha a obra.' } }
    if (!obraVisivel(base, atual.usuario, atual.perfil, entrada.obraId)) return { ok: false, erro: SEM_PERMISSAO }
  }
  const contexto = { obraId: entrada.obraId, tipoDocumentoId: entrada.tipoDocumentoId }
  if (!pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'lancar', contexto)) {
    return { ok: false, erro: SEM_PERMISSAO }
  }
  let unidadeId: string | null = null
  if (revisando) {
    unidadeId = entrada.unidadeId ?? null
  } else if (tipo?.porUnidade) {
    const unidade = base.unidades.find((item) => item.id === entrada.unidadeId && item.obraId === entrada.obraId)
    if (!unidade) return { ok: false, erro: 'Escolha a unidade da obra.', erros: { unidadeId: 'Escolha a unidade da obra.' } }
    const repetido = base.documentos.some((item) => item.id !== documentoId && item.tipoDocumentoId === tipo.id && item.obraId === entrada.obraId && item.unidadeId === unidade.id)
    if (repetido) {
      const erro = `Já existe ${tipo.nome} para ${rotuloUnidade(unidade)}. Abra o documento e anexe uma nova revisão.`
      return { ok: false, erro, erros: { unidadeId: erro } }
    }
    unidadeId = unidade.id
  } else if (!tipo && entrada.unidadeId) {
    const unidade = base.unidades.find((item) => item.id === entrada.unidadeId && entrada.ambito === 'OBRA' && item.obraId === entrada.obraId)
    if (!unidade) return { ok: false, erro: 'Escolha a unidade da obra.', erros: { unidadeId: 'Escolha a unidade da obra.' } }
    unidadeId = unidade.id
  }
  if (!entrada.titulo.trim()) return { ok: false, erro: 'Informe o título.', erros: { titulo: 'Informe o título.' } }
  const doDocumento = base.revisoes.filter((revisao) => revisao.documentoId === documentoId)
  // Sem arquivo só quem ainda não tem nenhum: aí dá para registrar ou atualizar só a validade.
  if (entrada.arquivo ? !entrada.arquivo.nomeArquivo.trim() : doDocumento.length > 0) return { ok: false, erro: 'Anexe o arquivo da revisão.', erros: { arquivo: 'Anexe o arquivo da revisão.' } }
  // Sem tipo (ou numa nova revisão), a validade é opcional.
  const validade = validarValidade({ temValidade: tipo && !revisando ? tipo.temValidade : Boolean(entrada.validade.trim()) }, entrada.validade)
  if (!validade.ok) return { ok: false, erro: validade.erro, erros: { validade: validade.erro } }
  const anterior = base.documentos.find((item) => item.id === documentoId)
  let antecedenciaDias = anterior?.antecedenciaDias ?? null
  if (!revisando && !tipo && validade.validade) {
    const aviso = validarAntecedencia(true, entrada.antecedencia?.trim() || String(AVISO_PADRAO_DIAS))
    if (!aviso.ok) return { ok: false, erro: aviso.erro, erros: { antecedencia: aviso.erro } }
    antecedenciaDias = aviso.dias
  }
  const id = documentoId ?? relogio.novoId()
  const documentos = documentoId
    ? base.documentos.map((item) => (item.id === id ? { ...item, titulo: entrada.titulo.trim(), validade: validade.validade } : item))
    : [...base.documentos, { id, ambito: entrada.ambito, obraId: entrada.ambito === 'OBRA' ? entrada.obraId : null, unidadeId, ...(entrada.ambito === 'EMPRESA' && entrada.empresaId ? { empresaId: entrada.empresaId } : {}), tipoDocumentoId: entrada.tipoDocumentoId, titulo: entrada.titulo.trim(), validade: validade.validade, ...(antecedenciaDias !== null ? { antecedenciaDias } : {}) }]
  if (!entrada.arquivo) return { ok: true, id, base: { ...base, documentos } }
  const nova = {
    id: relogio.novoId(),
    documentoId: id,
    numero: proximoNumeroRevisao(doDocumento),
    nomeArquivo: entrada.arquivo.nomeArquivo.trim(),
    mime: entrada.arquivo.mime,
    tamanho: entrada.arquivo.tamanho,
    uri: entrada.arquivo.uri,
    conteudoBase64: entrada.arquivo.conteudoBase64,
    caminhoRemoto: entrada.arquivo.caminhoRemoto ?? null,
    criadaEm: relogio.agora(),
    autorId: atual.usuario.id,
    autorNome: atual.usuario.nome,
    vigente: true,
    excluida: false,
    excluidaEm: null,
    excluidaPorId: null,
    excluidaPorNome: null,
    motivoExclusao: null,
  }
  const revisoes = [...base.revisoes.filter((revisao) => revisao.documentoId !== id), ...marcarVigente(doDocumento, nova)]
  return { ok: true, id, base: { ...base, documentos, revisoes } }
}

/** Passa um documento da empresa para outra empresa. */
export function definirEmpresaDoDocumento(base: BaseDados, autorId: string, documentoId: string, empresaId: string): Resultado {
  const documento = base.documentos.find((item) => item.id === documentoId && item.ambito === 'EMPRESA')
  if (!documento) return { ok: false, erro: 'Documento não encontrado.' }
  const atual = ator(base, autorId)
  if (!atual || !pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_empresa', 'lancar', { obraId: null, tipoDocumentoId: documento.tipoDocumentoId })) return { ok: false, erro: SEM_PERMISSAO }
  if (!base.empresas.some((item) => item.id === empresaId && item.tipo !== 'FILIAL_RET')) return { ok: false, erro: 'Escolha a construtora ou a SPE.' }
  return { ok: true, id: documentoId, base: { ...base, documentos: base.documentos.map((item) => (item.id === documentoId ? { ...item, empresaId } : item)) } }
}

export function excluirDocumento(base: BaseDados, autorId: string, documentoId: string, motivo: string, relogio: Relogio): Resultado {
  const documento = base.documentos.find((item) => item.id === documentoId)
  if (!documento) return { ok: false, erro: 'Documento não encontrado.' }
  const atual = ator(base, autorId)
  if (!atual) return { ok: false, erro: SEM_PERMISSAO }
  const modulo: Modulo = documento.ambito === 'EMPRESA' ? 'documentos_empresa' : 'documentos_obra'
  const contexto = { obraId: documento.obraId, tipoDocumentoId: documento.tipoDocumentoId }
  if (documento.ambito === 'OBRA' && documento.obraId && !obraVisivel(base, atual.usuario, atual.perfil, documento.obraId)) {
    return { ok: false, erro: SEM_PERMISSAO }
  }
  const podeVer = pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'ver', contexto)
  const podeExcluir = pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'excluir', contexto)
  if (!podeVer || !podeExcluir) return { ok: false, erro: SEM_PERMISSAO }
  // Sem nenhum arquivo não há histórico a guardar: o registro sai da lista.
  if (!base.revisoes.some((item) => item.documentoId === documentoId)) {
    return { ok: true, base: { ...base, documentos: base.documentos.filter((item) => item.id !== documentoId) } }
  }
  if (!motivo.trim()) return { ok: false, erro: 'Informe o motivo da exclusão.', erros: { motivo: 'Informe o motivo da exclusão.' } }
  const vigente = base.revisoes.find((item) => item.documentoId === documentoId && item.vigente && !item.excluida)
  if (!vigente) return { ok: false, erro: 'Não há revisão vigente para excluir.' }
  return {
    ok: true,
    base: {
      ...base,
      revisoes: base.revisoes.map((item) => item.id === vigente.id ? {
        ...item,
        vigente: false,
        excluida: true,
        excluidaEm: relogio.agora(),
        excluidaPorId: atual.usuario.id,
        excluidaPorNome: atual.usuario.nome,
        motivoExclusao: motivo.trim(),
      } : item),
    },
  }
}

export type EntradaRevogacao = {
  alvoTipo: 'perfil' | 'usuario'
  alvoId: string
  escopo: EscopoRevogacao
  obraId: string | null
  tipoDocumentoId: string | null
  podeVer: boolean
  podeIncluir: boolean
}

export function criarRevogacao(base: BaseDados, autorId: string, entrada: EntradaRevogacao, relogio: Relogio): Resultado {
  if (!autorizado(base, autorId, 'usuarios', 'lancar')) return { ok: false, erro: SEM_PERMISSAO }
  if (entrada.podeVer && entrada.podeIncluir) {
    return { ok: false, erro: 'Desmarque ver ou incluir. A restrição só tira acesso.' }
  }
  if (entrada.alvoTipo === 'perfil' && !base.perfis.some((perfil) => perfil.id === entrada.alvoId && !perfil.acessoTotal)) {
    return { ok: false, erro: 'Escolha um perfil que não seja o administrador geral.' }
  }
  if (entrada.alvoTipo === 'usuario') {
    const usuario = base.usuarios.find((item) => item.id === entrada.alvoId)
    if (!usuario || usuario.administradorGeral) return { ok: false, erro: 'O administrador geral não perde acesso.' }
  }
  if (entrada.escopo === 'obra' && !entrada.obraId) return { ok: false, erro: 'Escolha a obra.' }
  if (entrada.escopo === 'tipo' && !entrada.tipoDocumentoId) return { ok: false, erro: 'Escolha o tipo.' }
  const obraId = entrada.escopo === 'obra' ? entrada.obraId : null
  const tipoDocumentoId = entrada.escopo === 'tipo' ? entrada.tipoDocumentoId : null
  const duplicada = base.revogacoesDocumento.some((regra) =>
    regra.alvoTipo === entrada.alvoTipo && regra.alvoId === entrada.alvoId && regra.escopo === entrada.escopo && regra.obraId === obraId && regra.tipoDocumentoId === tipoDocumentoId,
  )
  if (duplicada) return { ok: false, erro: 'Já existe restrição neste recorte. Exclua a anterior para substituir.' }
  const regra: RevogacaoDocumento = {
    id: relogio.novoId(),
    alvoTipo: entrada.alvoTipo,
    alvoId: entrada.alvoId,
    escopo: entrada.escopo,
    obraId,
    tipoDocumentoId,
    podeVer: entrada.podeVer,
    podeIncluir: entrada.podeIncluir,
  }
  return { ok: true, id: regra.id, base: { ...base, revogacoesDocumento: [...base.revogacoesDocumento, regra] } }
}

export function excluirRevogacao(base: BaseDados, autorId: string, revogacaoId: string): Resultado {
  if (!autorizado(base, autorId, 'usuarios', 'lancar')) return { ok: false, erro: SEM_PERMISSAO }
  if (!base.revogacoesDocumento.some((regra) => regra.id === revogacaoId)) return { ok: false, erro: 'Restrição não encontrada.' }
  return { ok: true, base: { ...base, revogacoesDocumento: base.revogacoesDocumento.filter((regra) => regra.id !== revogacaoId) } }
}

function materializarImagem(entrada: ImagemPronta | null, anterior: ImagemGuardada | null, apagarAnterior: boolean, agora: string): { imagem: ImagemGuardada | null; apagar: boolean } {
  if (!entrada) return { imagem: null, apagar: Boolean(anterior) || apagarAnterior }
  if (anterior && anterior.base64 === entrada.base64 && anterior.mime === entrada.mime) return { imagem: anterior, apagar: false }
  return { imagem: { ...entrada, atualizadaEm: agora, sincronizadaEm: null }, apagar: false }
}

export function definirLogo(
  base: BaseDados,
  autorId: string,
  entrada: { horizontal: ImagemPronta | null; quadrada: ImagemPronta | null; horizontalEscura: ImagemPronta | null; quadradaEscura: ImagemPronta | null },
  relogio: Relogio,
): Resultado {
  if (!autorizado(base, autorId, 'configuracao_empresa', 'lancar')) return { ok: false, erro: SEM_PERMISSAO }
  const agora = relogio.agora()
  const horizontal = materializarImagem(entrada.horizontal, base.logo.horizontal, base.logo.apagarHorizontal, agora)
  const quadrada = materializarImagem(entrada.quadrada, base.logo.quadrada, base.logo.apagarQuadrada, agora)
  const horizontalEscura = materializarImagem(entrada.horizontalEscura, base.logo.horizontalEscura, base.logo.apagarHorizontalEscura, agora)
  const quadradaEscura = materializarImagem(entrada.quadradaEscura, base.logo.quadradaEscura, base.logo.apagarQuadradaEscura, agora)
  const logo: LogoEmpresa = {
    horizontal: horizontal.imagem,
    quadrada: quadrada.imagem,
    horizontalEscura: horizontalEscura.imagem,
    quadradaEscura: quadradaEscura.imagem,
    apagarHorizontal: horizontal.apagar,
    apagarQuadrada: quadrada.apagar,
    apagarHorizontalEscura: horizontalEscura.apagar,
    apagarQuadradaEscura: quadradaEscura.apagar,
  }
  return { ok: true, base: { ...base, logo, logoVersoes: marcarTrocas(base, logo, agora) } }
}

export function definirFoto(base: BaseDados, autorId: string, usuarioId: string, imagem: ImagemPronta | null, relogio: Relogio): Resultado {
  const atual = ator(base, autorId)
  const alvo = base.usuarios.find((item) => item.id === usuarioId)
  if (!atual || !alvo || !podeAlterarFoto(atual.usuario, atual.perfil, base, usuarioId)) return { ok: false, erro: SEM_PERMISSAO }
  const aplicada = materializarImagem(imagem, alvo.foto, alvo.apagarFoto, relogio.agora())
  return {
    ok: true,
    id: usuarioId,
    base: {
      ...base,
      usuarios: base.usuarios.map((item) => (item.id === usuarioId ? { ...item, foto: aplicada.imagem, apagarFoto: aplicada.apagar } : item)),
    },
  }
}

export function relogioReal(): Relogio {
  return {
    novoId: () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`),
    agora: () => new Date().toISOString(),
  }
}
