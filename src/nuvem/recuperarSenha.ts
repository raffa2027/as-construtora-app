import type { SupabaseClient } from '@supabase/supabase-js'
import { problemaDaSenha } from '@/domain/senha'
import { clienteDeRecuperacao } from '@/nuvem/cliente'

/** Pede o código por e-mail. A resposta é a mesma exista ou não o acesso. Devolve a mensagem de erro, se houver. */
export async function pedirCodigo(email: string): Promise<string | null> {
  const cliente = clienteDeRecuperacao()
  if (!cliente) return 'Sem ligação com o servidor.'
  const { error } = await cliente.auth.resetPasswordForEmail(email.trim().toLowerCase())
  if (!error) return null
  if (error.status === 429) return 'Aguarde um minuto antes de pedir outro código.'
  return 'Não foi possível enviar o código. Confira a internet e o e-mail, e tente de novo.'
}

/**
 * Troca a senha com o código recebido. O código só vale uma vez: por isso, se a troca falhar depois de ele
 * ser aceito, a mesma tentativa continua valendo (use a mesma função de novo).
 */
export function criarTrocaPorCodigo() {
  let aceito: { cliente: SupabaseClient; email: string } | null = null

  return async function trocar(email: string, codigo: string, nova: string): Promise<string | null> {
    const endereco = email.trim().toLowerCase()
    const fraca = problemaDaSenha(nova, endereco)
    if (fraca) return fraca

    if (aceito?.email !== endereco) {
      const cliente = clienteDeRecuperacao()
      if (!cliente) return 'Sem ligação com o servidor.'
      const { error } = await cliente.auth.verifyOtp({ email: endereco, token: codigo.replace(/\D/g, ''), type: 'recovery' })
      if (error) return 'Código errado ou vencido. Confira o e-mail ou peça outro.'
      aceito = { cliente, email: endereco }
    }

    const { cliente } = aceito
    const { data, error } = await cliente.auth.updateUser({ password: nova })
    // A mesma senha de antes já serve para entrar.
    if (error && error.code !== 'same_password') return 'Não foi possível trocar a senha. Tente outra senha.'

    // A senha foi escolhida pela própria pessoa: o primeiro acesso não precisa pedir outra troca.
    const id = data.user?.id ?? (await cliente.auth.getUser()).data.user?.id
    if (id) {
      const linha = await cliente.from('usuarios_app').select('id, dados').eq('auth_id', id).maybeSingle()
      const dados = linha.data?.dados as Record<string, unknown> | undefined
      if (linha.data && dados?.trocaSenhaObrigatoria) {
        await cliente.from('usuarios_app').update({ dados: { ...dados, trocaSenhaObrigatoria: false }, atualizado_em: new Date().toISOString() }).eq('id', linha.data.id)
      }
    }
    await cliente.auth.signOut()
    aceito = null
    return null
  }
}
