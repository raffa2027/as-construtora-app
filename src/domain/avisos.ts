import { diaDoAvanco, inicioDaSemana, lancamentosDaObra, somarDias } from '@/domain/avanco'
import { diasComVisita, metaDeVisitas } from '@/domain/diario'
import { erroDaHora } from '@/domain/datas'
import { etapasDaObra } from '@/domain/etapas'
import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { CHAVES_AVISO, obraConcluida, type BaseDados, type ChaveAviso, type ConfiguracaoAvisos, type Obra, type Perfil, type RegraAviso, type Usuario } from '@/domain/tipos'

export const ROTULO_AVISO: Record<ChaveAviso, string> = {
  nenhumaVisita: 'Nenhuma visita na semana',
  faltamVisitas: 'Faltam visitas para a meta',
  abaixoDaMeta: 'Semana anterior abaixo da meta',
  avanco: 'Avanço semanal',
  etapaPrazo: 'Etapa perto do prazo',
  etapaAtrasada: 'Etapa atrasada',
  posObra: 'Pós-obra em aberto',
}

/** Quantos dias antes da previsão de término a etapa entra em "perto do prazo". */
export const DIAS_AVISO_PRAZO = 3

/** 1 = segunda … 7 = domingo. O dia do avanço vem de cada obra. */
export function avisosPadrao(): ConfiguracaoAvisos {
  return {
    regras: {
      nenhumaVisita: { ligado: true, dia: 3, hora: '16:00' },
      faltamVisitas: { ligado: true, dia: 5, hora: '08:00' },
      abaixoDaMeta: { ligado: true, dia: 1, hora: '08:00' },
      avanco: { ligado: true, dia: 5, hora: '16:00' },
      etapaPrazo: { ligado: true, dia: 1, hora: '08:00' },
      etapaAtrasada: { ligado: true, dia: 1, hora: '08:00' },
      posObra: { ligado: true, dia: 1, hora: '08:00' },
    },
    horasPorUsuario: {},
  }
}

export function regrasDoUsuario(base: Pick<BaseDados, 'avisos'>, usuarioId: string): Record<ChaveAviso, RegraAviso> {
  const horas = base.avisos.horasPorUsuario[usuarioId] ?? {}
  return Object.fromEntries(CHAVES_AVISO.map((chave) => {
    // Dados gravados antes de existirem os avisos de etapa não trazem essas regras: vale o padrão.
    const regra = base.avisos.regras[chave] ?? avisosPadrao().regras[chave]
    return [chave, { ...regra, hora: horas[chave] ?? regra.hora }]
  })) as Record<ChaveAviso, RegraAviso>
}

/**
 * O administrador geral muda a regra de todos. Os demais mudam só o próprio horário,
 * sem desligar aviso nem trocar o dia.
 */
export function salvarAvisos(base: BaseDados, autorId: string, regras: Record<ChaveAviso, RegraAviso>): Resultado {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  if (!usuario) return { ok: false, erro: 'Usuário não encontrado.' }
  for (const chave of CHAVES_AVISO) {
    const problema = erroDaHora(regras[chave].hora)
    if (problema) return { ok: false, erro: `${ROTULO_AVISO[chave]}: ${problema}`, erros: { [chave]: problema } }
  }
  const horasPorUsuario = { ...base.avisos.horasPorUsuario }
  if (usuario.administradorGeral) {
    delete horasPorUsuario[autorId]
    return { ok: true, base: { ...base, avisos: { regras, horasPorUsuario } } }
  }
  horasPorUsuario[autorId] = Object.fromEntries(CHAVES_AVISO.map((chave) => [chave, regras[chave].hora]))
  return { ok: true, base: { ...base, avisos: { ...base.avisos, horasPorUsuario } } }
}

function obrasCobradas(base: BaseDados, usuario: Usuario, perfil: Perfil, modulo: 'diario' | 'avanco'): Obra[] {
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'lancar')) return []
  return obrasVisiveis(base, usuario, perfil).filter((obra) => obra.status === 'EM EXECUÇÃO')
}

/** Obras em execução cujas etapas a pessoa pode ver. */
function obrasComEtapas(base: BaseDados, usuario: Usuario, perfil: Perfil): Obra[] {
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'etapas', 'ver')) return []
  return obrasVisiveis(base, usuario, perfil).filter((obra) => obra.status === 'EM EXECUÇÃO')
}

/** A semana anterior só é cobrada de quem já vinha usando o diário. */
function semanaAnteriorAbaixo(base: BaseDados, obra: Obra, semana: string): boolean {
  const anterior = somarDias(semana, -7)
  const emUso = base.diarios.some((item) => item.obraId === obra.id && item.data < semana)
  return emUso && diasComVisita(base, obra.id, anterior).length < metaDeVisitas(obra)
}

export type PendenciaDeVisita = { obra: Obra; chave: Exclude<ChaveAviso, 'avanco' | 'etapaPrazo' | 'etapaAtrasada' | 'posObra'>; titulo: string; detalhe: string }

/** O que aparece hoje na tela Alertas sobre as visitas. */
export function pendenciasDeVisita(base: BaseDados, usuario: Usuario, perfil: Perfil, hoje: string): PendenciaDeVisita[] {
  const regras = regrasDoUsuario(base, usuario.id)
  const semana = inicioDaSemana(hoje)
  const chegou = (regra: RegraAviso) => regra.ligado && hoje >= somarDias(semana, regra.dia - 1)
  const lista: PendenciaDeVisita[] = []
  for (const obra of obrasCobradas(base, usuario, perfil, 'diario')) {
    const feitas = diasComVisita(base, obra.id, semana).length
    const meta = metaDeVisitas(obra)
    const placar = `${obra.nome} · ${feitas} de ${meta} visitas na semana`
    if (feitas < meta && chegou(regras.faltamVisitas)) {
      lista.push({ obra, chave: 'faltamVisitas', titulo: ROTULO_AVISO.faltamVisitas, detalhe: placar })
    } else if (feitas === 0 && chegou(regras.nenhumaVisita)) {
      lista.push({ obra, chave: 'nenhumaVisita', titulo: ROTULO_AVISO.nenhumaVisita, detalhe: placar })
    }
    if (chegou(regras.abaixoDaMeta) && semanaAnteriorAbaixo(base, obra, semana)) {
      const antes = diasComVisita(base, obra.id, somarDias(semana, -7)).length
      lista.push({ obra, chave: 'abaixoDaMeta', titulo: ROTULO_AVISO.abaixoDaMeta, detalhe: `${obra.nome} · ${antes} de ${meta} visitas` })
    }
  }
  return lista
}

export type AvisoAgendado = { data: string; hora: string; titulo: string; corpo: string }

const TEXTO_NOTIFICACAO: Record<ChaveAviso, string> = {
  nenhumaVisita: 'Ainda sem visita nesta semana',
  faltamVisitas: 'Faltam visitas para a meta da semana',
  abaixoDaMeta: 'A semana passada fechou abaixo da meta',
  avanco: 'Dia de lançar o avanço semanal',
  etapaPrazo: `Etapa perto do prazo (${DIAS_AVISO_PRAZO} dias)`,
  etapaAtrasada: 'Etapa atrasada',
  posObra: 'Atendimento de pós-obra ainda em aberto',
}

/** Limite de notificações agendadas que o iPhone aceita é 64. */
const MAXIMO = 60

/**
 * Próximos avisos a agendar no aparelho, a partir do que se sabe agora. É refeito sempre que os dados mudam,
 * por isso uma meta já cumprida deixa de avisar.
 */
export function planoDeAvisos(base: BaseDados, usuario: Usuario, perfil: Perfil, hoje: string, horaAtual: string, semanas = 4): AvisoAgendado[] {
  const regras = regrasDoUsuario(base, usuario.id)
  const atual = inicioDaSemana(hoje)
  const juntos = new Map<string, { data: string; hora: string; chave: ChaveAviso; obras: string[] }>()
  const agendarEm = (chave: ChaveAviso, data: string, rotulo: string) => {
    const regra = regras[chave]
    if (!regra.ligado) return
    if (data < hoje || (data === hoje && regra.hora <= horaAtual)) return
    const id = `${data} ${regra.hora} ${chave}`
    const item = juntos.get(id) ?? { data, hora: regra.hora, chave, obras: [] }
    if (!item.obras.includes(rotulo)) item.obras.push(rotulo)
    juntos.set(id, item)
  }
  const agendar = (chave: ChaveAviso, semana: string, dia: number, obra: Obra) => agendarEm(chave, somarDias(semana, dia - 1), obra.nome)
  for (let indice = 0; indice < semanas; indice += 1) {
    const semana = somarDias(atual, 7 * indice)
    for (const obra of obrasCobradas(base, usuario, perfil, 'diario')) {
      const feitas = indice === 0 ? diasComVisita(base, obra.id, semana).length : 0
      const meta = metaDeVisitas(obra)
      if (feitas === 0) agendar('nenhumaVisita', semana, regras.nenhumaVisita.dia, obra)
      if (feitas < meta) agendar('faltamVisitas', semana, regras.faltamVisitas.dia, obra)
      const abaixo = indice === 0
        ? semanaAnteriorAbaixo(base, obra, semana)
        // Para as próximas semanas, supõe que nada mais será lançado até o app ser aberto de novo.
        : base.diarios.some((item) => item.obraId === obra.id) && (indice > 1 || diasComVisita(base, obra.id, atual).length < meta)
      if (abaixo) agendar('abaixoDaMeta', semana, regras.abaixoDaMeta.dia, obra)
    }
    for (const obra of obrasCobradas(base, usuario, perfil, 'avanco')) {
      if (!etapasDaObra(base, obra.id).length) continue
      if (lancamentosDaObra(base, obra.id).some((item) => item.semana === semana)) continue
      agendar('avanco', semana, diaDoAvanco(obra), obra)
    }
  }
  // Etapas ainda não concluídas: aviso antes do prazo, no dia seguinte a ele e depois toda semana.
  for (const obra of obrasComEtapas(base, usuario, perfil)) {
    for (const etapa of etapasDaObra(base, obra.id)) {
      if (!etapa.previsaoTermino || etapa.dataConclusao) continue
      const rotulo = `${etapa.nome} (${obra.nome})`
      agendarEm('etapaPrazo', somarDias(etapa.previsaoTermino, -DIAS_AVISO_PRAZO), rotulo)
      const primeiro = somarDias(etapa.previsaoTermino, 1)
      agendarEm('etapaAtrasada', primeiro, rotulo)
      for (let indice = 0; indice < semanas; indice += 1) {
        const repeticao = somarDias(somarDias(atual, 7 * indice), regras.etapaAtrasada.dia - 1)
        if (repeticao > primeiro) agendarEm('etapaAtrasada', repeticao, rotulo)
      }
    }
  }
  // Atendimentos de pós-obra que ainda não foram resolvidos: aviso toda semana, até marcar como resolvido.
  if (pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', 'ver')) {
    for (const obra of obrasVisiveis(base, usuario, perfil).filter(obraConcluida)) {
      for (const atendimento of base.atendimentosPosObra.filter((item) => item.obraId === obra.id && item.situacao !== 'resolvido')) {
        const rotulo = `${atendimento.local} (${obra.nome})`
        for (let indice = 0; indice < semanas; indice += 1) agendarEm('posObra', somarDias(somarDias(atual, 7 * indice), regras.posObra.dia - 1), rotulo)
      }
    }
  }
  return [...juntos.values()]
    .sort((a, b) => `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`))
    .slice(0, MAXIMO)
    .map(({ data, hora, chave, obras }) => ({ data, hora, titulo: TEXTO_NOTIFICACAO[chave], corpo: obras.join(', ') }))
}
