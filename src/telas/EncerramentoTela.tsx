import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso } from '@/domain/datas'
import { avisoDeCnpjAberto, concluirObra, etapasPendentes, finalizarEmpreendimento, pendenciasParaFinalizar, podeFinalizarEmpreendimento, reabrirEmpreendimento, reabrirObra, textoSubetapasPendentes } from '@/domain/encerramento'
import { etapasDaObra } from '@/domain/etapas'
import { podeEncerrarObra } from '@/domain/permissoes'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa } from '@/ui/componentes'
import { Linha, Lista } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema } from '@/ui/tema'

type Modo = 'fechado' | 'pendencias' | 'confirmar' | 'reabrir' | 'pendencias-finais' | 'finalizar' | 'reabrir-final'

/** Concluir e reabrir a obra. Só conclui com todas as etapas em 100%; se faltar alguma, mostra qual. */
export function EncerramentoDaObra({ obraId }: { obraId: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const [modo, setModo] = useState<Modo>('fechado')
  const [motivo, setMotivo] = useState('')
  const { base, usuario, perfil } = formulario
  if (!base || !usuario || !perfil) return null
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return null
  const concluir = podeEncerrarObra(usuario, perfil, base, obraId, 'obra_concluida')
  const finaliza = podeFinalizarEmpreendimento(base, usuario.id, obraId)
  const hoje = hojeLocal()
  const concluida = obra.status === 'OBRA CONCLUÍDA'
  const finalizado = obra.status === 'EMPREENDIMENTO FINALIZADO'
  if (finalizado ? !finaliza : concluida ? !concluir && !finaliza : !concluir) return null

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

  const cnpj = avisoDeCnpjAberto(base, obraId)

  if (finalizado) {
    return (
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {cnpj ? <Faixa tom="alerta" texto={cnpj} /> : null}
        {modo === 'reabrir-final' ? (
          <View style={{ gap: 8 }}>
            <Campo rotulo="Motivo da reabertura" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} testID="motivo-reabrir" />
            <Botao
              rotulo="Confirmar reabertura"
              variante="perigo"
              desabilitado={formulario.salvando}
              testID="confirmar-reabrir-empreendimento"
              onPress={() => void formulario.executar(reabrirEmpreendimento(base, usuario.id, obraId, motivo, hoje), 'ficar').then(() => setModo('fechado'))}
            />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={fechar} />
          </View>
        ) : (
          <Botao pequeno rotulo="Reabrir empreendimento" variante="secundario" testID="reabrir-empreendimento" onPress={() => setModo('reabrir-final')} />
        )}
      </View>
    )
  }

  if (concluida) {
    const faltas = pendenciasParaFinalizar(base, obraId, hoje)
    return (
      <View style={{ gap: 8 }}>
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
        ) : modo === 'pendencias-finais' ? (
          <View style={{ gap: 8 }}>
            <Faixa tom="erro" texto={`O empreendimento ainda não pode ser finalizado. ${faltas.join(' ')}`} />
            <Botao rotulo="Fechar" variante="fantasma" onPress={fechar} />
          </View>
        ) : modo === 'finalizar' ? (
          <View style={{ gap: 8 }}>
            <Faixa tom="alerta" texto={`${cnpj ? `${cnpj} ` : ''}Finalizar o empreendimento ${obra.nome}? Não entram mais vendas, pedidos nem etapas; o pós-obra continua.`} />
            <Botao
              rotulo="Confirmar: finalizar empreendimento"
              desabilitado={formulario.salvando}
              testID="confirmar-finalizar"
              onPress={() => void formulario.executar(finalizarEmpreendimento(base, usuario.id, obraId, hoje), 'ficar').then(() => setModo('fechado'))}
            />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={fechar} />
          </View>
        ) : (
          <>
            {finaliza ? <Botao pequeno rotulo="Finalizar empreendimento" testID="finalizar-empreendimento" onPress={() => { formulario.setErro(null); setModo(faltas.length ? 'pendencias-finais' : 'finalizar') }} /> : null}
            {concluir ? <Botao pequeno rotulo="Reabrir obra" variante="secundario" testID="reabrir-obra" onPress={() => setModo('reabrir')} /> : null}
          </>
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
        <Botao pequeno rotulo="Concluir obra" variante="secundario" testID="concluir-obra" onPress={tentarConcluir} />
      )}
    </View>
  )
}
