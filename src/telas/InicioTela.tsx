import { useRouter } from 'expo-router'
import { alertasDoUsuario } from '@/domain/alertas'
import { totalDeNaoLidas } from '@/domain/conversas'
import { itensDoMenu } from '@/domain/menu'
import { pode } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
import { useEhDono } from '@/nuvem/dono'
import { ObrasConcluidas, ObrasEmAndamento } from '@/telas/AndamentoTelas'
import { BotaoDeEmpresa } from '@/telas/SeletorDeEmpresa'
import { hojeLocal } from '@/telas/hoje'
import { Faixa, Tela } from '@/ui/componentes'
import { MenuLateral } from '@/ui/menuLateral'

export function InicioTela() {
  const { usuario, perfil, base } = useSessao()
  const ehDono = useEhDono(usuario) === true
  const router = useRouter()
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
      lateral={
        <MenuLateral
          itens={itensDoMenu(base, usuario, perfil, ehDono)}
          ativo="inicio"
          avisos={alertasDoUsuario(base, usuario, perfil, hojeLocal()).length}
          conversas={totalDeNaoLidas(base, usuario.id)}
          onAbrir={(item) => {
            if (item.id !== 'inicio') router.push(item.rota)
          }}
        />
      }
    >
      {verObras ? <ObrasEmAndamento /> : <Faixa texto="Seu perfil não acompanha obras. Use o menu." />}
      {verObras ? <ObrasConcluidas /> : null}
    </Tela>
  )
}
