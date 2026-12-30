import type { Acao, Modulo } from '@/domain/tipos'

export type AjudaDoModulo = {
  texto: string
  /** Só as chaves que mudam alguma coisa, com o que cada uma libera. */
  acoes: Partial<Record<Acao, string>>
}

/**
 * O que a tela de perfis mostra. Módulo fora desta lista ainda não muda nada no aplicativo e fica escondido.
 * Ao criar uma permissão nova, inclua aqui para ela aparecer.
 */
export const AJUDA_PERMISSOES: Partial<Record<Modulo, AjudaDoModulo>> = {
  usuarios: {
    texto: 'Quem entra no aplicativo.',
    acoes: { ver: 'Consultar a lista de pessoas.', lancar: 'Cadastrar pessoas, trocar senhas e mexer nos perfis.', aprovar: 'Liberar ou bloquear a entrada de alguém.', excluir: 'Apagar um usuário.' },
  },
  obras: { texto: 'Nome, endereço e datas da obra.', acoes: { ver: 'Consultar os dados da obra.', lancar: 'Corrigir os dados das obras em que a pessoa atua.' } },
  unidades: { texto: 'Os apartamentos ou casas de cada obra.', acoes: { ver: 'Consultar a lista.', lancar: 'Cadastrar um apartamento e mudar os dados dele, inclusive o preço.' } },
  fornecedores: {
    texto: 'Cadastro de fornecedores, empreiteiros e outros parceiros. Engenheiro e encarregado só o administrador cadastra.',
    acoes: { ver: 'Consultar o cadastro.', lancar: 'Cadastrar um novo ou corrigir os dados.' },
  },
  dados_bancarios: {
    texto: 'Os dados usados para pagar um parceiro: chave Pix, banco, agência e conta. Desligado, a pessoa informa o Pix só quando cadastra um parceiro novo; depois de salvo, o dado fica escondido para ela.',
    acoes: { ver: 'Ver e alterar os dados de parceiros já cadastrados.' },
  },
  notas_pedidos: {
    texto: 'A tela que reúne, com os valores, as notas fiscais e os pedidos recebidos da obra. Desligado, a pessoa continua dando entrada no material pelo pedido.',
    acoes: { ver: 'Abrir a tela. Precisa também ver Pedidos ou Recebimento.' },
  },
  contas_empresa: {
    texto: 'Banco, agência, conta e Pix da sua construtora. Sem esta chave, a pessoa não escolhe a conta nos pagamentos nem põe os dados dela em carnê e contrato.',
    acoes: { ver: 'Ver as contas. Cadastrar e alterar continua só com o administrador.' },
  },
  tipos_documento: { texto: 'Os nomes dos documentos, como Alvará ou Projeto.', acoes: { ver: 'Consultar os nomes.', lancar: 'Criar e alterar nomes de documento.' } },
  equipes: { texto: 'Pedreiros, serventes e equipes.', acoes: { ver: 'Consultar a lista.', lancar: 'Cadastrar e alterar.' } },
  configuracao_empresa: { texto: 'Nome, logomarca e cores da construtora.', acoes: { ver: 'Abrir a tela.', lancar: 'Trocar a logomarca, o nome e as cores.' } },
  obra_concluida: { texto: 'O botão que encerra a construção.', acoes: { aprovar: 'Poder apertar o botão.' } },
  empreendimento_finalizado: { texto: 'O botão que encerra o empreendimento, com tudo vendido e pago. A pessoa precisa também ver Contas a pagar e Vendas, e editar obras.', acoes: { aprovar: 'Finalizar e reabrir o empreendimento.' } },
  documentos_empresa: { texto: 'CNPJ, contrato social e certidões da construtora.', acoes: { ver: 'Abrir os documentos.', lancar: 'Enviar arquivos.', excluir: 'Apagar documentos.' } },
  documentos_obra: { texto: 'Alvará, projetos e matrícula de cada obra.', acoes: { ver: 'Abrir os documentos.', lancar: 'Enviar arquivos.', excluir: 'Apagar documentos.' } },
  etapas: { texto: 'Fundação, alvenaria, telhado e as demais etapas.', acoes: { ver: 'Ver o cronograma.', lancar: 'Criar e mudar etapas.', aprovar: 'Definir quanto cada etapa vale na obra.', excluir: 'Apagar etapas.' } },
  avanco: { texto: 'Quanto a obra andou.', acoes: { ver: 'Acompanhar o andamento.', lancar: 'Informar o percentual feito, como "alvenaria 60%".' } },
  diario: { texto: 'O registro das visitas à obra, com fotos.', acoes: { ver: 'Ler o diário.', lancar: 'Escrever o diário e o pós-obra.' } },
  orcamento: { texto: 'Quanto a obra deve custar.', acoes: { ver: 'Consultar e comparar com o que foi gasto.', lancar: 'Montar o orçamento e enviar.', aprovar: 'Aceitar ou devolver um orçamento.' } },
  pedidos: {
    texto: 'Compras e gastos da obra. É a permissão que mais libera coisas.',
    acoes: { ver: 'Ver pedidos, empreitadas, despesas e pagamentos.', lancar: 'Fazer pedidos e lançamentos.', aprovar: 'Autorizar compras e cuidar dos tipos de material.' },
  },
  recebimento: { texto: 'A conferência do material entregue.', acoes: { ver: 'Consultar o que chegou.', lancar: 'Confirmar a entrega.' } },
  estoque: { texto: 'O material guardado na obra.', acoes: { ver: 'Consultar as quantidades.' } },
  vendas: { texto: 'A venda dos apartamentos.', acoes: { ver: 'Acompanhar as vendas.', lancar: 'Reservar, vender e registrar as etapas.' } },
}

/** As chaves que a tela oferece para um módulo, na ordem de sempre. */
export function acoesNaTela(modulo: Modulo): Acao[] {
  return (['ver', 'lancar', 'aprovar', 'excluir'] as const).filter((acao) => AJUDA_PERMISSOES[modulo]?.acoes[acao])
}
