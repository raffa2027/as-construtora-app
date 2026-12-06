import type { SupabaseClient } from '@supabase/supabase-js'
import { diferencas, separarEmLinhas, TABELAS, type Linha, type Linhas } from '@/nuvem/mapeamento'
import type { BaseDados } from '@/domain/tipos'

const LIMITE = 5000

/** Lê da nuvem tudo o que o usuário logado pode ver. As regras de acesso são do servidor. */
export async function baixarLinhas(cliente: SupabaseClient): Promise<{ linhas: Linhas } | { erro: string }> {
  const respostas = await Promise.all(TABELAS.map(async (tabela) => {
    const { data, error } = await cliente.from(tabela).select('id, dados').range(0, LIMITE - 1)
    return { tabela, data: (data ?? []) as Linha[], erro: error?.message ?? null }
  }))
  const falha = respostas.find((resposta) => resposta.erro)
  if (falha) return { erro: `Não foi possível ler ${falha.tabela}: ${falha.erro}` }
  return { linhas: Object.fromEntries(respostas.map((resposta) => [resposta.tabela, resposta.data])) }
}

/** Envia só o que mudou entre as duas bases. Devolve o texto do erro, ou nulo se deu certo. */
export async function enviarDiferencas(cliente: SupabaseClient, antes: BaseDados, depois: BaseDados): Promise<string | null> {
  const mudancas = diferencas(antes, depois)
  for (const [tabela, { gravar, apagar }] of Object.entries(mudancas)) {
    if (gravar.length) {
      const { error } = await cliente.from(tabela).upsert(gravar, { onConflict: 'id' })
      if (error) return `Não foi possível gravar em ${tabela}: ${error.message}`
    }
    if (apagar.length) {
      const { error } = await cliente.from(tabela).delete().in('id', apagar)
      if (error) return `Não foi possível apagar em ${tabela}: ${error.message}`
    }
  }
  return null
}

/** Primeira entrada do administrador: grava os perfis de sistema e a configuração padrão. */
export async function semearNuvem(cliente: SupabaseClient, padrao: BaseDados): Promise<string | null> {
  const linhas = separarEmLinhas(padrao)
  for (const tabela of ['perfis', 'configuracao']) {
    const { error } = await cliente.from(tabela).upsert(linhas[tabela] ?? [], { onConflict: 'id' })
    if (error) return `Não foi possível preparar ${tabela}: ${error.message}`
  }
  return null
}
