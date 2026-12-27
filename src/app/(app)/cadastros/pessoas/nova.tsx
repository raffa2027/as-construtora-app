import { useLocalSearchParams } from 'expo-router'
import { FormularioPessoa } from '@/telas/PessoasTelas'

export default function Pagina() {
  const { fornecedor, corretor } = useLocalSearchParams<{ fornecedor?: string; corretor?: string }>()
  return <FormularioPessoa fornecedorDePedido={fornecedor === '1'} corretorDaVenda={corretor === '1'} />
}
