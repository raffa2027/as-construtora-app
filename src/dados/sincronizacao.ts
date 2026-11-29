/**
 * Porta da Etapa 2. A fila segue a entidade "Fila offline" da spec:
 * o lançamento nasce no aparelho e só então segue para o Supabase.
 * Nesta etapa a fila não é gravada nem enviada.
 */
export type ItemFilaSincronizacao = {
  id: string
  usuarioId: string
  tipoLancamento: string
  payload: Record<string, unknown>
  criadoEm: string
  sincronizadoEm: string | null
  conflito: string | null
}

export type SituacaoRemota = {
  provedor: 'local' | 'supabase'
  aviso: string
}

export function situacaoRemota(env: { url?: string; chave?: string } = {}): SituacaoRemota {
  const url = env.url ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''
  const chave = env.chave ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ''
  if (url.trim() && chave.trim()) {
    return {
      provedor: 'supabase',
      aviso: 'O Supabase está configurado. Logo e fotos também vão para o Storage e ficam em cache neste aparelho. O restante dos dados continua local até a sincronização da Etapa 2.',
    }
  }
  return {
    provedor: 'local',
    aviso: 'Os dados ficam neste aparelho, inclusive a logo e as fotos, para abrir sem internet. Com o Supabase configurado, logo e fotos passam a ser enviadas ao Storage.',
  }
}
