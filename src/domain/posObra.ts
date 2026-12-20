import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { dataValida } from '@/domain/recebimentos'
import type { AtendimentoPosObra, BaseDados, FotoDiario, Obra, Relogio, SituacaoDoAtendimento } from '@/domain/tipos'

export const SITUACOES_DO_ATENDIMENTO: SituacaoDoAtendimento[] = ['aberto', 'em_andamento', 'resolvido']
export const ROTULO_SITUACAO_ATENDIMENTO: Record<SituacaoDoAtendimento, string> = { aberto: 'Aberto', em_andamento: 'Em andamento', resolvido: 'Resolvido' }

/** Obra já concluída ou finalizada: é quando o diário de pós-obra vale. */
export function obraConcluida(obra: Pick<Obra, 'status'>): boolean {
  return obra.status === 'OBRA CONCLUÍDA' || obra.status === 'EMPREENDIMENTO FINALIZADO'
}

/** Atendimentos da obra, os mais recentes primeiro. */
export function atendimentosDaObra(base: BaseDados, obraId: string): AtendimentoPosObra[] {
  return base.atendimentosPosObra
    .filter((item) => item.obraId === obraId)
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm))
}

export type EntradaAtendimento = {
  data: string
  local: string
  pedido: string
  feito: string
  quemFez: string
  situacao: SituacaoDoAtendimento
  fotos: FotoDiario[]
}

export function salvarAtendimento(base: BaseDados, autorId: string, obraId: string, id: string | null, entrada: EntradaAtendimento, relogio: Relogio): Resultado {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario && base.perfis.find((item) => item.id === usuario.perfilId)
  if (!usuario || !perfil || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', 'lancar')) {
    return { ok: false, erro: 'Seu perfil não pode registrar atendimentos.' }
  }
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  if (!obraConcluida(obra)) return { ok: false, erro: 'O diário de pós-obra só vale para obra concluída.' }
  const existente = id ? base.atendimentosPosObra.find((item) => item.id === id && item.obraId === obraId) : undefined
  if (id && !existente) return { ok: false, erro: 'Atendimento não encontrado.' }
  const erros: Record<string, string> = {}
  if (!dataValida(entrada.data)) erros.data = 'Informe uma data válida.'
  if (!entrada.local.trim()) erros.local = 'Diga onde foi: apartamento ou área comum.'
  if (!entrada.pedido.trim()) erros.pedido = 'Descreva o que foi pedido.'
  if (!SITUACOES_DO_ATENDIMENTO.includes(entrada.situacao)) erros.situacao = 'Escolha a situação.'
  if (entrada.situacao === 'resolvido' && !entrada.feito.trim()) erros.feito = 'Descreva o que foi feito para marcar como resolvido.'
  if (Object.keys(erros).length) return { ok: false, erro: 'Confira os campos marcados.', erros }
  const agora = relogio.agora()
  const atendimento: AtendimentoPosObra = {
    id: existente?.id ?? relogio.novoId(),
    obraId,
    data: entrada.data,
    local: entrada.local.trim(),
    pedido: entrada.pedido.trim(),
    feito: entrada.feito.trim(),
    quemFez: entrada.quemFez.trim(),
    situacao: entrada.situacao,
    fotos: entrada.fotos.map((foto) => ({ ...foto, legenda: foto.legenda.trim() })),
    autorId: existente?.autorId ?? usuario.id,
    autorNome: existente?.autorNome ?? usuario.nome,
    criadoEm: existente?.criadoEm ?? agora,
    ...(existente ? { corrigidoEm: agora } : {}),
  }
  return { ok: true, id: atendimento.id, base: { ...base, atendimentosPosObra: [...base.atendimentosPosObra.filter((item) => item.id !== atendimento.id), atendimento] } }
}
