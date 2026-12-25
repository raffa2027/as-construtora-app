import { useLocalSearchParams } from 'expo-router'
import { BaixaTela } from '@/telas/BaixaTela'

export default function Rota() {
  const { chave } = useLocalSearchParams<{ chave: string }>()
  return <BaixaTela chave={chave ?? ''} />
}
