import { useRouter } from 'expo-router'
import { Filtros } from '@/ui/lista'

/** As duas abas das despesas administrativas: onde se lança e o resumo por grupo e categoria. */
export function AbasDespesasAdministrativas({ ativa }: { ativa: 'lancamentos' | 'resumo' }) {
  const router = useRouter()
  return (
    <Filtros
      valor={ativa}
      onChange={(valor) => { if (valor !== ativa) router.replace(valor === 'resumo' ? '/empresa/despesas/resumo' : '/empresa/despesas') }}
      opcoes={[{ valor: 'lancamentos', nome: 'Lançamentos' }, { valor: 'resumo', nome: 'Resumo' }]}
    />
  )
}
