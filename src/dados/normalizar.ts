import { mesDaDespesa, tituloDaDespesa } from '@/domain/despesas'
import { CONDICOES_INICIAIS } from '@/domain/condicoesPagamento'
import { funcoesPadrao } from '@/domain/equipes'
import { modeloPadrao } from '@/domain/modeloEtapas'
import { avisosPadrao } from '@/domain/avisos'
import { estruturaVazia } from '@/domain/estrutura'
import { completarPermissoes } from '@/domain/permissoes'
import { aparenciaPadrao } from '@/domain/aparencia'
import { logoVazia, type BaseDados, type DestinoPedido } from '@/domain/tipos'

/** Completa o que falta em dados antigos ou parciais, como os que chegam da nuvem. */
export function normalizarBase(lido: BaseDados, primeiraVezComDiario = false): BaseDados {
  return {
    ...lido,
    logo: {
      ...logoVazia(),
      ...lido.logo,
      horizontal: lido.logo?.horizontal ?? null,
      quadrada: lido.logo?.quadrada ?? null,
      horizontalEscura: lido.logo?.horizontalEscura ?? null,
      quadradaEscura: lido.logo?.quadradaEscura ?? null,
    },
    perfis: lido.perfis.map((perfil) => {
      const permissoes = completarPermissoes(perfil.permissoes)
      // Na chegada do diário, o encarregado passa a consultá-lo.
      if (primeiraVezComDiario && perfil.codigo === 'encarregado') permissoes.diario = { ...permissoes.diario, ver: true }
      // Perfil gravado antes desta chave existir: continua vendo as notas como via, até alguém desmarcar.
      if (!perfil.permissoes?.notas_pedidos) permissoes.notas_pedidos = { ...permissoes.notas_pedidos, ver: permissoes.pedidos.ver || permissoes.recebimento.ver }
      return { ...perfil, permissoes }
    }),
    usuarios: lido.usuarios.map((usuario) => ({
      ...usuario,
      foto: usuario.foto ?? null,
      apagarFoto: usuario.apagarFoto ?? false,
      trocaSenhaObrigatoria: usuario.trocaSenhaObrigatoria ?? false,
      bloqueado: usuario.bloqueado ?? false,
      tentativasFalhas: usuario.tentativasFalhas ?? 0,
      bloqueioAte: usuario.bloqueioAte ?? null,
      sessaoVersao: usuario.sessaoVersao ?? 0,
    })),
    obras: (lido.obras ?? []).map((obra) => ({ ...obra, campos: obra.campos ?? [], estrutura: { ...estruturaVazia(), ...obra.estrutura } })),
    unidades: (lido.unidades ?? []).map((unidade) => ({
      ...unidade,
      bloco: unidade.bloco ?? '',
      andar: unidade.andar ?? unidade.andarOuBloco ?? '',
      caracteristicas: unidade.caracteristicas ?? unidade.tipologia ?? '',
      andarOuBloco: unidade.andarOuBloco ?? [unidade.bloco, unidade.andar].filter(Boolean).join(' · '),
      tipologia: unidade.tipologia ?? unidade.caracteristicas ?? '',
      valoresCampos: unidade.valoresCampos ?? [],
    })),
    etapas: (lido.etapas ?? []).map((etapa) => ({ ...etapa, bloco: etapa.bloco ?? '' })),
    avancos: lido.avancos ?? [],
    diarios: lido.diarios ?? [],
    entradasEstoque: lido.entradasEstoque ?? [],
    atendimentosPosObra: (lido.atendimentosPosObra ?? []).map((item) => ({ ...item, fotos: item.fotos ?? [] })),
    avisos: {
      regras: { ...avisosPadrao().regras, ...lido.avisos?.regras },
      horasPorUsuario: lido.avisos?.horasPorUsuario ?? {},
    },
    funcoesEquipe: lido.funcoesEquipe ?? funcoesPadrao(),
    modeloEtapas: lido.modeloEtapas ?? modeloPadrao(),
    orcamentos: lido.orcamentos ?? [],
    materiais: lido.materiais ?? [],
    tiposMaterial: lido.tiposMaterial ?? [],
    recebimentos: (lido.recebimentos ?? []).map((registro) => ({ ...registro, anexos: registro.anexos ?? [] })),
    saidasEstoque: lido.saidasEstoque ?? [],
    alteracoesParceiro: lido.alteracoesParceiro ?? [],
    gruposDespesa: lido.gruposDespesa ?? [],
    categoriasDespesa: lido.categoriasDespesa ?? [],
    // O texto das despesas lançadas com mês de referência é remontado, para sair sempre no padrão atual ("Categoria · referência mês de ano").
    despesas: (lido.despesas ?? []).map((item) => {
      const categoria = (lido.categoriasDespesa ?? []).find((outra) => outra.id === item.categoriaId)
      const descricao = item.detalhe !== undefined && categoria ? tituloDaDespesa(categoria.nome, mesDaDespesa(item), item.detalhe) : item.descricao
      return { ...item, descricao, anexos: item.anexos ?? [] }
    }),
    atividadesEmpreitada: lido.atividadesEmpreitada ?? [],
    contratosEmpreitada: (lido.contratosEmpreitada ?? []).map((item) => ({ ...item, atividadeId: item.atividadeId ?? null, detalhe: item.detalhe ?? '', dataFim: item.dataFim ?? null, concluidaEm: item.concluidaEm ?? null, concluidaPorNome: item.concluidaPorNome ?? null, avisos: item.avisos ?? [], parcelas: item.parcelas ?? [] })),
    // Pagamentos da primeira versão (presos a empreitada do orçamento, sem contrato) não valem mais.
    pagamentosCompra: (lido.pagamentosCompra ?? []).map((item) => ({ ...item, anexos: item.anexos ?? [] })),
    condicoesPagamento: lido.condicoesPagamento ?? CONDICOES_INICIAIS,
    contasRecorrentes: lido.contasRecorrentes ?? [],
    dadosFiscaisObra: lido.dadosFiscaisObra ?? [],
    matriculasUnidade: (lido.matriculasUnidade ?? []).map((item) => ({ ...item, anexos: item.anexos ?? [] })),
    empresas: (lido.empresas ?? []).map((item) => ({ ...item, contas: item.contas ?? [] })),
    configuracoesVendas: lido.configuracoesVendas ?? [],
    laudosUnidade: (lido.laudosUnidade ?? []).map((item) => ({ ...item, anexos: item.anexos ?? [] })),
    vendasUnidade: (lido.vendasUnidade ?? []).map((item) => ({ ...item, etapas: item.etapas ?? [], anexos: item.anexos ?? [], comissaoExtra: item.comissaoExtra ?? 0 })),
    mensagens: (lido.mensagens ?? []).map((item) => ({ ...item, anexos: item.anexos ?? [], participantes: item.participantes ?? [] })),
    mensagensApagadas: (lido.mensagensApagadas ?? []).map((item) => ({ ...item, anexos: item.anexos ?? [] })),
    leiturasConversa: lido.leiturasConversa ?? [],
    planosPagamentoCompra: lido.planosPagamentoCompra ?? [],
    contratosServico: (lido.contratosServico ?? []).map((item) => ({
      ...item,
      anexos: item.anexos ?? [],
      parcelas: item.parcelas ?? [],
      pagamentos: (item.pagamentos ?? []).map((pagamento) => ({ ...pagamento, anexos: pagamento.anexos ?? [] })),
      gratificacoes: (item.gratificacoes ?? []).map((gratificacao) => ({ ...gratificacao, anexos: gratificacao.anexos ?? [] })),
    })),
    pagamentosEmpreitada: (lido.pagamentosEmpreitada ?? []).filter((item) => Boolean(item.contratoId)).map((item) => ({ ...item, anexos: item.anexos ?? [] })),
    // O destino era do pedido inteiro; agora é de cada item. Pedidos antigos passam o destino para os itens.
    pedidos: (lido.pedidos ?? []).map((pedido) => {
      const { destino: antigo, ...resto } = pedido as typeof pedido & { destino?: DestinoPedido | null }
      return { ...resto, observacao: pedido.observacao ?? '', desconto: pedido.desconto ?? 0, itens: pedido.itens.map((item) => ({ ...item, destino: item.destino ?? antigo ?? null })) }
    }),
    tiposDocumento: (lido.tiposDocumento ?? []).map((tipo) => ({ ...tipo, porUnidade: tipo.porUnidade ?? false })),
    documentos: (lido.documentos ?? []).map((documento) => ({ ...documento, unidadeId: documento.unidadeId ?? null })),
    pessoas: (lido.pessoas ?? []).map((pessoa) => ({ ...pessoa, papeis: pessoa.papeis ?? [] })),
    revisoes: (lido.revisoes ?? []).map((revisao) => ({
      ...revisao,
      excluida: revisao.excluida ?? false,
      excluidaEm: revisao.excluidaEm ?? null,
      excluidaPorId: revisao.excluidaPorId ?? null,
      excluidaPorNome: revisao.excluidaPorNome ?? null,
      motivoExclusao: revisao.motivoExclusao ?? null,
    })),
    eventosAcesso: lido.eventosAcesso ?? [],
    recuperacoesEmail: lido.recuperacoesEmail ?? [],
    aparencia: { ...aparenciaPadrao(), ...lido.aparencia },
    configuracao: lido.configuracao ?? { recuperacaoEmailLigada: false, doisFatoresMasterAtivo: false },
  }
}
