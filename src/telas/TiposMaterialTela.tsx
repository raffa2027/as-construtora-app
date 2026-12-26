import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { relogioReal } from '@/domain/operacoes'
import { podeCorrigirMateriais } from '@/domain/pedidos'
import { excluirTipoMaterial, materiaisDoTipo, salvarTipoMaterial, tiposOrdenados } from '@/domain/tiposMaterial'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { ListaDeCadastro } from '@/ui/listaDeCadastro'
import { Quadro } from '@/ui/quadro'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const relogio = relogioReal()

/** Cadastro dos tipos de material, usados no relatório de materiais por tipo. Só o administrador. */
export function TiposMaterialTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [editando, setEditando] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  if (!base || !usuario) return null
  if (!podeCorrigirMateriais(base, usuario.id)) return <SemPermissao />

  function abrir(id: string) {
    setEditando(id)
    setNome(base!.tiposMaterial.find((item) => item.id === id)?.nome ?? '')
    formulario.setErro(null)
  }

  async function salvar() {
    const resultado = salvarTipoMaterial(base!, usuario!.id, { id: editando === 'novo' ? null : editando, nome }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
  }

  async function excluir() {
    if (!editando || editando === 'novo') return
    const resultado = excluirTipoMaterial(base!, usuario!.id, editando)
    if (resultado.ok && !(await confirmar('Excluir este tipo?', 'Ele sai da lista.', 'Excluir', 'Cancelar'))) return
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(null)
  }

  return (
    <Tela titulo="Tipos de material" subtitulo="Cadastros" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {editando !== null ? (
          <>
            <Quadro titulo={editando === 'novo' ? 'Novo tipo' : 'Editar tipo'}>
              <Campo rotulo="Nome do tipo" valor={nome} onChange={setNome} erro={formulario.erros.nomeDoTipo} />
              <Botao rotulo="Salvar tipo" onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-tipo" />
              <Botao rotulo="Cancelar" variante="secundario" onPress={() => setEditando(null)} />
            </Quadro>
            {editando !== 'novo' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Excluir tipo" hitSlop={8} onPress={() => void excluir()} disabled={formulario.salvando}>
                <Text style={estilos.excluir}>Excluir tipo</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <Botao rotulo="Novo tipo" onPress={() => abrir('novo')} testID="novo-tipo" />
            {base.tiposMaterial.length === 0 ? <Faixa texto="Nenhum tipo cadastrado ainda." /> : (
              <ListaDeCadastro
                linhas={tiposOrdenados(base).map((tipo) => {
                  const usados = materiaisDoTipo(base, tipo.id)
                  return { chave: tipo.id, nome: tipo.nome, detalhe: usados === 0 ? 'nenhum material' : `${usados} ${usados === 1 ? 'material' : 'materiais'}`, aoEditar: () => abrir(tipo.id), testID: `tipo-${tipo.id}` }
                })}
              />
            )}
          </>
        )}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  excluir: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
}))
