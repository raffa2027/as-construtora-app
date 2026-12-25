import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'
import { formatarMoeda } from '@/domain/datas'
import { maoDeObraDaObra, podeAprovarContrato, podeProporContrato, podeVerContratos, tituloDoContrato } from '@/domain/empreitadas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { obrasVisiveis } from '@/domain/permissoes'
import { semGritar } from '@/domain/nomes'
import { EtiquetasDoContrato } from '@/telas/etiquetasDoContrato'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { Etiqueta } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Quadro } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

function Valor({ legenda, valor, alerta }: { legenda: string; valor: number; alerta?: boolean }) {
  return (
    <View style={estilos.valor}>
      <Text style={estilos.legenda}>{legenda}</Text>
      <Text style={[estilos.numero, alerta && { color: tema.perigo }]} numberOfLines={1} adjustsFontSizeToFit>{formatarMoeda(valor)}</Text>
    </View>
  )
}

/**
 * Mão de obra da obra, por contrato. O orçado é a previsão do orçamento; o contratado é o que o administrador aprovou como contrato;
 * o pago é o que foi registrado em cada contrato. Cada contrato abre numa tela com o anexo e os pagamentos.
 */
export function MaoDeObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Empreitadas"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerContratos(base, usuario.id, obraId)) return <SemPermissao />
  const podePropor = podeProporContrato(base, usuario.id, obraId) || podeAprovarContrato(base, usuario.id, obraId)
  const mao = maoDeObraDaObra(base, obraId)
  const etapas = mao.etapas.filter((item) => item.orcado > 0 || item.contratos.length > 0)
  const abrir = (id: string) => router.push(`/andamento/${obraId}/mao-de-obra/contrato/${id}`)

  return (
    <Tela
      titulo="Empreitadas"
      subtitulo={semGritar(obra.nome)}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 8 }}>
        {podePropor ? <Botao rotulo="Novo contrato de empreitada" onPress={() => abrir('novo')} testID="novo-contrato" /> : null}
        <Text style={estilos.detalhe}>O orçamento só prevê. O que vale é o contrato aprovado, com o assinado em anexo.</Text>
        <Quadro titulo="Total da obra">
          <View style={estilos.valores}><Valor legenda="Orçado (previsão)" valor={mao.orcado} /><Valor legenda="Contratado" valor={mao.contratado} /></View>
          <View style={estilos.valores}>
            <Valor legenda="Pago" valor={mao.pago} />
            <Valor legenda={mao.contratado - mao.pago < 0 ? 'Pago acima do contrato' : 'Falta pagar'} valor={Math.abs(Math.round((mao.contratado - mao.pago) * 100) / 100)} alerta={mao.contratado - mao.pago < 0} />
          </View>
        </Quadro>
        {etapas.length === 0 ? <Faixa texto="Nenhuma etapa desta obra tem empreitada orçada nem contrato ainda." /> : null}
        {etapas.map((item) => (
          <View key={item.etapa.id} style={{ gap: 8 }}>
            <View style={estilos.etapa}>
              <Text style={estilos.secao}>{item.etapa.nome}</Text>
              <Text style={estilos.detalhe}>orçado {formatarMoeda(item.orcado)}</Text>
            </View>
            <Text style={estilos.detalhe}>Contratado {formatarMoeda(item.contratado)} · Pago {formatarMoeda(item.pago)}</Text>
            {item.contratado > item.orcado + 0.005 && item.orcado > 0 ? <View style={{ flexDirection: 'row' }}><Etiqueta texto="Contratado acima do orçado" tom="atencao" /></View> : null}
            {item.contratos.length === 0 ? <Faixa texto="Sem contrato nesta etapa ainda." /> : null}
            {item.contratos.map((linha) => (
              <Pressable key={linha.contrato.id} accessibilityRole="button" accessibilityLabel={`Abrir ${tituloDoContrato(linha.contrato.numero)}`} onPress={() => abrir(linha.contrato.id)}>
                <Quadro titulo={`${tituloDoContrato(linha.contrato.numero)} · ${linha.contrato.atividade}`} direita={<EtiquetasDoContrato contrato={linha.contrato} falta={linha.falta} />}>
                  {linha.contrato.detalhe || linha.empreiteiro ? <Text style={estilos.detalhe}>{[linha.contrato.detalhe, linha.empreiteiro].filter(Boolean).join(' · ')}</Text> : null}
                  <View style={estilos.valores}>
                    <Valor legenda="Contrato" valor={linha.contrato.valor} />
                    <Valor legenda="Pago" valor={linha.pago} />
                    <Valor legenda={linha.falta < 0 ? 'Acima' : 'Falta'} valor={Math.abs(linha.falta)} alerta={linha.falta < 0} />
                  </View>
                  {linha.contrato.situacao === 'aprovado' && linha.contrato.anexos.length === 0 ? <View style={{ flexDirection: 'row' }}><Etiqueta texto="Sem contrato anexado" tom="ruim" /></View> : null}
                </Quadro>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  valores: { flexDirection: 'row', gap: 8 },
  valor: { flex: 1, gap: 2 },
  legenda: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  etapa: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 8, paddingBottom: 4, borderBottomWidth: 2, borderBottomColor: tema.primaria },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', flex: 1 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
}))
