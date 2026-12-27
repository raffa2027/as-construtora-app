import { useLocalSearchParams } from 'expo-router'
import { CustosGeraisDeVendaTela } from '@/telas/VendasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <CustosGeraisDeVendaTela obraId={parametro(obraId)} />
}
