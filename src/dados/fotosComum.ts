import type { ArquivoRevisao } from '@/domain/tipos'

export type OrigemDaFoto = 'camera' | 'galeria'

export type EscolhaDeFotos = { fotos: ArquivoRevisao[]; erro?: string }
