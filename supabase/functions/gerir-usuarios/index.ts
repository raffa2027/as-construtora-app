// Função do servidor que cuida do que só a chave secreta do Supabase pode fazer:
// criar o acesso de uma pessoa, redefinir a senha dela e trocar o e-mail de login.
// A chave secreta fica aqui, no servidor, e nunca vai para dentro do app.
//
// Publicação: Supabase > Edge Functions > Deploy a new function > Via Editor.
// Nome da função: gerir-usuarios. Cole este arquivo e clique em Deploy function.

import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function responder(corpo: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

function chave(nome: string, legado: string): string {
  const dicionario = JSON.parse(Deno.env.get(nome) ?? '{}') as Record<string, string>
  return dicionario['default'] ?? Deno.env.get(legado) ?? ''
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A mesma regra de src/domain/senha.ts, conferida de novo aqui no servidor. Vale para senhas novas. */
function problemaDaSenha(senha: string, ...dados: string[]): string | null {
  if (senha.length < 10 || !/\p{L}/u.test(senha) || !/\d/.test(senha)) return 'A senha precisa ter pelo menos 10 caracteres, com letras e números.'
  const minuscula = senha.toLowerCase()
  const pessoais = dados.map((dado) => dado.trim().toLowerCase().split(/[\s@]/)[0] ?? '').filter((parte) => parte.length >= 3)
  if (['senha', 'password', '123456', 'qwerty', 'abcdef', 'abc123', ...pessoais].some((parte) => minuscula.includes(parte))) return 'Essa senha é fácil de adivinhar. Evite sequências, a palavra "senha", o nome e o e-mail da pessoa.'
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return responder({ erro: 'Método não permitido.' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL') ?? ''
    const publica = chave('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
    const secreta = chave('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !publica || !secreta) return responder({ erro: 'A função não está configurada no servidor.' }, 500)

    // Quem chamou: o token de login vem no cabeçalho e é conferido pelo Supabase.
    const quem = createClient(url, publica, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: dadosUsuario } = await quem.auth.getUser()
    const chamador = dadosUsuario.user
    if (!chamador) return responder({ erro: 'Sessão expirada. Entre de novo.' }, 401)

    const admin = createClient(url, secreta, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: ehAdmin } = await quem.rpc('sou_admin')
    const { data: gerencia } = await quem.rpc('perfil_permite', { p_modulo: 'usuarios', p_acao: 'lancar' })
    // A chave secreta passa por cima das travas: tudo o que se lê abaixo é filtrado pelo cliente de quem chamou.
    const { data: cliente, error: erroCliente } = await quem.rpc('cliente_atual')
    if (erroCliente || !cliente) return responder({ erro: 'Não foi possível identificar o seu cadastro no servidor.' }, 403)

    const corpo = (await req.json()) as { acao?: string; email?: string; senha?: string; senhaAtual?: string; perfilId?: string; usuarioId?: string }
    const email = (corpo.email ?? '').trim().toLowerCase()
    const senha = corpo.senha ?? ''

    if (corpo.acao === 'criar') {
      if (!gerencia) return responder({ erro: 'Seu perfil não cria usuários.' }, 403)
      if (!EMAIL.test(email)) return responder({ erro: 'Informe um e-mail válido.' }, 400)
      const fraca = problemaDaSenha(senha, email)
      if (fraca) return responder({ erro: fraca }, 400)
      const { data: perfil, error: erroPerfil } = await admin.from('perfis').select('dados').eq('cliente_id', cliente).eq('id', corpo.perfilId ?? '').maybeSingle()
      if (erroPerfil) return responder({ erro: `Não foi possível ler os perfis no servidor: ${erroPerfil.message}` }, 500)
      if (!perfil) return responder({ erro: 'Escolha um perfil.' }, 400)
      if (perfil.dados?.codigo === 'admin' && !ehAdmin) return responder({ erro: 'Só o administrador geral cria outro administrador.' }, 403)
      const { data, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true })
      if (error || !data.user) {
        const jaExiste = /already|registered|exists/i.test(error?.message ?? '')
        return responder({ erro: jaExiste ? 'Já existe usuário com este e-mail.' : 'Não foi possível criar o acesso.' }, jaExiste ? 409 : 400)
      }
      return responder({ id: data.user.id })
    }

    const alvoId = corpo.usuarioId ?? ''
    const { data: alvo, error: erroAlvo } = await admin.from('usuarios_app').select('id, dados').eq('cliente_id', cliente).eq('id', alvoId).maybeSingle()
    if (erroAlvo) return responder({ erro: `Não foi possível ler o usuário no servidor: ${erroAlvo.message}` }, 500)
    if (!alvo) return responder({ erro: 'Usuário não encontrado.' }, 404)
    const alvoEhAdmin = alvo.dados?.administradorGeral === true
    const ehEle = chamador.id === alvo.id

    // Quem troca a PRÓPRIA senha ou e-mail precisa provar que sabe a senha atual.
    async function senhaAtualConfere(): Promise<boolean> {
      if (!corpo.senhaAtual || !chamador?.email) return false
      const teste = createClient(url, publica, { auth: { persistSession: false, autoRefreshToken: false } })
      const { error } = await teste.auth.signInWithPassword({ email: chamador.email, password: corpo.senhaAtual })
      return !error
    }

    if (corpo.acao === 'senha') {
      if (ehEle) {
        if (!(await senhaAtualConfere())) return responder({ erro: 'A senha atual não confere.' }, 403)
      } else {
        if (!gerencia) return responder({ erro: 'Seu perfil não redefine senhas.' }, 403)
        if (alvoEhAdmin) return responder({ erro: 'A senha do administrador geral só ele mesmo troca.' }, 403)
      }
      const fraca = problemaDaSenha(senha, String(alvo.dados?.nome ?? ''), String(alvo.dados?.email ?? ''))
      if (fraca) return responder({ erro: fraca }, 400)
      const { error } = await admin.auth.admin.updateUserById(alvo.id, { password: senha })
      if (error) return responder({ erro: 'Não foi possível trocar a senha.' }, 400)
      return responder({ ok: true })
    }

    if (corpo.acao === 'email') {
      if (!ehEle && !gerencia) return responder({ erro: 'Sem permissão para trocar este e-mail.' }, 403)
      if (alvoEhAdmin && !ehEle) return responder({ erro: 'O e-mail do administrador geral só ele mesmo troca.' }, 403)
      if (ehEle && !(await senhaAtualConfere())) return responder({ erro: 'A senha atual não confere.' }, 403)
      if (!EMAIL.test(email)) return responder({ erro: 'Informe um e-mail válido.' }, 400)
      const { error } = await admin.auth.admin.updateUserById(alvo.id, { email, email_confirm: true })
      if (error) {
        const jaExiste = /already|registered|exists/i.test(error.message)
        return responder({ erro: jaExiste ? 'Já existe usuário com este e-mail.' : 'Não foi possível trocar o e-mail.' }, jaExiste ? 409 : 400)
      }
      return responder({ ok: true })
    }

    return responder({ erro: 'Ação desconhecida.' }, 400)
  } catch {
    return responder({ erro: 'Erro inesperado no servidor.' }, 500)
  }
})
