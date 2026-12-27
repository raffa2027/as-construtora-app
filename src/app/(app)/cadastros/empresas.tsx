import { useLocalSearchParams } from 'expo-router'
import { TIPOS_DE_EMPRESA } from '@/domain/tipos'
import { EmpresasTela } from '@/telas/EmpresasTelas'

export default function Pagina() {
  const { nova } = useLocalSearchParams<{ nova?: string }>()
  return <EmpresasTela novaDoTipo={TIPOS_DE_EMPRESA.find((tipo) => tipo === nova)} />
}
