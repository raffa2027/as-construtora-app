import { useRouter } from 'expo-router'
import { Pressable, useWindowDimensions, View } from 'react-native'
import { Text } from '@/ui/texto'
import { categoriasVisiveis, pode } from '@/domain/permissoes'
import type { CategoriaInicio } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
import { ObrasEmAndamento } from '@/telas/AndamentoTelas'
import { Cartao, Tela } from '@/ui/componentes'
import { tema } from '@/ui/tema'

const ROTAS: Partial<Record<CategoriaInicio['id'], string>> = {
  obras: '/obras',
  documentos: '/documentos',
  cadastros: '/cadastros',
  usuarios: '/usuarios',
  configuracoes: '/configuracoes',
}

export function InicioTela() {
  const { usuario, perfil, base, sair } = useSessao()
  const router = useRouter()
  const { width } = useWindowDimensions()
  if (!usuario || !perfil || !base) return null
  const grade = categoriasVisiveis(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento)
  const colunas = width >= 800
  const verPerfis = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'ver')

  function abrir(categoria: CategoriaInicio) {
    const rota = categoria.disponivel ? ROTAS[categoria.id] : `/modulos/${categoria.id}`
    if (rota) router.push(rota)
  }

  return (
    <Tela
      titulo={`Olá, ${usuario.nome.split(' ')[0]}`}
      subtitulo={perfil.nome}
      voltar={false}
      acao={
        <Pressable accessibilityRole="button" accessibilityLabel="Sair" onPress={() => void sair()}>
          <Text style={{ color: tema.sobrePrimaria, fontSize: 16, fontWeight: '700' }}>Sair</Text>
        </Pressable>
      }
    >
      {pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'ver') ? <ObrasEmAndamento /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {grade.map((categoria) => (
          <View key={categoria.id} style={{ width: colunas ? '48%' : '100%' }}>
            <Cartao
              titulo={categoria.titulo}
              detalhe={categoria.descricao}
              extra="Abrir"
              onPress={() => abrir(categoria)}
              testID={`categoria-${categoria.id}`}
            />
          </View>
        ))}
        {verPerfis ? (
          <View style={{ width: colunas ? '48%' : '100%' }}>
            <Cartao
              titulo="Perfis"
              detalhe="O que cada perfil pode ver, lançar, aprovar e excluir."
              extra="Abrir"
              onPress={() => router.push('/usuarios/perfis')}
              testID="categoria-perfis"
            />
          </View>
        ) : null}
      </View>
    </Tela>
  )
}
