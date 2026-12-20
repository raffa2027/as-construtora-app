import { lembrarEnviado, lerBytesLocais } from '@/dados/arquivos'
import { nomeNoStorage } from '@/dados/arquivosComum'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados } from '@/domain/tipos'
import { enviarBytes } from '@/nuvem/armazenamento'

/** Envia o arquivo ao Storage, se ainda não foi, e devolve a cópia com o caminho da nuvem. Falha com texto claro. */
async function subir<T extends ArquivoRevisao>(arquivo: T, caminho: string): Promise<T> {
  if (arquivo.caminhoRemoto) return arquivo
  const bytes = await lerBytesLocais(arquivo)
  if (!bytes) return arquivo
  const erro = await enviarBytes(caminho, bytes, arquivo.mime)
  if (erro) throw new Error(`Não foi possível enviar o arquivo ${arquivo.nomeArquivo}: ${erro}`)
  lembrarEnviado(caminho, bytes)
  return { ...arquivo, caminhoRemoto: caminho, conteudoBase64: null }
}

/** Antes de gravar os dados, leva para a nuvem as fotos do diário e os arquivos dos documentos que ainda estão só no aparelho. */
export async function enviarArquivosNovos(base: BaseDados): Promise<BaseDados> {
  let mudou = false
  const diarios = []
  for (const diario of base.diarios) {
    const fotos = []
    for (const foto of diario.fotos) {
      const nova = await subir(foto, `obras/${diario.obraId}/diario/${diario.id}/${foto.id}-${nomeNoStorage(foto.nomeArquivo)}`)
      if (nova !== foto) mudou = true
      fotos.push(nova)
    }
    diarios.push(fotos.some((foto, i) => foto !== diario.fotos[i]) ? { ...diario, fotos } : diario)
  }
  const atendimentosPosObra = []
  for (const atendimento of base.atendimentosPosObra) {
    const fotos = []
    for (const foto of atendimento.fotos) {
      const nova = await subir(foto, `obras/${atendimento.obraId}/pos-obra/${atendimento.id}/${foto.id}-${nomeNoStorage(foto.nomeArquivo)}`)
      if (nova !== foto) mudou = true
      fotos.push(nova)
    }
    atendimentosPosObra.push(fotos.some((foto, i) => foto !== atendimento.fotos[i]) ? { ...atendimento, fotos } : atendimento)
  }
  const revisoes = []
  for (const revisao of base.revisoes) {
    const documento = base.documentos.find((item) => item.id === revisao.documentoId)
    if (!documento) {
      revisoes.push(revisao)
      continue
    }
    const pasta = documento.ambito === 'OBRA' && documento.obraId ? `obras/${documento.obraId}/documentos` : 'empresa/documentos'
    const nova = await subir(revisao, `${pasta}/${revisao.id}-${nomeNoStorage(revisao.nomeArquivo)}`)
    if (nova !== revisao) mudou = true
    revisoes.push(nova)
  }
  const recebimentos = []
  for (const registro of base.recebimentos) {
    const anexos = []
    for (const anexo of registro.anexos) {
      const novo = await subir(anexo, `obras/${registro.obraId}/recebimentos/${registro.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    recebimentos.push(anexos.some((anexo, i) => anexo !== registro.anexos[i]) ? { ...registro, anexos } : registro)
  }
  const mensagens = []
  for (const mensagem of base.mensagens) {
    const anexos = []
    for (const anexo of mensagem.anexos) {
      const novo = await subir(anexo, `obras/${mensagem.obraId}/conversas/${mensagem.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    mensagens.push(anexos.some((anexo, i) => anexo !== mensagem.anexos[i]) ? { ...mensagem, anexos } : mensagem)
  }
  const contratosEmpreitada = []
  for (const contrato of base.contratosEmpreitada) {
    const anexos = []
    for (const anexo of contrato.anexos) {
      const novo = await subir(anexo, `obras/${contrato.obraId}/contratos/${contrato.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    contratosEmpreitada.push(anexos.some((anexo, i) => anexo !== contrato.anexos[i]) ? { ...contrato, anexos } : contrato)
  }
  const pagamentosEmpreitada = []
  for (const pagamento of base.pagamentosEmpreitada) {
    const anexos = []
    for (const anexo of pagamento.anexos) {
      const novo = await subir(anexo, `obras/${pagamento.obraId}/pagamentos/${pagamento.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    pagamentosEmpreitada.push(anexos.some((anexo, i) => anexo !== pagamento.anexos[i]) ? { ...pagamento, anexos } : pagamento)
  }
  const despesas = []
  for (const despesa of base.despesas) {
    const anexos = []
    for (const anexo of despesa.anexos) {
      const pasta = despesa.obraId ? `obras/${despesa.obraId}/despesas/${despesa.id}` : `empresa/despesas/${despesa.id}`
      const novo = await subir(anexo, `${pasta}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    despesas.push(anexos.some((anexo, i) => anexo !== despesa.anexos[i]) ? { ...despesa, anexos } : despesa)
  }
  const pagamentosCompra = []
  for (const pagamento of base.pagamentosCompra) {
    const anexos = []
    for (const anexo of pagamento.anexos) {
      const novo = await subir(anexo, `obras/${pagamento.obraId}/pagamentos-compra/${pagamento.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    pagamentosCompra.push(anexos.some((anexo, i) => anexo !== pagamento.anexos[i]) ? { ...pagamento, anexos } : pagamento)
  }
  const laudosUnidade = []
  for (const laudo of base.laudosUnidade) {
    const anexos = []
    for (const anexo of laudo.anexos) {
      const novo = await subir(anexo, `obras/${laudo.obraId}/laudos/${laudo.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    laudosUnidade.push(anexos.some((anexo, i) => anexo !== laudo.anexos[i]) ? { ...laudo, anexos } : laudo)
  }
  const matriculasUnidade = []
  for (const matricula of base.matriculasUnidade) {
    const anexos = []
    for (const anexo of matricula.anexos) {
      const novo = await subir(anexo, `obras/${matricula.obraId}/matriculas/${matricula.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    matriculasUnidade.push(anexos.some((anexo, i) => anexo !== matricula.anexos[i]) ? { ...matricula, anexos } : matricula)
  }
  const vendasUnidade = []
  for (const venda of base.vendasUnidade) {
    const anexos = []
    for (const anexo of venda.anexos) {
      const novo = await subir(anexo, `obras/${venda.obraId}/vendas/${venda.id}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
      if (novo !== anexo) mudou = true
      anexos.push(novo)
    }
    vendasUnidade.push(anexos.some((anexo, i) => anexo !== venda.anexos[i]) ? { ...venda, anexos } : venda)
  }
  // Equipe técnica: o contrato, os pagamentos e as gratificações vão para uma pasta que só o administrador lê.
  const contratosServico = []
  for (const contrato of base.contratosServico) {
    const pasta = `empresa/servico/${contrato.id}`
    const enviar = async (anexos: AnexoRecebimento[], sub: string) => {
      const lista: AnexoRecebimento[] = []
      for (const anexo of anexos) {
        const novo = await subir(anexo, `${pasta}/${sub}/${anexo.id}-${nomeNoStorage(anexo.nomeArquivo)}`)
        if (novo !== anexo) mudou = true
        lista.push(novo)
      }
      return lista
    }
    contratosServico.push({
      ...contrato,
      anexos: await enviar(contrato.anexos, 'contrato'),
      pagamentos: await Promise.all(contrato.pagamentos.map(async (pagamento) => ({ ...pagamento, anexos: await enviar(pagamento.anexos, `pagamentos/${pagamento.id}`) }))),
      gratificacoes: await Promise.all(contrato.gratificacoes.map(async (item) => ({ ...item, anexos: await enviar(item.anexos, `gratificacoes/${item.id}`) }))),
    })
  }
  return mudou ? { ...base, diarios, atendimentosPosObra, revisoes, recebimentos, mensagens, contratosEmpreitada, pagamentosEmpreitada, despesas, contratosServico, pagamentosCompra, laudosUnidade, matriculasUnidade, vendasUnidade } : base
}
