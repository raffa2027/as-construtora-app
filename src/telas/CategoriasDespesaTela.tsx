import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import {
  categoriasDoGrupo, definirCategoriaAtiva, definirGrupoAtivo, excluirCategoria, excluirGrupo, grupoTemCategoriaAutomatica, gruposOrdenados, incluirCategoriasDeVendas, podeGerirCategorias, ROTULO_USO_GRUPO,
  salvarCategoria, salvarGrupo,
} from '@/domain/categoriasDespesa'
import { relogioReal } from '@/domain/operacoes'
import type { UsoGrupoDespesa } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

type Edicao = { tipo: 'grupo' | 'categoria'; id: string | 'novo'; grupoId?: string }

/** Grupos e categorias de despesa do aplicativo. Só o administrador cadastra; valem para todas as obras e para a empresa. */
export function CategoriasDespesaTela({ novaCategoria, noGrupo }: { /** Aberta por um lançamento: vai direto à nova categoria e volta ao salvar. */ novaCategoria?: boolean; noGrupo?: string | null }) {
  const router = useRouter()
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [edicao, setEdicao] = useState<Edicao | null>(novaCategoria ? { tipo: 'categoria', id: 'novo', grupoId: noGrupo ?? undefined } : null)
  const [nome, setNome] = useState('')
  const [uso, setUso] = useState<UsoGrupoDespesa>('obra')
  const [grupoId, setGrupoId] = useState<string | null>(noGrupo ?? null)
  // Os grupos abrem fechados; o que se está editando ou criando fica aberto.
  const [abertos, setAbertos] = useState<string[]>([])
  const [busca, setBusca] = useState('')
  const [aba, setAba] = useState<'todas' | 'obra' | 'empresa'>('todas')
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
    // Sem destino, volta para o lançamento que abriu o cadastro.
    const salvou = await formulario.executar(resultado, novaCategoria ? undefined : 'ficar')
    if (salvou && resultado.ok && !novaCategoria) setEdicao(null)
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

  const termo = semAcento(busca)
  // Na busca aparecem só os grupos com algo encontrado, já abertos; se o nome do grupo confere, vêm todas as categorias dele.
  const grupos = gruposOrdenados(base)
    .filter((grupo) => aba === 'todas' || grupo.uso === aba || grupo.uso === 'ambos')
    .map((grupo) => {
      const todas = categoriasDoGrupo(base, grupo.id)
      const peloGrupo = !termo || semAcento(grupo.nome).includes(termo)
      const categorias = peloGrupo ? todas : todas.filter((item) => semAcento(item.nome).includes(termo))
      return { grupo, categorias, total: todas.length, mostrar: peloGrupo || categorias.length > 0 }
    })
    .filter((item) => item.mostrar)
  const tituloDaEdicao = !edicao ? '' : edicao.tipo === 'grupo' ? (edicao.id === 'novo' ? 'Novo grupo' : 'Editar grupo') : edicao.id === 'novo' ? 'Nova categoria' : 'Editar categoria'

  return (
    <Tela titulo={edicao ? tituloDaEdicao : 'Categorias de despesa'} subtitulo="Obra e empresa" tituloMenor subtituloDiscreto compacto={false} filete>
      <RolarParaOTopoQuando quando={edicao} />
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {edicao ? (
          <>
            <Quadro titulo={tituloDaEdicao}>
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
              <Botao rotulo="Cancelar" variante="fantasma" onPress={() => { if (novaCategoria) return router.back(); setEdicao(null); formulario.setErro(null) }} />
              {itemEditado ? <Botao rotulo={itemEditado.inativo ? 'Reativar' : 'Inativar'} variante="secundario" onPress={() => void alternarAtivo()} desabilitado={formulario.salvando} /> : null}
            </Quadro>
            {itemEditado ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void excluir()} disabled={formulario.salvando}>
                <Text style={estilos.excluir}>{edicao.tipo === 'grupo' ? 'Excluir grupo' : 'Excluir categoria'}</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <Botao rotulo="Novo grupo" onPress={() => abrirGrupo('novo')} testID="novo-grupo" />
            <Campo rotulo="Buscar categoria" valor={busca} onChange={setBusca} />
            <View style={estilos.abas}>
              {([['todas', 'Todas'], ['obra', 'Obra'], ['empresa', 'Empresa']] as const).map(([valor, rotulo]) => (
                <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: aba === valor }} onPress={() => setAba(valor)} style={[estilos.aba, aba === valor && estilos.abaMarcada]} testID={`aba-categorias-${valor}`}>
                  <Text style={[estilos.abaTexto, aba === valor && estilos.abaTextoMarcado]}>{rotulo}</Text>
                </Pressable>
              ))}
            </View>
            {base.gruposDespesa.length === 0 ? <Faixa texto="Nenhum grupo cadastrado ainda. Rode a migração da lista inicial ou cadastre os grupos." /> : null}
            {base.gruposDespesa.length > 0 && grupos.length === 0 ? <Faixa texto="Nenhuma categoria encontrada." /> : null}
            {grupos.length > 0 ? (
              <View style={estilos.lista}>
                {grupos.map(({ grupo, categorias, total }, indice) => {
                  const aberto = Boolean(termo) || abertos.includes(grupo.id)
                  return (
                    <View key={grupo.id} style={indice > 0 && estilos.separador}>
                      <View style={[estilos.cabecalho, aberto && estilos.cabecalhoAberto, grupo.inativo && estilos.cabecalhoInativo]}>
                        <Pressable
                          accessibilityRole="button" accessibilityState={{ expanded: aberto }} accessibilityLabel={`${grupo.nome}, ${aberto ? 'fechar' : 'abrir'}`}
                          onPress={() => setAbertos((atual) => (atual.includes(grupo.id) ? atual.filter((id) => id !== grupo.id) : [...atual, grupo.id]))}
                          style={estilos.cabecalhoTexto} testID={`grupo-${grupo.id}`}
                        >
                          <Text style={estilos.seta}>{aberto ? '▾' : '▸'}</Text>
                          <View style={{ flex: 1, gap: 1 }}>
                            <Text style={estilos.nomeGrupo}>{grupo.nome}</Text>
                            <Text style={estilos.detalheGrupo}>
                              {[grupo.inativo ? 'INATIVO' : '', ROTULO_USO_GRUPO[grupo.uso], `${total} ${total === 1 ? 'categoria' : 'categorias'}`].filter(Boolean).join(' · ')}
                            </Text>
                          </View>
                        </Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel={`Editar o grupo ${grupo.nome}`} hitSlop={8} onPress={() => abrirGrupo(grupo.id)}>
                          <Text style={estilos.editar}>Editar</Text>
                        </Pressable>
                      </View>
                      {aberto ? (
                        <View>
                          {categorias.map((categoria) => (
                            <Pressable
                              key={categoria.id} accessibilityRole={categoria.automatica ? undefined : 'button'} disabled={Boolean(categoria.automatica)}
                              onPress={() => abrirCategoria(categoria.id)} style={estilos.linhaCategoria} testID={`categoria-${categoria.id}`}
                            >
                              <Text style={[estilos.nomeCategoria, categoria.inativo && estilos.inativa]}>{categoria.nome}</Text>
                              {categoria.inativo ? <Text style={estilos.selo}>Inativa</Text> : null}
                              {categoria.automatica ? <Text style={estilos.selo}>Automática</Text> : <Text style={[estilos.editar, { marginLeft: 'auto' }]}>Editar</Text>}
                            </Pressable>
                          ))}
                          {categorias.length === 0 ? <Text style={[estilos.nota, estilos.linhaCategoria]}>Nenhuma categoria neste grupo.</Text> : null}
                          {!grupo.inativo ? (
                            <Pressable accessibilityRole="button" onPress={() => abrirCategoria('novo', grupo.id)} style={estilos.linhaCategoria} testID={`nova-categoria-${grupo.id}`}>
                              <Text style={estilos.link}>+ Nova categoria neste grupo</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  )
                })}
              </View>
            ) : null}
            <Pressable accessibilityRole="button" hitSlop={8} disabled={formulario.salvando} onPress={() => void formulario.executar(incluirCategoriasDeVendas(base, usuario.id, relogio.novoId), 'ficar')} testID="incluir-categorias-vendas">
              <Text style={[estilos.link, { textAlign: 'center', paddingVertical: 8 }]}>Incluir os grupos de Vendas e Terreno</Text>
            </Pressable>
          </>
        )}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  abas: { flexDirection: 'row', columnGap: 18, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { minHeight: 40, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.primaria },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  lista: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  separador: { borderTopWidth: 1, borderTopColor: tema.fio },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 5, paddingRight: 10, paddingVertical: 8, borderLeftWidth: 5, borderLeftColor: 'transparent' },
  cabecalhoAberto: { backgroundColor: tema.douradoFundo, borderLeftColor: tema.dourado },
  cabecalhoInativo: { opacity: 0.6 },
  cabecalhoTexto: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  seta: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, width: 14 },
  nomeGrupo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalheGrupo: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  editar: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textDecorationLine: 'underline' },
  linhaCategoria: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingLeft: 32, paddingRight: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: tema.fio },
  nomeCategoria: { ...tipografia.texto, color: tema.tinta, fontSize: 13, flexShrink: 1 },
  inativa: { color: tema.apagado, textDecorationLine: 'line-through' },
  nota: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  selo: { ...tipografia.texto, color: tema.apagado, fontSize: 10, borderWidth: 1, borderColor: tema.fio, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  link: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 13 },
  excluir: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
}))
