import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { relogioReal } from '@/domain/operacoes'
import { UNIDADES_DO_ITEM_PROPRIO } from '@/domain/orcamento'
import { definirMaterialAtivo, excluirMaterial, materiaisOrdenados, podeCorrigirMateriais, podeEditarMateriais, podeVerMateriais, salvarMaterial } from '@/domain/pedidos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Cartao, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Lista de materiais da empresa, usada nos pedidos de compra. O engenheiro cadastra quando precisa. */
export function MateriaisTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [editando, setEditando] = useState<string | null>(null)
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

  /** `editando` guarda o id do material, ou "novo" para um cadastro novo. */
  function abrir(id: string) {
    const material = base!.materiais.find((item) => item.id === id)
    setEditando(id)
    setNome(material?.nome ?? '')
    setUnidade(material?.unidade ?? null)
    setCodigo(material?.codigoSinapi ?? '')
    formulario.setErro(null)
  }

  async function salvar() {
    const resultado = salvarMaterial(base!, usuario!.id, { id: editando === 'novo' ? null : editando, nome, unidade: unidade ?? '', codigoSinapi: codigo }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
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
    <Tela titulo="Lista de materiais" subtitulo="Usada nos pedidos de compra">
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {podeEditar && editando === null ? <Botao rotulo="Novo material" onPress={() => abrir('novo')} testID="novo-material" /> : null}
        {editando !== null ? (
          <View style={estilos.painel}>
            <Text style={estilos.titulo}>{editando === 'novo' ? 'Novo material' : 'Editar material'}</Text>
            <Campo rotulo="Nome do material" valor={nome} onChange={setNome} erro={formulario.erros.nome} />
            <Seletor rotulo="Unidade" valor={unidade} opcoes={UNIDADES_DO_ITEM_PROPRIO} onChange={setUnidade} erro={formulario.erros.unidade} />
            <Campo rotulo="Código na SINAPI (opcional)" valor={codigo} onChange={(texto) => setCodigo(texto.replace(/\D/g, ''))} teclado="number-pad" erro={formulario.erros.codigoSinapi} dica="Só números. Deixe em branco se o material não tem código." />
            <Botao rotulo="Salvar material" onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-material" />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEditando(null)} />
            {editando !== 'novo' ? <Botao rotulo={base.materiais.find((item) => item.id === editando)?.inativo ? 'Reativar material' : 'Inativar material'} variante="secundario" onPress={() => void alternarAtivo()} desabilitado={formulario.salvando} /> : null}
            {editando !== 'novo' ? <Botao rotulo="Excluir material" variante="perigo" onPress={() => void excluir()} desabilitado={formulario.salvando} /> : null}
          </View>
        ) : null}
        {podeEditar && !podeCorrigir ? <Text style={estilos.nota}>Você cadastra materiais novos. Para corrigir ou excluir um que já está na lista, fale com o administrador.</Text> : null}
        {base.materiais.length > 6 ? <Campo rotulo="Buscar" valor={busca} onChange={setBusca} /> : null}
        {base.materiais.length === 0 ? <Faixa texto="Nenhum material cadastrado ainda." /> : null}
        {materiais.map((material) => (
          <Cartao
            key={material.id}
            titulo={material.nome}
            detalhe={[material.inativo ? 'INATIVO' : '', `Unidade: ${material.unidade.toLowerCase()}`, material.codigoSinapi ? `SINAPI ${material.codigoSinapi}` : ''].filter(Boolean).join(' · ')}
            onPress={podeCorrigir ? () => abrir(material.id) : undefined}
            testID={`material-${material.id}`}
          />
        ))}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  painel: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 10 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  nota: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
})
