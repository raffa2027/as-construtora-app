import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { desligarLembrete, lembreteDisponivel, lembreteLigado, ligarLembrete } from '@/dados/lembrete'
import { alertasDoUsuario } from '@/domain/alertas'
import { NOMES_DIA } from '@/domain/avanco'
import { avisosPadrao, planoDeAvisos, regrasDoUsuario, ROTULO_AVISO, salvarAvisos } from '@/domain/avisos'
import { CHAVES_AVISO, type ChaveAviso, type RegraAviso } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { horaLocal, hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, CampoHora, Faixa, Interruptor, Seletor, Tela, Vazio } from '@/ui/componentes'
import { Etiqueta, Filtros, Linha, Lista } from '@/ui/lista'
import { tema } from '@/ui/tema'
import { Text } from '@/ui/texto'

type Aba = 'pendentes' | 'avisos'

export function Alertas({ abaInicial }: { abaInicial?: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [aba, setAba] = useState<Aba>(abaInicial === 'avisos' ? 'avisos' : 'pendentes')
  const [regras, setRegras] = useState<Record<ChaveAviso, RegraAviso> | null>(null)
  const [salvo, setSalvo] = useState(false)
  if (!base || !usuario || !perfil) return null
  const alertas = alertasDoUsuario(base, usuario, perfil, hojeLocal())
  const atuais = regras ?? regrasDoUsuario(base, usuario.id)
  const admin = usuario.administradorGeral

  function mudar(chave: ChaveAviso, parcial: Partial<RegraAviso>) {
    setSalvo(false)
    setRegras({ ...atuais, [chave]: { ...atuais[chave], ...parcial } })
  }

  function salvar(novas: Record<ChaveAviso, RegraAviso>) {
    const resultado = salvarAvisos(base!, usuario!.id, novas)
    void formulario.executar(resultado, 'ficar').then(() => {
      if (!resultado.ok) return
      setRegras(null)
      setSalvo(true)
    })
  }

  return (
    <Tela
      titulo="Alertas"
      subtitulo={aba === 'pendentes' ? 'O que pede atenção hoje.' : 'Quando o aplicativo avisa.'}
      fixo={(
        <Filtros
          valor={aba}
          onChange={(valor) => setAba(valor as Aba)}
          opcoes={[{ valor: 'pendentes', nome: 'Pendentes', quantidade: alertas.length }, { valor: 'avisos', nome: 'Ajustar avisos' }]}
        />
      )}
      rodape={aba === 'avisos' ? <Botao rotulo={admin ? 'Salvar avisos' : 'Salvar horário'} testID="salvar-avisos" desabilitado={formulario.salvando} onPress={() => salvar(atuais)} /> : undefined}
    >
      {aba === 'pendentes' ? (
        <>
          {alertas.length === 0 ? <Vazio titulo="Nenhum alerta" texto="Visita pendente, avanço, etapa atrasada e documento vencendo aparecem aqui." /> : (
            <Lista>
              {alertas.map((alerta, indice) => (
                <Linha
                  key={alerta.id}
                  primeira={indice === 0}
                  titulo={alerta.titulo}
                  fundo={alerta.destaque === 'vencida' ? tema.contaVencidaFundo : alerta.destaque === 'proxima' ? tema.contaProximaFundo : undefined}
                  detalhe={alerta.detalhe}
                  direita={alerta.grave ? <Etiqueta texto={alerta.rotulo ?? 'Atrasado'} tom="ruim" /> : <Etiqueta texto={alerta.rotulo ?? 'Atenção'} tom="atencao" />}
                  onPress={() => router.push(alerta.rota)}
                />
              ))}
            </Lista>
          )}
        </>
      ) : (
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          {salvo ? <Faixa texto="Avisos salvos." /> : null}
          <AvisosNesteAparelho />
          {admin ? null : <Faixa texto="Estes avisos são ligados pela empresa. Você ajusta só o horário, neste aparelho." />}
          {admin ? null : CHAVES_AVISO.filter((chave) => atuais[chave].ligado).map((chave) => (
            <View key={chave} style={{ backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 }}>
              <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>{ROTULO_AVISO[chave]}</Text>
              <CampoHora compacto rotulo="Hora" valor={atuais[chave].hora} onChange={(hora) => mudar(chave, { hora })} erro={formulario.erros[chave]} />
            </View>
          ))}
          {admin ? CHAVES_AVISO.map((chave) => (
            <View key={chave} style={{ backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 }}>
              <Interruptor rotulo={ROTULO_AVISO[chave]} valor={atuais[chave].ligado} desabilitado={!admin} onChange={(ligado) => mudar(chave, { ligado })} />
              {atuais[chave].ligado ? (
                <>
                  {chave === 'avanco' ? (
                    <Text style={{ color: tema.apagado, fontSize: 13 }}>O dia é o definido em cada obra, na tela Avanço semanal.</Text>
                  ) : chave === 'etapaPrazo' ? (
                    <Text style={{ color: tema.apagado, fontSize: 13 }}>Avisa 3 dias antes da previsão de término de cada etapa que ainda não foi concluída.</Text>
                  ) : (
                    <Seletor
                      rotulo={chave === 'etapaAtrasada' ? 'Repetir toda semana em' : 'Dia'}
                      editavel={admin}
                      valor={String(atuais[chave].dia)}
                      opcoes={NOMES_DIA.map((nome, indice) => ({ valor: String(indice + 1), rotulo: nome }))}
                      onChange={(valor) => mudar(chave, { dia: Number(valor) })}
                    />
                  )}
                  <CampoHora compacto rotulo="Hora" valor={atuais[chave].hora} onChange={(hora) => mudar(chave, { hora })} erro={formulario.erros[chave]} />
                </>
              ) : null}
            </View>
          )) : null}
          {admin ? <Botao rotulo="Voltar ao padrão" variante="fantasma" onPress={() => salvar(avisosPadrao().regras)} /> : null}
        </>
      )}
    </Tela>
  )
}

/** Liga ou desliga as notificações deste celular. */
function AvisosNesteAparelho() {
  const { base, usuario, perfil } = useSessao()
  const [ligado, setLigado] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  useEffect(() => {
    void lembreteLigado().then(setLigado)
  }, [])
  if (!base || !usuario || !perfil) return null
  if (!lembreteDisponivel) return <Faixa texto="As notificações funcionam no celular. No navegador, os avisos aparecem só em Pendentes." />

  async function alternar() {
    setAviso(null)
    try {
      if (ligado) {
        await desligarLembrete()
        setLigado(false)
      } else if (await ligarLembrete(planoDeAvisos(base!, usuario!, perfil!, hojeLocal(), horaLocal()))) setLigado(true)
      else setAviso('As notificações estão bloqueadas. Libere nos ajustes do celular.')
    } catch {
      setAviso('Não foi possível agendar os avisos neste aparelho.')
    }
  }

  return (
    <>
      <Botao rotulo={ligado ? 'Desligar notificações neste celular' : 'Ligar notificações neste celular'} variante="secundario" onPress={() => void alternar()} />
      {aviso ? <Faixa tom="alerta" texto={aviso} /> : null}
    </>
  )
}

export function Conversas() {
  return (
    <Tela titulo="Conversas" subtitulo="Em breve">
      <Faixa texto="A troca de mensagens depende dos dados na nuvem, para chegar ao aparelho da outra pessoa. Por enquanto esta tela não envia nada." />
    </Tela>
  )
}
