import { useState } from 'react'
import { View } from 'react-native'
import { atividadesOrdenadas, chaveDaAtividade, podeCadastrarAtividade, salvarAtividade } from '@/domain/atividades'
import { relogioReal } from '@/domain/operacoes'
import { nomeDaPessoa } from '@/domain/pedidos'
import type { EmpreitadaOrcamento } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Seletor } from '@/ui/componentes'

const relogio = relogioReal()
/** Texto digitado antes de existir a escolha pelo cadastro: continua aparecendo na lista. */
const TEXTO_ANTIGO = 'texto-antigo'

export type DadosDaEmpreitada = Pick<EmpreitadaOrcamento, 'atividade' | 'detalhe' | 'empreiteiroId'>

/** Atividade (do cadastro, com busca), detalhe e empreiteiro de uma empreitada do orçamento. */
export function CamposDaEmpreitada({ dados, editavel, onChange }: { dados: DadosDaEmpreitada; editavel: boolean; onChange: (parcial: Partial<DadosDaEmpreitada>) => void }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [nova, setNova] = useState<string | null>(null)
  if (!base || !usuario) return null

  const chave = chaveDaAtividade(dados.atividade)
  const atual = chave ? base.atividadesEmpreitada.find((item) => chaveDaAtividade(item.nome) === chave) ?? null : null
  const opcoes = atividadesOrdenadas(base).filter((item) => !item.inativo || item.id === atual?.id).map((item) => ({ valor: item.id, rotulo: item.nome }))
  if (dados.atividade && !atual) opcoes.unshift({ valor: TEXTO_ANTIGO, rotulo: dados.atividade })

  const empreiteiros = base.pessoas.filter((pessoa) => pessoa.papeis.includes('EMPREITEIRO'))
  const executa = (pessoaId: string, atividadeId: string) => Boolean(empreiteiros.find((pessoa) => pessoa.id === pessoaId)?.atividadeIds?.includes(atividadeId))
  // Quem já estava escolhido continua aparecendo, para dar para ver e corrigir.
  const naLista = empreiteiros.filter((pessoa) => pessoa.id === dados.empreiteiroId || (atual && pessoa.atividadeIds?.includes(atual.id)))
  const semEmpreiteiro = empreiteiros.length === 0
    ? 'Nenhum empreiteiro cadastrado. Cadastre em Parceiros, com o tipo Empreiteiro.'
    : !atual ? 'Escolha primeiro a atividade.'
      : `Nenhum empreiteiro executa "${atual.nome}". Inclua esta atividade no cadastro dele, em Parceiros.`

  function escolher(id: string | null) {
    if (id === TEXTO_ANTIGO) return
    const atividade = base!.atividadesEmpreitada.find((item) => item.id === id)
    // O empreiteiro só fica se executa a nova atividade.
    const fica = dados.empreiteiroId && atividade && executa(dados.empreiteiroId, atividade.id)
    onChange({ atividade: atividade?.nome ?? '', empreiteiroId: fica ? dados.empreiteiroId : null })
  }

  async function cadastrar() {
    const resultado = salvarAtividade(base!, usuario!.id, { nome: nova ?? '' }, relogio.novoId)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (!salvou || !resultado.ok) return
    const criada = resultado.base.atividadesEmpreitada.find((item) => item.id === resultado.id)
    setNova(null)
    onChange({ atividade: criada?.nome ?? '', empreiteiroId: null })
  }

  return (
    <View style={{ gap: 8 }}>
      <Seletor rotulo="Atividade" valor={atual?.id ?? (dados.atividade ? TEXTO_ANTIGO : null)} opcoes={opcoes} onChange={escolher} editavel={editavel} comBusca mensagemVazia="Nenhuma atividade cadastrada. Cadastre uma nova abaixo." />
      {editavel && podeCadastrarAtividade(base, usuario.id) ? (
        nova === null ? (
          <Botao pequeno rotulo="Cadastrar nova atividade" variante="secundario" onPress={() => { setNova(''); formulario.setErro(null) }} />
        ) : (
          <View style={{ gap: 8 }}>
            <Campo rotulo="Nome da nova atividade" valor={nova} onChange={setNova} erro={formulario.erros.nome} />
            <Botao pequeno rotulo="Salvar atividade" onPress={() => void cadastrar()} desabilitado={formulario.salvando} />
            <Botao pequeno rotulo="Cancelar" variante="fantasma" onPress={() => setNova(null)} />
          </View>
        )
      ) : null}
      <Campo rotulo="Detalhe (opcional)" valor={dados.detalhe ?? ''} onChange={(detalhe) => onChange({ detalhe })} dica={editavel ? 'Por exemplo: bloco B ou térreo.' : undefined} editavel={editavel} />
      <Seletor rotulo="Empreiteiro (opcional)" valor={dados.empreiteiroId} opcoes={naLista.map((pessoa) => ({ valor: pessoa.id, rotulo: nomeDaPessoa(pessoa) }))} onChange={(empreiteiroId) => onChange({ empreiteiroId })} permitirVazio editavel={editavel} mensagemVazia={semEmpreiteiro} />
    </View>
  )
}
