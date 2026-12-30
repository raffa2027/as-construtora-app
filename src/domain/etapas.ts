import { formatarNumero, interpretarData, interpretarNumero } from '@/domain/datas'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { limparNome, opcoesDeBloco, semAcento, textoOficial } from '@/domain/estrutura'
import type { Resultado } from '@/domain/operacoes'
import type { Acao, BaseDados, Etapa, Relogio } from '@/domain/tipos'

export const ETAPAS_MODELO: readonly string[] = [
  'Serviços preliminares',
  'Fundação',
  'Estrutura',
  'Alvenaria',
  'Cobertura',
  'Instalações',
  'Revestimentos',
  'Esquadrias',
  'Pintura',
  'Limpeza e entrega',
]

/** Pesos de exemplo para o modelo, só para validar o cronograma. Não são referência de orçamento nem de medição. */
export const PESOS_SUGERIDOS: Record<string, number> = {
  'Serviços preliminares': 3,
  'Fundação': 8,
  'Estrutura': 22,
  'Alvenaria': 12,
  'Cobertura': 5,
  'Instalações': 15,
  'Revestimentos': 18,
  'Esquadrias': 8,
  'Pintura': 6,
  'Limpeza e entrega': 3,
}

/**
 * Peso sugerido por etapa, pelo nome. Etapa repetida em blocos divide o peso entre eles.
 * Etapa criada pela pessoa, fora do modelo, fica sem sugestão.
 */
export function sugerirPesos(etapas: Pick<Etapa, 'id' | 'nome'>[]): Record<string, number> {
  const sugestoes: Record<string, number> = {}
  for (const [nome, peso] of Object.entries(PESOS_SUGERIDOS)) {
    const iguais = etapas.filter((etapa) => semAcento(etapa.nome) === semAcento(nome))
    const partes = dividirIgualmente(iguais.length).map((parte) => Math.round(parte * peso) / 100)
    const resto = Math.round((peso - somaDosPesos(partes)) * 100)
    iguais.forEach((etapa, indice) => {
      sugestoes[etapa.id] = indice === 0 ? Math.round(partes[indice]! * 100 + resto) / 100 : partes[indice]!
    })
  }
  return sugestoes
}

export type EntradaEtapa = {
  nome: string
  bloco: string
  peso: string
  inicio: string
  previsaoTermino: string
  dataConclusao: string
  responsavelId: string | null
}

export function etapasDaObra(base: BaseDados, obraId: string): Etapa[] {
  return base.etapas.filter((etapa) => etapa.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
}

/** Soma em centésimos, para 33,33 + 33,33 + 33,34 dar exatamente 100. */
export function somaDosPesos(pesos: (number | null)[]): number {
  return pesos.reduce<number>((total, peso) => total + Math.round((peso ?? 0) * 100), 0) / 100
}

export function textoSomaDosPesos(soma: number): string {
  const diferenca = Math.round((100 - soma) * 100) / 100
  const total = `Soma dos pesos: ${formatarNumero(soma)}%.`
  if (diferenca > 0) return `${total} Faltam ${formatarNumero(diferenca)}%.`
  if (diferenca < 0) return `${total} Passou ${formatarNumero(-diferenca)}%.`
  return total
}

/** Trava: os pesos das etapas nunca passam de 100%. Texto do erro, ou nulo se a soma está dentro do limite. */
export function erroDeExcessoDePesos(soma: number): string | null {
  if (soma <= 100) return null
  const excesso = Math.round((soma - 100) * 100) / 100
  return `Os pesos somam ${formatarNumero(soma)}% e passam de 100%. Reduza ${formatarNumero(excesso)}% para poder gravar.`
}

/** Divide 100% entre as etapas. A sobra dos centésimos fica nas primeiras. */
export function dividirIgualmente(quantidade: number): number[] {
  if (quantidade < 1) return []
  const parte = Math.floor(10000 / quantidade)
  const sobra = 10000 - parte * quantidade
  return Array.from({ length: quantidade }, (_, indice) => (parte + (indice < sobra ? 1 : 0)) / 100)
}

export type SituacaoEtapa = 'concluida' | 'concluida-com-atraso' | 'atrasada' | 'em-andamento' | 'a-iniciar' | 'sem-datas'

export function situacaoEtapa(etapa: Pick<Etapa, 'inicio' | 'previsaoTermino' | 'dataConclusao'>, hoje: string): SituacaoEtapa {
  if (etapa.dataConclusao) {
    return etapa.previsaoTermino && etapa.dataConclusao > etapa.previsaoTermino ? 'concluida-com-atraso' : 'concluida'
  }
  if (etapa.previsaoTermino && etapa.previsaoTermino < hoje) return 'atrasada'
  if (etapa.inicio && etapa.inicio <= hoje) return 'em-andamento'
  if (etapa.inicio || etapa.previsaoTermino) return 'a-iniciar'
  return 'sem-datas'
}

export const ROTULO_SITUACAO_ETAPA: Record<SituacaoEtapa, string> = {
  concluida: 'Concluída',
  'concluida-com-atraso': 'Concluída com atraso',
  atrasada: 'Atrasada',
  'em-andamento': 'Em andamento',
  'a-iniciar': 'A iniciar',
  'sem-datas': 'Sem datas',
}

const SEM_PERMISSAO = 'Seu perfil não pode fazer esta ação.'

type Contexto = { ok: true; administrador: boolean; confirmado: boolean } | { ok: false; erro: string }

function contexto(base: BaseDados, autorId: string, obraId: string, acao: Acao): Contexto {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario && base.perfis.find((item) => item.id === usuario.perfilId)
  if (!usuario || !perfil || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'etapas', acao)) {
    return { ok: false, erro: SEM_PERMISSAO }
  }
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  return { ok: true, administrador: usuario.administradorGeral, confirmado: Boolean(obra.dataPesosDefinidos) }
}

const SO_ADMINISTRADOR = 'Os pesos desta obra já foram confirmados. Só o administrador geral altera pesos ou muda a lista de etapas.'

/** Se os pesos deixam de somar 100%, a confirmação cai e precisa ser feita de novo. */
function revisarConfirmacao(base: BaseDados, obraId: string): BaseDados {
  const soma = somaDosPesos(etapasDaObra(base, obraId).map((etapa) => etapa.peso))
  if (soma === 100) return base
  return { ...base, obras: base.obras.map((obra) => (obra.id === obraId ? { ...obra, dataPesosDefinidos: null } : obra)) }
}

/** Grava a nova lista de etapas da obra, renumerando a ordem. */
function trocarEtapas(base: BaseDados, obraId: string, lista: Etapa[]): BaseDados {
  const outras = base.etapas.filter((etapa) => etapa.obraId !== obraId)
  return revisarConfirmacao({ ...base, etapas: [...outras, ...lista.map((etapa, indice) => ({ ...etapa, ordem: indice + 1 }))] }, obraId)
}

function lerPeso(texto: string): number | null | 'invalido' {
  const valor = interpretarNumero(texto)
  if (valor === 'invalido' || (valor !== null && (valor < 0 || valor > 100))) return 'invalido'
  return valor === null ? null : Math.round(valor * 100) / 100
}

export function criarEtapasDoModelo(base: BaseDados, autorId: string, obraId: string, relogio: Relogio): Resultado {
  const atual = contexto(base, autorId, obraId, 'lancar')
  if (!atual.ok) return atual
  if (base.obras.find((item) => item.id === obraId)?.status === 'EMPREENDIMENTO FINALIZADO') return { ok: false, erro: 'Empreendimento finalizado: reabra-o para mudar as etapas.' }
  if (etapasDaObra(base, obraId).length) return { ok: false, erro: 'Esta obra já tem etapas.' }
  // Usa o modelo da empresa; sem ele, as etapas fixas do app.
  const modelo = [...(base.modeloEtapas ?? [])].sort((a, b) => a.ordem - b.ordem)
  const itens = modelo.length ? modelo : ETAPAS_MODELO.map((nome, indice) => ({ id: '', nome, ordem: indice + 1, peso: null as number | null, subetapas: [] as string[] }))
  const novas: Etapa[] = itens.map((item, indice) => ({
    id: relogio.novoId(),
    obraId,
    nome: item.nome,
    bloco: '',
    ordem: indice + 1,
    peso: item.peso,
    subetapas: item.subetapas.map((nomeSub) => ({ id: relogio.novoId(), nome: nomeSub })),
    inicio: null,
    previsaoTermino: null,
    dataConclusao: null,
    responsavelId: null,
  }))
  return { ok: true, base: trocarEtapas(base, obraId, novas) }
}

export function salvarEtapa(base: BaseDados, autorId: string, obraId: string, etapaId: string | null, entrada: EntradaEtapa, relogio: Relogio): Resultado {
  const atual = contexto(base, autorId, obraId, 'lancar')
  if (!atual.ok) return atual
  if (base.obras.find((item) => item.id === obraId)?.status === 'EMPREENDIMENTO FINALIZADO') return { ok: false, erro: 'Empreendimento finalizado: reabra-o para mudar as etapas.' }
  const lista = etapasDaObra(base, obraId)
  const existente = etapaId ? lista.find((etapa) => etapa.id === etapaId) : undefined
  if (etapaId && !existente) return { ok: false, erro: 'Etapa não encontrada.' }

  const erros: Record<string, string> = {}
  const blocos = opcoesDeBloco(base.obras.find((obra) => obra.id === obraId)?.estrutura)
  const bloco = entrada.bloco ? textoOficial(blocos, entrada.bloco) ?? (entrada.bloco === existente?.bloco ? entrada.bloco : null) : ''
  if (bloco === null) erros.bloco = 'Escolha um bloco da estrutura da obra.'
  const nome = limparNome(entrada.nome)
  if (!nome) erros.nome = 'Informe o nome da etapa.'
  else if (lista.some((etapa) => etapa.id !== etapaId && etapa.bloco === bloco && semAcento(etapa.nome) === semAcento(nome))) {
    erros.nome = bloco ? 'Este bloco já tem uma etapa com este nome.' : 'Esta obra já tem uma etapa com este nome.'
  }
  const peso = lerPeso(entrada.peso)
  if (peso === 'invalido') erros.peso = 'O peso vai de 0,00 a 100,00.'
  const inicio = interpretarData(entrada.inicio)
  const previsaoTermino = interpretarData(entrada.previsaoTermino)
  const dataConclusao = interpretarData(entrada.dataConclusao)
  if (inicio === 'invalida') erros.inicio = 'Início: use dia/mês/ano.'
  if (previsaoTermino === 'invalida') erros.previsaoTermino = 'Previsão de término: use dia/mês/ano.'
  if (dataConclusao === 'invalida') erros.dataConclusao = 'Conclusão: use dia/mês/ano.'
  if (inicio && inicio !== 'invalida' && previsaoTermino && previsaoTermino !== 'invalida' && previsaoTermino < inicio) {
    erros.previsaoTermino = 'A previsão de término não pode ser antes do início.'
  }
  if (inicio && inicio !== 'invalida' && dataConclusao && dataConclusao !== 'invalida' && dataConclusao < inicio) {
    erros.dataConclusao = 'A conclusão não pode ser antes do início.'
  }
  if (entrada.responsavelId && !base.usuarios.some((usuario) => usuario.id === entrada.responsavelId)) {
    erros.responsavelId = 'Responsável não encontrado.'
  }
  if (Object.keys(erros).length || bloco === null || peso === 'invalido' || inicio === 'invalida' || previsaoTermino === 'invalida' || dataConclusao === 'invalida') {
    return { ok: false, erro: 'Revise a etapa.', erros }
  }
  if (atual.confirmado && !atual.administrador && (!existente || existente.peso !== peso)) {
    return { ok: false, erro: SO_ADMINISTRADOR }
  }
  const somaComEsta = somaDosPesos([...lista.filter((item) => item.id !== etapaId).map((item) => item.peso), peso])
  const excessoDaEtapa = erroDeExcessoDePesos(somaComEsta)
  if (excessoDaEtapa) return { ok: false, erro: excessoDaEtapa, erros: { peso: excessoDaEtapa } }

  const id = existente?.id ?? relogio.novoId()
  const etapa: Etapa = { id, obraId, nome, bloco, ordem: existente?.ordem ?? lista.length + 1, peso, inicio, previsaoTermino, dataConclusao, responsavelId: entrada.responsavelId }
  // As sub-etapas não vêm do formulário da etapa: quem já tinha continua com elas.
  if (existente?.subetapas) etapa.subetapas = existente.subetapas
  const nova = existente ? lista.map((item) => (item.id === id ? etapa : item)) : [...lista, etapa]
  return { ok: true, id, base: trocarEtapas(base, obraId, nova) }
}

export function removerEtapa(base: BaseDados, autorId: string, etapaId: string): Resultado {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  if (base.orcamentos.some((item) => item.etapaId === etapaId)) return { ok: false, erro: 'Esta etapa tem orçamento e não pode ser excluída. Descarte o orçamento em elaboração, ou mantenha a etapa.' }
  if (base.pedidos.some((pedido) => pedido.itens.some((item) => item.destino?.tipo === 'etapa' && item.destino.etapaId === etapaId))) return { ok: false, erro: 'Esta etapa tem pedido de compra e não pode ser excluída. Descarte o pedido em elaboração, ou mantenha a etapa.' }
  const daqui = (item: { etapaId: string | null }) => item.etapaId === etapaId
  const usos = [
    base.despesas.some(daqui) ? 'despesa' : '',
    base.contratosEmpreitada.some(daqui) || base.pagamentosEmpreitada.some(daqui) ? 'contrato de empreitada' : '',
    base.saidasEstoque.some(daqui) ? 'saída de estoque' : '',
  ].filter(Boolean)
  if (usos.length > 0) return { ok: false, erro: `Esta etapa não pode ser excluída: tem ${usos.join(', ')}. Mantenha a etapa, ou mude antes esses lançamentos.` }
  const atual = contexto(base, autorId, etapa.obraId, 'excluir')
  if (!atual.ok) return atual
  if (atual.confirmado && !atual.administrador) return { ok: false, erro: SO_ADMINISTRADOR }
  return { ok: true, base: trocarEtapas(base, etapa.obraId, etapasDaObra(base, etapa.obraId).filter((item) => item.id !== etapaId)) }
}

export function moverEtapa(base: BaseDados, autorId: string, etapaId: string, direcao: -1 | 1): Resultado {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  const atual = contexto(base, autorId, etapa.obraId, 'lancar')
  if (!atual.ok) return atual
  const lista = etapasDaObra(base, etapa.obraId)
  const origem = lista.findIndex((item) => item.id === etapaId)
  const destino = origem + direcao
  if (destino < 0 || destino >= lista.length) return { ok: true, base }
  const nova = [...lista]
  nova[origem] = lista[destino]!
  nova[destino] = lista[origem]!
  return { ok: true, base: trocarEtapas(base, etapa.obraId, nova) }
}

/** Grava os pesos de várias etapas de uma vez. A soma pode ficar incompleta até a confirmação. */
export function salvarPesos(base: BaseDados, autorId: string, obraId: string, pesos: Record<string, string>): Resultado {
  const atual = contexto(base, autorId, obraId, 'lancar')
  if (!atual.ok) return atual
  const erros: Record<string, string> = {}
  const nova = etapasDaObra(base, obraId).map((etapa) => {
    const texto = pesos[etapa.id]
    if (texto === undefined) return etapa
    const peso = lerPeso(texto)
    if (peso === 'invalido') {
      erros[etapa.id] = 'O peso vai de 0,00 a 100,00.'
      return etapa
    }
    return { ...etapa, peso }
  })
  if (Object.keys(erros).length) return { ok: false, erro: 'Revise os pesos.', erros }
  const mudou = nova.some((etapa) => base.etapas.find((item) => item.id === etapa.id)?.peso !== etapa.peso)
  const excesso = erroDeExcessoDePesos(somaDosPesos(nova.map((etapa) => etapa.peso)))
  if (excesso) return { ok: false, erro: excesso }
  if (mudou && atual.confirmado && !atual.administrador) return { ok: false, erro: SO_ADMINISTRADOR }
  return { ok: true, base: trocarEtapas(base, obraId, nova) }
}

export function confirmarPesos(base: BaseDados, autorId: string, obraId: string, relogio: Relogio): Resultado {
  const atual = contexto(base, autorId, obraId, 'aprovar')
  if (!atual.ok) return { ok: false, erro: atual.erro === SEM_PERMISSAO ? 'Seu perfil não pode confirmar os pesos.' : atual.erro }
  const soma = somaDosPesos(etapasDaObra(base, obraId).map((etapa) => etapa.peso))
  if (soma !== 100) return { ok: false, erro: `Os pesos precisam somar 100%. ${textoSomaDosPesos(soma)}` }
  const agora = relogio.agora()
  return { ok: true, base: { ...base, obras: base.obras.map((obra) => (obra.id === obraId ? { ...obra, dataPesosDefinidos: agora } : obra)) } }
}
