import type { SupabaseClient } from '@supabase/supabase-js'
import { separarEmLinhas, TABELAS, type Linha, type Linhas } from '@/nuvem/mapeamento'
import { falhaDeRede, type Pendencias } from '@/nuvem/pendencias'
import type { BaseDados } from '@/domain/tipos'

const LIMITE = 5000

// Pedir todas as tabelas de uma vez esgotava as conexões do servidor, e até o envio de mensagem falhava.
const LEITURAS_JUNTAS = 5

async function emLotes<T, R>(itens: readonly T[], tamanho: number, fazer: (item: T) => Promise<R>): Promise<R[]> {
  const respostas: R[] = []
  for (let inicio = 0; inicio < itens.length; inicio += tamanho) respostas.push(...await Promise.all(itens.slice(inicio, inicio + tamanho).map(fazer)))
  return respostas
}

/** Lê da nuvem tudo o que o usuário logado pode ver. As regras de acesso são do servidor. */
export async function baixarLinhas(cliente: SupabaseClient): Promise<{ linhas: Linhas } | { erro: string }> {
  const respostas = await emLotes(TABELAS, LEITURAS_JUNTAS, async (tabela) => {
    const { data, error } = await cliente.from(tabela).select('id, dados').range(0, LIMITE - 1)
    return { tabela, data: (data ?? []) as Linha[], erro: error?.message ?? null }
  })
  const falha = respostas.find((resposta) => resposta.erro)
  if (falha) return { erro: `Não foi possível ler ${falha.tabela}: ${falha.erro}` }
  return { linhas: Object.fromEntries(respostas.map((resposta) => [resposta.tabela, resposta.data])) }
}

/** Resultado de um envio que não deu certo: o texto e se foi só falta de conexão (então fica na fila). */
export type FalhaDeEnvio = { erro: string; semConexao: boolean }

const foiApagada = (linha: Linha) => Boolean((linha.dados as { apagada?: unknown }).apagada)

// Os upserts não dizem qual é a chave: o servidor usa a da tabela, que passou a incluir o cliente.

/** Envia à nuvem as linhas da fila, lendo o conteúdo atual na base. Nulo se deu certo. */
export async function enviarPendencias(cliente: SupabaseClient, base: BaseDados, pendencias: Pendencias): Promise<FalhaDeEnvio | null> {
  const linhas = separarEmLinhas(base)
  const falha = (tabela: string, verbo: string, mensagem: string): FalhaDeEnvio => ({ erro: `Não foi possível ${verbo} em ${tabela}: ${mensagem}`, semConexao: falhaDeRede(mensagem) })
  for (const [tabela, { novas, alteradas, apagar }] of Object.entries(pendencias)) {
    const porId = new Map((linhas[tabela] ?? []).map((linha) => [linha.id, linha]))
    const gravarNovas = novas.map((id) => porId.get(id)).filter((linha): linha is Linha => Boolean(linha))
    // Mensagem não se altera (só se apaga): a que o servidor já recebeu, mas ficou na fila porque a resposta
    // se perdeu, é ignorada no reenvio em vez de ser recusada e travar a fila.
    const soUmaVez = tabela === 'mensagens_conversa'
    if (gravarNovas.length) {
      const { error } = await cliente.from(tabela).upsert(gravarNovas, { ignoreDuplicates: soUmaVez })
      if (error) return falha(tabela, 'gravar', error.message)
    }
    // Apagada antes de sair da fila, mas já entregue: o apagar ainda precisa chegar.
    const apagadasNaFila = soUmaVez ? gravarNovas.filter((linha) => foiApagada(linha)).map((linha) => linha.id) : []
    // Linha que já existia é alterada com UPDATE; o upsert passaria pela regra de CRIAR, que quem só
    // edita o próprio cadastro (ex.: trocar a própria senha) não tem.
    for (const id of [...apagadasNaFila, ...alteradas]) {
      const linha = porId.get(id)
      if (!linha) continue
      const alteracao = cliente.from(tabela).update({ dados: linha.dados }).eq('id', id)
      // Apagar de novo o que já está apagado no servidor não muda nada (e seria recusado).
      const { error } = await (soUmaVez ? alteracao.is('dados->apagada', null) : alteracao)
      if (error) return falha(tabela, 'gravar', error.message)
    }
    if (apagar.length) {
      const { error } = await cliente.from(tabela).delete().in('id', apagar)
      if (error) return falha(tabela, 'apagar', error.message)
    }
  }
  return null
}

/** Grava as funções padrão da equipe na nuvem quando o cadastro ainda está vazio (só o administrador faz). */
export async function semearFuncoes(cliente: SupabaseClient, base: BaseDados): Promise<string | null> {
  const linhas = separarEmLinhas(base).funcoes_equipe ?? []
  if (!linhas.length) return null
  const { error } = await cliente.from('funcoes_equipe').upsert(linhas, { ignoreDuplicates: true })
  return error ? `Não foi possível preparar funcoes_equipe: ${error.message}` : null
}

/** Grava o modelo de etapas padrão na nuvem quando ele ainda está vazio (só o administrador faz). */
export async function semearModeloEtapas(cliente: SupabaseClient, base: BaseDados): Promise<string | null> {
  const linhas = separarEmLinhas(base).modelo_etapas ?? []
  if (!linhas.length) return null
  const { error } = await cliente.from('modelo_etapas').upsert(linhas, { ignoreDuplicates: true })
  return error ? `Não foi possível preparar modelo_etapas: ${error.message}` : null
}

/** Primeira entrada do administrador: grava os perfis de sistema e a configuração padrão. */
export async function semearNuvem(cliente: SupabaseClient, padrao: BaseDados): Promise<string | null> {
  const linhas = separarEmLinhas(padrao)
  for (const tabela of ['perfis', 'configuracao']) {
    // O que já existe fica: o cliente novo chega com o nome gravado.
    const { error } = await cliente.from(tabela).upsert(linhas[tabela] ?? [], { ignoreDuplicates: true })
    if (error) return `Não foi possível preparar ${tabela}: ${error.message}`
  }
  return null
}
