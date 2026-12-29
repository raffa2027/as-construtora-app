import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { etapasDaObra } from '@/domain/etapas'
import { marcaDoPdf } from '@/domain/marcaPdf'
import { ROTULO_CLIMA } from '@/domain/diario'
import { tituloDoPedido } from '@/domain/pedidos'
import { custoDoAtendimento, ROTULO_SITUACAO_ATENDIMENTO } from '@/domain/posObra'
import { documento, escaparHtml } from '@/domain/relatorioOrcamento'
import type { BaseDados, FotoDiario } from '@/domain/tipos'

const ESTILO_EXTRA = `<style>
.cab { display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; } .cab img { height:46px; }
.dado { display:flex; gap:8px; margin:3px 0; font-size:11px; } .dado b { width:70px; color:#555; flex:none; }
.texto { margin:3px 0 8px; font-size:11px; white-space:pre-wrap; }
.fotos { display:flex; flex-wrap:wrap; gap:8px; margin-top:6px; } .foto { width:31%; page-break-inside:avoid; } .foto img { width:100%; height:120px; object-fit:cover; border-radius:4px; border:1px solid #ccc; }
.foto div { font-size:9px; color:#555; margin-top:2px; }
.selo { display:inline-block; padding:1px 8px; border-radius:8px; font-size:10px; font-weight:700; background:#eee; }
</style>`

function blocoDeFotos(fotos: FotoDiario[], imagens: (string | null)[] | undefined): string {
  if (!fotos.length) return ''
  const itens = fotos.map((foto, indice) => {
    const imagem = imagens?.[indice]
    const legenda = foto.legenda ? escaparHtml(foto.legenda) : `Foto ${indice + 1}`
    return `<div class="foto">${imagem ? `<img src="${imagem}" alt="${legenda}"/>` : '<div style="height:120px;background:#eee;border-radius:4px"></div>'}<div>${legenda}</div></div>`
  }).join('')
  return `<h2>Fotos (${fotos.length})</h2><div class="fotos">${itens}</div>`
}

function blocoDeCusto(base: BaseDados, obraId: string, atendimentoId: string): string {
  const custo = custoDoAtendimento(base, obraId, atendimentoId)
  if (custo.total <= 0) return ''
  const linhas = [
    ...custo.despesas.map((item) => `<tr><td>${formatarDataIso(item.data)}</td><td>${escaparHtml(item.descricao)}</td><td style="text-align:right">${formatarMoeda(item.valor)}</td></tr>`),
    ...custo.pedidos.map((item) => `<tr><td></td><td>Material · ${tituloDoPedido(item.numero)}</td><td style="text-align:right">${formatarMoeda(item.valor)}</td></tr>`),
  ].join('')
  return `<h2>Custo do atendimento</h2><table>${linhas}<tr class="total"><td colspan="2">Total</td><td style="text-align:right">${formatarMoeda(custo.total)}</td></tr></table>`
}

function cabecalho(base: BaseDados, titulo: string, subtitulo: string): string {
  return `${ESTILO_EXTRA}<div class="cab"><div><h1>${escaparHtml(titulo)}</h1><div class="sub">${escaparHtml(subtitulo)}</div></div>${marcaDoPdf(base, '46px')}</div>`
}

const dado = (rotulo: string, valor: string) => (valor ? `<div class="dado"><b>${rotulo}</b><span>${escaparHtml(valor)}</span></div>` : '')
const texto = (titulo: string, valor: string) => (valor ? `<h2>${titulo}</h2><div class="texto">${escaparHtml(valor)}</div>` : '')

/** Diário de obra de um dia. `imagens` traz uma foto embutida por foto do diário, na mesma ordem (nulo quando não deu para ler). */
export function diarioEmHtml(base: BaseDados, obraId: string, diarioId: string, imagens?: (string | null)[]): string | null {
  const obra = base.obras.find((item) => item.id === obraId)
  const diario = base.diarios.find((item) => item.id === diarioId && item.obraId === obraId)
  if (!obra || !diario) return null
  const etapas = etapasDaObra(base, obraId).filter((etapa) => diario.etapaIds.includes(etapa.id)).map((etapa) => etapa.nome).join(', ')
  const equipe = diario.equipe.map((item) => `${item.funcao} ${item.quantidade}`).join(' · ')
  const corpo = `${cabecalho(base, 'Diário de obra', `${obra.nome} · ${formatarDataIso(diario.data)} · por ${diario.autorNome}`)}
    ${dado('Clima', `Manhã ${ROTULO_CLIMA[diario.climaManha]} · Tarde ${ROTULO_CLIMA[diario.climaTarde]}`)}
    ${dado('Equipe', equipe)}${dado('Etapas', etapas)}
    ${dado('Visita', diario.visita ? 'Conta como visita' : 'Não conta como visita')}${diario.comAtraso ? dado('Registro', 'Lançado com atraso') : ''}
    ${texto('Atividades', diario.atividades)}${texto('Ocorrências', diario.ocorrencias)}
    ${blocoDeFotos(diario.fotos, imagens)}`
  return documento(base, `Diário de obra - ${obra.nome} - ${formatarDataIso(diario.data)}`, corpo)
}

/** Atendimento de pós-obra, com as fotos em miniatura. */
export function atendimentoEmHtml(base: BaseDados, obraId: string, atendimentoId: string, imagens?: (string | null)[]): string | null {
  const obra = base.obras.find((item) => item.id === obraId)
  const atendimento = base.atendimentosPosObra.find((item) => item.id === atendimentoId && item.obraId === obraId)
  if (!obra || !atendimento) return null
  const corpo = `${cabecalho(base, 'Atendimento de pós-obra', `${obra.nome} · ${formatarDataIso(atendimento.data)}`)}
    ${dado('Local', atendimento.local)}
    <div class="dado"><b>Situação</b><span class="selo">${ROTULO_SITUACAO_ATENDIMENTO[atendimento.situacao]}</span></div>
    ${dado('Quem fez', atendimento.quemFez)}${dado('Registrado', `por ${atendimento.autorNome}`)}
    ${texto('O que foi pedido', atendimento.pedido)}${texto('O que foi feito', atendimento.feito)}
    ${blocoDeCusto(base, obraId, atendimento.id)}
    ${blocoDeFotos(atendimento.fotos, imagens)}`
  return documento(base, `Pós-obra - ${obra.nome} - ${atendimento.local}`, corpo)
}
