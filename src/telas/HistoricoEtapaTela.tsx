import { estilosDoTema } from '@/ui/estilosDoTema'
import { View } from 'react-native'
import { prazoDaEtapa, somarDias } from '@/domain/avanco'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { historicoDaEtapa } from '@/domain/historicoEtapa'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { subetapasDaEtapa } from '@/domain/subetapas'
import { hojeLocal } from '@/telas/hoje'
import { useSessao } from '@/estado/sessao'
import { Faixa, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

function textoSemana(semana: string): string {
  return `${formatarDataIso(semana).slice(0, 5)} a ${formatarDataIso(somarDias(semana, 6)).slice(0, 5)}`
}

const SEMANAS_NO_GRAFICO = 12

/** Histórico de uma etapa: evolução semana a semana, o que mudou, as anotações e a conclusão das sub-etapas. */
export function HistoricoDaEtapa({ obraId, etapaId }: { obraId: string; etapaId: string }) {
  const { base, usuario, perfil } = useSessao()
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'ver')) return <SemPermissao />
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  const etapa = base.etapas.find((item) => item.id === etapaId && item.obraId === obraId)
  const historico = historicoDaEtapa(base, etapaId)
  if (!obra || !etapa || !historico) return <Tela titulo="Histórico"><Faixa tom="erro" texto="Etapa não encontrada." /></Tela>

  const hoje = hojeLocal()
  const atual = historico.pontos.at(-1)?.percentual ?? 0
  const prazo = prazoDaEtapa(etapa.previsaoTermino, atual === 100, hoje)
  const nome = `${etapa.nome}${etapa.bloco ? ` · ${etapa.bloco}` : ''}`
  const pontos = historico.pontos.slice(-SEMANAS_NO_GRAFICO)
  const subetapas = subetapasDaEtapa(etapa)
  const anotacoes = historico.eventos.filter((evento) => evento.anotacao)

  return (
    <Tela titulo={nome} subtitulo={`Histórico · ${obra.nome}`}>
      <View style={estilos.cartao}>
        <Text style={estilos.grande}>{atual}% executado</Text>
        <Text style={[estilos.detalhe, prazo.atrasada && { color: tema.perigo }]}>
          {[
            prazo.texto,
            etapa.previsaoTermino ? `previsão ${formatarDataIso(etapa.previsaoTermino)}` : '',
            etapa.inicio ? `início ${formatarDataIso(etapa.inicio)}` : '',
            etapa.peso === null ? '' : `peso ${formatarNumero(etapa.peso)}%`,
          ].filter(Boolean).join(' · ')}
        </Text>
        {historico.concluidaNaSemana ? <Text style={estilos.detalhe}>Chegou a 100% na semana de {textoSemana(historico.concluidaNaSemana)}.</Text> : null}
      </View>

      <Text style={estilos.titulo}>Evolução por semana</Text>
      {pontos.length === 0 ? (
        <Vazio titulo="Sem lançamentos" texto="Quando o avanço semanal for lançado, a evolução desta etapa aparece aqui." />
      ) : (
        <View style={estilos.grafico} accessibilityLabel={`Evolução de ${nome}: ${pontos.map((ponto) => `${textoSemana(ponto.semana)} ${ponto.percentual}%`).join(', ')}`}>
          {pontos.map((ponto) => (
            <View key={ponto.semana} style={estilos.coluna}>
              <Text style={estilos.valorColuna}>{ponto.percentual}</Text>
              <View style={estilos.trilho}>
                <View style={[estilos.barra, { height: `${Math.min(100, ponto.percentual)}%` }, ponto.percentual >= 100 && { backgroundColor: tema.sucesso }]} />
              </View>
              <Text style={estilos.rotuloColuna}>{formatarDataIso(ponto.semana).slice(0, 5)}</Text>
            </View>
          ))}
        </View>
      )}
      {historico.pontos.length > SEMANAS_NO_GRAFICO ? <Text style={estilos.detalhe}>Mostrando as últimas {SEMANAS_NO_GRAFICO} semanas. A lista abaixo tem tudo.</Text> : (
        <Text style={estilos.detalhe}>Cada coluna é uma semana (data da segunda-feira) e mostra o percentual lançado.</Text>
      )}

      {subetapas.length ? (
        <>
          <Text style={estilos.titulo}>Sub-etapas</Text>
          <View style={estilos.lista}>
            {historico.subetapas.map((sub, indice) => (
              <View key={sub.id} style={[estilos.linha, indice > 0 && estilos.separador]}>
                <View style={{ flex: 1 }}>
                  <Text style={estilos.nome}>{sub.nome}</Text>
                  <Text style={estilos.detalhe}>{sub.percentual === 100 ? (sub.concluidaNaSemana ? `Concluída na semana de ${textoSemana(sub.concluidaNaSemana)}` : 'Concluída') : 'Em andamento'}</Text>
                </View>
                <Text style={[estilos.nome, sub.percentual === 100 && { color: tema.sucesso }]}>{sub.percentual}%</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={estilos.titulo}>Anotações</Text>
      {anotacoes.length === 0 ? <Text style={estilos.detalhe}>Nenhuma anotação ainda. Escreva em Anotar, no avanço semanal, e salve o avanço.</Text> : (
        <View style={estilos.lista}>
          {anotacoes.map((evento, indice) => (
            <View key={evento.semana} style={[estilos.evento, indice > 0 && estilos.separador]}>
              <Text style={estilos.texto}>{evento.anotacao}</Text>
              <Text style={estilos.detalhe}>Semana {textoSemana(evento.semana)} · {evento.autorNome}, {formatarDataIso(evento.atualizadoEm.slice(0, 10))}</Text>
            </View>
          ))}
        </View>
      )}

      <Text style={estilos.titulo}>Mudanças semana a semana</Text>
      {historico.eventos.length === 0 ? <Text style={estilos.detalhe}>Nada registrado ainda.</Text> : (
        <View style={estilos.lista}>
          {historico.eventos.map((evento, indice) => (
            <View key={evento.semana} style={[estilos.evento, indice > 0 && estilos.separador]}>
              <Text style={estilos.nome}>
                Semana {textoSemana(evento.semana)}
                {evento.de !== evento.para ? ` · ${evento.de}% → ${evento.para}%` : ''}
              </Text>
              <Text style={estilos.detalhe}>por {evento.autorNome} em {formatarDataIso(evento.atualizadoEm.slice(0, 10))}</Text>
              {evento.subetapas.map((sub) => (
                <Text key={sub.nome} style={estilos.texto}>• {sub.nome}: {sub.de}% → {sub.para}%</Text>
              ))}
              {evento.justificativa ? <Text style={[estilos.texto, { color: tema.perigo }]}>Motivo da redução: {evento.justificativa}</Text> : null}
            </View>
          ))}
        </View>
      )}
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  grande: { ...tipografia.titulo, color: tema.tinta, fontSize: 20 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 17, marginTop: 6 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  texto: { ...tipografia.texto, color: tema.tinta, fontSize: 14, lineHeight: 19 },
  grafico: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 10, height: 170 },
  coluna: { flex: 1, alignItems: 'center', gap: 2, height: '100%' },
  valorColuna: { ...tipografia.texto, color: tema.apagado, fontSize: 10 },
  trilho: { flex: 1, width: '100%', justifyContent: 'flex-end', backgroundColor: tema.suave, borderRadius: 4, overflow: 'hidden' },
  barra: { width: '100%', backgroundColor: tema.primaria },
  rotuloColuna: { ...tipografia.texto, color: tema.apagado, fontSize: 10 },
  lista: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  evento: { paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
}))
