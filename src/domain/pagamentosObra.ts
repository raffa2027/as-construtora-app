import { nomeDaPessoa } from '@/domain/pedidos'
import type { AnexoRecebimento, BaseDados } from '@/domain/tipos'

/** Um pagamento da obra, para a tela de consulta. Hoje só mão de obra; o material entra quando o pagamento dele existir. */
export type LinhaDePagamento = {
  id: string
  tipo: 'mao_de_obra'
  contratoId: string
  etapaId: string
  etapa: string
  /** Para quem foi pago. */
  para: string
  atividade: string
  /** "Sinal", "Parcela 2" ou "Pagamento avulso". */
  parcela: string
  data: string
  valor: number
  anexos: AnexoRecebimento[]
}

export function pagamentosDaObra(base: BaseDados, obraId: string): LinhaDePagamento[] {
  const linhas: LinhaDePagamento[] = []
  for (const pagamento of base.pagamentosEmpreitada.filter((item) => item.obraId === obraId)) {
    const contrato = base.contratosEmpreitada.find((item) => item.id === pagamento.contratoId)
    if (!contrato) continue
    const pessoa = base.pessoas.find((item) => item.id === contrato.empreiteiroId)
    linhas.push({
      id: pagamento.id, tipo: 'mao_de_obra', contratoId: contrato.id, etapaId: pagamento.etapaId, etapa: base.etapas.find((item) => item.id === pagamento.etapaId)?.nome ?? '',
      para: pessoa ? nomeDaPessoa(pessoa) : '', atividade: contrato.atividade, parcela: contrato.parcelas.find((item) => item.id === pagamento.parcelaId)?.rotulo ?? 'Pagamento avulso',
      data: pagamento.data, valor: pagamento.valor, anexos: pagamento.anexos,
    })
  }
  return linhas.sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id))
}

export type FiltroDePagamentos = { comprovante: 'todos' | 'com' | 'sem'; busca: string; etapaId: string; de: string; ate: string }

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')

export function filtrarPagamentos(linhas: LinhaDePagamento[], filtro: FiltroDePagamentos): LinhaDePagamento[] {
  const palavras = semAcento(filtro.busca).split(/\s+/).filter(Boolean)
  return linhas.filter((linha) => {
    if (filtro.comprovante === 'com' && linha.anexos.length === 0) return false
    if (filtro.comprovante === 'sem' && linha.anexos.length > 0) return false
    if (filtro.etapaId && linha.etapaId !== filtro.etapaId) return false
    if (filtro.de && linha.data < filtro.de) return false
    if (filtro.ate && linha.data > filtro.ate) return false
    const texto = semAcento([linha.para, linha.atividade, linha.parcela, linha.etapa, 'mao de obra empreitada'].join(' '))
    return palavras.every((palavra) => texto.includes(palavra))
  })
}
