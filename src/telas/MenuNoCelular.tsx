import { useRouter } from 'expo-router'
import { useWindowDimensions } from 'react-native'
import { alertasDoUsuario } from '@/domain/alertas'
import { totalDeNaoLidas } from '@/domain/conversas'
import { itensDoMenu } from '@/domain/menu'
import { useSessao } from '@/estado/sessao'
import { useEhDono } from '@/nuvem/dono'
import { hojeLocal } from '@/telas/hoje'
import { LARGURA_DO_MENU_FIXO } from '@/ui/gavetaDoMenu'
import { MenuLateral } from '@/ui/menuLateral'

/** Para Alertas e Conversas, que no computador não têm menu: no celular eles precisam da barra de baixo. */
export function useMenuNoCelular() {
  const router = useRouter()
  const { width } = useWindowDimensions()
  const { base, usuario, perfil } = useSessao()
  const ehDono = useEhDono(usuario) === true
  if (width >= LARGURA_DO_MENU_FIXO || !base || !usuario || !perfil) return undefined
  return (
    <MenuLateral
      itens={itensDoMenu(base, usuario, perfil, ehDono)}
      avisos={alertasDoUsuario(base, usuario, perfil, hojeLocal()).length}
      conversas={totalDeNaoLidas(base, usuario.id)}
      onAbrir={(item) => router.push(item.rota)}
    />
  )
}
