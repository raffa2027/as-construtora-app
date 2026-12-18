import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { mensagemParaOLeitor, naoLidasDaObra, resumosDasConversas, totalDeNaoLidas } from '@/domain/conversas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { obrasVisiveis } from '@/domain/permissoes'
import { VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Faixa, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Etiqueta, Linha, Lista } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Hora da mensagem; de outro dia, com a data na frente. */
function quando(iso: string): string {
  const data = new Date(iso)
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const hoje = new Date()
  if (data.toDateString() === hoje.toDateString()) return hora
  return `${data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`
}

function ListaDeConversas({ obraId }: { obraId: string }) {
  const { base, usuario } = useFormulario()
  const router = useRouter()
  if (!base || !usuario) return null
  const obra = base.obras.find((item) => item.id === obraId)
  const resumos = resumosDasConversas(base, usuario.id, obraId)
  if (resumos.length === 0) return <Faixa texto="Você não participa das conversas desta obra." />
  return (
    <View style={{ gap: 6 }}>
      {obra ? <Text style={estilos.obra}>{obra.nome}</Text> : null}
      <Lista>
        {resumos.map((resumo, indice) => {
          const ultima = resumo.ultima
          const previa = ultima ? (ultima.apagada ? 'Mensagem apagada' : ultima.texto || (ultima.anexos.length ? 'Anexo' : '')) : 'Nenhuma mensagem ainda'
          const quem = ultima && resumo.tipo === 'grupo' && ultima.remetenteId !== usuario.id ? `${ultima.remetenteNome}: ` : ultima?.remetenteId === usuario.id ? 'Você: ' : ''
          return (
            <Linha
              key={resumo.id}
              primeira={indice === 0}
              titulo={resumo.titulo}
              detalhe={ultima ? `${quem}${previa} · ${quando(ultima.criadaEm)}` : previa}
              direita={resumo.naoLidas > 0 ? <Etiqueta texto={String(resumo.naoLidas)} tom="atencao" /> : undefined}
              onPress={() => router.push(`/andamento/${obraId}/conversas/${resumo.chave}`)}
            />
          )
        })}
      </Lista>
    </View>
  )
}

/** Menu principal: as conversas de todas as obras da pessoa, cada obra separada, as com mensagem nova em cima. */
export function ConversasDasObras() {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obras = obrasVisiveis(base, usuario, perfil)
    .map((obra) => ({ obra, novas: naoLidasDaObra(base, usuario.id, obra.id) }))
    .sort((a, b) => b.novas - a.novas || a.obra.nome.localeCompare(b.obra.nome, 'pt-BR'))
  const total = totalDeNaoLidas(base, usuario.id)
  return (
    <Tela titulo="Conversas" subtitulo={total > 0 ? `${total} ${total === 1 ? 'mensagem nova' : 'mensagens novas'}` : 'Cada obra tem o seu grupo e as conversas diretas.'}>
      <View style={{ gap: 16 }}>
        {obras.length === 0 ? <Vazio titulo="Nenhuma obra" texto="As conversas ficam dentro de cada obra. Você ainda não está em nenhuma." /> : null}
        {obras.map(({ obra }) => <ListaDeConversas key={obra.id} obraId={obra.id} />)}
        {obras.length > 0 ? <Pressable accessibilityRole="button" onPress={() => router.push('/')}><Text style={estilos.link}>Voltar ao início</Text></Pressable> : null}
      </View>
    </Tela>
  )
}

/** Dentro da obra: o grupo da obra e as conversas diretas com quem atua nela. */
export function ConversasDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <SemPermissao />
  return (
    <Tela
      titulo="Conversas"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} ativo="conversas" conversas={naoLidasDaObra(base, usuario.id, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <ListaDeConversas obraId={obraId} />
    </Tela>
  )
}

export function VerAnexoDaConversa({ obraId, anexoId }: { obraId: string; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const mensagem = base.mensagens.find((item) => item.obraId === obraId && [...item.anexos, ...(base.mensagensApagadas.find((original) => original.id === item.id)?.anexos ?? [])].some((anexo) => anexo.id === anexoId))
  const vista = mensagem ? mensagemParaOLeitor(base, usuario.id, mensagem) : null
  const anexo = vista?.anexos.find((item) => item.id === anexoId)
  return <VisorDeAnexo anexo={anexo} subtitulo={mensagem ? `Mensagem de ${mensagem.remetenteNome}` : ''} permitido={Boolean(anexo)} />
}

const estilos = StyleSheet.create({
  obra: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
  linhaDoBalao: { flexDirection: 'row' },
  balao: { maxWidth: '85%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 4, borderWidth: 1 },
  balaoMeu: { backgroundColor: tema.suave, borderColor: tema.borda },
  balaoDeOutro: { backgroundColor: tema.branco, borderColor: tema.borda },
  remetente: { ...tipografia.titulo, color: tema.apagado, fontSize: 12 },
  texto: { ...tipografia.texto, color: tema.tinta, fontSize: 15, lineHeight: 21 },
  apagada: { ...tipografia.texto, color: tema.apagado, fontSize: 14, fontStyle: 'italic' },
  selo: { ...tipografia.texto, color: tema.alerta, fontSize: 12 },
  pe: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  hora: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  escrever: { marginTop: 8, gap: 8, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 12 },
  botoes: { flexDirection: 'row', gap: 8 },
})
