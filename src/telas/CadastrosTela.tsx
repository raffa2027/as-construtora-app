import { useRouter } from 'expo-router'
import { pode } from '@/domain/permissoes'
import { useSessao } from '@/estado/sessao'
import { Cartao, SemPermissao, Tela } from '@/ui/componentes'

export function CadastrosTela() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const verPessoas = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'ver')
  const verTipos = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'tipos_documento', 'ver')
  if (!verPessoas && !verTipos) return <SemPermissao />
  return (
    <Tela titulo="Cadastros" subtitulo="Fornecedores, prestadores e tipos de documento.">
      {verPessoas ? (
        <Cartao
          titulo="Pessoas"
          detalhe="Material, empreiteiro, prestador, engenheiro e encarregado. Pessoa física, MEI ou empresa."
          extra="Abrir"
          onPress={() => router.push('/cadastros/pessoas')}
          testID="abrir-pessoas"
        />
      ) : null}
      {verTipos ? (
        <Cartao
          titulo="Tipos de documento"
          detalhe="Âmbito, validade e antecedência do aviso."
          extra="Abrir"
          onPress={() => router.push('/documentos/tipos')}
          testID="abrir-tipos"
        />
      ) : null}
    </Tela>
  )
}
