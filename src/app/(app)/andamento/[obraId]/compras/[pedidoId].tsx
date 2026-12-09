import { useLocalSearchParams } from 'expo-router'
import { PedidoDeCompra } from '@/telas/ComprasTelas'

export default function Pagina() {
  const { obraId, pedidoId } = useLocalSearchParams<{ obraId: string; pedidoId: string }>()
  return <PedidoDeCompra obraId={String(obraId)} pedidoId={String(pedidoId)} />
}
