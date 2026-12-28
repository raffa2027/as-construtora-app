import { useMenuNoCelular } from '@/telas/MenuNoCelular'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { desligarLembrete, lembreteDisponivel, lembreteLigado, ligarLembrete } from '@/dados/lembrete'
import { alertasDoUsuario, diaDoAlerta } from '@/domain/alertas'
import { formatarDataIso } from '@/domain/datas'
import { NOMES_DIA } from '@/domain/avanco'
import { avisosPadrao, planoDeAvisos, regrasDoUsuario, ROTULO_AVISO, salvarAvisos } from '@/domain/avisos'
import { CHAVES_AVISO, type ChaveAviso, type RegraAviso } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { horaLocal, hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, CampoHora, Faixa, Interruptor, Seletor, Tela, Vazio } from '@/ui/componentes'
import { ficha } from '@/ui/ficha'
import { Etiqueta } from '@/ui/lista'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

type Aba = 'pendentes' | 'avisos'

export function Alertas({ abaInicial }: { abaInicial?: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [aba, setAba] = useState<Aba>(abaInicial === 'avisos' ? 'avisos' : 'pendentes')
  const [regras, setRegras] = useState<Record<ChaveAviso, RegraAviso> | null>(null)
  const [salvo, setSalvo] = useState(false)
  const menu = useMenuNoCelular()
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
      titulo="Alertas" lateral={menu}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      subtitulo={aba === 'pendentes' ? 'O que pede atenção hoje.' : 'Quando o aplicativo avisa.'}
      fixo={(
        <View style={estilos.abas}>
          {([{ valor: 'pendentes', nome: `Pendentes (${alertas.length})` }, { valor: 'avisos', nome: 'Ajustar avisos' }] as const).map((item) => (
            <Pressable key={item.valor} accessibilityRole="tab" accessibilityState={{ selected: aba === item.valor }} onPress={() => setAba(item.valor)} style={[estilos.aba, aba === item.valor && estilos.abaMarcada]} testID={`aba-${item.valor}`}>
              <Text style={[estilos.abaTexto, aba === item.valor && estilos.abaTextoMarcado]}>{item.nome}</Text>
            </Pressable>
          ))}
        </View>
      )}
      rodape={aba === 'avisos' ? <Botao rotulo={admin ? 'Salvar avisos' : 'Salvar horário'} testID="salvar-avisos" desabilitado={formulario.salvando} onPress={() => salvar(atuais)} /> : undefined}
    >
      {aba === 'pendentes' ? (
        <>
          {alertas.length === 0 ? <Vazio titulo="Nenhum alerta" texto="Visita pendente, avanço, etapa atrasada e documento vencendo aparecem aqui." /> : (
            <View style={{ gap: 6 }}>
              {alertas.map((alerta) => (
                <Pressable key={alerta.id} accessibilityRole="button" onPress={() => router.push(alerta.rota)} style={({ pressed }) => [estilos.alerta, pressed && { opacity: 0.6 }]}>
                  <View style={estilos.alto}>
                    <Text style={[ficha.detalhe, { flex: 1 }]}>{formatarDataIso(diaDoAlerta(alerta.quando))}</Text>
                    <Etiqueta texto={alerta.rotulo ?? (alerta.grave ? 'Atrasado' : 'Atenção')} tom={alerta.tom ?? (alerta.grave ? 'ruim' : 'atencao')} />
                  </View>
                  <Text style={ficha.forte}>{alerta.titulo}</Text>
                  {alerta.detalhe ? <Text style={ficha.detalhe}>{alerta.detalhe}</Text> : null}
                </Pressable>
              ))}
            </View>
          )}
        </>
      ) : (
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          {salvo ? <Faixa texto="Avisos salvos." /> : null}
          <AvisosNesteAparelho />
          {admin ? null : <Faixa texto="Estes avisos são ligados pela empresa. Você ajusta só o horário, neste aparelho." />}
          {admin ? null : CHAVES_AVISO.filter((chave) => atuais[chave].ligado).map((chave) => (
            <View key={chave} style={estilos.quadro}>
              <Text style={ficha.forte}>{ROTULO_AVISO[chave]}</Text>
              <CampoHora compacto rotulo="Hora" valor={atuais[chave].hora} onChange={(hora) => mudar(chave, { hora })} erro={formulario.erros[chave]} />
            </View>
          ))}
          {admin ? CHAVES_AVISO.map((chave) => (
            <View key={chave} style={estilos.quadro}>
              <Interruptor rotulo={ROTULO_AVISO[chave]} valor={atuais[chave].ligado} desabilitado={!admin} onChange={(ligado) => mudar(chave, { ligado })} />
              {atuais[chave].ligado ? (
                <>
                  {chave === 'avanco' ? (
                    <Text style={ficha.detalhe}>O dia é o definido em cada obra, na tela Avanço semanal.</Text>
                  ) : chave === 'etapaPrazo' ? (
                    <Text style={ficha.detalhe}>Avisa 3 dias antes da previsão de término de cada etapa que ainda não foi concluída.</Text>
                  ) : null}
                  <View style={estilos.diaEHora}>
                    {chave === 'avanco' || chave === 'etapaPrazo' ? null : (
                      <View style={{ flex: 1 }}>
                        <Seletor
                          rotulo={chave === 'etapaAtrasada' || chave === 'posObra' ? 'Repetir toda semana em' : 'Dia'}
                          editavel={admin}
                          valor={String(atuais[chave].dia)}
                          opcoes={NOMES_DIA.map((nome, indice) => ({ valor: String(indice + 1), rotulo: nome }))}
                          onChange={(valor) => mudar(chave, { dia: Number(valor) })}
                        />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <CampoHora compacto rotulo="Hora" valor={atuais[chave].hora} onChange={(hora) => mudar(chave, { hora })} erro={formulario.erros[chave]} />
                    </View>
                  </View>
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

const estilos = estilosDoTema(() => ({
  abas: { flexDirection: 'row', gap: 22, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { minHeight: 42, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.primaria },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 14 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  alerta: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  alto: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, padding: 12, gap: 8 },
  diaEHora: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
}))
