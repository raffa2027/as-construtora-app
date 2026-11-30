import { fontes } from '@/ui/tema'

/** Arquivos locais. O Metro embute no pacote, então a Jost abre sem rede. */
export const fontesCarregadas = {
  [fontes.regular]: require('../../assets/fonts/Jost-Regular.ttf'),
  [fontes.italico]: require('../../assets/fonts/Jost-Italic.ttf'),
  [fontes.negrito]: require('../../assets/fonts/Jost-Bold.ttf'),
  [fontes.negritoItalico]: require('../../assets/fonts/Jost-BoldItalic.ttf'),
}
