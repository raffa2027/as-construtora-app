import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso } from '@/domain/datas'
import { concluirObra, etapasPendentes, reabrirObra, textoSubetapasPendentes } from '@/domain/encerramento'
import { etapasDaObra } from '@/domain/etapas'
import { podeEncerrarObra } from '@/domain/permissoes'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa } from '@/ui/componentes'
import { Linha, Lista } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema } from '@/ui/tema'

type Modo = 'fechado' | 'pendencias' | 'confirmar' | 'reabrir'

/** Concluir e reabrir a obra. Só conclui com todas as etapas em 100%; se faltar alguma, mostra qual. */
export function EncerramentoDaObra({ obraId }: { obraId: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const [modo, setModo] = useState<Modo>('fechado')
  const [motivo, setMotivo] = useState('')
  const { base, usuario, perfil } = formulario
  if (!base || !usuario || !perfil) return null
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra || !podeEncerrarObra(usuario, perfil, base, obraId, 'obra_concluida')) return null
  const hoje = hojeLocal()
  const concluida = obra.status === 'OBRA CONCLUÍDA'
  if (!concluida && obra.status === 'EMPREENDIMENTO FINALIZADO') return null

  function fechar() {
    formulario.setErro(null)
    setModo('fechado')
    setMotivo('')
  }

  function tentarConcluir() {
    formulario.setErro(null)
    const semEtapas = etapasDaObra(base!, obraId).length === 0
    setModo(semEtapas || etapasPendentes(base!, obraId).length ? 'pendencias' : 'confirmar')
  }

  if (concluida) {
    return (
      <View style={{ gap: 8 }}>
        <Faixa tom="alerta" texto={`Obra concluída${obra.dataRealTermino ? ` em ${formatarDataIso(obra.dataRealTermino)}` : ''}.`} />
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {modo === 'reabrir' ? (
          <View style={{ gap: 8 }}>
            <Campo rotulo="Motivo da reabertura" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} testID="motivo-reabrir" />
            <Botao
              rotulo="Confirmar reabertura"
              variante="perigo"
              desabilitado={formulario.salvando}
              testID="confirmar-reabrir"
              onPress={() => void formulario.executar(reabrirObra(base, usuario.id, obraId, motivo, hoje), 'ficar').then(() => setModo('fechado'))}
            />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={fechar} />
          </View>
        ) : (
          <Botao rotulo="Reabrir obra" variante="secundario" testID="reabrir-obra" onPress={() => setModo('reabrir')} />
        )}
      </View>
    )
  }

  const pendentes = etapasPendentes(base, obraId)
  return (
    <View style={{ gap: 8 }}>
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {modo === 'pendencias' ? (
        <View style={{ gap: 8 }}>
          {etapasDaObra(base, obraId).length === 0 ? (
            <>
              <Faixa tom="erro" texto="A obra não pode ser concluída: ainda não tem etapas cadastradas." />
              <Botao rotulo="Abrir cronograma" onPress={() => router.push(`/andamento/${obraId}/cronograma`)} />
            </>
          ) : (
            <>
              <Faixa tom="erro" texto="A obra não pode ser concluída. Estas etapas ainda não estão em 100%:" />
              <Lista>
                {pendentes.map((item, indice) => (
                  <Linha
                    key={item.etapa.id}
                    primeira={indice === 0}
                    titulo={item.etapa.bloco ? `${item.etapa.nome} (${item.etapa.bloco})` : item.etapa.nome}
                    detalhe={`${Math.round(item.percentual * 100) / 100}% concluída${item.subetapas.length ? ` · faltam: ${textoSubetapasPendentes(item)}` : ''}`}
                    onPress={() => router.push(`/andamento/${obraId}/avanco`)}
                  />
                ))}
              </Lista>
              <Text style={{ color: tema.apagado, fontSize: 13 }}>Lance o avanço dessas etapas até 100% e tente concluir de novo.</Text>
              <Botao rotulo="Lançar avanço" onPress={() => router.push(`/andamento/${obraId}/avanco`)} testID="ir-para-avanco" />
            </>
          )}
          <Botao rotulo="Fechar" variante="fantasma" onPress={fechar} />
        </View>
      ) : modo === 'confirmar' ? (
        <View style={{ gap: 8 }}>
          <Faixa tom="alerta" texto={`Todas as etapas estão em 100%. Concluir a obra ${obra.nome}? A data de término será hoje, ${formatarDataIso(hoje)}.`} />
          <Botao
            rotulo="Confirmar: concluir obra"
            desabilitado={formulario.salvando}
            testID="confirmar-concluir"
            onPress={() => void formulario.executar(concluirObra(base, usuario.id, obraId, hoje), 'ficar').then(() => setModo('fechado'))}
          />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={fechar} />
        </View>
      ) : (
        <Botao rotulo="Concluir obra" variante="secundario" testID="concluir-obra" onPress={tentarConcluir} />
      )}
    </View>
  )
}
