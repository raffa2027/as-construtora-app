import { View } from 'react-native'
import { escolhaValida, obrasDaEmpresa, opcoesDeEmpresa, TODAS_AS_EMPRESAS } from '@/domain/empresaEscolhida'
import type { Obra, Usuario } from '@/domain/tipos'
import { escolherEmpresaDeTrabalho, useEmpresaEscolhida } from '@/estado/empresaEscolhida'
import { useSessao } from '@/estado/sessao'
import { Seletor } from '@/ui/componentes'

/** As obras da empresa escolhida. Só o administrador separa por empresa; os demais veem as suas obras. */
export function useObrasDaEmpresa(usuario: Usuario | null | undefined, obras: Obra[]): Obra[] {
  const { base } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  return base && usuario?.administradorGeral ? obrasDaEmpresa(base, obras, escolha) : obras
}

/** Só aparece para o administrador e quando há alguma SPE. */
export function SeletorDeEmpresa() {
  const { base, usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  if (!base || !usuario?.administradorGeral) return null
  const opcoes = opcoesDeEmpresa(base)
  if (opcoes.length === 0) return null
  return (
    <View>
      <Seletor rotulo="Empresa" valor={escolhaValida(base, escolha)} opcoes={opcoes} onChange={(valor) => escolherEmpresaDeTrabalho(usuario.id, valor ?? TODAS_AS_EMPRESAS)} />
    </View>
  )
}
