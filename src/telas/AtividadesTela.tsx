import { estilosDoTema } from '@/ui/estilosDoTema'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { atividadesOrdenadas, definirAtividadeAtiva, excluirAtividade, podeCadastrarAtividade, podeCorrigirAtividades, podeVerAtividades, salvarAtividade, usoDaAtividade } from '@/domain/atividades'
import { relogioReal } from '@/domain/operacoes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ListaDeCadastro } from '@/ui/listaDeCadastro'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Banco de atividades de empreitada da empresa, usado nos contratos e no cadastro dos empreiteiros. O engenheiro cadastra quando precisa. */
export function AtividadesTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [editando, setEditando] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [busca, setBusca] = useState('')
  if (!base || !usuario) return null
  if (!podeVerAtividades(base, usuario.id)) return <SemPermissao />
  const podeCadastrar = podeCadastrarAtividade(base, usuario.id)
  const podeCorrigir = podeCorrigirAtividades(base, usuario.id)
  const termo = busca.trim().toLowerCase()
  const atividades = atividadesOrdenadas(base).filter((item) => !termo || item.nome.toLowerCase().includes(termo))

  /** `editando` guarda o id da atividade, ou "nova" para um cadastro novo. */
  function abrir(id: string) {
    setEditando(id)
    setNome(base!.atividadesEmpreitada.find((item) => item.id === id)?.nome ?? '')
    formulario.setErro(null)
  }

  async function salvar() {
    const resultado = salvarAtividade(base!, usuario!.id, { id: editando === 'nova' ? null : editando, nome }, relogio.novoId)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
  }

  async function alternarAtiva() {
    const atividade = base!.atividadesEmpreitada.find((item) => item.id === editando)
    if (!atividade) return
    const ativar = Boolean(atividade.inativo)
    if (!ativar) {
      const sim = await confirmar('Inativar esta atividade?', 'Ela deixa de aparecer na escolha dos contratos novos. Os contratos já feitos não mudam.', 'Inativar', 'Cancelar')
      if (!sim) return
    }
    const resultado = definirAtividadeAtiva(base!, usuario!.id, atividade.id, ativar)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
  }

  async function excluir() {
    if (!editando || editando === 'nova') return
    const sim = await confirmar('Excluir esta atividade?', 'Ela sai da lista. Só dá para excluir uma atividade que nunca foi usada em contrato nem marcada em empreiteiro.', 'Excluir', 'Cancelar')
    if (!sim) return
    const resultado = excluirAtividade(base!, usuario!.id, editando)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
  }

  return (
    <Tela titulo="Atividades de empreitada" subtitulo="Contratos e empreiteiros" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {editando !== null ? (
          <>
            <Quadro titulo={editando === 'nova' ? 'Nova atividade' : 'Editar atividade'}>
              <Campo rotulo="Nome da atividade" valor={nome} onChange={setNome} erro={formulario.erros.nome} dica="Por exemplo: alvenaria, reboco, pintura, instalação elétrica." />
              <Botao rotulo="Salvar atividade" onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-atividade" />
              <Botao rotulo="Cancelar" variante="secundario" onPress={() => setEditando(null)} />
              {editando !== 'nova' ? <Botao rotulo={base.atividadesEmpreitada.find((item) => item.id === editando)?.inativo ? 'Reativar atividade' : 'Inativar atividade'} variante="secundario" onPress={() => void alternarAtiva()} desabilitado={formulario.salvando} /> : null}
            </Quadro>
            {editando !== 'nova' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Excluir atividade" hitSlop={8} onPress={() => void excluir()} disabled={formulario.salvando}>
                <Text style={estilos.excluir}>Excluir atividade</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            {podeCadastrar ? <Botao rotulo="Nova atividade" onPress={() => abrir('nova')} testID="nova-atividade" /> : null}
            {podeCadastrar && !podeCorrigir ? <Text style={estilos.nota}>Você cadastra atividades novas. Para corrigir, inativar ou excluir uma que já está na lista, fale com o administrador.</Text> : null}
            {base.atividadesEmpreitada.length > 6 ? <Campo rotulo="Buscar" valor={busca} onChange={setBusca} /> : null}
            {base.atividadesEmpreitada.length === 0 ? <Faixa texto="Nenhuma atividade cadastrada ainda." /> : null}
            {atividades.length > 0 ? (
              <ListaDeCadastro
                linhas={atividades.map((atividade) => {
                  const uso = usoDaAtividade(base, atividade.id)
                  return {
                    chave: atividade.id, nome: atividade.nome, selo: atividade.inativo ? 'Inativa' : undefined, testID: `atividade-${atividade.id}`,
                    detalhe: `${uso.empreiteiros} ${uso.empreiteiros === 1 ? 'empreiteiro' : 'empreiteiros'} · ${uso.contratos} ${uso.contratos === 1 ? 'contrato' : 'contratos'}`,
                    aoEditar: podeCorrigir ? () => abrir(atividade.id) : undefined,
                  }
                })}
              />
            ) : null}
          </>
        )}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  nota: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  excluir: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
}))
