import { useBaseDaEmpresa, useEmpresaDoLancamento, useNomeDaEmpresaEscolhida, useObraPropria, useObrasDaEmpresa } from '@/telas/SeletorDeEmpresa'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { useCallback, useState } from 'react'
import { Pressable, View } from 'react-native'
import { categoriasParaLancar } from '@/domain/categoriasDespesa'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { definirContaRecorrenteAtiva, excluirContaRecorrente, podeGerirContasRecorrentes, salvarContaRecorrente, vencimentoNoMes } from '@/domain/contasRecorrentes'
import { nomeDoMes } from '@/domain/despesas'
import type { CategoriaDespesa } from '@/domain/tipos'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { AbasDeDespesas } from '@/telas/AbasDeDespesas'
import { hojeLocal } from '@/telas/hoje'
import { NovaCategoria } from '@/telas/NovaCategoria'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
const valorParaCampo = (valor: number) => mascararValor(String(Math.round(valor * 100)))

/** Contas que se repetem todo mês (contabilidade, aluguel). O app cria a conta a pagar de cada mês; luz e água, que mudam de valor, ficam fora. */
export function ContasRecorrentesTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [edicao, setEdicao] = useState<string | null>(null)
  const [obraId, setObraId] = useState<string | null>(null)
  const [categoriaId, setCategoriaId] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState('')
  const [valor, setValor] = useState('')
  const [primeiro, setPrimeiro] = useState('')
  const [dia, setDia] = useState('')
  const daEmpresa = useBaseDaEmpresa()
  const empresa = useNomeDaEmpresaEscolhida()
  const propria = useObraPropria()
  const obrasDaEscolha = useObrasDaEmpresa(usuario, base?.obras ?? []).filter(propria)
  const dona = useEmpresaDoLancamento(edicao && edicao !== 'novo' ? base?.contasRecorrentes.find((item) => item.id === edicao) : null)
  const escolherCriada = useCallback((categoria: CategoriaDespesa) => setCategoriaId(categoria.id), [])
  if (!base || !daEmpresa || !usuario) return null
  if (!podeGerirContasRecorrentes(base, usuario.id)) return <SemPermissao />

  const lancaveis = categoriasParaLancar(base, obraId ? 'obra' : 'empresa')
  const opcoesCategoria = lancaveis.map((item) => ({ valor: item.categoria.id, rotulo: `${item.grupo.nome} · ${item.categoria.nome}` }))
  const hoje = hojeLocal()

  function abrir(id: string | 'novo') {
    const conta = base!.contasRecorrentes.find((item) => item.id === id)
    setEdicao(id)
    dona.trocar(null)
    setObraId(conta?.obraId ?? null)
    setCategoriaId(conta?.categoriaId ?? null)
    setDetalhe(conta?.detalhe ?? '')
    setValor(conta ? valorParaCampo(conta.valor) : '')
    setPrimeiro('')
    setDia(conta ? String(conta.dia) : '')
    formulario.setErro(null)
  }

  async function salvar() {
    const editando = edicao && edicao !== 'novo' ? edicao : null
    const numero = interpretarNumero(valor)
    const data = interpretarData(primeiro)
    const resultado = salvarContaRecorrente(base!, usuario!.id, {
      id: editando, obraId, ...(!obraId && dona.empresaId ? { empresaId: dona.empresaId } : {}), categoriaId: categoriaId ?? '', detalhe, valor: typeof numero === 'number' ? numero : 0,
      ...(editando ? { dia: Number(dia) } : { primeiroVencimento: data && data !== 'invalida' ? data : '' }),
    }, hoje, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEdicao(null)
  }

  async function excluir(id: string, titulo: string) {
    const sim = await confirmar(`Excluir "${titulo}"?`, 'Deixa de criar as contas dos próximos meses. As contas a pagar que já foram criadas continuam.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirContaRecorrente(base!, usuario!.id, id), 'ficar')
  }

  async function alternar(id: string, ativa: boolean) {
    await formulario.executar(definirContaRecorrenteAtiva(base!, usuario!.id, id, ativa, hoje), 'ficar')
  }

  const editando = edicao !== null && edicao !== 'novo'
  // Só o que é da empresa escolhida: as obras dela e o administrativo dela.
  const idsDaEscolha = new Set(obrasDaEscolha.map((item) => item.id))
  const contas = daEmpresa.contasRecorrentes.filter((item) => !item.obraId || idsDaEscolha.has(item.obraId))
  const obrasDoSeletor = base.obras.filter((item) => idsDaEscolha.has(item.id) || item.id === obraId)
  return (
    <Tela titulo="Despesas administrativas" subtitulo={empresa || 'Empresa'} tituloMenor subtituloDiscreto compacto={false} filete>
      <RolarParaOTopoQuando quando={edicao} />
      <View style={{ gap: 8 }}>
        {edicao === null ? <AbasDeDespesas ativa="recorrentes" obraId={null} /> : null}
        {edicao === null ? <Text style={estilos.detalhe}>Contas que se repetem todo mês com o mesmo valor. O app cria a conta a pagar de cada mês. Luz e água, que variam, continuam lançadas à mão.</Text> : null}
        {formulario.erro && edicao === null ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {edicao === null ? <Botao rotulo="Nova conta recorrente" onPress={() => abrir('novo')} testID="nova-recorrente" /> : (
          <Quadro titulo={editando ? 'Editar conta recorrente' : 'Nova conta recorrente'}>
            <Seletor rotulo="De quem é a despesa" valor={obraId} opcoes={obrasDoSeletor.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={(v) => { setObraId(v); setCategoriaId(null) }} permitirVazio rotuloVazio="Da empresa" erro={formulario.erros.obraId} />
            {!obraId && editando && dona.opcoes.length > 1 ? <Seletor rotulo="Empresa" valor={dona.empresaId} opcoes={dona.opcoes} onChange={dona.trocar} /> : null}
            <Seletor rotulo="Categoria" valor={categoriaId} opcoes={opcoesCategoria} comBusca onChange={setCategoriaId} erro={formulario.erros.categoriaId} mensagemVazia="Nenhuma categoria disponível." />
            <NovaCategoria uso={obraId ? 'obra' : 'empresa'} onCriada={escolherCriada} />
            <Campo rotulo="Detalhe (opcional)" valor={detalhe} onChange={setDetalhe} dica="Por exemplo: o nome do escritório." />
            <CampoValor semRolar rotulo="Valor de todo mês (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valor} />
            {editando
              ? <Campo rotulo="Dia do vencimento" valor={dia} onChange={(texto) => setDia(texto.replace(/\D/g, '').slice(0, 2))} teclado="number-pad" erro={formulario.erros.dia} dica="Vale para as contas dos próximos meses." />
              : <CampoData semRolar rotulo="Primeiro vencimento" valor={primeiro} onChange={setPrimeiro} erro={formulario.erros.primeiroVencimento} dica="O dia desta data vira o dia de todos os meses." />}
            <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar conta recorrente'} onPress={salvar} desabilitado={formulario.salvando} testID="salvar-recorrente" />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={() => { setEdicao(null); formulario.setErro(null) }} desabilitado={formulario.salvando} />
          </Quadro>
        )}
        {contas.length === 0 ? <Faixa texto="Nenhuma conta recorrente cadastrada ainda." /> : null}
        <View style={{ gap: 8 }}>
          {contas.map((conta) => {
            const categoria = base.categoriasDespesa.find((item) => item.id === conta.categoriaId)
            const obra = conta.obraId ? base.obras.find((item) => item.id === conta.obraId) : null
            const titulo = [categoria?.nome ?? 'Categoria removida', conta.detalhe].filter(Boolean).join(' · ')
            return (
              <View key={conta.id} style={[estilos.item, !conta.ativa ? { opacity: 0.6 } : null]}>
                <View style={estilos.topo}>
                  <Text style={[estilos.nome, { flex: 1 }]}>{titulo}</Text>
                  <Text style={estilos.nome}>{formatarMoeda(conta.valor)}</Text>
                </View>
                <Text style={estilos.detalhe}>{`Todo dia ${conta.dia} · `}<Text style={estilos.lugar}>{obra ? semGritar(obra.nome) : 'Empresa'}</Text></Text>
                <Text style={estilos.detalhe}>
                  {conta.ativa
                    ? `Desde ${nomeDoMes(conta.inicio)}${conta.geradaAte ? ` · última conta criada: ${formatarDataIso(vencimentoNoMes(conta.geradaAte, conta.dia))}` : ''}`
                    : 'Pausada: não cria contas novas.'}
                </Text>
                {edicao === null ? (
                  <View style={estilos.linha}>
                    <Pressable accessibilityRole="button" onPress={() => abrir(conta.id)}><Text style={estilos.link}>Editar</Text></Pressable>
                    <Pressable accessibilityRole="button" onPress={() => alternar(conta.id, !conta.ativa)}><Text style={estilos.link}>{conta.ativa ? 'Pausar' : 'Retomar'}</Text></Pressable>
                    <Pressable accessibilityRole="button" onPress={() => excluir(conta.id, titulo)}><Text style={estilos.remover}>Excluir</Text></Pressable>
                  </View>
                ) : null}
              </View>
            )
          })}
        </View>
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  item: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 12, paddingVertical: 9, gap: 3 },
  topo: { flexDirection: 'row', gap: 8 },
  lugar: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  linha: { flexDirection: 'row', gap: 18, marginTop: 4 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
}))
