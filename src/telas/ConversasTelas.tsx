import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, Pressable, StyleSheet, View } from 'react-native'
import { apagarMensagem, conversaDaChave, enviarMensagem, marcarComoLida, mensagemParaOLeitor, mensagensDaConversa, naoLidasDaObra, resumosDasConversas, totalDeNaoLidas } from '@/domain/conversas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis } from '@/domain/permissoes'
import type { ArquivoRevisao } from '@/domain/tipos'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, Faixa, RolarParaOFimQuando, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta, Linha, Lista } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
const ATUALIZAR_A_CADA = 8000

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

/** Uma conversa: balões, anexos e o campo para escrever. Atualiza sozinha enquanto está aberta. */
export function ConversaTela({ obraId, chave }: { obraId: string; chave: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil, atualizar, persistir } = formulario
  const router = useRouter()
  const [texto, setTexto] = useState('')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  const [anexando, setAnexando] = useState(false)

  useEffect(() => {
    const relogioDeBusca = setInterval(() => {
      if (AppState.currentState === 'active') void atualizar()
    }, ATUALIZAR_A_CADA)
    return () => clearInterval(relogioDeBusca)
  }, [atualizar])

  const conversa = base && usuario ? conversaDaChave(base, usuario.id, obraId, chave) : null
  const mensagens = base && conversa ? mensagensDaConversa(base, conversa.id) : []
  const marca = mensagens.at(-1)?.id ?? ''

  // Abrir a conversa (e cada mensagem que chega com ela aberta) marca como lida.
  useEffect(() => {
    if (!base || !usuario || !conversa) return
    const lida = marcarComoLida(base, usuario.id, obraId, chave)
    if (lida !== base) void persistir(lida).catch(() => undefined)
  }, [base, usuario, conversa, obraId, chave, persistir])

  if (!base || !usuario || !perfil) return null
  if (!conversa) return <SemPermissao />

  async function enviar() {
    const resultado = enviarMensagem(base!, usuario!.id, obraId, chave, { texto, anexos }, relogio)
    const enviou = await formulario.executar(resultado, 'ficar')
    if (enviou) {
      setTexto('')
      setAnexos([])
      setAnexando(false)
    }
  }

  async function apagar(id: string) {
    const sim = await confirmar('Apagar esta mensagem?', 'Ela some para os outros participantes.', 'Apagar', 'Cancelar')
    if (sim) await formulario.executar(apagarMensagem(base!, usuario!.id, id, relogio), 'ficar')
  }

  const obra = base.obras.find((item) => item.id === obraId)
  return (
    <Tela
      titulo={conversa.titulo}
      subtitulo={conversa.tipo === 'grupo' ? `${obra?.nome ?? ''} · ${conversa.participantes.length} pessoas` : obra?.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} ativo="conversas" conversas={naoLidasDaObra(base, usuario.id, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <RolarParaOFimQuando quando={marca} />
      <View style={{ gap: 8 }}>
        {mensagens.length === 0 ? <Faixa texto="Nenhuma mensagem ainda. Escreva a primeira." /> : null}
        {mensagens.map((mensagem) => {
          const vista = mensagemParaOLeitor(base, usuario.id, mensagem)
          const minha = mensagem.remetenteId === usuario.id
          const podeApagar = !mensagem.apagada && (minha || usuario.administradorGeral)
          return (
            <View key={mensagem.id} style={[estilos.linhaDoBalao, minha ? { justifyContent: 'flex-end' } : null]}>
              <View style={[estilos.balao, minha ? estilos.balaoMeu : estilos.balaoDeOutro]}>
                {!minha && conversa.tipo === 'grupo' ? <Text style={estilos.remetente}>{mensagem.remetenteNome}</Text> : null}
                {mensagem.apagada && !vista.conteudoMantido ? (
                  <Text style={estilos.apagada}>Mensagem apagada</Text>
                ) : (
                  <>
                    {vista.texto ? <Text style={estilos.texto}>{vista.texto}</Text> : null}
                    {vista.anexos.map((anexo) => (
                      <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`/andamento/${obraId}/conversas/anexo/${anexo.id}`)} />
                    ))}
                  </>
                )}
                {vista.apagadaPor ? <Text style={estilos.selo}>{`Apagada por ${vista.apagadaPor}${vista.conteudoMantido ? ' (você vê o original)' : ''}`}</Text> : null}
                <View style={estilos.pe}>
                  <Text style={estilos.hora}>{quando(mensagem.criadaEm)}</Text>
                  {podeApagar ? <Pressable accessibilityRole="button" accessibilityLabel="Apagar mensagem" hitSlop={8} onPress={() => void apagar(mensagem.id)}><Text style={[estilos.hora, { textDecorationLine: 'underline' }]}>Apagar</Text></Pressable> : null}
                </View>
              </View>
            </View>
          )
        })}

        <View style={estilos.escrever}>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Campo rotulo="Mensagem" valor={texto} onChange={setTexto} multilinha testID="campo-mensagem" />
          {anexos.map((arquivo, indice) => <LinhaDeAnexo key={`${arquivo.nomeArquivo}-${indice}`} anexo={arquivo} onRemover={() => setAnexos((atual) => atual.filter((_, i) => i !== indice))} />)}
          {anexando ? <EscolherAnexo aoEscolher={(novos) => setAnexos((atual) => [...atual, ...novos])} desabilitado={formulario.salvando} /> : null}
          <View style={estilos.botoes}>
            <View style={{ flex: 1 }}><Botao rotulo={anexando ? 'Fechar anexos' : 'Anexar foto ou arquivo'} variante="secundario" onPress={() => setAnexando((atual) => !atual)} desabilitado={formulario.salvando} /></View>
            <View style={{ flex: 1 }}><Botao rotulo={formulario.salvando ? 'Enviando…' : 'Enviar'} onPress={() => void enviar()} desabilitado={formulario.salvando || (!texto.trim() && anexos.length === 0)} testID="enviar-mensagem" /></View>
          </View>
        </View>
      </View>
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
