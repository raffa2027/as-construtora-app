import { estilosDoTema } from '@/ui/estilosDoTema'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { relogioReal } from '@/domain/operacoes'
import { UNIDADES_DO_ITEM_PROPRIO } from '@/domain/orcamento'
import { definirMaterialAtivo, excluirMaterial, materiaisOrdenados, podeCorrigirMateriais, podeEditarMateriais, podeVerMateriais, salvarMaterial } from '@/domain/pedidos'
import { classificarMateriais, materiaisSemTipo, salvarTipoMaterial, sugerirTipo, tiposOrdenados } from '@/domain/tiposMaterial'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ListaDeCadastro } from '@/ui/listaDeCadastro'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Lista de materiais da empresa, usada nos pedidos de compra. O engenheiro cadastra quando precisa. */
export function MateriaisTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  // Quem vem do pedido de compra cai direto no cadastro novo e, ao salvar, volta para o pedido.
  const doPedido = useLocalSearchParams<{ novo?: string }>().novo === '1'
  const [editando, setEditando] = useState<string | null>(doPedido ? 'novo' : null)
  const [tipoId, setTipoId] = useState<string | null>(null)
  const [novoTipo, setNovoTipo] = useState<string | null>(null)
  /** Tipos escolhidos na conferência. Nulo fora dela. */
  const [conferindo, setConferindo] = useState<Record<string, string> | null>(null)
  const [nome, setNome] = useState('')
  const [unidade, setUnidade] = useState<string | null>(null)
  const [codigo, setCodigo] = useState('')
  const [busca, setBusca] = useState('')
  if (!base || !usuario) return null
  if (!podeVerMateriais(base, usuario.id)) return <SemPermissao />
  const podeEditar = podeEditarMateriais(base, usuario.id)
  const podeCorrigir = podeCorrigirMateriais(base, usuario.id)
  const termo = busca.trim().toLowerCase()
  const materiais = materiaisOrdenados(base).filter((item) => !termo || item.nome.toLowerCase().includes(termo))

  const tipos = tiposOrdenados(base)
  const semTipo = materiaisSemTipo(base)
  const opcoesDeTipo = tipos.map((tipo) => ({ valor: tipo.id, rotulo: tipo.nome }))
  const fechar = () => (doPedido ? router.back() : setEditando(null))

  async function criarTipo() {
    const resultado = salvarTipoMaterial(base!, usuario!.id, { nome: novoTipo ?? '' }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) {
      setTipoId(resultado.id ?? null)
      setNovoTipo(null)
    }
  }

  function conferir() {
    setConferindo(Object.fromEntries(semTipo.map((material) => [material.id, sugerirTipo(material.nome, tipos) ?? ''])))
    formulario.setErro(null)
  }

  async function confirmarTipos() {
    const resultado = classificarMateriais(base!, usuario!.id, conferindo ?? {})
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setConferindo(null)
  }

  /** `editando` guarda o id do material, ou "novo" para um cadastro novo. */
  function abrir(id: string) {
    const material = base!.materiais.find((item) => item.id === id)
    setEditando(id)
    setNome(material?.nome ?? '')
    setUnidade(material?.unidade ?? null)
    setCodigo(material?.codigoSinapi ?? '')
    setTipoId(material?.tipoId ?? null)
    setNovoTipo(null)
    formulario.setErro(null)
  }

  async function salvar() {
    const resultado = salvarMaterial(base!, usuario!.id, { id: editando === 'novo' ? null : editando, nome, unidade: unidade ?? '', codigoSinapi: codigo, tipoId }, relogio)
    const salvou = await formulario.executar(resultado, doPedido ? undefined : 'ficar')
    if (salvou && resultado.ok && !doPedido) setEditando(null)
  }

  async function alternarAtivo() {
    const material = base!.materiais.find((item) => item.id === editando)
    if (!material) return
    const ativar = Boolean(material.inativo)
    if (!ativar) {
      const sim = await confirmar('Inativar este material?', 'Ele deixa de aparecer na escolha dos pedidos. Pedido ainda não aprovado que tenha este material não poderá ser enviado nem aprovado até o item ser tirado. Os pedidos já aprovados não mudam.', 'Inativar', 'Cancelar')
      if (!sim) return
    }
    const resultado = definirMaterialAtivo(base!, usuario!.id, material.id, ativar)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
  }

  async function excluir() {
    if (!editando || editando === 'novo') return
    const sim = await confirmar('Excluir este material?', 'Ele sai da lista. Só dá para excluir material que nunca foi usado em pedido.', 'Excluir', 'Cancelar')
    if (!sim) return
    const resultado = excluirMaterial(base!, usuario!.id, editando)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
  }

  return (
    <Tela titulo="Lista de materiais" subtitulo="Pedidos de compra" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {editando !== null ? (
          <>
            <Quadro titulo={editando === 'novo' ? 'Novo material' : 'Editar material'}>
              <Campo rotulo="Nome do material" valor={nome} onChange={setNome} erro={formulario.erros.nome} />
              <View style={estilos.dois}>
                <View style={estilos.metade}><Seletor rotulo="Unidade" valor={unidade} opcoes={UNIDADES_DO_ITEM_PROPRIO} onChange={setUnidade} erro={formulario.erros.unidade} /></View>
                <View style={estilos.metade}><Campo rotulo="Código SINAPI (opcional)" valor={codigo} onChange={(texto) => setCodigo(texto.replace(/\D/g, ''))} teclado="number-pad" erro={formulario.erros.codigoSinapi} dica="Só números." /></View>
              </View>
              <Seletor rotulo="Tipo" valor={tipoId} opcoes={opcoesDeTipo} onChange={setTipoId} erro={formulario.erros.tipoId} testID="tipo-do-material" />
              {novoTipo === null ? (
                <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setNovoTipo('')}><Text style={estilos.link}>+ Criar novo tipo</Text></Pressable>
              ) : (
                <View style={{ gap: 6 }}>
                  <Campo rotulo="Nome do novo tipo" valor={novoTipo} onChange={setNovoTipo} erro={formulario.erros.nomeDoTipo} />
                  <Botao pequeno rotulo="Criar tipo" variante="secundario" onPress={() => void criarTipo()} desabilitado={formulario.salvando} />
                </View>
              )}
              <Botao rotulo="Salvar material" onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-material" />
              <Botao rotulo="Cancelar" variante="secundario" onPress={fechar} />
              {editando !== 'novo' ? <Botao rotulo={base.materiais.find((item) => item.id === editando)?.inativo ? 'Reativar material' : 'Inativar material'} variante="secundario" onPress={() => void alternarAtivo()} desabilitado={formulario.salvando} /> : null}
            </Quadro>
            {editando !== 'novo' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Excluir material" hitSlop={8} onPress={() => void excluir()} disabled={formulario.salvando}>
                <Text style={estilos.excluir}>Excluir material</Text>
              </Pressable>
            ) : null}
          </>
        ) : conferindo !== null ? (
          <Quadro titulo="Conferir tipos">
            {semTipo.map((material) => (
              <View key={material.id} style={{ gap: 4 }}>
                <Text style={estilos.nome}>{material.nome}</Text>
                <Seletor compacto rotulo="Tipo" valor={conferindo[material.id] || null} opcoes={opcoesDeTipo} onChange={(valor) => setConferindo((atual) => ({ ...atual, [material.id]: valor ?? '' }))} />
              </View>
            ))}
            <Botao rotulo="Confirmar os tipos" onPress={() => void confirmarTipos()} desabilitado={formulario.salvando} testID="confirmar-tipos" />
            <Botao rotulo="Cancelar" variante="secundario" onPress={() => setConferindo(null)} />
          </Quadro>
        ) : (
          <>
            {podeEditar ? <Botao rotulo="Novo material" onPress={() => abrir('novo')} testID="novo-material" /> : null}
            {podeEditar && !podeCorrigir ? <Text style={estilos.nota}>Você cadastra materiais novos. Para corrigir ou excluir um que já está na lista, fale com o administrador.</Text> : null}
            {podeCorrigir && tipos.length > 0 && semTipo.length > 0 ? (
              <Pressable accessibilityRole="button" onPress={conferir} style={estilos.aviso} testID="conferir-tipos">
                <Text style={estilos.nome}>{`${semTipo.length} ${semTipo.length === 1 ? 'material sem tipo' : 'materiais sem tipo'}`}</Text>
                <Text style={estilos.nome}>Conferir ▸</Text>
              </Pressable>
            ) : null}
            {base.materiais.length > 6 ? <Campo rotulo="Buscar" valor={busca} onChange={setBusca} /> : null}
            {base.materiais.length === 0 ? <Faixa texto="Nenhum material cadastrado ainda." /> : null}
            {materiais.length > 0 ? (
              <ListaDeCadastro
                linhas={materiais.map((material) => ({
                  chave: material.id, nome: material.nome, selo: material.inativo ? 'Inativo' : tipos.length > 0 && !tipos.some((tipo) => tipo.id === material.tipoId) ? 'sem tipo' : undefined, testID: `material-${material.id}`,
                  detalhe: [material.unidade.toLowerCase(), tipos.find((tipo) => tipo.id === material.tipoId)?.nome ?? '', material.codigoSinapi ? `SINAPI ${material.codigoSinapi}` : ''].filter(Boolean).join(' · '),
                  aoEditar: podeCorrigir ? () => abrir(material.id) : undefined,
                }))}
              />
            ) : null}
          </>
        )}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  dois: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metade: { flex: 1, flexBasis: 0 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  aviso: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: tema.douradoFundo, borderRadius: 8, borderWidth: 1, borderColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 9 },
  nota: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  excluir: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
}))
