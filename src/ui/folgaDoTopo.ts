import { Platform } from 'react-native'

/**
 * No site instalado na tela de início do iPhone, o iOS 26 borra o que fica logo abaixo do relógio.
 * O cabeçalho desce essa faixa: sobre o preto liso o borrão não aparece.
 * `standalone` só existe no iPhone e no iPad.
 */
export const folgaDoTopo = Platform.OS === 'web' && typeof navigator !== 'undefined' && (navigator as { standalone?: boolean }).standalone ? 28 : 0
