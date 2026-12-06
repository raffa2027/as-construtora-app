import { useState } from 'react'
import { View } from 'react-native'
import { salvarFuncao } from '@/domain/equipes'
import { relogioReal } from '@/domain/operacoes'
import { pode } from '@/domain/permissoes'
import { Botao, Campo, Faixa, Interruptor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Etiqueta, Linha, Lista } from '@/ui/lista'
import { useFormulario } from '@/telas/usarFormulario'
import { Text } from '@/ui/texto'
import { tema } from '@/ui/tema'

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
    <Tela
      titulo="Equipes e profissionais"
      subtitulo="Funções que o engenheiro escolhe no diário de obra."
      rodape={!podeLancar ? undefined : aberto ? (
        <>
          <Botao rotulo={editando ? 'Salvar função' : 'Cadastrar função'} testID="salvar-funcao" desabilitado={formulario.salvando} onPress={salvar} />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={fechar} />
        </>
      ) : (
        <Botao rotulo="+ Nova função" testID="nova-funcao" onPress={() => setAberto(true)} />
      )}
    >
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {aberto ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>{editando ? 'Alterar função' : 'Nova função'}</Text>
          <Campo rotulo="Nome da função" valor={nome} onChange={setNome} erro={formulario.erros.nome} testID="funcao-nome" dica="Exemplo: Pedreiro, Servente, Eletricista." />
          {editando ? <Interruptor rotulo="Ativa (aparece na escolha do diário)" valor={ativa} onChange={setAtiva} /> : null}
        </View>
      ) : funcoes.length === 0 ? (
        <Vazio titulo="Nenhuma função cadastrada" texto="Cadastre as funções para o engenheiro escolher na equipe do diário." />
      ) : (
        <Lista>
          {funcoes.map((funcao, indice) => (
            <Linha
              key={funcao.id}
              primeira={indice === 0}
              titulo={funcao.nome}
              direita={funcao.ativa ? undefined : <Etiqueta texto="Inativa" tom="neutro" />}
              onPress={podeLancar ? () => { setEditando(funcao.id); setNome(funcao.nome); setAtiva(funcao.ativa); setAberto(true) } : undefined}
            />
          ))}
        </Lista>
      )}
    </Tela>
  )
}
