import { useState } from 'react'
import { Modal, Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { separarPosObraDaSpe } from '@/domain/baixaDaSpe'
import { construtoraPrincipal, contaDaEmpresa, escolhaValida, grupoDaDespesaAdministrativa, grupoDaObra, obrasDaEmpresa, opcoesDeEmpresa, SEM_CONSTRUTORA, semAdministrativoDeOutraEmpresa } from '@/domain/empresaEscolhida'
import type { BaseDados, Obra, Usuario } from '@/domain/tipos'
import { escolherEmpresaDeTrabalho, useEmpresaEscolhida } from '@/estado/empresaEscolhida'
import { useSessao } from '@/estado/sessao'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { ficha } from '@/ui/ficha'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** As obras da empresa escolhida. Só o administrador separa por empresa; os demais veem as suas obras. */
export function useObrasDaEmpresa(usuario: Usuario | null | undefined, obras: Obra[]): Obra[] {
  const { base } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  return base && usuario?.administradorGeral ? obrasDaEmpresa(base, obras, escolha) : obras
}

/** O nome da empresa escolhida, ou vazio para quem não separa por empresa. */
export function useNomeDaEmpresaEscolhida(): string {
  const { base, usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  if (!base || !usuario?.administradorGeral) return ''
  const valida = escolhaValida(base, escolha)
  return opcoesDeEmpresa(base).find((item) => item.valor === valida)?.nome ?? ''
}

/** Para as telas do financeiro: diz se a conta de uma obra é da empresa escolhida. */
export function useContaDaEmpresa(): (obraId: string | null | undefined) => boolean {
  const { base, usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  return base && usuario?.administradorGeral ? contaDaEmpresa(base, escolha) : () => true
}

/** A base só com o administrativo da empresa escolhida, para listar. Nunca grave a partir dela. */
export function useBaseDaEmpresa(): BaseDados | null {
  const { base, usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  return base && usuario?.administradorGeral ? semAdministrativoDeOutraEmpresa(base, escolha) : base
}

/** Para contas a pagar, a receber e fluxo: como `useBaseDaEmpresa`, separando o pós-obra da SPE baixada. */
export function useBaseDoFinanceiro(): BaseDados | null {
  const { usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  const base = useBaseDaEmpresa()
  return base && usuario?.administradorGeral ? separarPosObraDaSpe(base, escolhaValida(base, escolha) === construtoraPrincipal(base)) : base
}

/** A obra é da própria empresa escolhida (a de SPE baixada, mesmo visível na matriz, não é dela). */
export function useObraPropria(): (obra: Obra) => boolean {
  const { base, usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  if (!base || !usuario?.administradorGeral) return () => true
  const valida = escolhaValida(base, escolha)
  return (obra) => !valida || grupoDaObra(base, obra) === valida
}

/** A empresa dona do que se lança ou corrige sem obra. O campo só aparece na correção, quando há mais de uma. */
export function useEmpresaDoLancamento(atual: { empresaId?: string } | null | undefined) {
  const { base, usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  const [trocada, setTrocada] = useState<string | null>(null)
  const valida = base ? escolhaValida(base, escolha) : ''
  const opcoes = base ? opcoesDeEmpresa(base).filter((item) => item.valor !== SEM_CONSTRUTORA) : []
  const empresaId = trocada ?? (atual ? (base ? grupoDaDespesaAdministrativa(base, atual.empresaId) : '') : valida)
  return { empresaId: empresaId === SEM_CONSTRUTORA ? '' : empresaId, trocar: setTrocada, opcoes: opcoes.map((item) => ({ valor: item.valor, rotulo: item.nome })) }
}

/** O botão no cabeçalho escuro, com o nome da empresa. Ao tocar, sobe a lista. Só para o administrador. */
export function BotaoDeEmpresa() {
  const { base, usuario } = useSessao()
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  const insets = useSafeAreaInsets()
  const [aberto, setAberto] = useState(false)
  if (!base || !usuario?.administradorGeral) return null
  const opcoes = opcoesDeEmpresa(base)
  const valida = escolhaValida(base, escolha)
  const atual = opcoes.find((item) => item.valor === valida)
  if (!atual) return null
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Empresa: ${atual.nome}. Trocar`} testID="botao-empresa" hitSlop={8} onPress={() => setAberto(true)} style={estilos.botao}>
        <Text numberOfLines={1} style={estilos.botaoTexto}>{atual.nome}</Text>
        <Text style={estilos.seta}>{aberto ? '▴' : '▾'}</Text>
      </Pressable>
      <Modal visible={aberto} transparent animationType="slide" onRequestClose={() => setAberto(false)}>
        <View style={estilos.fundo}>
          <Pressable accessibilityLabel="Fechar" style={{ flex: 1 }} onPress={() => setAberto(false)} />
          <View style={[estilos.folha, { paddingBottom: insets.bottom + 12 }]}>
            <Text style={estilos.titulo}>Escolher a empresa</Text>
            <ScrollView style={{ flexGrow: 0 }}>
              {opcoes.map((opcao) => (
                <Pressable key={opcao.valor} accessibilityRole="button" accessibilityState={{ selected: opcao.valor === valida }} testID={`empresa-${opcao.valor}`}
                  style={[estilos.item, opcao.valor === valida && estilos.escolhida]}
                  onPress={() => { escolherEmpresaDeTrabalho(usuario.id, opcao.valor); setAberto(false) }}>
                  <View style={{ flex: 1 }}>
                    <Text style={estilos.nome}>{opcao.nome}</Text>
                    <Text style={ficha.detalhe}>{opcao.detalhe}</Text>
                  </View>
                  {opcao.valor === valida ? <Text style={estilos.marca}>✓</Text> : null}
                </Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={() => setAberto(false)} style={estilos.fechar}>
              <Text style={estilos.nome}>Fechar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  )
}

const estilos = estilosDoTema(() => ({
  botao: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, maxWidth: 210, borderWidth: 1.5, borderColor: tema.dourado, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  botaoTexto: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 13, flexShrink: 1 },
  seta: { color: tema.dourado, fontSize: 13 },
  fundo: { flex: 1, justifyContent: 'flex-end', backgroundColor: tema.velatura },
  folha: { maxHeight: '75%', width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: tema.superficie, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 18, marginBottom: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: tema.fio },
  escolhida: { backgroundColor: tema.fundo, borderRadius: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  marca: { color: tema.douradoTexto, fontSize: 20 },
  fechar: { alignItems: 'center', paddingTop: 14, paddingBottom: 4 },
}))
