import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { separarEmLinhas } from '@/nuvem/mapeamento'
import { salvarAtividade } from '@/domain/atividades'
import { salvarAvanco, semanasAbertas } from '@/domain/avanco'
import { aprovarPedidos, enviarPedido, salvarMaterial, salvarPedido } from '@/domain/pedidos'
import { CONDICOES_INICIAIS, pagamentoDaCondicao } from '@/domain/condicoesPagamento'
import { salvarCategoria, salvarGrupo } from '@/domain/categoriasDespesa'
import { salvarDespesa } from '@/domain/despesas'
import { salvarDiario } from '@/domain/diario'
import { registrarPagamentoEmpreitada, salvarContrato } from '@/domain/empreitadas'
import { concluirObra } from '@/domain/encerramento'
import { estoqueDaObra, registrarSaida } from '@/domain/estoque'
import { confirmarPesos, salvarEtapa } from '@/domain/etapas'
import { estruturaVazia } from '@/domain/estrutura'
import { criarObra, criarUnidade } from '@/domain/operacoes'
import { aprovarOrcamentos, enviarParaAprovacao, salvarOrcamento } from '@/domain/orcamento'
import { registrarRecebimento } from '@/domain/recebimentos'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, ChaveEtapaVenda, Pessoa, Relogio } from '@/domain/tipos'
import { iniciarVenda, proximaEtapa, registrarEtapa, reservarUnidade, salvarLaudo, salvarMatricula, situacaoDaVenda, vendaAtiva } from '@/domain/vendas'
import { etapasAtivas } from '@/domain/empresas'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-28T12:00:00.000Z' }
const HOJE = '2026-12-28'

const parceiro = (id: string, papel: 'MATERIAL' | 'CORRETOR' | 'EMPREITEIRO', nome: string): Pessoa => ({
  id, papeis: [papel], tipoPessoa: 'PF', nome, cpf: '39053344705', razaoSocial: '', nomeFantasia: '', cnpj: '', inscricao: '', contato: '61999990000', pix: '', banco: '', agencia: '', conta: '',
  servicosOuMateriais: '', emiteNf: false, usuarioId: null, ...(papel === 'CORRETOR' ? { comissaoPercentual: 3 } : {}),
})

describe('caminho inteiro: da obra à venda e ao encerramento', () => {
  it('cada passo é aceito e o resultado bate', () => {
    const inicial = criarBaseInicial()
    const admin = inicial.usuarios.find((u) => u.administradorGeral)!.id
    let base: BaseDados = { ...inicial, obras: [], unidades: [], etapas: [], pessoas: [parceiro('forn', 'MATERIAL', 'Depósito Modelo'), parceiro('corr', 'CORRETOR', 'Corretor Modelo'), parceiro('emp', 'EMPREITEIRO', 'Empreiteiro Modelo')] }
    const passo = (nome: string, resultado: Resultado): string => {
      if (!resultado.ok) throw new Error(`${nome}: ${resultado.erro} ${JSON.stringify(resultado.erros ?? {})}`)
      base = resultado.base
      return resultado.id ?? ''
    }

    const obra = passo('obra', criarObra(base, admin, {
      nome: 'Residencial Modelo', endereco: 'Rua A', cidade: 'Luziânia', uf: 'GO', status: 'EM EXECUÇÃO', inicio: '01/10/2026', previsaoTermino: '30/04/2027', dataInicioVendas: '01/11/2026',
      areaTotal: '96,00', capitalInvestido: '300.000,00', engenheiroId: null, observacoes: '', campos: [], estrutura: { ...estruturaVazia(), blocos: [], subsolos: '0', andares: '1', cobertura: false, andaresExtras: [] }, equipeIds: [],
    }, relogio))
    const unidade = (numero: string) => passo(`unidade ${numero}`, criarUnidade(base, admin, obra, { bloco: '', andar: '1º andar', numero, caracteristicas: '2 quartos', area: '48,00', valorPedido: '180.000,00', dataDisponibilidade: '', valoresCampos: [] }, relogio))
    const u1 = unidade('101')
    const u2 = unidade('102')

    const etapa = (nome: string, peso: string) => passo(nome, salvarEtapa(base, admin, obra, null, { nome, bloco: '', peso, inicio: '', previsaoTermino: '', dataConclusao: '', responsavelId: null }, relogio))
    const fundacao = etapa('Fundação', '40')
    const alvenaria = etapa('Alvenaria', '60')
    passo('confirmar pesos', confirmarPesos(base, admin, obra, relogio))

    const cimento = passo('material', salvarMaterial(base, admin, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio))
    const orcamento = passo('orçamento', salvarOrcamento(base, admin, fundacao, 1, { itens: [{ id: 'o1', origem: 'proprio' as never, codigo: null, descricao: 'Cimento', unidade: 'SC', quantidade: 50, mes: null, modo: null, precoSinapi: null, partes: null, precoProprio: 32, tipoCusto: 'material' as never }], empreitadas: [] }, relogio))
    passo('enviar orçamento', enviarParaAprovacao(base, admin, orcamento, relogio))
    passo('aprovar orçamento', aprovarOrcamentos(base, admin, [orcamento], relogio))

    const pedido = passo('pedido', salvarPedido(base, admin, obra, null, { fornecedorId: 'forn', desconto: 0, observacao: '', itens: [{ id: 'i1', materialId: cimento, nome: 'Cimento', unidade: 'SC', quantidade: 50, precoUnitario: 32, destino: { tipo: 'estoque' } }], pagamento: pagamentoDaCondicao(CONDICOES_INICIAIS[0]!, 1600, HOJE, () => 'parcela-1') }, relogio))
    passo('enviar pedido', enviarPedido(base, admin, pedido, relogio))
    passo('aprovar pedido', aprovarPedidos(base, admin, [pedido], relogio))
    const numero = base.pedidos.find((item) => item.id === pedido)!.numero
    passo('receber', registrarRecebimento(base, admin, obra, numero, { documento: 'nota_fiscal', numeroDocumento: '123', data: HOJE, itens: [{ itemId: 'i1', quantidade: 50 }], observacao: '', valorDocumento: 1600 }, relogio))
    passo('saída do estoque', registrarSaida(base, admin, obra, { materialId: cimento, etapaId: fundacao, quantidade: 20, data: HOJE, observacao: '' }, relogio))
    expect(estoqueDaObra(base, obra).saldos.find((item) => item.materialId === cimento)?.quantidade).toBe(30)

    const atividade = passo('atividade', salvarAtividade(base, admin, { nome: 'Alvenaria' }, relogio.novoId))
    base = { ...base, pessoas: base.pessoas.map((pessoa) => (pessoa.id === 'emp' ? { ...pessoa, atividadeIds: [atividade] } : pessoa)) }
    const contrato = passo('empreitada', salvarContrato(base, admin, obra, null, { etapaId: alvenaria, atividadeId: atividade, detalhe: 'Alvenaria dos dois apartamentos', empreiteiroId: 'emp', valor: 8000, data: HOJE, observacao: '', orcamentoEmpreitadaId: null }, relogio))
    passo('pagar empreitada', registrarPagamentoEmpreitada(base, admin, obra, { contratoId: contrato, data: HOJE, valor: 2000, observacao: '' }, relogio))
    const grupo = passo('grupo de despesa', salvarGrupo(base, admin, { nome: 'Contas da obra', uso: 'obra' }, relogio.novoId))
    const categoria = passo('categoria', salvarCategoria(base, admin, { grupoId: grupo, nome: 'Água' }, relogio.novoId))
    passo('despesa', salvarDespesa(base, admin, obra, null, { categoriaId: categoria, descricao: 'Conta de água', valor: 150, data: HOJE, recebedor: 'Saneago', etapaId: fundacao, observacao: '' }, relogio))

    passo('diário', salvarDiario(base, admin, obra, { data: HOJE, climaManha: 'SOL', climaTarde: 'SOL', equipe: [{ funcao: 'Pedreiro', quantidade: '2' }], etapaIds: [fundacao], atividades: 'Concretagem da fundação', ocorrencias: '', fotos: [{ id: 'f1', uri: 'file:///foto.jpg', conteudoBase64: 'AAAA', mime: 'image/jpeg', nomeArquivo: 'foto.jpg', tamanho: 3, legenda: '' } as never] }, HOJE, relogio))
    const semana = semanasAbertas(base, obra, HOJE)[0]!
    passo('avanço', salvarAvanco(base, admin, obra, { semana, percentuais: { [fundacao]: 100, [alvenaria]: 100 }, observacao: '', justificativa: '' }, HOJE, relogio))

    passo('reserva', reservarUnidade(base, admin, u1, { corretorId: 'corr', interessado: 'Cliente Modelo', observacao: '' }, relogio))
    const venda = passo('iniciar venda', iniciarVenda(base, admin, u1, { corretorId: 'corr', interessado: 'Cliente Modelo', observacao: '' }, relogio))
    passo('laudo', salvarLaudo(base, admin, u1, { vistoriaSolicitadaEm: '', guiaPagaEm: '', vistoriaEm: '', acompanhouNome: '', laudoEm: '01/12/2026', observacao: '', anexosNovos: [] } as never, relogio))
    passo('matrícula', salvarMatricula(base, admin, u1, { numero: '123', cartorio: 'Cartório 1', anexosNovos: [] }, relogio))
    let chave: ChaveEtapaVenda | null
    while ((chave = proximaEtapa(base.vendasUnidade.find((item) => item.id === venda)!, etapasAtivas(base)))) {
      passo(`venda: ${chave}`, registrarEtapa(base, admin, venda, {
        chave, data: '28/12/2026', observacao: '',
        ...(chave === 'minuta' ? { valorCaixa: 150000, cliente: { nome: 'Cliente Modelo', cpf: '390.533.447-05', telefone: '(61) 99999-0000', email: '' } } : {}),
      }, relogio))
    }
    expect(situacaoDaVenda(vendaAtiva(base, u1))).toBe('concluida')
    expect(situacaoDaVenda(vendaAtiva(base, u2))).toBe('livre')

    passo('concluir obra', concluirObra(base, admin, obra, HOJE))
    expect(base.obras.find((item) => item.id === obra)?.status).toBe('OBRA CONCLUÍDA')

    // Para o robô do navegador abrir as telas com esta obra pronta.
    if (process.env.SAIDA_DO_FLUXO) writeFileSync(process.env.SAIDA_DO_FLUXO, JSON.stringify({ linhas: separarEmLinhas(base), admin }))
  })
})
