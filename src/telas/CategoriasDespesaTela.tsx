import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  categoriasDoGrupo, definirCategoriaAtiva, definirGrupoAtivo, excluirCategoria, excluirGrupo, grupoTemCategoriaAutomatica, gruposOrdenados, podeGerirCategorias, ROTULO_USO_GRUPO,
  salvarCategoria, salvarGrupo,
} from '@/domain/categoriasDespesa'
import { relogioReal } from '@/domain/operacoes'
import type { UsoGrupoDespesa } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Cartao, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

type Edicao = { tipo: 'grupo' | 'categoria'; id: string | 'novo'; grupoId?: string }

/** Grupos e categorias de despesa do aplicativo. Só o administrador cadastra; valem para todas as obras e para a empresa. */
export function CategoriasDespesaTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [edicao, setEdicao] = useState<Edicao | null>(null)
  const [nome, setNome] = useState('')
  const [uso, setUso] = useState<UsoGrupoDespesa>('obra')
  const [grupoId, setGrupoId] = useState<string | null>(null)
  if (!base || !usuario) return null
  if (!podeGerirCategorias(base, usuario.id)) return <SemPermissao />

  function abrirGrupo(id: string | 'novo') {
    const grupo = base!.gruposDespesa.find((item) => item.id === id)
    setEdicao({ tipo: 'grupo', id })
    setNome(grupo?.nome ?? '')
    setUso(grupo?.uso ?? 'obra')
    formulario.setErro(null)
  }

  function abrirCategoria(id: string | 'novo', doGrupo?: string) {
    const categoria = base!.categoriasDespesa.find((item) => item.id === id)
    setEdicao({ tipo: 'categoria', id, grupoId: doGrupo })
    setNome(categoria?.nome ?? '')
    setGrupoId(categoria?.grupoId ?? doGrupo ?? null)
    formulario.setErro(null)
  }

  async function salvar() {
    if (!edicao) return
    const resultado = edicao.tipo === 'grupo'
      ? salvarGrupo(base!, usuario!.id, { id: edicao.id === 'novo' ? null : edicao.id, nome, uso }, relogio.novoId)
      : salvarCategoria(base!, usuario!.id, { id: edicao.id === 'novo' ? null : edicao.id, grupoId: grupoId ?? '', nome }, relogio.novoId)
    await formulario.executar(resultado, 'ficar')
    if (resultado.ok) setEdicao(null)
  }

  async function alternarAtivo() {
    if (!edicao || edicao.id === 'novo') return
    const atual = edicao.tipo === 'grupo' ? base!.gruposDespesa.find((item) => item.id === edicao.id) : base!.categoriasDespesa.find((item) => item.id === edicao.id)
    if (!atual) return
    const ativar = Boolean(atual.inativo)
    if (!ativar) {
      const sim = await confirmar('Inativar?', 'Deixa de aparecer na escolha das despesas novas. O que já foi lançado continua no resumo.', 'Inativar', 'Cancelar')
      if (!sim) return
    }
    const resultado = edicao.tipo === 'grupo' ? definirGrupoAtivo(base!, usuario!.id, edicao.id, ativar) : definirCategoriaAtiva(base!, usuario!.id, edicao.id, ativar)
    await formulario.executar(resultado, 'ficar')
    if (resultado.ok) setEdicao(null)
  }

  async function excluir() {
    if (!edicao || edicao.id === 'novo') return
    const sim = await confirmar('Excluir?', 'Só dá para excluir o que nunca foi usado. Se já foi usado, inative.', 'Excluir', 'Cancelar')
    if (!sim) return
    const resultado = edicao.tipo === 'grupo' ? excluirGrupo(base!, usuario!.id, edicao.id) : excluirCategoria(base!, usuario!.id, edicao.id)
    await formulario.executar(resultado, 'ficar')
    if (resultado.ok) setEdicao(null)
  }

  const grupoEditado = edicao?.tipo === 'grupo' && edicao.id !== 'novo' ? base.gruposDespesa.find((item) => item.id === edicao.id) : undefined
  const categoriaEditada = edicao?.tipo === 'categoria' && edicao.id !== 'novo' ? base.categoriasDespesa.find((item) => item.id === edicao.id) : undefined
  const itemEditado = grupoEditado ?? categoriaEditada

  return (
    <Tela titulo="Categorias de despesa" subtitulo="Valem para todas as obras e para a empresa. Só o administrador cadastra.">
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {edicao === null ? <Botao rotulo="Novo grupo" onPress={() => abrirGrupo('novo')} testID="novo-grupo" /> : (
          <View style={estilos.painel}>
            <Text style={estilos.titulo}>{edicao.tipo === 'grupo' ? (edicao.id === 'novo' ? 'Novo grupo' : 'Editar grupo') : edicao.id === 'novo' ? 'Nova categoria' : 'Editar categoria'}</Text>
            <Campo rotulo={edicao.tipo === 'grupo' ? 'Nome do grupo' : 'Nome da categoria'} valor={nome} onChange={setNome} erro={formulario.erros.nome} />
            {edicao.tipo === 'grupo' ? (
              <Seletor
                rotulo="Onde se usa" valor={uso} onChange={(valor) => setUso((valor as UsoGrupoDespesa | null) ?? 'obra')} erro={formulario.erros.uso}
                opcoes={(Object.keys(ROTULO_USO_GRUPO) as UsoGrupoDespesa[]).map((chave) => ({ valor: chave, rotulo: ROTULO_USO_GRUPO[chave] }))}
                editavel={!(grupoEditado && grupoTemCategoriaAutomatica(base, grupoEditado.id))}
              />
            ) : (
              <Seletor
                rotulo="Grupo" valor={grupoId} onChange={setGrupoId} erro={formulario.erros.grupoId}
                opcoes={gruposOrdenados(base).filter((item) => !item.inativo || item.id === categoriaEditada?.grupoId).map((item) => ({ valor: item.id, rotulo: item.nome }))}
              />
            )}
            <Botao rotulo="Salvar" onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-categoria" />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEdicao(null)} />
            {itemEditado ? <Botao rotulo={itemEditado.inativo ? 'Reativar' : 'Inativar'} variante="secundario" onPress={() => void alternarAtivo()} desabilitado={formulario.salvando} /> : null}
            {itemEditado ? <Botao rotulo="Excluir" variante="perigo" onPress={() => void excluir()} desabilitado={formulario.salvando} /> : null}
          </View>
        )}
        {base.gruposDespesa.length === 0 ? <Faixa texto="Nenhum grupo cadastrado ainda. Rode a migração da lista inicial ou cadastre os grupos." /> : null}
        {gruposOrdenados(base).map((grupo) => (
          <View key={grupo.id} style={estilos.painel}>
            <Cartao
              titulo={grupo.nome}
              detalhe={[grupo.inativo ? 'INATIVO' : '', ROTULO_USO_GRUPO[grupo.uso]].filter(Boolean).join(' · ')}
              extra="Editar"
              onPress={() => abrirGrupo(grupo.id)}
              testID={`grupo-${grupo.id}`}
            />
            {categoriasDoGrupo(base, grupo.id).map((categoria) => (
              <Cartao
                key={categoria.id}
                titulo={categoria.nome}
                detalhe={[categoria.inativo ? 'INATIVA' : '', categoria.automatica ? 'Automática: vem dos pedidos e contratos' : ''].filter(Boolean).join(' · ') || undefined}
                onPress={categoria.automatica ? undefined : () => abrirCategoria(categoria.id)}
                testID={`categoria-${categoria.id}`}
              />
            ))}
            {categoriasDoGrupo(base, grupo.id).length === 0 ? <Text style={estilos.nota}>Nenhuma categoria neste grupo.</Text> : null}
            {edicao === null && !grupo.inativo ? <Botao pequeno rotulo="Nova categoria neste grupo" variante="secundario" onPress={() => abrirCategoria('novo', grupo.id)} testID={`nova-categoria-${grupo.id}`} /> : null}
          </View>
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
