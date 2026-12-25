import { estilosDoTema } from '@/ui/estilosDoTema'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarNumero } from '@/domain/datas'
import { modeloOrdenado, moverEtapaDoModelo, removerEtapaDoModelo, restaurarModeloPadrao, salvarEtapaDoModelo } from '@/domain/modeloEtapas'
import { relogioReal } from '@/domain/operacoes'
import { somaDosPesos } from '@/domain/etapas'
import type { ModeloEtapa } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoDecimal, Faixa, RolarParaOTopoQuando, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

function textoPeso(peso: number | null): string {
  return peso === null ? '' : peso.toFixed(2).replace('.', ',')
}

/** Modelo de etapas da empresa: toda obra nova puxa estas etapas, com as sub-etapas e o peso sugerido. */
export function ModeloDeEtapas() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [editando, setEditando] = useState<string | null>(null)
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [peso, setPeso] = useState('')
  const [subetapas, setSubetapas] = useState<string[]>([])
  const [novaSub, setNovaSub] = useState('')
  const [excluindo, setExcluindo] = useState(false)
  if (!base || !usuario) return null
  if (!usuario.administradorGeral) return <SemPermissao />
  const lista = modeloOrdenado(base)
  const soma = somaDosPesos(lista.map((item) => item.peso))

  function abrir(item: ModeloEtapa | null) {
    formulario.setErro(null)
    setEditando(item?.id ?? null)
    setNome(item?.nome ?? '')
    setPeso(textoPeso(item?.peso ?? null))
    setSubetapas(item?.subetapas ?? [])
    setNovaSub('')
    setExcluindo(false)
    setAberto(true)
  }

  function fechar() {
    formulario.setErro(null)
    setAberto(false)
    setEditando(null)
  }

  function incluirSub() {
    const limpo = novaSub.trim()
    if (!limpo) return
    setSubetapas((atual) => [...atual, limpo])
    setNovaSub('')
  }

  function salvar() {
    // A sub-etapa digitada e ainda não incluída também entra.
    const todas = novaSub.trim() ? [...subetapas, novaSub.trim()] : subetapas
    const resultado = salvarEtapaDoModelo(base!, usuario!.id, editando, { nome, peso, subetapas: todas }, relogioReal())
    void formulario.executar(resultado, 'ficar').then(() => {
      if (resultado.ok) fechar()
    })
  }

  return (
    <Tela titulo="Modelo de etapas" subtitulo="Cronograma das obras novas" tituloMenor subtituloDiscreto compacto={false} filete>
      <RolarParaOTopoQuando quando={aberto} />
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {aberto ? (
          <>
            <Quadro titulo={editando ? 'Alterar etapa do modelo' : 'Nova etapa do modelo'}>
              <Campo rotulo="Nome da etapa" valor={nome} onChange={setNome} erro={formulario.erros.nome} />
              <CampoDecimal rotulo="Peso sugerido na obra (%)" valor={peso} onChange={setPeso} erro={formulario.erros.peso} dica="Pode ficar em branco. Cada obra ajusta o peso depois." />
            </Quadro>
            <Quadro titulo="Sub-etapas, em ordem">
              {subetapas.length === 0 ? <Text style={estilos.detalhe}>Sem sub-etapas: a etapa é lançada direto no avanço.</Text> : (
                <View style={estilos.lista}>
                  {subetapas.map((item, indice) => (
                    <View key={`${item}-${indice}`} style={[estilos.linha, indice > 0 && estilos.separador, indice % 2 === 1 && estilos.zebra]}>
                      <Text style={[estilos.nome, { flex: 1, paddingVertical: 8 }]}>{indice + 1}. {item}</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Tirar a sub-etapa ${item}`} onPress={() => setSubetapas((atual) => atual.filter((_, posicao) => posicao !== indice))} style={estilos.seta}>
                        <Text style={[estilos.nome, { color: tema.apagado }]}>✕</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
              {formulario.erros.subetapas ? <Text style={{ color: tema.perigo, fontSize: 13 }}>{formulario.erros.subetapas}</Text> : null}
              <Campo rotulo="Nova sub-etapa" valor={novaSub} onChange={setNovaSub} />
              <Botao rotulo="Adicionar sub-etapa" variante="secundario" desabilitado={!novaSub.trim()} onPress={incluirSub} />
            </Quadro>
            <Botao rotulo="Salvar etapa do modelo" desabilitado={formulario.salvando} onPress={salvar} />
            <Botao rotulo="Cancelar" variante="secundario" onPress={fechar} />
            {editando ? (
              excluindo ? (
                <>
                  <Faixa tom="alerta" texto={`Tirar "${nome}" do modelo? As obras que já têm essa etapa não mudam.`} />
                  <Botao rotulo="Sim, tirar do modelo" variante="perigo" onPress={() => void formulario.executar(removerEtapaDoModelo(base, usuario.id, editando), 'ficar').then(fechar)} />
                  <Botao rotulo="Manter a etapa" variante="fantasma" onPress={() => setExcluindo(false)} />
                </>
              ) : (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setExcluindo(true)}>
                  <Text style={estilos.excluir}>Tirar etapa do modelo</Text>
                </Pressable>
              )
            ) : null}
          </>
        ) : (
          <>
            <Botao rotulo="+ Nova etapa do modelo" onPress={() => abrir(null)} />
            <Text style={estilos.detalhe}>Base do cronograma de toda obra nova. Mudar o modelo não altera obras que já existem.</Text>
            {lista.length === 0 ? (
              <>
                <Vazio titulo="Modelo vazio" texto="Cadastre as etapas que as suas obras costumam ter." />
                <Botao rotulo="Recolocar as etapas padrão" variante="secundario" onPress={() => void formulario.executar(restaurarModeloPadrao(base, usuario.id), 'ficar')} />
              </>
            ) : (
              <>
                <View style={estilos.lista}>
                  {lista.map((item, indice) => (
                    <View key={item.id} style={[estilos.linha, indice > 0 && estilos.separador, indice % 2 === 1 && estilos.zebra]}>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Alterar ${item.nome}`} onPress={() => abrir(item)} style={{ flex: 1, paddingVertical: 7 }}>
                        <Text style={estilos.nome}>{indice + 1}. {item.nome}</Text>
                        <Text style={estilos.detalhe}>
                          {[item.peso === null ? 'sem peso' : `peso ${formatarNumero(item.peso)}%`, item.subetapas.length ? `${item.subetapas.length} sub-etapas` : ''].filter(Boolean).join(' · ')}
                        </Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Subir ${item.nome}`} disabled={indice === 0} onPress={() => void formulario.executar(moverEtapaDoModelo(base, usuario.id, item.id, -1), 'ficar')} style={[estilos.seta, indice === 0 && { opacity: 0.25 }]}>
                        <Text style={estilos.setaTexto}>▲</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Descer ${item.nome}`} disabled={indice === lista.length - 1} onPress={() => void formulario.executar(moverEtapaDoModelo(base, usuario.id, item.id, 1), 'ficar')} style={[estilos.seta, indice === lista.length - 1 && { opacity: 0.25 }]}>
                        <Text style={estilos.setaTexto}>▼</Text>
                      </Pressable>
                    </View>
                  ))}
                </View>
                {lista.some((item) => item.peso !== null) ? <Text style={[estilos.detalhe, soma !== 100 && { color: tema.alerta }]}>Os pesos sugeridos somam {formatarNumero(soma)}%.{soma === 100 ? '' : ' Cada obra precisa fechar 100% ao confirmar os pesos.'}</Text> : null}
              </>
            )}
          </>
        )}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  lista: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingLeft: 10, paddingRight: 4 },
  separador: { borderTopWidth: 1, borderTopColor: tema.fio },
  zebra: { backgroundColor: tema.papel },
  seta: { paddingHorizontal: 12, paddingVertical: 12 },
  setaTexto: { color: tema.tinta, fontSize: 12 },
  excluir: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
}))
