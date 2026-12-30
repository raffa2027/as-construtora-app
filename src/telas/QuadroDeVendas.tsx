import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { pode } from '@/domain/permissoes'
import { obraConcluida } from '@/domain/tipos'
import { linhasDeVendas, resumoDeVendas, type LinhaDeVenda } from '@/domain/vendas'
import { useSessao } from '@/estado/sessao'
import { hojeLocal } from '@/telas/hoje'
import { Botao } from '@/ui/componentes'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { ficha } from '@/ui/ficha'
import { QuadroDoPainel } from '@/ui/painelDaObra'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const POR_LINHA = 4
/** Acima disso os quadradinhos ocupariam a tela: fica só a barra. */
const MAXIMO_NA_GRADE = 24

/**
 * Situação das vendas no resumo da obra, sem valores. Minimizado enquanto a obra está em andamento
 * e aberto depois de concluída, quando vender passa a ser o que importa.
 */
export function QuadroDeVendas({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [escolha, setEscolha] = useState<boolean | null>(null)
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'vendas', 'ver', { obraId })) return null
  const obra = base.obras.find((item) => item.id === obraId)
  const linhas = linhasDeVendas(base, obraId, hojeLocal())
  if (!obra || linhas.length === 0) return null

  const aberto = escolha ?? obraConcluida(obra)
  const resumo = resumoDeVendas(linhas)
  // Só é concluída a venda com o recebimento da Caixa; "em venda" é a que começou e ainda não chegou lá.
  const concluidas = resumo.concluida
  const emVenda = resumo.em_andamento
  const todas = concluidas === linhas.length
  const textoEmVenda = emVenda > 0 ? `${emVenda} em venda` : ''
  const reservadas = resumo.reservada > 0 ? `${resumo.reservada} ${resumo.reservada === 1 ? 'reservada' : 'reservadas'}` : ''
  const variosBlocos = new Set(linhas.map((item) => item.unidade.bloco)).size > 1
  const aptosReservados = linhas.filter((item) => item.situacaoVenda === 'reservada').map((item) => (variosBlocos && item.unidade.bloco ? `${item.unidade.bloco}-${item.unidade.numero}` : item.unidade.numero))
  const fileiras = Array.from({ length: Math.ceil(linhas.length / POR_LINHA) }, (_, indice) => linhas.slice(indice * POR_LINHA, (indice + 1) * POR_LINHA))

  return (
    <QuadroDoPainel>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} onPress={() => setEscolha(!aberto)} style={estilos.topo} testID="vendas-da-obra">
        <Text style={[estilos.titulo, { flex: 1 }]}>{aberto ? 'Vendas' : [`Vendas: ${concluidas} de ${linhas.length} ${linhas.length === 1 ? 'concluída' : 'concluídas'}`, textoEmVenda].filter(Boolean).join(' · ')}</Text>
        <Text style={estilos.seta}>{aberto ? '▾' : '▸'}</Text>
      </Pressable>
      {aptosReservados.length ? (
        <View style={estilos.avisoDeReserva} testID="aviso-de-reserva">
          <Text style={estilos.textoDaReserva}>{aptosReservados.length === 1 ? `Apartamento ${aptosReservados[0]} reservado` : `Reservados: ${aptosReservados.slice(0, -1).join(', ')} e ${aptosReservados.at(-1)}`}</Text>
        </View>
      ) : null}
      {aberto ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Text style={[estilos.numero, todas && { color: tema.sucesso }]}>{textoDasVendasConcluidas(concluidas, linhas.length)}</Text>
          {linhas.length <= MAXIMO_NA_GRADE ? (
            <View style={{ gap: 4 }}>
              {fileiras.map((fileira, indice) => (
                <View key={indice} style={estilos.fileira}>
                  {fileira.map((linha) => <Quadradinho key={linha.unidade.id} linha={linha} comBloco={variosBlocos} />)}
                  {Array.from({ length: POR_LINHA - fileira.length }, (_, vago) => <View key={vago} style={{ flex: 1 }} />)}
                </View>
              ))}
            </View>
          ) : (
            <View style={estilos.barra}>
              <View style={{ flex: concluidas, backgroundColor: tema.sucesso }} />
              <View style={{ flex: emVenda, backgroundColor: tema.sucesso, opacity: 0.35 }} />
              <View style={{ flex: resumo.reservada, backgroundColor: tema.andamentoAtencao }} />
              <View style={{ flex: resumo.livre }} />
            </View>
          )}
          <View style={estilos.legenda}>
            <Legenda estilo={estilos.concluida} texto={`${concluidas} ${concluidas === 1 ? 'concluída' : 'concluídas'}`} />
            <Legenda estilo={estilos.emVenda} texto={`${emVenda} em venda`} />
            {reservadas ? <Legenda estilo={estilos.reservada} texto={reservadas} /> : null}
            <Legenda estilo={null} texto={`${resumo.livre} à venda`} />
          </View>
          <Botao pequeno rotulo="Ver vendas" variante="secundario" testID="ver-vendas" onPress={() => router.push(`/andamento/${obraId}/vendas`)} />
        </View>
      ) : null}
    </QuadroDoPainel>
  )
}

const textoDasVendasConcluidas = (concluidas: number, total: number) => `${concluidas} de ${total} ${total === 1 ? 'venda concluída' : 'vendas concluídas'}`

/** O resumo compacto das vendas, para a tela Início: contagem, barra e legenda, sem os apartamentos. */
export function ResumoCompactoDeVendas({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useSessao()
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'vendas', 'ver', { obraId })) return null
  const linhas = linhasDeVendas(base, obraId, hojeLocal())
  if (linhas.length === 0) return null
  const resumo = resumoDeVendas(linhas)
  const partes = [
    { chave: 'concluida', total: resumo.concluida, texto: resumo.concluida === 1 ? 'concluída' : 'concluídas', cor: estilos.concluida },
    { chave: 'em_andamento', total: resumo.em_andamento, texto: 'em venda', cor: estilos.emVendaNaBarra },
    { chave: 'reservada', total: resumo.reservada, texto: resumo.reservada === 1 ? 'reservada' : 'reservadas', cor: estilos.reservada },
    { chave: 'livre', total: resumo.livre, texto: 'à venda', cor: null },
  ].filter((parte) => parte.total > 0)
  return (
    <View style={{ gap: 5, marginTop: 4 }}>
      <Text style={estilos.contagem}>{textoDasVendasConcluidas(resumo.concluida, linhas.length)}</Text>
      <View style={estilos.barra}>
        {partes.map((parte) => <View key={parte.chave} style={[{ flex: parte.total }, parte.cor, { borderWidth: 0 }]} />)}
      </View>
      <View style={estilos.legenda}>
        {partes.map((parte) => <Legenda key={parte.chave} estilo={parte.cor} texto={`${parte.total} ${parte.texto}`} />)}
      </View>
    </View>
  )
}

function Quadradinho({ linha, comBloco }: { linha: LinhaDeVenda; comBloco: boolean }) {
  const { situacaoVenda, unidade } = linha
  const concluida = situacaoVenda === 'concluida'
  const emVenda = situacaoVenda === 'em_andamento'
  const nome = comBloco && unidade.bloco ? `${unidade.bloco}-${unidade.numero}` : unidade.numero
  const situacao = concluida ? 'venda concluída' : emVenda ? 'em venda' : situacaoVenda === 'reservada' ? 'reservada' : 'à venda'
  return (
    <View accessible accessibilityLabel={`Apartamento ${nome}, ${situacao}`} style={[estilos.unidade, concluida && estilos.concluida, emVenda && estilos.emVenda, situacaoVenda === 'reservada' && estilos.reservada]}>
      <Text style={[estilos.unidadeTexto, concluida && { color: tema.branco }, emVenda && { color: tema.sucesso }]} numberOfLines={1} adjustsFontSizeToFit>{nome}</Text>
    </View>
  )
}

function Legenda({ estilo, texto }: { estilo: object | null; texto: string }) {
  return (
    <View style={estilos.item}>
      <View style={[estilos.marca, estilo]} />
      <Text style={ficha.detalhe}>{texto}</Text>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  seta: { fontSize: 14, color: tema.tinta },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 18 },
  fileira: { flexDirection: 'row', gap: 4 },
  unidade: { flex: 1, minHeight: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: tema.borda, borderRadius: 4, backgroundColor: tema.branco, paddingHorizontal: 2 },
  unidadeTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  concluida: { backgroundColor: tema.sucesso, borderColor: tema.sucesso },
  emVenda: { borderColor: tema.sucesso, borderWidth: 2 },
  emVendaNaBarra: { backgroundColor: tema.sucesso, borderColor: tema.sucesso, opacity: 0.35 },
  avisoDeReserva: { backgroundColor: tema.alertaFundo, borderLeftWidth: 5, borderLeftColor: tema.andamentoAtencao, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8, marginTop: 6 },
  textoDaReserva: { ...tipografia.titulo, color: tema.tinta, fontSize: 13.5 },
  contagem: { ...tipografia.titulo, color: tema.tinta, fontSize: 13.5 },
  reservada: { backgroundColor: tema.andamentoAtencao, borderColor: tema.andamentoAtencao },
  barra: { flexDirection: 'row', height: 10, borderRadius: 3, overflow: 'hidden', borderWidth: 1, borderColor: tema.borda },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  marca: { width: 10, height: 10, borderRadius: 2, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco },
}))
