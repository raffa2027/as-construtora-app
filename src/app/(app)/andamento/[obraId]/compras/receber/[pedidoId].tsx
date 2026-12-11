import { useLocalSearchParams } from 'expo-router'
import { ReceberPedido } from '@/telas/RecebimentosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, pedidoId, recebimentoId } = useLocalSearchParams<{ obraId: string; pedidoId: string; recebimentoId?: string }>()
  return <ReceberPedido obraId={String(obraId)} pedidoId={String(pedidoId)} recebimentoId={recebimentoId ? parametro(recebimentoId) : undefined} />
}
