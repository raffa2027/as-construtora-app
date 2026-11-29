import { useLocalSearchParams } from 'expo-router'
import { ModuloFuturoTela } from '@/telas/ModuloFuturoTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ modulo: string }>()
  return <ModuloFuturoTela modulo={parametro(params.modulo)} />
}
