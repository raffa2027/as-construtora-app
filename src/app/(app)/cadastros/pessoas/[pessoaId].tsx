import { useLocalSearchParams } from 'expo-router'
import { FormularioPessoa } from '@/telas/PessoasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ pessoaId: string }>()
  return <FormularioPessoa pessoaId={parametro(params.pessoaId)} />
}
