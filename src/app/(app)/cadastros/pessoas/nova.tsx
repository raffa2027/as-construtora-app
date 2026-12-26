import { useLocalSearchParams } from 'expo-router'
import { FormularioPessoa } from '@/telas/PessoasTelas'

export default function Pagina() {
  const { fornecedor } = useLocalSearchParams<{ fornecedor?: string }>()
  return <FormularioPessoa fornecedorDePedido={fornecedor === '1'} />
}
