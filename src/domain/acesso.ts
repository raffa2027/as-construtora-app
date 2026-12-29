import { pode } from '@/domain/permissoes'
import { problemaDaSenha, sha256 } from '@/domain/senha'
import type { BaseDados, EventoAcesso, RecuperacaoEmail, Usuario } from '@/domain/tipos'

export const MAX_TENTATIVAS = 5
export const BLOQUEIO_MS = 15 * 60 * 1000
export const VALIDADE_RECUPERACAO_MS = 60 * 60 * 1000

export type RelogioAcesso = { novoId: () => string; agora: string }

function comUsuario(base: BaseDados, usuario: Usuario): BaseDados {
  return { ...base, usuarios: base.usuarios.map((item) => (item.id === usuario.id ? usuario : item)) }
}

function evento(base: BaseDados, item: Omit<EventoAcesso, 'id'>, relogio: RelogioAcesso): BaseDados {
  return { ...base, eventosAcesso: [...base.eventosAcesso, { ...item, id: relogio.novoId() }] }
}

export function gerarSenhaProvisoria(aleatorio: () => number = Math.random): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const numeros = '23456789'
  const sortear = (de: string) => de[Math.floor(aleatorio() * de.length)] ?? de[0]!
  let senha = ''
  for (let i = 0; i < 10; i += 1) senha += sortear(letras + numeros)
  // Sempre com pelo menos uma letra e um número, como pede a regra.
  return senha + sortear(letras) + sortear(numeros)
}

export function doisFatoresExigido(usuario: Usuario, base: BaseDados): boolean {
  return usuario.administradorGeral && base.configuracao.doisFatoresMasterAtivo
}

export function tentarLogin(base: BaseDados, email: string, senhaHash: string, relogio: RelogioAcesso): { ok: true; usuario: Usuario; base: BaseDados } | { ok: false; erro: string; base: BaseDados } {
  const normalizado = email.trim().toLowerCase()
  const achado = base.usuarios.find((item) => item.email === normalizado)
  if (!achado) return { ok: false, erro: 'E-mail ou senha não conferem.', base }
  if (achado.bloqueado && !achado.administradorGeral) {
    return { ok: false, erro: 'Usuário bloqueado. Peça ao administrador para desbloquear.', base }
  }
  const agora = Date.parse(relogio.agora)
  if (achado.bloqueioAte && Date.parse(achado.bloqueioAte) > agora) {
    return { ok: false, erro: 'Muitas tentativas. Aguarde 15 minutos.', base }
  }
  let usuario = achado
  if (achado.bloqueioAte && Date.parse(achado.bloqueioAte) <= agora) {
    usuario = { ...achado, bloqueioAte: null, tentativasFalhas: 0 }
  }
  if (usuario.senhaHash !== senhaHash) {
    const tentativas = usuario.tentativasFalhas + 1
    const travou = tentativas >= MAX_TENTATIVAS
    const falho = {
      ...usuario,
      tentativasFalhas: travou ? 0 : tentativas,
      bloqueioAte: travou ? new Date(agora + BLOQUEIO_MS).toISOString() : null,
    }
    const comFalha = evento(comUsuario(base, falho), { usuarioId: falho.id, tipo: 'login_falho', quando: relogio.agora, autorId: falho.id }, relogio)
    return { ok: false, erro: travou ? 'Muitas tentativas. Aguarde 15 minutos.' : 'E-mail ou senha não conferem.', base: comFalha }
  }
  if (!usuario.ativo && !usuario.administradorGeral) return { ok: false, erro: 'Usuário inativo.', base }
  if (doisFatoresExigido(usuario, base)) {
    return { ok: false, erro: 'A verificação em duas etapas da conta master está marcada, mas o segundo fator ainda não entra nesta etapa.', base }
  }
  const entrou = { ...usuario, tentativasFalhas: 0, bloqueioAte: null }
  const comLogin = evento(comUsuario(base, entrou), { usuarioId: entrou.id, tipo: 'login', quando: relogio.agora, autorId: entrou.id }, relogio)
  return { ok: true, usuario: entrou, base: comLogin }
}

export function trocarSenha(base: BaseDados, usuarioId: string, senhaAtualHash: string, novaSenha: string, relogio: RelogioAcesso): { ok: true; base: BaseDados } | { ok: false; erro: string } {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  if (!usuario) return { ok: false, erro: 'Usuário não encontrado.' }
  if (usuario.senhaHash !== senhaAtualHash) return { ok: false, erro: 'A senha atual não confere.' }
  const problema = problemaDaSenha(novaSenha, usuario.nome, usuario.email)
  if (problema) return { ok: false, erro: problema }
  if (sha256(novaSenha) === usuario.senhaHash) return { ok: false, erro: 'Escolha uma senha diferente da atual.' }
  const atualizado = { ...usuario, senhaHash: sha256(novaSenha), trocaSenhaObrigatoria: false }
  const comTroca = evento(comUsuario(base, atualizado), { usuarioId, tipo: 'troca_senha', quando: relogio.agora, autorId: usuarioId }, relogio)
  return { ok: true, base: comTroca }
}

export function redefinirSenha(base: BaseDados, autorId: string, usuarioId: string, relogio: RelogioAcesso): { ok: true; base: BaseDados; senhaProvisoria: string } | { ok: false; erro: string } {
  const autor = base.usuarios.find((item) => item.id === autorId)
  const perfil = base.perfis.find((item) => item.id === autor?.perfilId)
  const alvo = base.usuarios.find((item) => item.id === usuarioId)
  if (!autor || !perfil || !alvo) return { ok: false, erro: 'Usuário não encontrado.' }
  if (alvo.administradorGeral && autorId !== alvo.id) return { ok: false, erro: 'Só o administrador master altera a própria senha por aqui.' }
  if (!autor.administradorGeral && !pode(autor, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')) {
    return { ok: false, erro: 'Sem permissão para esta ação.' }
  }
  const senhaProvisoria = gerarSenhaProvisoria()
  const atualizado = { ...alvo, senhaHash: sha256(senhaProvisoria), trocaSenhaObrigatoria: true, tentativasFalhas: 0, bloqueioAte: null, sessaoVersao: alvo.sessaoVersao + 1 }
  const comEvento = evento(comUsuario(base, atualizado), { usuarioId, tipo: 'redefinicao_senha', quando: relogio.agora, autorId }, relogio)
  return { ok: true, base: comEvento, senhaProvisoria }
}

export function bloquearUsuario(base: BaseDados, autorId: string, usuarioId: string, bloquear: boolean, relogio: RelogioAcesso): { ok: true; base: BaseDados } | { ok: false; erro: string } {
  const autor = base.usuarios.find((item) => item.id === autorId)
  const perfil = base.perfis.find((item) => item.id === autor?.perfilId)
  const alvo = base.usuarios.find((item) => item.id === usuarioId)
  if (!autor || !perfil || !alvo) return { ok: false, erro: 'Usuário não encontrado.' }
  if (!autor.administradorGeral && !pode(autor, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')) {
    return { ok: false, erro: 'Sem permissão para esta ação.' }
  }
  if (alvo.administradorGeral) return { ok: false, erro: 'O administrador master não pode ser bloqueado.' }
  const atualizado = { ...alvo, bloqueado: bloquear, sessaoVersao: bloquear ? alvo.sessaoVersao + 1 : alvo.sessaoVersao }
  return {
    ok: true,
    base: evento(comUsuario(base, atualizado), { usuarioId, tipo: bloquear ? 'bloqueio' : 'desbloqueio', quando: relogio.agora, autorId }, relogio),
  }
}

export function encerrarSessoes(base: BaseDados, autorId: string, usuarioId: string, relogio: RelogioAcesso): { ok: true; base: BaseDados } | { ok: false; erro: string } {
  const autor = base.usuarios.find((item) => item.id === autorId)
  const perfil = base.perfis.find((item) => item.id === autor?.perfilId)
  const alvo = base.usuarios.find((item) => item.id === usuarioId)
  if (!autor || !perfil || !alvo) return { ok: false, erro: 'Usuário não encontrado.' }
  if (!autor.administradorGeral && !pode(autor, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')) {
    return { ok: false, erro: 'Sem permissão para esta ação.' }
  }
  if (alvo.administradorGeral && autorId !== alvo.id) return { ok: false, erro: 'O administrador master encerra as próprias sessões.' }
  const atualizado = { ...alvo, sessaoVersao: alvo.sessaoVersao + 1 }
  return { ok: true, base: evento(comUsuario(base, atualizado), { usuarioId, tipo: 'encerrar_sessoes', quando: relogio.agora, autorId }, relogio) }
}

export function solicitarRecuperacaoEmail(base: BaseDados, email: string, relogio: RelogioAcesso): { ok: true; base: BaseDados; recuperacao: RecuperacaoEmail } | { ok: false; erro: string } {
  if (!base.configuracao.recuperacaoEmailLigada) return { ok: false, erro: 'A recuperação por e-mail está desligada.' }
  const usuario = base.usuarios.find((item) => item.email === email.trim().toLowerCase())
  if (!usuario) return { ok: false, erro: 'Se o e-mail existir, o link será enviado.' }
  const recuperacao: RecuperacaoEmail = {
    id: relogio.novoId(),
    usuarioId: usuario.id,
    expiraEm: new Date(Date.parse(relogio.agora) + VALIDADE_RECUPERACAO_MS).toISOString(),
    usadoEm: null,
  }
  return { ok: true, recuperacao, base: { ...base, recuperacoesEmail: [...base.recuperacoesEmail, recuperacao] } }
}

export function concluirRecuperacaoEmail(base: BaseDados, recuperacaoId: string, novaSenha: string, relogio: RelogioAcesso): { ok: true; base: BaseDados } | { ok: false; erro: string } {
  if (!base.configuracao.recuperacaoEmailLigada) return { ok: false, erro: 'A recuperação por e-mail está desligada.' }
  const recuperacao = base.recuperacoesEmail.find((item) => item.id === recuperacaoId)
  if (!recuperacao || recuperacao.usadoEm) return { ok: false, erro: 'Link inválido.' }
  if (Date.parse(recuperacao.expiraEm) < Date.parse(relogio.agora)) return { ok: false, erro: 'O link expirou. A validade é de 1 hora.' }
  const usuario = base.usuarios.find((item) => item.id === recuperacao.usuarioId)
  if (!usuario) return { ok: false, erro: 'Usuário não encontrado.' }
  const problema = problemaDaSenha(novaSenha, usuario.nome, usuario.email)
  if (problema) return { ok: false, erro: problema }
  const atualizado = { ...usuario, senhaHash: sha256(novaSenha), trocaSenhaObrigatoria: false }
  const usada = base.recuperacoesEmail.map((item) => (item.id === recuperacaoId ? { ...item, usadoEm: relogio.agora } : item))
  const comSenha = evento(comUsuario({ ...base, recuperacoesEmail: usada }, atualizado), { usuarioId: usuario.id, tipo: 'troca_senha', quando: relogio.agora, autorId: usuario.id }, relogio)
  return { ok: true, base: comSenha }
}
