import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarMoeda } from '@/domain/datas'
import { maoDeObraDaObra, podeAprovarContrato, podeProporContrato, podeVerContratos, ROTULO_SITUACAO_CONTRATO, tituloDoContrato } from '@/domain/empreitadas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { obrasVisiveis } from '@/domain/permissoes'
import type { SituacaoContrato } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { Etiqueta, type Tom } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

export const TOM_DO_CONTRATO: Record<SituacaoContrato, Tom> = { aguardando: 'atencao', aprovado: 'bom', devolvido: 'ruim' }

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
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 10 }}>
        <Text style={estilos.detalhe}>
          O orçamento só prevê. O que vale é o contrato com o empreiteiro: o engenheiro propõe, o administrador aprova, e o contrato assinado vai em anexo. Os pagamentos são registrados pelo administrador.
        </Text>
        {podePropor ? <Botao rotulo="Novo contrato de empreitada" onPress={() => abrir('novo')} testID="novo-contrato" /> : null}
        <View style={[estilos.cartao, estilos.total]}>
          <Text style={estilos.nome}>Total da obra</Text>
          <View style={estilos.valores}><Valor legenda="Orçado (previsão)" valor={mao.orcado} /><Valor legenda="Contratado" valor={mao.contratado} /></View>
          <View style={estilos.valores}>
            <Valor legenda="Pago" valor={mao.pago} />
            <Valor legenda={mao.contratado - mao.pago < 0 ? 'Pago acima do contrato' : 'Falta pagar'} valor={Math.abs(Math.round((mao.contratado - mao.pago) * 100) / 100)} alerta={mao.contratado - mao.pago < 0} />
          </View>
        </View>
        {etapas.length === 0 ? <Faixa texto="Nenhuma etapa desta obra tem empreitada orçada nem contrato ainda." /> : null}
        {etapas.map((item) => (
          <View key={item.etapa.id} style={{ gap: 8 }}>
            <Text style={estilos.secao}>{item.etapa.nome}</Text>
            <Text style={estilos.detalhe}>Orçado {formatarMoeda(item.orcado)} · Contratado {formatarMoeda(item.contratado)} · Pago {formatarMoeda(item.pago)}</Text>
            {item.contratado > item.orcado + 0.005 && item.orcado > 0 ? <View style={{ flexDirection: 'row' }}><Etiqueta texto="Contratado acima do orçado" tom="atencao" /></View> : null}
            {item.contratos.length === 0 ? <Faixa texto="Sem contrato nesta etapa ainda." /> : null}
            {item.contratos.map((linha) => (
              <Pressable key={linha.contrato.id} accessibilityRole="button" accessibilityLabel={`Abrir ${tituloDoContrato(linha.contrato.numero)}`} onPress={() => abrir(linha.contrato.id)} style={estilos.cartao}>
                <Text style={estilos.nome}>{tituloDoContrato(linha.contrato.numero)} · {linha.contrato.atividade}</Text>
                {linha.contrato.detalhe ? <Text style={estilos.detalhe}>{linha.contrato.detalhe}</Text> : null}
                {linha.empreiteiro ? <Text style={estilos.detalhe}>{linha.empreiteiro}</Text> : null}
                <View style={estilos.valores}>
                  <Valor legenda="Contrato" valor={linha.contrato.valor} />
                  <Valor legenda="Pago" valor={linha.pago} />
                  <Valor legenda={linha.falta < 0 ? 'Acima' : 'Falta'} valor={Math.abs(linha.falta)} alerta={linha.falta < 0} />
                </View>
                <View style={estilos.etiquetas}>
                  <Etiqueta texto={ROTULO_SITUACAO_CONTRATO[linha.contrato.situacao]} tom={TOM_DO_CONTRATO[linha.contrato.situacao]} />
                  {linha.contrato.situacao === 'aprovado' && linha.contrato.anexos.length === 0 ? <Etiqueta texto="Sem contrato anexado" tom="ruim" /> : null}
                </View>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 },
  total: { borderColor: tema.tinta },
  valores: { flexDirection: 'row', gap: 8 },
  valor: { flex: 1, gap: 2 },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  legenda: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 17, marginTop: 6 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
})
