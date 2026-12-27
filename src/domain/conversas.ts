import { obrasVisiveis } from '@/domain/permissoes'
import type { Resultado } from '@/domain/operacoes'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, MensagemConversa, Relogio, Usuario } from '@/domain/tipos'

/**
 * Conversas ficam dentro de cada obra: o grupo da obra (todos que atuam nela) e a conversa direta com o administrador.
 * Engenheiro, encarregado e demais não conversam isoladamente entre si.
 * Apagar uma mensagem esconde o conteúdo de todos, menos do administrador, que continua lendo o original.
 */

export const MAXIMO_DO_TEXTO = 4000
export const SEM_ACESSO_CONVERSA = 'Você não participa desta conversa.'

export type ChaveDaConversa = 'grupo' | string

export type Conversa = {
  id: string
  obraId: string
  tipo: 'grupo' | 'direta'
  /** Na URL: "grupo" ou o id da outra pessoa. */
  chave: ChaveDaConversa
  titulo: string
  /** Só na direta. */
  outroId?: string
  participantes: string[]
}

export type ResumoDaConversa = Conversa & { naoLidas: number; ultima: MensagemConversa | null }

const arredondarTexto = (texto: string) => texto.replace(/\r\n/g, '\n').trim()

export function conversaIdDoGrupo(obraId: string): string {
  return `${obraId}:grupo`
}

export function conversaIdDireta(obraId: string, a: string, b: string): string {
  const [menor, maior] = [a, b].sort()
  return `${obraId}:dm:${menor}:${maior}`
}

/** Quem pode conversar na obra: o administrador e quem atua nela (ativo e não bloqueado). */
export function participantesDaObra(base: BaseDados, obraId: string): Usuario[] {
  return base.usuarios.filter((usuario) => {
    if (!usuario.ativo || usuario.bloqueado) return false
    if (usuario.administradorGeral) return true
    const perfil = base.perfis.find((item) => item.id === usuario.perfilId)
    return Boolean(perfil && obrasVisiveis(base, usuario, perfil).some((obra) => obra.id === obraId))
  })
}

const nomeDe = (base: BaseDados, usuarioId: string) => base.usuarios.find((item) => item.id === usuarioId)?.nome ?? 'Alguém'

/** Conversa direta só existe quando um dos dois é o administrador. */
const diretaPermitida = (base: Pick<BaseDados, 'usuarios'>, participantes: string[]) =>
  base.usuarios.some((item) => item.administradorGeral && participantes.includes(item.id))

/** A mensagem está numa conversa de que a pessoa participa: o grupo, ou uma direta permitida com ela. */
const alcanca = (base: Pick<BaseDados, 'usuarios'>, mensagem: MensagemConversa, usuarioId: string) =>
  mensagem.tipo !== 'direta' || (mensagem.participantes.includes(usuarioId) && diretaPermitida(base, mensagem.participantes))

/** A conversa pela chave da URL, só se a pessoa participa dela. */
export function conversaDaChave(base: BaseDados, usuarioId: string, obraId: string, chave: ChaveDaConversa): Conversa | null {
  const participantes = participantesDaObra(base, obraId)
  if (!participantes.some((item) => item.id === usuarioId)) return null
  if (chave === 'grupo') return { id: conversaIdDoGrupo(obraId), obraId, tipo: 'grupo', chave, titulo: 'Grupo da obra', participantes: participantes.map((item) => item.id) }
  const outro = participantes.find((item) => item.id === chave && item.id !== usuarioId)
  if (!outro || !diretaPermitida(base, [usuarioId, outro.id])) return null
  return { id: conversaIdDireta(obraId, usuarioId, outro.id), obraId, tipo: 'direta', chave, titulo: outro.nome, outroId: outro.id, participantes: [usuarioId, outro.id] }
}

const leituraDe = (base: BaseDados, usuarioId: string, conversaId: string) => base.leiturasConversa.find((item) => item.usuarioId === usuarioId && item.conversaId === conversaId)?.ate ?? ''
const contaComoNova = (mensagem: MensagemConversa, usuarioId: string, ate: string) => mensagem.remetenteId !== usuarioId && !mensagem.apagada && mensagem.criadaEm > ate

/** Mensagens da conversa, da mais antiga à mais nova. */
export function mensagensDaConversa(base: BaseDados, conversaId: string): MensagemConversa[] {
  return base.mensagens.filter((item) => item.conversaId === conversaId).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id))
}

export type MensagemNaTela = { mensagem: MensagemConversa; texto: string; anexos: AnexoRecebimento[]; apagadaPor: string | null; conteudoMantido: boolean; /** Apagada só na tela de quem lê: o outro continua vendo. */ ocultaParaMim: boolean }

/** A marca de "apaguei só para mim" fica junto das leituras, que são de cada pessoa. */
const marcaDeOculta = (mensagemId: string) => `${mensagemId}:oculta`
export const ocultaPara = (base: Pick<BaseDados, 'leiturasConversa'>, usuarioId: string, mensagemId: string): boolean =>
  base.leiturasConversa.some((item) => item.id === `${usuarioId}:${marcaDeOculta(mensagemId)}`)

/** O que a pessoa vê: a mensagem apagada vira "apagada" para todos, menos para o administrador, que continua vendo o original. */
export function mensagemParaOLeitor(base: BaseDados, usuarioId: string, mensagem: MensagemConversa): MensagemNaTela {
  if (!mensagem.apagada) {
    const oculta = ocultaPara(base, usuarioId, mensagem.id)
    return { mensagem, texto: mensagem.texto, anexos: mensagem.anexos, apagadaPor: null, conteudoMantido: oculta, ocultaParaMim: oculta }
  }
  const administrador = base.usuarios.find((item) => item.id === usuarioId)?.administradorGeral ?? false
  const original = administrador ? base.mensagensApagadas.find((item) => item.id === mensagem.id) : undefined
  return { mensagem, texto: original?.texto ?? '', anexos: original?.anexos ?? [], apagadaPor: mensagem.apagada.porNome, conteudoMantido: Boolean(original), ocultaParaMim: false }
}

export function resumosDasConversas(base: BaseDados, usuarioId: string, obraId: string): ResumoDaConversa[] {
  const participantes = participantesDaObra(base, obraId)
  if (!participantes.some((item) => item.id === usuarioId)) return []
  const chaves: ChaveDaConversa[] = ['grupo', ...participantes.filter((item) => item.id !== usuarioId).map((item) => item.id)]
  const resumos: ResumoDaConversa[] = []
  for (const chave of chaves) {
    const conversa = conversaDaChave(base, usuarioId, obraId, chave)
    if (!conversa) continue
    const mensagens = mensagensDaConversa(base, conversa.id)
    const ate = leituraDe(base, usuarioId, conversa.id)
    resumos.push({ ...conversa, naoLidas: mensagens.filter((item) => contaComoNova(item, usuarioId, ate)).length, ultima: mensagens.at(-1) ?? null })
  }
  // Com mensagem nova primeiro, depois as de conversa mais recente; sem conversa, o grupo e depois por nome.
  return resumos.sort((a, b) => (
    Number(b.naoLidas > 0) - Number(a.naoLidas > 0)
    || (b.ultima?.criadaEm ?? '').localeCompare(a.ultima?.criadaEm ?? '')
    || Number(b.tipo === 'grupo') - Number(a.tipo === 'grupo')
    || a.titulo.localeCompare(b.titulo, 'pt-BR')
  ))
}

/** Mensagens novas por obra, só nas conversas de que a pessoa participa. */
export function naoLidasPorObra(base: BaseDados, usuarioId: string): { obraId: string; total: number; remetentes: string[]; ultima: string }[] {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  if (!usuario || !perfil) return []
  const obras = new Set(participantesDeObrasDoUsuario(base, usuario, perfil))
  const leituras = new Map(base.leiturasConversa.filter((item) => item.usuarioId === usuarioId).map((item) => [item.conversaId, item.ate]))
  const porObra = new Map<string, { total: number; remetentes: Set<string>; ultima: string }>()
  for (const mensagem of base.mensagens) {
    if (!obras.has(mensagem.obraId)) continue
    if (!alcanca(base, mensagem, usuarioId)) continue
    if (!contaComoNova(mensagem, usuarioId, leituras.get(mensagem.conversaId) ?? '')) continue
    const atual = porObra.get(mensagem.obraId) ?? { total: 0, remetentes: new Set<string>(), ultima: '' }
    atual.total += 1
    if (mensagem.criadaEm > atual.ultima) atual.ultima = mensagem.criadaEm
    atual.remetentes.add(mensagem.remetenteNome)
    porObra.set(mensagem.obraId, atual)
  }
  return [...porObra.entries()].map(([obraId, { total, remetentes, ultima }]) => ({ obraId, total, ultima, remetentes: [...remetentes] }))
}

/** Uma notificação por mensagem não lida: quem escreveu, em que obra, e o começo do texto. `rota` é a conversa dela. */
export function avisosDeMensagens(base: BaseDados, usuarioId: string): { chave: string; titulo: string; corpo: string; rota: string }[] {
  const obraIds = new Set(naoLidasPorObra(base, usuarioId).map((item) => item.obraId))
  const leituras = new Map(base.leiturasConversa.filter((item) => item.usuarioId === usuarioId).map((item) => [item.conversaId, item.ate]))
  return base.mensagens
    .filter((item) => obraIds.has(item.obraId) && alcanca(base, item, usuarioId) && contaComoNova(item, usuarioId, leituras.get(item.conversaId) ?? ''))
    .sort((a, b) => a.criadaEm.localeCompare(b.criadaEm))
    .map((item) => {
      const obra = base.obras.find((o) => o.id === item.obraId)?.nome ?? 'Obra'
      const anexo = item.anexos[0]
      const corpo = item.texto || (anexo?.mime.startsWith('image/') ? 'Mandou uma foto' : anexo?.mime.startsWith('audio/') ? 'Mandou um áudio' : 'Mandou um arquivo')
      return {
        chave: item.id,
        titulo: item.tipo === 'grupo' ? `${item.remetenteNome} · ${obra}` : item.remetenteNome,
        corpo: corpo.length > 120 ? `${corpo.slice(0, 119)}…` : corpo,
        rota: `/andamento/${item.obraId}/conversas/${item.tipo === 'grupo' ? 'grupo' : item.remetenteId}`,
      }
    })
}

function participantesDeObrasDoUsuario(base: BaseDados, usuario: Usuario, perfil: BaseDados['perfis'][number]): string[] {
  return obrasVisiveis(base, usuario, perfil).map((obra) => obra.id)
}

export const totalDeNaoLidas = (base: BaseDados, usuarioId: string): number => naoLidasPorObra(base, usuarioId).reduce((soma, item) => soma + item.total, 0)

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

function comLeitura(base: BaseDados, usuarioId: string, conversa: { id: string; obraId: string }, ate: string): BaseDados {
  const id = `${usuarioId}:${conversa.id}`
  const atual = base.leiturasConversa.find((item) => item.id === id)
  if (atual && atual.ate >= ate) return base
  const nova = { id, conversaId: conversa.id, obraId: conversa.obraId, usuarioId, ate }
  return { ...base, leiturasConversa: atual ? base.leiturasConversa.map((item) => (item.id === id ? nova : item)) : [...base.leiturasConversa, nova] }
}

export function enviarMensagem(base: BaseDados, autorId: string, obraId: string, chave: ChaveDaConversa, entrada: { texto: string; anexos?: ArquivoRevisao[] }, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  const conversa = autor ? conversaDaChave(base, autorId, obraId, chave) : null
  if (!autor || !conversa) return { ok: false, erro: SEM_ACESSO_CONVERSA }
  const texto = arredondarTexto(entrada.texto)
  const arquivos = entrada.anexos ?? []
  if (!texto && arquivos.length === 0) return { ok: false, erro: 'Escreva uma mensagem ou anexe um arquivo.' }
  if (texto.length > MAXIMO_DO_TEXTO) return { ok: false, erro: `A mensagem pode ter até ${MAXIMO_DO_TEXTO} caracteres.` }
  const agora = relogio.agora()
  const mensagem: MensagemConversa = {
    id: relogio.novoId(), obraId, conversaId: conversa.id, tipo: conversa.tipo, participantes: conversa.tipo === 'direta' ? conversa.participantes : [],
    remetenteId: autor.id, remetenteNome: autor.nome, texto, anexos: arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio)), criadaEm: agora,
  }
  const comMensagem: BaseDados = { ...base, mensagens: [...base.mensagens, mensagem] }
  return { ok: true, id: mensagem.id, base: comLeitura(comMensagem, autorId, conversa, agora) }
}

/** Junta à base uma mensagem já montada (a que apareceu na tela antes de ser gravada). Repetir não duplica. */
export function incluirMensagem(base: BaseDados, mensagem: MensagemConversa): BaseDados {
  if (base.mensagens.some((item) => item.id === mensagem.id)) return base
  const conversa = { id: mensagem.conversaId, obraId: mensagem.obraId }
  return comLeitura({ ...base, mensagens: [...base.mensagens, mensagem] }, mensagem.remetenteId, conversa, mensagem.criadaEm)
}

/** A marca de "arquivei esta obra" fica junto das leituras, que já são de cada pessoa. `ate` vazio: não está arquivada. */
const marcaDeArquivo = (obraId: string) => `${obraId}:arquivada`

/**
 * Cada pessoa arquiva só na própria lista. Mensagem de outra pessoa depois do arquivamento traz a obra de volta.
 */
export function obraArquivada(base: BaseDados, usuarioId: string, obraId: string): boolean {
  const desde = leituraDe(base, usuarioId, marcaDeArquivo(obraId))
  if (!desde) return false
  return !base.mensagens.some((item) => item.obraId === obraId && alcanca(base, item, usuarioId) && contaComoNova(item, usuarioId, desde))
}

/** Arquiva (com o momento) ou desarquiva (`quando` vazio). Não apaga conversa nem mexe na obra. */
export function arquivarObraNasConversas(base: BaseDados, usuarioId: string, obraId: string, quando: string): BaseDados {
  const conversaId = marcaDeArquivo(obraId)
  const id = `${usuarioId}:${conversaId}`
  const nova = { id, conversaId, obraId, usuarioId, ate: quando }
  const existe = base.leiturasConversa.some((item) => item.id === id)
  return { ...base, leiturasConversa: existe ? base.leiturasConversa.map((item) => (item.id === id ? nova : item)) : [...base.leiturasConversa, nova] }
}

/**
 * Quem escreveu, ou o administrador, apaga. O texto e os anexos somem para todos; o original fica guardado para o administrador.
 * Na conversa direta, o que o administrador recebeu é apagado só para ele: quem escreveu continua vendo.
 */
export function apagarMensagem(base: BaseDados, autorId: string, mensagemId: string, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  const mensagem = base.mensagens.find((item) => item.id === mensagemId)
  if (!autor || !mensagem) return { ok: false, erro: 'Mensagem não encontrada.' }
  if (mensagem.apagada) return { ok: false, erro: 'Esta mensagem já foi apagada.' }
  if (mensagem.remetenteId !== autorId && !autor.administradorGeral) return { ok: false, erro: 'Só quem escreveu ou o administrador apaga a mensagem.' }
  if (!conversaDaChave(base, autorId, mensagem.obraId, mensagem.tipo === 'grupo' ? 'grupo' : mensagem.participantes.find((id) => id !== autorId) ?? '')) return { ok: false, erro: SEM_ACESSO_CONVERSA }
  if (mensagem.tipo === 'direta' && mensagem.remetenteId !== autorId) {
    if (ocultaPara(base, autorId, mensagem.id)) return { ok: false, erro: 'Esta mensagem já foi apagada.' }
    const conversaId = marcaDeOculta(mensagem.id)
    const marca = { id: `${autorId}:${conversaId}`, conversaId, obraId: mensagem.obraId, usuarioId: autorId, ate: relogio.agora() }
    return { ok: true, id: mensagem.id, base: { ...base, leiturasConversa: [...base.leiturasConversa, marca] } }
  }
  const apagada = { ...mensagem, texto: '', anexos: [], apagada: { em: relogio.agora(), porId: autor.id, porNome: autor.nome } }
  return {
    ok: true, id: mensagem.id,
    base: {
      ...base,
      mensagens: base.mensagens.map((item) => (item.id === mensagem.id ? apagada : item)),
      mensagensApagadas: [...base.mensagensApagadas, { id: mensagem.id, obraId: mensagem.obraId, remetenteId: mensagem.remetenteId, texto: mensagem.texto, anexos: mensagem.anexos }],
    },
  }
}

/** Marca a conversa como lida até a última mensagem. Sem nada novo, devolve a mesma base. */
export function marcarComoLida(base: BaseDados, usuarioId: string, obraId: string, chave: ChaveDaConversa): BaseDados {
  const conversa = conversaDaChave(base, usuarioId, obraId, chave)
  if (!conversa) return base
  const ultima = mensagensDaConversa(base, conversa.id).at(-1)
  if (!ultima) return base
  return comLeitura(base, usuarioId, conversa, ultima.criadaEm)
}

export const nomeDoRemetente = nomeDe

export const naoLidasDaObra = (base: BaseDados, usuarioId: string, obraId: string): number => naoLidasPorObra(base, usuarioId).find((item) => item.obraId === obraId)?.total ?? 0
