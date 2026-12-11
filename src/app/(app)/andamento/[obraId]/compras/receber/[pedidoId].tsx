import { useLocalSearchParams } from 'expo-router'
import { ReceberPedido } from '@/telas/RecebimentosTelas'

export default function Pagina() {
  const { obraId, pedidoId } = useLocalSearchParams<{ obraId: string; pedidoId: string }>()
  return <ReceberPedido obraId={String(obraId)} pedidoId={String(pedidoId)} />
}
