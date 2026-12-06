import { inicioDaSemana, salvarAvanco, somarDias } from '@/domain/avanco'
import { formatarDataIso } from '@/domain/datas'
import { confirmarPesos, criarEtapasDoModelo, etapasDaObra, salvarPesos, sugerirPesos } from '@/domain/etapas'
import { criarObra, type Resultado } from '@/domain/operacoes'
import type { BaseDados, Relogio } from '@/domain/tipos'

const MARCA = '(teste)'

/** Obras de teste já criadas neste banco. */
export function obrasDeTeste(base: BaseDados): number {
  return base.obras.filter((obra) => obra.nome.includes(MARCA)).length
}

/**
 * Cria duas obras fictícias, com etapas, pesos e avanço, para testar sem digitar tudo:
 * uma com etapas abaixo de 100% (o botão Concluir obra deve recusar) e outra com tudo em 100%.
 * Os engenheiros cadastrados passam a atuar nas duas. Só o administrador geral usa.
 */
export function criarObrasDeTeste(base: BaseDados, autorId: string, hoje: string, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor?.administradorGeral) return { ok: false, erro: 'Só o administrador geral cria dados de teste.' }
  if (obrasDeTeste(base) > 0) return { ok: false, erro: 'Os dados de teste já foram criados.' }
  const engenheiros = base.usuarios.filter((usuario) => base.perfis.find((perfil) => perfil.id === usuario.perfilId)?.codigo === 'engenheiro')
  let atual = base
  const aplicar = (resultado: Resultado): string | null => {
    if (!resultado.ok) return resultado.erro
    atual = resultado.base
    return null
  }

  const modelos = [
    { nome: `Residencial Modelo ${MARCA}`, cidade: 'Goiânia', percentual: (nome: string) => (nome === 'Pintura' ? 60 : nome === 'Limpeza e entrega' ? 0 : 100) },
    { nome: `Edifício Completo ${MARCA}`, cidade: 'Aparecida de Goiânia', percentual: () => 100 },
  ]
  for (const modelo of modelos) {
    const criada = criarObra(atual, autorId, {
      nome: modelo.nome,
      endereco: 'Rua Fictícia, 100',
      cidade: modelo.cidade,
      uf: 'GO',
      status: 'EM EXECUÇÃO',
      inicio: formatarDataIso(somarDias(hoje, -120)),
      previsaoTermino: formatarDataIso(somarDias(hoje, 60)),
      dataInicioVendas: '',
      areaTotal: '1.200,00',
      capitalInvestido: '2.500.000,00',
      engenheiroId: null,
      observacoes: 'Obra fictícia, criada só para testar o aplicativo.',
      campos: [],
      estrutura: { blocos: ['A'], subsolos: '0', andares: '4', cobertura: false, andaresExtras: [] },
      equipeIds: engenheiros.map((usuario) => usuario.id),
    }, relogio)
    const falhaObra = aplicar(criada)
    if (falhaObra || !criada.ok || !criada.id) return { ok: false, erro: falhaObra ?? 'Não foi possível criar a obra de teste.' }
    const obraId = criada.id

    let falha = aplicar(criarEtapasDoModelo(atual, autorId, obraId, relogio))
    if (falha) return { ok: false, erro: falha }
    const etapas = etapasDaObra(atual, obraId)
    const sugestoes = sugerirPesos(etapas)
    falha = aplicar(salvarPesos(atual, autorId, obraId, Object.fromEntries(etapas.map((etapa) => [etapa.id, String(sugestoes[etapa.id] ?? 0).replace('.', ',')]))))
    if (falha) return { ok: false, erro: falha }
    falha = aplicar(confirmarPesos(atual, autorId, obraId, relogio))
    if (falha) return { ok: false, erro: falha }
    falha = aplicar(salvarAvanco(atual, autorId, obraId, {
      semana: inicioDaSemana(hoje),
      percentuais: Object.fromEntries(etapas.map((etapa) => [etapa.id, modelo.percentual(etapa.nome)])),
      observacao: 'Avanço fictício de teste.',
      justificativa: '',
    }, hoje, relogio))
    if (falha) return { ok: false, erro: falha }
  }
  return { ok: true, base: atual }
}
