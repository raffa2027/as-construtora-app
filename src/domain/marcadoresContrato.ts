/** Marcadores que o modelo aceita, com o que cada um vira. Aparecem na tela de edição. */
export const MARCADORES_DO_CONTRATO: { marcador: string; descricao: string }[] = [
  { marcador: 'DEVEDOR', descricao: 'A palavra DEVEDOR (vale para um ou dois compradores).' },
  { marcador: 'TITULO_DOS_DEVEDORES', descricao: 'DEVEDOR, ou DEVEDORES se forem dois. Para o cabeçalho da qualificação.' },
  { marcador: 'DEVEDORES', descricao: 'Qualificação completa de cada comprador (nome, estado civil, profissão, CI, CPF e endereço).' },
  { marcador: 'CREDOR', descricao: 'A empresa responsável pela obra: razão social, CNPJ e endereço da sede.' },
  { marcador: 'VALOR_TOTAL', descricao: 'O valor da dívida, em números e por extenso.' },
  { marcador: 'QUANTIDADE_DE_PARCELAS', descricao: 'Quantas parcelas.' },
  { marcador: 'PRIMEIRO_VENCIMENTO', descricao: 'Data do vencimento da primeira parcela.' },
  { marcador: 'TABELA_DE_PARCELAS', descricao: 'Tabela com número, vencimento e valor de cada parcela.' },
  { marcador: 'IMOVEL', descricao: 'O apartamento e o endereço da obra.' },
  { marcador: 'MATRICULA', descricao: 'Número da matrícula do imóvel.' },
  { marcador: 'CARTORIO', descricao: 'Cartório da matrícula.' },
  { marcador: 'MULTA', descricao: 'Percentual da multa por atraso.' },
  { marcador: 'JUROS', descricao: 'Percentual dos juros ao mês.' },
  { marcador: 'HONORARIOS', descricao: 'Percentual dos honorários de advogado (das configurações de vendas).' },
  { marcador: 'COMARCA', descricao: 'A comarca do foro (da obra, ou a padrão das configurações).' },
  { marcador: 'CIDADE_E_DATA', descricao: 'Cidade da obra e a data de hoje por extenso.' },
  { marcador: 'DADOS_PARA_PAGAMENTO', descricao: 'Favorecido, banco, agência, conta e PIX da conta escolhida no valor extra. Não vem no modelo padrão.' },
  { marcador: 'ASSINATURAS', descricao: 'Os campos de assinatura do credor, dos devedores e das duas testemunhas.' },
]

/** Marcadores {{X}} do texto que o app não conhece (provável erro de digitação). */
export function marcadoresDesconhecidos(texto: string, lista: { marcador: string }[] = MARCADORES_DO_CONTRATO): string[] {
  const conhecidos = new Set(lista.map((item) => item.marcador))
  const achados = [...texto.matchAll(/\{\{\s*([A-Za-z_]+)\s*\}\}/g)].map((m) => m[1]!)
  return [...new Set(achados.filter((nome) => !conhecidos.has(nome)))]
}


/** Marcadores do modelo da nota promissória. */
export const MARCADORES_DA_PROMISSORIA: { marcador: string; descricao: string }[] = [
  { marcador: 'NUMERO', descricao: 'Número da nota: parcela e total, como 3/20.' },
  { marcador: 'VENCIMENTO', descricao: 'Data do vencimento da parcela.' },
  { marcador: 'VALOR_NUMERICO', descricao: 'O valor em números, como R$ 250,00.' },
  { marcador: 'VALOR', descricao: 'O valor em números e por extenso.' },
  { marcador: 'CREDOR', descricao: 'A empresa que recebe: razão social e CNPJ.' },
  { marcador: 'EMITENTES', descricao: 'Quem emite a nota: nome, CPF e endereço de cada comprador.' },
  { marcador: 'PRACA', descricao: 'A praça de pagamento: a comarca da obra.' },
  { marcador: 'CIDADE_E_DATA', descricao: 'Cidade da obra e a data da assinatura, por extenso.' },
  { marcador: 'ASSINATURAS', descricao: 'A linha de assinatura de cada emitente.' },
]
