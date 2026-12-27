import { contasParaPagar } from '@/domain/contaPagadora'
import type { BaseDados } from '@/domain/tipos'
import { Seletor } from '@/ui/componentes'

/** De qual conta saiu o dinheiro. Só aparece quando há o que escolher: com uma conta só, o app registra sozinho. */
export function CampoContaPagadora({ base, obraId, empresaId, daMatriz, valor, onChange }: { base: BaseDados; obraId: string | null; empresaId?: string | null; daMatriz?: boolean; valor: string | null; onChange: (contaId: string | null) => void }) {
  const opcoes = contasParaPagar(base, obraId, empresaId, daMatriz)
  if (opcoes.length < 2) return null
  return <Seletor rotulo="Conta que pagou" valor={valor} permitirVazio rotuloVazio="Escolher a conta" opcoes={opcoes} onChange={onChange} />
}
