import { grupoDaObra, nomeCurtoDaEmpresa } from '@/domain/empresaEscolhida'
import { rotuloDaConta } from '@/domain/empresas'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, ContaPagadora } from '@/domain/tipos'

/** De qual conta bancária saiu cada pagamento. Só para consulta: o app não faz saldo nem conciliação. */

export type AlvoDoPagamento = 'despesa' | 'reembolso' | 'empreitada' | 'compra' | 'servico' | 'gratificacao'

/**
 * As contas que podem ter pago: as da empresa da obra (na filial do RET, as da matriz; na SPE, as dela).
 * A despesa sem obra ainda não tem empresa, então vale a conta de qualquer uma.
 */
export function contasParaPagar(base: Pick<BaseDados, 'empresas' | 'obras'>, obraId: string | null): { valor: string; rotulo: string }[] {
  if (obraId) {
    const obra = base.obras.find((item) => item.id === obraId)
    const empresa = obra ? base.empresas.find((item) => item.id === grupoDaObra(base, obra)) : undefined
    return (empresa?.contas ?? []).map((conta) => ({ valor: conta.id, rotulo: rotuloDaConta(conta) }))
  }
  return base.empresas
    .filter((empresa) => !empresa.inativa && empresa.tipo !== 'FILIAL_RET')
    .flatMap((empresa) => empresa.contas.map((conta) => ({ valor: conta.id, rotulo: `${nomeCurtoDaEmpresa(empresa)} · ${rotuloDaConta(conta)}` })))
}

/** Grava a conta no registro. Com uma conta só, ela vale sem ninguém escolher. Sem conta cadastrada, nada muda. */
function marcar<T extends ContaPagadora>(registro: T, opcoes: { valor: string; rotulo: string }[], contaId: string | null): T {
  if (opcoes.length === 0 || (contaId && contaId === registro.contaPagaId)) return registro
  const escolhida = opcoes.find((item) => item.valor === contaId) ?? (opcoes.length === 1 ? opcoes[0] : undefined)
  const { contaPagaId: _id, contaPaga: _nome, ...resto } = registro
  return (escolhida ? { ...resto, contaPagaId: escolhida.valor, contaPaga: escolhida.rotulo } : resto) as T
}

/** Completa o pagamento que acabou de ser lançado (ou corrigido) com a conta que pagou. */
export function comContaPagadora(resultado: Resultado, alvo: AlvoDoPagamento, obraId: string | null, contaId: string | null): Resultado {
  if (!resultado.ok || !resultado.id) return resultado
  const { base, id } = resultado
  const opcoes = contasParaPagar(base, obraId)
  const trocar = <T extends ContaPagadora & { id: string }>(lista: T[]) => lista.map((item) => (item.id === id ? marcar(item, opcoes, contaId) : item))
  const nova: BaseDados =
    alvo === 'despesa' ? { ...base, despesas: trocar(base.despesas) }
    : alvo === 'reembolso' ? { ...base, despesas: base.despesas.map((item) => (item.id === id && item.reembolso ? { ...item, reembolso: marcar(item.reembolso, opcoes, contaId) } : item)) }
    : alvo === 'empreitada' ? { ...base, pagamentosEmpreitada: trocar(base.pagamentosEmpreitada) }
    : alvo === 'compra' ? { ...base, pagamentosCompra: trocar(base.pagamentosCompra) }
    : alvo === 'servico' ? { ...base, contratosServico: base.contratosServico.map((contrato) => ({ ...contrato, pagamentos: trocar(contrato.pagamentos) })) }
    : { ...base, contratosServico: base.contratosServico.map((contrato) => ({ ...contrato, gratificacoes: trocar(contrato.gratificacoes) })) }
  return { ...resultado, base: nova }
}

export const alvoDaChave = (chave: string): AlvoDoPagamento => (chave.startsWith('servico-') ? 'servico' : chave.startsWith('empreitada-') ? 'empreitada' : 'compra')
