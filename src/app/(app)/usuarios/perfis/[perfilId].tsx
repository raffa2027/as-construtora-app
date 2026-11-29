import { useLocalSearchParams } from 'expo-router'
import { FormularioPerfil } from '@/telas/UsuariosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ perfilId: string }>()
  return <FormularioPerfil perfilId={parametro(params.perfilId)} />
}
