import { useLocalSearchParams } from 'expo-router'
import { CustoDaObraTela } from '@/telas/CustoDaObraTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <CustoDaObraTela obraId={parametro(obraId)} />
}
