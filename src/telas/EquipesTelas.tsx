import { useState } from 'react'
import { View } from 'react-native'
import { salvarFuncao } from '@/domain/equipes'
import { relogioReal } from '@/domain/operacoes'
import { pode } from '@/domain/permissoes'
import { Botao, Campo, Faixa, Interruptor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { ListaDeCadastro } from '@/ui/listaDeCadastro'
import { Quadro } from '@/ui/quadro'
import { useFormulario } from '@/telas/usarFormulario'

/** Cadastro das funções (pedreiro, servente…) que o engenheiro escolhe na equipe presente do diário. */
export function FuncoesDaEquipe() {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const [editando, setEditando] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [ativa, setAtiva] = useState(true)
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'equipes', 'ver')) return <SemPermissao />
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'equipes', 'lancar')
  const funcoes = [...base.funcoesEquipe].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  function fechar() {
    formulario.setErro(null)
    setAberto(false)
    setEditando(null)
    setNome('')
    setAtiva(true)
  }

  function salvar() {
    const resultado = salvarFuncao(base!, usuario!.id, editando, { nome, ativa }, relogioReal())
    void formulario.executar(resultado, 'ficar').then(() => {
      if (resultado.ok) fechar()
    })
  }

  return (
    <Tela titulo="Equipes e profissionais" subtitulo="Funções do diário" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {aberto ? (
          <Quadro titulo={editando ? 'Alterar função' : 'Nova função'}>
            <Campo rotulo="Nome da função" valor={nome} onChange={setNome} erro={formulario.erros.nome} testID="funcao-nome" dica="Exemplo: Pedreiro, Servente, Eletricista." />
            {editando ? <Interruptor rotulo="Ativa (aparece na escolha do diário)" valor={ativa} onChange={setAtiva} /> : null}
            <Botao rotulo={editando ? 'Salvar função' : 'Cadastrar função'} testID="salvar-funcao" desabilitado={formulario.salvando} onPress={salvar} />
            <Botao rotulo="Cancelar" variante="secundario" onPress={fechar} />
          </Quadro>
        ) : (
          <>
            {podeLancar ? <Botao rotulo="+ Nova função" testID="nova-funcao" onPress={() => setAberto(true)} /> : null}
            {funcoes.length === 0 ? <Vazio titulo="Nenhuma função cadastrada" texto="Cadastre as funções para o engenheiro escolher na equipe do diário." /> : (
              <ListaDeCadastro
                linhas={funcoes.map((funcao) => ({
                  chave: funcao.id, nome: funcao.nome, selo: funcao.ativa ? undefined : 'Inativa',
                  aoEditar: podeLancar ? () => { setEditando(funcao.id); setNome(funcao.nome); setAtiva(funcao.ativa); setAberto(true) } : undefined,
                }))}
              />
            )}
          </>
        )}
      </View>
    </Tela>
  )
}
