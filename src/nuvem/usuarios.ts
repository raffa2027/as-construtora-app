import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/nuvem/cliente'

export type RespostaGestao = { ok: true; id?: string } | { ok: false; erro: string }

type Pedido =
  | { acao: 'criar'; email: string; senha: string; perfilId: string }
  | { acao: 'senha'; usuarioId: string; senha: string; senhaAtual?: string }
  | { acao: 'email'; usuarioId: string; email: string; senhaAtual?: string }

/** Chama a função do servidor que cria acessos, redefine senha e troca e-mail. */
export async function gerirUsuarioNaNuvem(pedido: Pedido): Promise<RespostaGestao> {
  if (!supabase) return { ok: false, erro: 'A nuvem não está configurada.' }
  const { data, error } = await supabase.functions.invoke('gerir-usuarios', { body: pedido })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const corpo = await error.context.json().catch(() => null) as { erro?: string } | null
      return { ok: false, erro: corpo?.erro ?? 'A função do servidor recusou o pedido.' }
    }
    return { ok: false, erro: 'Não foi possível falar com o servidor. Confira a internet e se a função foi publicada.' }
  }
  const resposta = data as { id?: string; erro?: string } | null
  if (resposta?.erro) return { ok: false, erro: resposta.erro }
  return { ok: true, id: resposta?.id }
}
