import { useLocalSearchParams } from 'expo-router'
import { FormularioUsuario } from '@/telas/UsuariosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ usuarioId: string }>()
  return <FormularioUsuario usuarioId={parametro(params.usuarioId)} />
}
