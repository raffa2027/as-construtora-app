import { useRouter } from 'expo-router'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import { categoriasVisiveis, contarAvisosNaoLidos, pode } from '@/domain/permissoes'
import type { CategoriaInicio } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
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
  const categorias = categoriasVisiveis(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento)
  const avisos = categorias.find((categoria) => categoria.id === 'avisos')
  const grade = categorias.filter((categoria) => categoria.id !== 'avisos')
  const colunas = width >= 800
  const naoLidos = contarAvisosNaoLidos()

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
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Sair</Text>
        </Pressable>
      }
    >
      {avisos && pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avisos', 'ver') ? (
        <Cartao
          titulo={`Avisos · ${naoLidos} não ${naoLidos === 1 ? 'lido' : 'lidos'}`}
          detalhe="A central de avisos entra na etapa 6. Até lá a contagem permanece em zero."
          extra="Abrir"
          onPress={() => router.push('/modulos/avisos')}
          testID="atalho-avisos"
        />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {grade.map((categoria) => (
          <View key={categoria.id} style={{ width: colunas ? '48%' : '100%' }}>
            <Cartao
              titulo={categoria.titulo}
              detalhe={categoria.descricao}
              extra={categoria.disponivel ? 'Abrir' : `Etapa ${categoria.etapa}`}
              onPress={() => abrir(categoria)}
              testID={`categoria-${categoria.id}`}
            />
          </View>
        ))}
      </View>
      <View style={{ height: 0, backgroundColor: tema.fundo }} />
    </Tela>
  )
}
