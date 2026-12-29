import { somarDias, inicioDaSemana } from '@/domain/avanco'
import { obraEmAndamento } from '@/domain/andamento'
import { etapasDaObra } from '@/domain/etapas'
import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { BaseDados, Clima, DiarioDeObra, FotoDiario, ItemEquipe, Obra, Relogio } from '@/domain/tipos'

export const META_PADRAO_VISITAS = 2

export const ROTULO_CLIMA: Record<Clima, string> = { SOL: 'Sol', NUBLADO: 'Nublado', CHUVA: 'Chuva' }

export function metaDeVisitas(obra: Pick<Obra, 'metaVisitas'>): number {
  return obra.metaVisitas ?? META_PADRAO_VISITAS
}

export function diariosDaObra(base: BaseDados, obraId: string): DiarioDeObra[] {
  return base.diarios.filter((item) => item.obraId === obraId).sort((a, b) => b.data.localeCompare(a.data))
}

/** Dias da semana (segunda em aaaa-mm-dd) com visita do engenheiro. */
export function diasComVisita(base: BaseDados, obraId: string, semana: string): string[] {
  const fim = somarDias(semana, 6)
  return base.diarios
    .filter((item) => item.obraId === obraId && item.visita && item.data >= semana && item.data <= fim)
    .map((item) => item.data)
    .sort()
}

/** Semanas com histórico: da atual até a do primeiro diário. */
export function semanasDoDiario(base: BaseDados, obraId: string, hoje: string): string[] {
  const atual = inicioDaSemana(hoje)
  const primeiro = diariosDaObra(base, obraId).at(-1)
  const lista = [atual]
  if (!primeiro) return lista
  for (let semana = somarDias(atual, -7); semana >= inicioDaSemana(primeiro.data); semana = somarDias(semana, -7)) lista.push(semana)
  return lista
}

/** O diário pode ser corrigido só no dia em que foi lançado. */
export function diarioEditavel(diario: Pick<DiarioDeObra, 'lancadoNoDia'>, hoje: string): boolean {
  return diario.lancadoNoDia === hoje
}

export type EntradaDiario = {
  data: string
  climaManha: Clima | null
  climaTarde: Clima | null
  equipe: { funcao: string; quantidade: string }[]
  etapaIds: string[]
  atividades: string
  ocorrencias: string
  fotos: FotoDiario[]
}

export function salvarDiario(base: BaseDados, autorId: string, obraId: string, entrada: EntradaDiario, hoje: string, relogio: Relogio): Resultado {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario && base.perfis.find((item) => item.id === usuario.perfilId)
  if (!usuario || !perfil || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', 'lancar')) {
    return { ok: false, erro: 'Seu perfil não pode preencher o diário.' }
  }
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  if (!obraEmAndamento(obra)) return { ok: false, erro: 'Obra encerrada não recebe diário.' }
  const existente = base.diarios.find((item) => item.obraId === obraId && item.data === entrada.data)
  if (existente && !diarioEditavel(existente, hoje)) return { ok: false, erro: 'Este diário já está fechado.' }
  if (!existente && entrada.data !== hoje && entrada.data !== somarDias(hoje, -1)) {
    return { ok: false, erro: 'Só dá para lançar o diário de hoje ou de ontem.' }
  }

  const erros: Record<string, string> = {}
  if (!entrada.climaManha) erros.climaManha = 'Escolha o clima da manhã.'
  if (!entrada.climaTarde) erros.climaTarde = 'Escolha o clima da tarde.'
  if (!entrada.atividades.trim()) erros.atividades = 'Descreva as atividades do dia.'
  if (!entrada.fotos.length) erros.fotos = 'Inclua pelo menos uma foto.'
  const equipe: ItemEquipe[] = []
  for (const item of entrada.equipe) {
    const funcao = item.funcao.trim()
    if (!funcao && !item.quantidade.trim()) continue
    const quantidade = Number(item.quantidade)
    if (!funcao || !Number.isInteger(quantidade) || quantidade < 1) erros.equipe = 'Na equipe, informe a função e a quantidade.'
    else equipe.push({ funcao, quantidade })
  }
  const primeiroErro = Object.values(erros)[0]
  if (primeiroErro) return { ok: false, erro: primeiroErro, erros }

  const etapas = new Set(etapasDaObra(base, obraId).map((etapa) => etapa.id))
  // Lançamento do administrador fica registrado, mas só conta como visita se ele estiver marcado como quem também vai à obra.
  const conta = !usuario.administradorGeral || Boolean(usuario.fazVisitas)
  // Ao corrigir a visita de outra pessoa, o administrador não toma o lugar do autor.
  const assume = !existente || !usuario.administradorGeral || (conta && !existente.visita)
  const agora = relogio.agora()
  const diario: DiarioDeObra = {
    id: existente?.id ?? relogio.novoId(),
    obraId,
    data: entrada.data,
    climaManha: entrada.climaManha!,
    climaTarde: entrada.climaTarde!,
    equipe,
    etapaIds: entrada.etapaIds.filter((id) => etapas.has(id)),
    atividades: entrada.atividades.trim(),
    ocorrencias: entrada.ocorrencias.trim(),
    fotos: entrada.fotos.map((foto) => ({ ...foto, legenda: foto.legenda.trim() })),
    autorId: assume ? autorId : existente.autorId,
    autorNome: assume ? usuario.nome : existente.autorNome,
    visita: conta || Boolean(existente?.visita),
    comAtraso: existente?.comAtraso ?? entrada.data < hoje,
    lancadoNoDia: existente?.lancadoNoDia ?? hoje,
    criadoEm: existente?.criadoEm ?? agora,
    atualizadoEm: agora,
  }
  return { ok: true, id: diario.id, base: { ...base, diarios: [...base.diarios.filter((item) => item.id !== diario.id), diario] } }
}

export function definirMetaDeVisitas(base: BaseDados, autorId: string, obraId: string, meta: number): Resultado {
  if (!base.usuarios.find((item) => item.id === autorId)?.administradorGeral) {
    return { ok: false, erro: 'Só o administrador geral muda a meta de visitas.' }
  }
  if (!Number.isInteger(meta) || meta < 1 || meta > 7) return { ok: false, erro: 'A meta vai de 1 a 7 visitas por semana.' }
  return { ok: true, base: { ...base, obras: base.obras.map((obra) => (obra.id === obraId ? { ...obra, metaVisitas: meta } : obra)) } }
}
