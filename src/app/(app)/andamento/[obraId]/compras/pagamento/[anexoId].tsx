import { useLocalSearchParams } from 'expo-router'
import { VerComprovanteDeCompra } from '@/telas/PagamentosCompraTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, anexoId } = useLocalSearchParams<{ obraId: string; anexoId: string }>()
  return <VerComprovanteDeCompra obraId={parametro(obraId)} anexoId={parametro(anexoId)} />
}
