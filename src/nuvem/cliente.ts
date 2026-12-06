import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/$/, '')
const chave = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()

/** Com o endereço e a chave no .env, o app usa a nuvem. Sem eles, os dados ficam só no aparelho. */
export const nuvemLigada = Boolean(url && chave)

export const supabase: SupabaseClient | null = nuvemLigada
  ? createClient(url, chave, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  })
  : null
