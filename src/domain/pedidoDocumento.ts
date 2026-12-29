import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { itensComDesconto, totaisDoPedido } from '@/domain/pedidos'
import { formatarCep, formatarCnpj, formatarCpf } from '@/domain/pessoa'
import { documento, escaparHtml } from '@/domain/relatorioOrcamento'
import type { BaseDados, Empresa, Obra, PedidoCompra } from '@/domain/tipos'

/** O pedido de compra como documento para o fornecedor: quem compra, de quem, onde entregar, os itens e como se paga. */

const juntar = (partes: (string | undefined)[], separador = ' · ') => partes.filter(Boolean).join(separador)

export const enderecoDaEmpresa = (empresa: Empresa): string =>
  juntar([juntar([empresa.logradouro, empresa.numero], ', '), empresa.bairro, juntar([empresa.cidade, empresa.uf], ' - '), empresa.cep ? `CEP ${formatarCep(empresa.cep)}` : ''])

const enderecoDaObra = (obra: Obra): string =>
  juntar([juntar([obra.endereco, obra.numero], ', '), obra.quadra ? `Quadra ${obra.quadra}` : '', obra.lote ? `Lote ${obra.lote}` : '', obra.bairro, juntar([obra.cidade, obra.uf], ' - '), obra.cep ? `CEP ${formatarCep(obra.cep)}` : ''])

export function htmlDoPedido(base: BaseDados, obra: Obra, pedido: PedidoCompra, empresa: Empresa, emitidoEm: string): string {
  const fornecedor = base.pessoas.find((item) => item.id === pedido.fornecedorId)
  const totais = totaisDoPedido(pedido)
  // Depois de aprovado, o combinado ajustado vale mais que o do pedido.
  const pagamento = base.planosPagamentoCompra.find((item) => item.obraId === obra.id && item.numeroPedido === pedido.numero) ?? pedido.pagamento
  const bloco = (titulo: string, linhas: string[]) => `<h3>${titulo}</h3><div>${linhas.filter(Boolean).map(escaparHtml).join('<br>')}</div>`
  const itens = itensComDesconto(pedido).map(({ item, bruto }, indice) => `<tr>
    <td>${indice + 1}</td><td>${escaparHtml(item.nome)}</td>
    <td class="n">${formatarNumero(item.quantidade)} ${escaparHtml(item.unidade.toLowerCase())}</td>
    <td class="n">${formatarMoeda(item.precoUnitario)}</td><td class="n">${formatarMoeda(bruto)}</td>
  </tr>`).join('')
  const linha = (rotulo: string, valor: number, classe = '') => `<tr class="${classe}"><td>${rotulo}</td><td class="n">${formatarMoeda(valor)}</td></tr>`
  const parcelas = (pagamento?.parcelas ?? []).map((parcela) => `<tr><td>${escaparHtml(parcela.rotulo)}</td><td>${parcela.naEntrega ? 'Na entrega' : formatarDataIso(parcela.data)}</td><td class="n">${formatarMoeda(parcela.valor)}</td></tr>`).join('')
  const corpo = `<h1>Pedido de compra nº ${pedido.numero}</h1>
    <div class="sub">${escaparHtml(obra.nome)}${pedido.revisao > 1 ? ` · revisão ${pedido.revisao}` : ''} · emitido em ${formatarDataIso(emitidoEm)}</div>
    ${bloco('Comprador', [empresa.razaoSocial, `CNPJ ${formatarCnpj(empresa.cnpj)}`, enderecoDaEmpresa(empresa)])}
    ${fornecedor ? bloco('Fornecedor', [fornecedor.razaoSocial || fornecedor.nomeFantasia || fornecedor.nome, fornecedor.cnpj ? `CNPJ ${formatarCnpj(fornecedor.cnpj)}` : fornecedor.cpf ? `CPF ${formatarCpf(fornecedor.cpf)}` : '', juntar([fornecedor.contato, fornecedor.email])]) : ''}
    ${bloco('Entregar na obra', [enderecoDaObra(obra) || obra.nome])}
    <h2>Itens</h2>
    <table><thead><tr><th></th><th>Material</th><th class="n">Quantidade</th><th class="n">Preço</th><th class="n">Total</th></tr></thead><tbody>${itens}</tbody></table>
    <table style="width:55%;margin-left:auto">
      ${linha('Valor dos itens', totais.subtotal)}
      ${totais.desconto > 0 ? linha('Desconto', -totais.desconto) : ''}
      ${linha('Total do pedido', totais.total, 'total')}
    </table>
    ${parcelas ? `<h2>Pagamento: ${escaparHtml(pagamento!.condicaoNome)}</h2><table><tbody>${parcelas}</tbody></table>` : ''}
    ${pedido.observacao ? bloco('Observação', [pedido.observacao]) : ''}`
  return documento(base, `Pedido de compra ${pedido.numero}`, corpo)
}
