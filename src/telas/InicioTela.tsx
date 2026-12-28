import { useState } from 'react'
import { useRouter } from 'expo-router'
import { Pressable, useWindowDimensions } from 'react-native'
import { alertasDoUsuario } from '@/domain/alertas'
import { totalDeNaoLidas } from '@/domain/conversas'
import { itensDoMenu } from '@/domain/menu'
import { pode } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
import { ObrasConcluidas, ObrasEmAndamento } from '@/telas/AndamentoTelas'
import { BotaoDeEmpresa } from '@/telas/SeletorDeEmpresa'
import { hojeLocal } from '@/telas/hoje'
import { Faixa, Tela } from '@/ui/componentes'
import { LARGURA_DO_MENU_FIXO } from '@/ui/gavetaDoMenu'
import { MenuLateral } from '@/ui/menuLateral'
import { tema } from '@/ui/tema'
import { Text } from '@/ui/texto'

export function InicioTela() {
  const { usuario, perfil, base, sair } = useSessao()
  const router = useRouter()
  const [avisoSaida, setAvisoSaida] = useState<string | null>(null)
  const porCima = useWindowDimensions().width < LARGURA_DO_MENU_FIXO
  if (!usuario || !perfil || !base) return null
  const verObras = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'ver')

  return (
    <Tela
      titulo={`Olá, ${usuario.nome.split(' ')[0]}`}
      subtitulo={perfil.nome}
      seletor={<BotaoDeEmpresa />}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      voltar={false}
      onSair={() => void sair().then(setAvisoSaida)}
      acao={porCima ? undefined : (
        <Pressable accessibilityRole="button" accessibilityLabel="Sair" onPress={() => void sair().then(setAvisoSaida)}>
          <Text style={{ color: tema.sobrePrimaria, fontSize: 16, fontWeight: '700' }}>Sair</Text>
        </Pressable>
      )}
      lateral={
        <MenuLateral
          itens={itensDoMenu(base, usuario, perfil)}
          ativo="inicio"
          avisos={alertasDoUsuario(base, usuario, perfil, hojeLocal()).length}
          conversas={totalDeNaoLidas(base, usuario.id)}
          onAbrir={(item) => {
            if (item.id !== 'inicio') router.push(item.rota)
          }}
        />
      }
    >
      {avisoSaida ? <Faixa tom="alerta" texto={avisoSaida} /> : null}
      {verObras ? <ObrasEmAndamento /> : <Faixa texto="Seu perfil não acompanha obras. Use o menu." />}
      {verObras ? <ObrasConcluidas /> : null}
    </Tela>
  )
}
