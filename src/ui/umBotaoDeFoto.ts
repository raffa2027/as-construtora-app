import { Platform } from 'react-native'

/** Navegador ou app instalado no Android, que nem sempre oferece a câmera ao escolher uma imagem. */
export const androidNoNavegador = Platform.OS === 'web' && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)

/**
 * No iPhone e no computador o navegador abre o mesmo menu nos dois casos, então basta um botão, "Incluir foto".
 * No app de loja e no Android ficam "Tirar foto" e "Galeria".
 */
export const umBotaoDeFoto = Platform.OS === 'web' && !androidNoNavegador
