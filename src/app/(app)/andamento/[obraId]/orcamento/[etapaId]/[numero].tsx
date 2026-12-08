import { useLocalSearchParams } from 'expo-router'
import { OrcamentoEditor } from '@/telas/OrcamentoEditor'
import { Faixa, Tela } from '@/ui/componentes'

export default function Pagina() {
  const { obraId, etapaId, numero } = useLocalSearchParams<{ obraId: string; etapaId: string; numero: string }>()
  const lido = Number(numero)
  if (!Number.isInteger(lido) || lido < 1) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Orçamento não encontrado." /></Tela>
  return <OrcamentoEditor obraId={String(obraId)} etapaId={String(etapaId)} numero={lido} />
}
