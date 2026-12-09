import { useRouter } from 'expo-router'
import { useState } from 'react'
import { hojeLocal } from '@/telas/hoje'
import { StyleSheet, View } from 'react-native'
import { compartilharTexto, gerarPdf } from '@/dados/pdf'
import { formatarMoeda, formatarNumero } from '@/domain/datas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { relogioReal } from '@/domain/operacoes'
import {
  criarComplemento, etapaCompleta, type EtapaCompleta, gruposDaEtapa, orcamentosParaAprovar, podeEditarOrcamento, podeVerOrcamento, precoDoItem, resumoDaObra, ROTULO_SITUACAO,
  tituloDoOrcamento, totaisDoOrcamento, totalDoItem,
} from '@/domain/orcamento'
import { obrasVisiveis } from '@/domain/permissoes'
import { htmlDaEtapa, htmlDaObra, textoDaEtapa, textoDaObra } from '@/domain/relatorioOrcamento'
import type { BaseDados, ItemOrcamento } from '@/domain/tipos'
import { TOM_DA_SITUACAO } from '@/telas/OrcamentoEditor'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Cartao, Faixa, Interruptor, SemPermissao, Tela } from '@/ui/componentes'
import { Etiqueta } from '@/ui/lista'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

function textoDoItem(item: ItemOrcamento): string {
  if (item.origem === 'proprio') return 'Item próprio'
  if (item.origem === 'insumo') return 'Insumo SINAPI'
  return item.modo === 'com_mao_de_obra' ? 'SINAPI · com mão de obra' : 'SINAPI · sem mão de obra'
}

/** Orçamento da obra: uma linha por etapa, com a situação e o total aprovado. */
export function OrcamentoDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  const resumo = resumoDaObra(base, obraId)
  const aAprovar = orcamentosParaAprovar(base, usuario.id).filter((item) => item.obraId === obraId).length
  return (
    <Tela
      titulo="Orçamentos"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={{ gap: 12 }}>
        <View style={estilos.cartao}>
          <Text style={estilos.destaque}>{formatarMoeda(resumo.totalAprovado)}</Text>
          <Text style={estilos.detalhe}>Total aprovado · {resumo.etapasOrcadas} de {resumo.etapasTotal} {resumo.etapasTotal === 1 ? 'etapa orçada' : 'etapas orçadas'}</Text>
          {resumo.totalEmAndamento > 0 ? <Text style={estilos.detalhe}>Mais {formatarMoeda(resumo.totalEmAndamento)} em andamento, ainda sem valer.</Text> : null}
        </View>
        {aAprovar > 0 ? (
          <>
            <Faixa tom="info" texto={`${aAprovar} ${aAprovar === 1 ? 'orçamento aguarda' : 'orçamentos aguardam'} a sua aprovação nesta obra.`} />
            <Botao rotulo="Ver os orçamentos a aprovar" onPress={() => router.push('/orcamentos/aprovar')} testID="ir-aprovar" />
          </>
        ) : null}
        {resumo.etapasOrcadas > 0 ? <Botao rotulo="Ver o orçamento completo da obra" variante="secundario" onPress={() => router.push(`/andamento/${obraId}/orcamento/completa`)} testID="ver-obra-completa" /> : null}
        {resumo.etapasTotal === 0 ? <Faixa texto="Esta obra ainda não tem etapas. Cadastre as etapas em Cronograma e etapas para orçar." /> : null}
        {resumo.etapas.map((item) => {
          const orcamentos = item.grupos.length
          const detalhe = [
            ROTULO_SITUACAO[item.situacao],
            orcamentos > 1 ? `${orcamentos} orçamentos` : '',
            item.totalEmAndamento > 0 ? `${formatarMoeda(item.totalEmAndamento)} em andamento` : '',
          ].filter(Boolean).join(' · ')
          return (
            <Cartao
              key={item.etapa.id}
              titulo={item.etapa.nome}
              detalhe={detalhe}
              extra={item.totalAprovado > 0 ? formatarMoeda(item.totalAprovado) : 'Abrir'}
              onPress={() => router.push(`/andamento/${obraId}/orcamento/${item.etapa.id}`)}
              testID={`orcamento-etapa-${item.etapa.id}`}
            />
          )
        })}
      </View>
    </Tela>
  )
}

/** Os orçamentos de uma etapa: o original e os complementos, com a situação de cada um. */
export function OrcamentoDaEtapa({ obraId, etapaId }: { obraId: string; etapaId: string }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  if (!base || !usuario) return null
  const etapa = base.etapas.find((item) => item.id === etapaId && item.obraId === obraId)
  if (!etapa) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Etapa não encontrada." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  const podeEditar = podeEditarOrcamento(base, usuario.id, obraId)
  const grupos = gruposDaEtapa(base, etapaId)
  const algumAprovado = grupos.some((item) => item.vigente)

  async function complementar() {
    const resultado = criarComplemento(base!, usuario!.id, etapaId, relogio)
    await formulario.executar(resultado, 'ficar')
    if (resultado.ok) {
      const criado = resultado.base.orcamentos.find((item) => item.id === resultado.id)
      if (criado) router.push(`/andamento/${obraId}/orcamento/${etapaId}/${criado.numero}`)
    }
  }

  return (
    <Tela titulo={etapa.nome} subtitulo="Orçamento da etapa">
      <View style={{ gap: 12 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {grupos.length === 0 ? (
          <>
            <Faixa texto="Esta etapa ainda não tem orçamento." />
            {podeEditar ? <Botao rotulo="Montar o orçamento" onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/1`)} testID="montar-orcamento" /> : null}
          </>
        ) : null}
        {grupos.map((grupo) => {
          const mostrado = grupo.aberto ?? grupo.vigente
          if (!mostrado) return null
          const totais = totaisDoOrcamento(mostrado)
          const detalhe = [
            ROTULO_SITUACAO[mostrado.situacao],
            mostrado.revisao > 1 ? `revisão ${mostrado.revisao}` : '',
            `${mostrado.itens.length} ${mostrado.itens.length === 1 ? 'item' : 'itens'}`,
            mostrado.empreitadas.length ? `${mostrado.empreitadas.length} ${mostrado.empreitadas.length === 1 ? 'empreitada' : 'empreitadas'}` : '',
            grupo.aberto && grupo.vigente ? `aprovado vigente: ${formatarMoeda(totaisDoOrcamento(grupo.vigente).total)}` : '',
          ].filter(Boolean).join(' · ')
          return (
            <Cartao
              key={grupo.numero}
              titulo={tituloDoOrcamento(grupo.numero)}
              detalhe={detalhe}
              extra={formatarMoeda(totais.total)}
              onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/${grupo.numero}`)}
              testID={`orcamento-${grupo.numero}`}
            />
          )
        })}
        {grupos.length > 0 ? <Botao rotulo="Ver a etapa completa" variante="secundario" onPress={() => router.push(`/andamento/${obraId}/orcamento/${etapaId}/completa`)} testID="ver-etapa-completa" /> : null}
        {podeEditar && algumAprovado ? <Botao rotulo="Novo orçamento complementar" variante="secundario" onPress={() => void complementar()} desabilitado={formulario.salvando} testID="novo-complemento" /> : null}
        {podeEditar && algumAprovado ? <Text style={estilos.detalhe}>O complemento só acrescenta itens e é aprovado à parte. Para corrigir algo já aprovado, abra o orçamento e use a revisão.</Text> : null}
      </View>
    </Tela>
  )
}

/** Todos os itens da etapa juntos: o orçamento original e os complementos. */
export function EtapaCompletaTela({ obraId, etapaId }: { obraId: string; etapaId: string }) {
  const { base, usuario } = useFormulario()
  const [comAndamento, setComAndamento] = useState(false)
  if (!base || !usuario) return null
  const etapa = base.etapas.find((item) => item.id === etapaId && item.obraId === obraId)
  if (!etapa) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Etapa não encontrada." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  const completa = etapaCompleta(base, etapaId, { incluirEmAndamento: comAndamento })
  const obraDaEtapa = base.obras.find((item) => item.id === obraId)
  return (
    <Tela titulo={etapa.nome} subtitulo="Etapa completa">
      <View style={{ gap: 12 }}>
        <Interruptor rotulo="Incluir o que ainda está em elaboração" valor={comAndamento} onChange={setComAndamento} />
        {completa?.incluiNaoAprovado ? <Faixa tom="alerta" texto="Esta visão inclui orçamento que ainda não foi aprovado." /> : null}
        {!completa || completa.orcamentos.length === 0 ? <Faixa texto={comAndamento ? 'Esta etapa ainda não tem orçamento.' : 'Esta etapa ainda não tem orçamento aprovado.'} /> : null}
        {completa ? <MioloDaEtapa base={base} completa={completa} /> : null}
        {completa && completa.orcamentos.length > 0 && obraDaEtapa ? <EnviarOrcamento texto={textoDaEtapa(base, obraDaEtapa, etapaId, comAndamento, hojeLocal())} html={htmlDaEtapa(base, obraDaEtapa, etapaId, comAndamento, hojeLocal())} /> : null}
      </View>
    </Tela>
  )
}

/** Os orçamentos da etapa, item por item, com os totais. Usado na etapa completa e na obra completa. */
function MioloDaEtapa({ base, completa }: { base: BaseDados; completa: EtapaCompleta }) {
  const totais = completa.totais
  return (
    <View style={{ gap: 12 }}>
        {completa.orcamentos.map((orcamento) => (
          <View key={orcamento.id} style={{ gap: 8 }}>
            <View style={estilos.linha}>
              <Text style={[estilos.secao, { flex: 1 }]}>{tituloDoOrcamento(orcamento.numero)}</Text>
              <Etiqueta texto={ROTULO_SITUACAO[orcamento.situacao]} tom={TOM_DA_SITUACAO[orcamento.situacao]} />
            </View>
            {orcamento.itens.map((item, indice) => (
              <View key={item.id} style={estilos.cartao}>
                <Text style={estilos.nome}>{indice + 1}. {item.descricao}</Text>
                <Text style={estilos.detalhe}>{[textoDoItem(item), item.codigo ? `código ${item.codigo}` : '', item.mes ? `tabela ${item.mes.slice(5)}/${item.mes.slice(0, 4)}` : ''].filter(Boolean).join(' · ')}</Text>
                <View style={estilos.linha}>
                  <Text style={[estilos.detalhe, { flex: 1 }]}>{formatarNumero(item.quantidade)} {item.unidade.toLowerCase()} × {formatarMoeda(precoDoItem(item))}</Text>
                  <Text style={estilos.nome}>{formatarMoeda(totalDoItem(item))}</Text>
                </View>
              </View>
            ))}
            {orcamento.empreitadas.map((empreitada) => (
              <View key={empreitada.id} style={estilos.cartao}>
                <Text style={estilos.nome}>Empreitada: {empreitada.atividade}</Text>
                <View style={estilos.linha}>
                  <Text style={[estilos.detalhe, { flex: 1 }]}>{base.pessoas.find((pessoa) => pessoa.id === empreitada.empreiteiroId)?.nome ?? 'Empreiteiro não informado'}</Text>
                  <Text style={estilos.nome}>{formatarMoeda(empreitada.valor)}</Text>
                </View>
              </View>
            ))}
            <Text style={estilos.detalhe}>Subtotal do {tituloDoOrcamento(orcamento.numero).toLowerCase()}: {formatarMoeda(totaisDoOrcamento(orcamento).total)}</Text>
          </View>
        ))}
        {totais && completa.orcamentos.length > 0 ? (
          <View style={estilos.cartao}>
            <Linha rotulo="Material SINAPI" valor={totais.materialSinapi} />
            <Linha rotulo="Mão de obra SINAPI" valor={totais.maoDeObraSinapi} />
            {totais.outrosSinapi !== 0 ? <Linha rotulo="Equipamento e outros da SINAPI" valor={totais.outrosSinapi} /> : null}
            <Linha rotulo="Empreitadas digitadas" valor={totais.empreitada} />
            <Linha rotulo="Itens próprios" valor={totais.proprios} />
            <View style={estilos.separador} />
            <Linha rotulo="Total da etapa" valor={totais.total} forte />
          </View>
        ) : null}
    </View>
  )
}

/** Formas de mandar o orçamento que a pessoa está vendo: texto (WhatsApp e outros apps) ou arquivo PDF. */
function EnviarOrcamento({ texto, html }: { texto: string; html: string }) {
  const [aviso, setAviso] = useState<{ tom: 'info' | 'erro'; texto: string } | null>(null)
  async function enviarTexto() {
    setAviso(null)
    try {
      if ((await compartilharTexto(texto)) === 'copiado') setAviso({ tom: 'info', texto: 'Texto copiado. Cole no WhatsApp ou onde quiser.' })
    } catch {
      setAviso({ tom: 'erro', texto: 'Não foi possível compartilhar.' })
    }
  }
  async function enviarPdf() {
    setAviso(null)
    try {
      await gerarPdf(html)
    } catch {
      setAviso({ tom: 'erro', texto: 'Não foi possível gerar o PDF neste aparelho.' })
    }
  }
  return (
    <View style={{ gap: 8 }}>
      {aviso ? <Faixa tom={aviso.tom} texto={aviso.texto} /> : null}
      <Botao rotulo="Enviar por WhatsApp ou outro app" onPress={() => void enviarTexto()} testID="enviar-texto" />
      <Botao rotulo="Enviar como arquivo PDF" variante="secundario" onPress={() => void enviarPdf()} testID="enviar-pdf" />
    </View>
  )
}

/** A obra inteira na tela: o resumo por etapa e todos os itens de cada etapa orçada (só o aprovado). */
export function ObraCompletaTela({ obraId }: { obraId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Orçamentos"><Faixa tom="erro" texto="Obra não encontrada." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  const resumo = resumoDaObra(base, obraId)
  const orcadas = resumo.etapas.filter((item) => item.grupos.some((grupo) => grupo.vigente))
  return (
    <Tela titulo={obra.nome} subtitulo="Orçamento completo da obra">
      <View style={{ gap: 16 }}>
        <View style={estilos.cartao}>
          <Text style={estilos.destaque}>{formatarMoeda(resumo.totalAprovado)}</Text>
          <Text style={estilos.detalhe}>Total aprovado · {resumo.etapasOrcadas} de {resumo.etapasTotal} {resumo.etapasTotal === 1 ? 'etapa orçada' : 'etapas orçadas'}</Text>
        </View>
        {orcadas.length === 0 ? <Faixa texto="Nenhuma etapa desta obra tem orçamento aprovado." /> : null}
        {orcadas.map((item) => {
          const completa = etapaCompleta(base, item.etapa.id)
          return completa ? (
            <View key={item.etapa.id} style={{ gap: 8 }}>
              <Text style={estilos.secao}>{item.etapa.nome}</Text>
              <MioloDaEtapa base={base} completa={completa} />
            </View>
          ) : null
        })}
        {orcadas.length > 0 ? <EnviarOrcamento texto={textoDaObra(base, obra, hojeLocal())} html={htmlDaObra(base, obra, hojeLocal())} /> : null}
      </View>
    </Tela>
  )
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: number; forte?: boolean }) {
  return (
    <View style={estilos.linha}>
      <Text style={[forte ? estilos.nome : estilos.detalhe, { flex: 1 }]}>{rotulo}</Text>
      <Text style={forte ? estilos.nome : estilos.valor}>{formatarMoeda(valor)}</Text>
    </View>
  )
}

const estilos = StyleSheet.create({
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 6 },
  destaque: { ...tipografia.titulo, color: tema.tinta, fontSize: 26 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  valor: { ...tipografia.textoNegrito, color: tema.tinta, fontSize: 14 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda, marginVertical: 2 },
})
