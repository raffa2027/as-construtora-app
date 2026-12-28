import { createContext } from 'react'

/** Presente quando o menu está aberto por cima da tela, no celular (botão ☰ ou arrasto). */
export type Gaveta = { fechar: () => void; titulo: string; subtitulo?: string; onSair?: () => void }

export const GavetaDoMenu = createContext<Gaveta | null>(null)

/** Abaixo desta largura o menu sai do lado e passa a abrir por cima. */
export const LARGURA_DO_MENU_FIXO = 700
