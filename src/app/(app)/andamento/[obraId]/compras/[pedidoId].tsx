import { useLocalSearchParams } from 'expo-router'
import { PedidoDeCompra } from '@/telas/ComprasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, pedidoId, atendimento, conferir } = useLocalSearchParams<{ obraId: string; pedidoId: string; atendimento?: string; conferir?: string }>()
  return <PedidoDeCompra obraId={String(obraId)} pedidoId={String(pedidoId)} atendimentoId={parametro(atendimento) || null} conferir={parametro(conferir) === '1'} />
}
