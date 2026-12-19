import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import {
  categoriasDoGrupo, definirCategoriaAtiva, definirGrupoAtivo, excluirCategoria, excluirGrupo, grupoTemCategoriaAutomatica, gruposOrdenados, incluirCategoriasDeVendas, podeGerirCategorias, ROTULO_USO_GRUPO,
  salvarCategoria, salvarGrupo,
} from '@/domain/categoriasDespesa'
import { relogioReal } from '@/domain/operacoes'
import type { UsoGrupoDespesa } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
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
  // Os grupos abrem fechados; o que se está editando ou criando fica aberto.
  const [abertos, setAbertos] = useState<string[]>([])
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
    const dono = categoria?.grupoId ?? doGrupo
    if (dono) setAbertos((atual) => (atual.includes(dono) ? atual : [...atual, dono]))
    setNome(categoria?.nome ?? '')
    setGrupoId(categoria?.grupoId ?? doGrupo ?? null)
    formulario.setErro(null)
  }

  async function salvar() {
    if (!edicao) return
    const resultado = edicao.tipo === 'grupo'
      ? salvarGrupo(base!, usuario!.id, { id: edicao.id === 'novo' ? null : edicao.id, nome, uso }, relogio.novoId)
      : salvarCategoria(base!, usuario!.id, { id: edicao.id === 'novo' ? null : edicao.id, grupoId: grupoId ?? '', nome }, relogio.novoId)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEdicao(null)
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
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEdicao(null)
  }

  async function excluir() {
    if (!edicao || edicao.id === 'novo') return
    const sim = await confirmar('Excluir?', 'Só dá para excluir o que nunca foi usado. Se já foi usado, inative.', 'Excluir', 'Cancelar')
    if (!sim) return
    const resultado = edicao.tipo === 'grupo' ? excluirGrupo(base!, usuario!.id, edicao.id) : excluirCategoria(base!, usuario!.id, edicao.id)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEdicao(null)
  }

  const grupoEditado = edicao?.tipo === 'grupo' && edicao.id !== 'novo' ? base.gruposDespesa.find((item) => item.id === edicao.id) : undefined
  const categoriaEditada = edicao?.tipo === 'categoria' && edicao.id !== 'novo' ? base.categoriasDespesa.find((item) => item.id === edicao.id) : undefined
  const itemEditado = grupoEditado ?? categoriaEditada

  return (
    <Tela titulo="Categorias de despesa" subtitulo="Valem para todas as obras e para a empresa. Só o administrador cadastra.">
      <RolarParaOTopoQuando quando={edicao} />
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {edicao === null ? (
          <View style={{ gap: 8 }}>
            <Botao rotulo="Novo grupo" onPress={() => abrirGrupo('novo')} testID="novo-grupo" />
            <Botao rotulo="Incluir os grupos de Vendas e Terreno" variante="secundario" onPress={() => void formulario.executar(incluirCategoriasDeVendas(base, usuario.id, relogio.novoId), 'ficar')} desabilitado={formulario.salvando} testID="incluir-categorias-vendas" />
          </View>
        ) : (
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
        {gruposOrdenados(base).map((grupo) => {
          const categorias = categoriasDoGrupo(base, grupo.id)
          const aberto = abertos.includes(grupo.id) || edicao?.grupoId === grupo.id || categorias.some((item) => edicao?.id === item.id)
          return (
            <View key={grupo.id} style={estilos.bloco}>
              <View style={[estilos.cabecalho, grupo.inativo && estilos.cabecalhoInativo]}>
                <Pressable
                  accessibilityRole="button" accessibilityState={{ expanded: aberto }} accessibilityLabel={`${grupo.nome}, ${aberto ? 'fechar' : 'abrir'}`}
                  onPress={() => setAbertos((atual) => (atual.includes(grupo.id) ? atual.filter((id) => id !== grupo.id) : [...atual, grupo.id]))}
                  style={estilos.cabecalhoTexto} testID={`grupo-${grupo.id}`}
                >
                  <Text style={estilos.seta}>{aberto ? '▾' : '▸'}</Text>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={estilos.nomeGrupo}>{grupo.nome}</Text>
                    <Text style={estilos.detalheGrupo}>
                      {[grupo.inativo ? 'INATIVO' : '', ROTULO_USO_GRUPO[grupo.uso], `${categorias.length} ${categorias.length === 1 ? 'categoria' : 'categorias'}`].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
                {edicao === null ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Editar o grupo ${grupo.nome}`} hitSlop={8} onPress={() => abrirGrupo(grupo.id)}>
                    <Text style={estilos.editar}>Editar</Text>
                  </Pressable>
                ) : null}
              </View>
              {aberto ? (
                <View>
                  {categorias.map((categoria) => (
                    <Pressable
                      key={categoria.id} accessibilityRole={categoria.automatica ? undefined : 'button'} disabled={Boolean(categoria.automatica) || edicao !== null}
                      onPress={() => abrirCategoria(categoria.id)} style={estilos.linhaCategoria} testID={`categoria-${categoria.id}`}
                    >
                      <Text style={[estilos.nomeCategoria, categoria.inativo && estilos.inativa]}>{categoria.nome}</Text>
                      {categoria.inativo ? <Text style={estilos.selo}>INATIVA</Text> : null}
                      {categoria.automatica ? <Text style={estilos.selo}>Automática</Text> : null}
                      {!categoria.automatica && edicao === null ? <Text style={[estilos.editar, { marginLeft: 'auto' }]}>Editar</Text> : null}
                    </Pressable>
                  ))}
                  {categorias.length === 0 ? <Text style={[estilos.nota, { padding: 12 }]}>Nenhuma categoria neste grupo.</Text> : null}
                  {edicao === null && !grupo.inativo ? (
                    <Pressable accessibilityRole="button" onPress={() => abrirCategoria('novo', grupo.id)} style={estilos.nova} testID={`nova-categoria-${grupo.id}`}>
                      <Text style={estilos.link}>+ Nova categoria neste grupo</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          )
        })}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  painel: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 10 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  nota: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  bloco: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 12 },
  cabecalhoInativo: { opacity: 0.6 },
  cabecalhoTexto: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  seta: { ...tipografia.titulo, color: tema.tinta, fontSize: 16, width: 16 },
  nomeGrupo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  detalheGrupo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  editar: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
  linhaCategoria: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 38, paddingRight: 12, paddingVertical: 11, borderTopWidth: 1, borderTopColor: tema.borda },
  nomeCategoria: { ...tipografia.texto, color: tema.tinta, fontSize: 15, flexShrink: 1 },
  inativa: { color: tema.apagado, textDecorationLine: 'line-through' },
  selo: { ...tipografia.texto, color: tema.apagado, fontSize: 11, borderWidth: 1, borderColor: tema.borda, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  nova: { paddingLeft: 38, paddingRight: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: tema.borda },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
})
