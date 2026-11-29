import { CATEGORIAS } from '@/domain/permissoes'
import { Faixa, Tela } from '@/ui/componentes'

const TEXTOS: Record<string, string> = {
  avisos: 'A central de avisos entra na etapa 6, com os avisos já definidos na spec. Nesta etapa nenhum aviso é gerado, e a contagem da tela inicial fica em zero. E-mail e WhatsApp não entram.',
  compras: 'Compras, NF, recebimento e estoque entram na etapa 3. A permissão deste perfil já pode ser ajustada em Usuários, sem esperar o módulo.',
  financeiro: 'Pagamentos, despesas, desembolso e orçado x realizado entram nas etapas 2 e 4. O app não acessa banco: o pagamento, quando existir, só será registro do que foi feito fora.',
  vendas: 'Vendas por unidade, negociações e comissão entram na etapa 5. O cadastro do apartamento, nesta etapa, já guarda número, andar ou bloco, tipologia, área e valor pedido.',
  contratos: 'A central de contratos entra na etapa 4 e continua visível só para quem tiver essa permissão. No padrão, só o administrador geral.',
  relatorios: 'Fechamento, comparativo e ranking entram na etapa 6. O ranking de parceiros permanece só de quem tiver essa permissão — no padrão, só o administrador geral.',
}

export function ModuloFuturoTela({ modulo }: { modulo: string }) {
  const categoria = CATEGORIAS.find((item) => item.id === modulo)
  const titulo = categoria?.titulo ?? 'Módulo'
  const texto = TEXTOS[modulo] ?? 'Este módulo entra em uma etapa seguinte. A permissão já pode ser configurada, mas a tela ainda não lança dados.'
  return (
    <Tela titulo={titulo} subtitulo={categoria ? `Previsto na etapa ${categoria.etapa}` : undefined}>
      <Faixa texto={texto} />
    </Tela>
  )
}
