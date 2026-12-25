import { estilosDoTema } from '@/ui/estilosDoTema'
import { useEffect, useState } from 'react'
import { Keyboard, Modal, Pressable, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { MESES, semanasDoMes, somarMeses, textoDaData, type MesDoCalendario } from '@/domain/calendario'
import { interpretarData } from '@/domain/datas'
import { hojeLocal } from '@/telas/hoje'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

export function IconeCalendario() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path d="M3 5h18v16H3zM3 10h18M8 3v4M16 3v4" stroke={tema.douradoTexto} strokeWidth={1.6} />
    </Svg>
  )
}

function partes(iso: string): { ano: number; mes: number; dia: number } {
  const [ano, mes, dia] = iso.split('-').map(Number)
  return { ano: ano!, mes: mes!, dia: dia! }
}

/** Janela para escolher um dia. `valor` é o texto do campo (dd/mm/aaaa); abre no mês dele ou no mês atual. */
export function Calendario({ titulo, valor, aoEscolher, aoFechar }: {
  titulo: string
  valor: string
  aoEscolher: (texto: string) => void
  aoFechar: () => void
}) {
  const hoje = hojeLocal()
  const digitada = interpretarData(valor)
  const marcada = partes(digitada && digitada !== 'invalida' ? digitada : hoje)
  const [mostrado, setMostrado] = useState<MesDoCalendario>({ ano: marcada.ano, mes: marcada.mes })
  const [vendoMeses, setVendoMeses] = useState(false)
  useEffect(() => { Keyboard.dismiss() }, [])

  const atual = partes(hoje)
  const passo = vendoMeses ? 12 : 1
  const escolher = (texto: string) => { aoEscolher(texto); aoFechar() }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={aoFechar}>
      <Pressable style={estilos.veu} onPress={aoFechar}>
        <Pressable style={estilos.janela} onPress={() => undefined}>
          <Text style={estilos.titulo}>{titulo}</Text>
          <View style={estilos.cabecalho}>
            <Pressable accessibilityRole="button" accessibilityLabel={vendoMeses ? 'Ano anterior' : 'Mês anterior'} hitSlop={10} style={estilos.seta} onPress={() => setMostrado(somarMeses(mostrado, -passo))}>
              <Text style={estilos.setaTexto}>‹</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={vendoMeses ? 'Voltar aos dias' : 'Escolher mês e ano'} hitSlop={8} onPress={() => setVendoMeses((v) => !v)}>
              <Text style={estilos.mes}>{vendoMeses ? mostrado.ano : `${MESES[mostrado.mes - 1]} ${mostrado.ano} ▾`}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={vendoMeses ? 'Próximo ano' : 'Próximo mês'} hitSlop={10} style={estilos.seta} onPress={() => setMostrado(somarMeses(mostrado, passo))}>
              <Text style={estilos.setaTexto}>›</Text>
            </Pressable>
          </View>

          {vendoMeses ? (
            <View style={estilos.meses}>
              {MESES.map((nome, indice) => {
                const sim = mostrado.ano === marcada.ano && indice + 1 === marcada.mes
                return (
                  <Pressable key={nome} accessibilityRole="button" accessibilityLabel={nome} style={[estilos.botaoMes, sim && estilos.escolhido]} onPress={() => { setMostrado({ ano: mostrado.ano, mes: indice + 1 }); setVendoMeses(false) }}>
                    <Text style={[estilos.dia, sim && estilos.escolhidoTexto]}>{nome.slice(0, 3)}</Text>
                  </Pressable>
                )
              })}
            </View>
          ) : (
            <View style={{ gap: 4 }}>
              <View style={estilos.semana}>
                {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((letra, indice) => <Text key={indice} style={estilos.letra}>{letra}</Text>)}
              </View>
              {semanasDoMes(mostrado).map((semana, linha) => (
                <View key={linha} style={estilos.semana}>
                  {semana.map((dia, coluna) => {
                    if (!dia) return <View key={coluna} style={estilos.casa} />
                    const sim = mostrado.ano === marcada.ano && mostrado.mes === marcada.mes && dia === marcada.dia
                    const eHoje = mostrado.ano === atual.ano && mostrado.mes === atual.mes && dia === atual.dia
                    const texto = textoDaData(mostrado.ano, mostrado.mes, dia)
                    return (
                      <Pressable key={coluna} accessibilityRole="button" accessibilityLabel={texto} style={[estilos.casa, eHoje && estilos.hoje, sim && estilos.escolhido]} onPress={() => escolher(texto)}>
                        <Text style={[estilos.dia, sim && estilos.escolhidoTexto]}>{dia}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              ))}
            </View>
          )}

          <View style={estilos.pe}>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => escolher('')}><Text style={estilos.acao}>Limpar</Text></Pressable>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={aoFechar}><Text style={estilos.acao}>Cancelar</Text></Pressable>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => escolher(textoDaData(atual.ano, atual.mes, atual.dia))}><Text style={[estilos.acao, estilos.acaoForte]}>Hoje</Text></Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const estilos = estilosDoTema(() => ({
  veu: { flex: 1, backgroundColor: tema.velatura, justifyContent: 'center', alignItems: 'center', padding: 16 },
  janela: { width: '100%', maxWidth: 360, backgroundColor: tema.papel, borderRadius: 6, borderTopWidth: 4, borderTopColor: tema.dourado, padding: 14, cursor: 'auto' },
  titulo: { ...tipografia.texto, color: tema.apagado, fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase', paddingBottom: 6, borderBottomWidth: 1.5, borderBottomColor: tema.primaria },
  cabecalho: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  seta: { width: 36, alignItems: 'center' },
  setaTexto: { color: tema.douradoTexto, fontSize: 24 },
  mes: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  semana: { flexDirection: 'row' },
  letra: { ...tipografia.texto, flex: 1, textAlign: 'center', color: tema.apagado, fontSize: 11 },
  casa: { flex: 1, height: 40, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  dia: { ...tipografia.texto, color: tema.tinta, fontSize: 15 },
  hoje: { borderWidth: 1.5, borderColor: tema.destaqueForte },
  escolhido: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  escolhidoTexto: { ...tipografia.titulo, color: tema.branco },
  meses: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  botaoMes: { width: '30%', flexGrow: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 4, borderWidth: 1, borderColor: tema.fio, backgroundColor: tema.branco },
  pe: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: tema.fio, marginTop: 10, paddingTop: 12 },
  acao: { ...tipografia.texto, color: tema.apagado, fontSize: 14 },
  acaoForte: { ...tipografia.titulo, color: tema.tinta },
}))
