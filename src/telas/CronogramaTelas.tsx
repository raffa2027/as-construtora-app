import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso, formatarNumero, interpretarNumero } from '@/domain/datas'
import {
  confirmarPesos,
  criarEtapasDoModelo,
  dividirIgualmente,
  etapasDaObra,
  moverEtapa,
  removerEtapa,
  ROTULO_SITUACAO_ETAPA,
  salvarEtapa,
  salvarPesos,
  situacaoEtapa,
  somaDosPesos,
  sugerirPesos,
  textoSomaDosPesos,
  type EntradaEtapa,
} from '@/domain/etapas'
import { opcoesComValorAtual, opcoesDeBloco } from '@/domain/estrutura'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { Etapa, Modulo, Acao } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoDecimal, Cartao, Faixa, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Text } from '@/ui/texto'
import { tema } from '@/ui/tema'

function useObraDoCronograma(obraId: string) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  if (!base || !usuario || !perfil) return { formulario, dados: null }
  const permite = (modulo: Modulo, acao: Acao) => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, acao)
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  const confirmado = Boolean(obra?.dataPesosDefinidos)
  const livre = !confirmado || usuario.administradorGeral
  return {
    formulario,
    dados: {
      base,
      usuario,
      obra,
      confirmado,
      podeVer: permite('etapas', 'ver'),
      podeLancar: permite('etapas', 'lancar'),
      podeConfirmar: permite('etapas', 'aprovar'),
      podeMudarLista: permite('etapas', 'lancar') && livre,
      podeExcluir: permite('etapas', 'excluir') && livre,
    },
  }
}

function textoPeso(peso: number | null): string {
  return peso === null ? '' : formatarNumero(peso)
}

function detalheDaEtapa(etapa: Etapa, responsavel: string | undefined): string {
  return [
    etapa.bloco ? `Bloco ${etapa.bloco.replace(/^bloco\s+/i, '')}` : '',
    etapa.peso === null ? 'Sem peso' : `Peso ${formatarNumero(etapa.peso)}%`,
    etapa.inicio ? `início ${formatarDataIso(etapa.inicio)}` : '',
    etapa.previsaoTermino ? `previsão ${formatarDataIso(etapa.previsaoTermino)}` : '',
    etapa.dataConclusao ? `concluída em ${formatarDataIso(etapa.dataConclusao)}` : '',
    responsavel ?? '',
  ].filter(Boolean).join(' · ')
}

export function Cronograma({ obraId }: { obraId: string }) {
  const router = useRouter()
  const { formulario, dados } = useObraDoCronograma(obraId)
  const [pesos, setPesos] = useState<Record<string, string> | null>(null)
  if (!dados) return null
  if (!dados.podeVer) return <SemPermissao />
  const { base, usuario, obra } = dados
  if (!obra) return <Tela titulo="Cronograma"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const etapas = etapasDaObra(base, obraId)
  const hoje = hojeLocal()
  const somaGravada = somaDosPesos(etapas.map((etapa) => etapa.peso))
  const somaDigitada = pesos
    ? somaDosPesos(etapas.map((etapa) => {
        const valor = interpretarNumero(pesos[etapa.id] ?? '')
        return valor === 'invalido' ? null : valor
      }))
    : somaGravada
  const atrasadas = etapas.filter((etapa) => situacaoEtapa(etapa, hoje) === 'atrasada').length

  function abrirPesos() {
    formulario.setErro(null)
    setPesos(Object.fromEntries(etapas.map((etapa) => [etapa.id, textoPeso(etapa.peso)])))
  }

  function dividir() {
    const partes = dividirIgualmente(etapas.length)
    setPesos(Object.fromEntries(etapas.map((etapa, indice) => [etapa.id, formatarNumero(partes[indice]!)])))
  }

  function sugerir() {
    const sugestoes = sugerirPesos(etapas)
    setPesos((atual) => ({ ...atual, ...Object.fromEntries(Object.entries(sugestoes).map(([id, peso]) => [id, formatarNumero(peso)])) }))
  }

  async function gravarPesos() {
    if (!pesos) return
    const resultado = salvarPesos(base, usuario.id, obraId, pesos)
    await formulario.executar(resultado, 'ficar')
    if (resultado.ok) setPesos(null)
  }

  return (
    <Tela titulo="Cronograma e etapas" subtitulo={obra.nome}>
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {etapas.length === 0 ? (
        <>
          <Vazio titulo="Nenhuma etapa" texto="Comece pelo modelo padrão e ajuste, ou crie as etapas uma a uma." />
          {dados.podeMudarLista ? (
            <>
              <Botao rotulo="Usar o modelo padrão" onPress={() => void formulario.executar(criarEtapasDoModelo(base, usuario.id, obraId, relogioReal()), 'ficar')} />
              <Botao rotulo="Criar etapa" variante="secundario" onPress={() => router.push(`/andamento/${obraId}/etapas/nova`)} />
            </>
          ) : null}
        </>
      ) : (
        <>
          {atrasadas ? <Faixa tom="alerta" texto={`${atrasadas} ${atrasadas === 1 ? 'etapa atrasada' : 'etapas atrasadas'}.`} /> : null}
          <Faixa texto={dados.confirmado ? 'Pesos confirmados: somam 100%.' : `${textoSomaDosPesos(somaGravada)} Os pesos ainda não foram confirmados.`} />
          {pesos ? (
            <>
              {etapas.map((etapa) => (
                <CampoDecimal
                  key={etapa.id}
                  rotulo={`${etapa.ordem}. ${etapa.nome}${etapa.bloco ? ` · ${etapa.bloco}` : ''} (%)`}
                  valor={pesos[etapa.id] ?? ''}
                  onChange={(valor) => setPesos((atual) => ({ ...atual, [etapa.id]: valor }))}
                  erro={formulario.erros[etapa.id]}
                />
              ))}
              <Faixa tom={somaDigitada === 100 ? 'info' : 'alerta'} texto={textoSomaDosPesos(somaDigitada)} />
              {Object.keys(sugerirPesos(etapas)).length ? (
                <>
                  <Botao rotulo="Preencher pesos sugeridos" variante="secundario" onPress={sugerir} />
                  <Text style={{ color: tema.apagado, fontSize: 13 }}>Pesos de exemplo, só para validar. Ajuste antes de confirmar. Etapas fora do modelo ficam como estão.</Text>
                </>
              ) : null}
              <Botao rotulo="Dividir igualmente" variante="secundario" onPress={dividir} />
              <Botao rotulo="Salvar pesos" onPress={() => void gravarPesos()} desabilitado={formulario.salvando} />
              <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setPesos(null)} />
            </>
          ) : (
            <>
              {etapas.map((etapa, indice) => {
                const responsavel = base.usuarios.find((item) => item.id === etapa.responsavelId)?.nome
                return (
                  <View key={etapa.id} style={{ gap: 4 }}>
                    <Cartao
                      titulo={`${etapa.ordem}. ${etapa.nome}`}
                      detalhe={detalheDaEtapa(etapa, responsavel)}
                      extra={ROTULO_SITUACAO_ETAPA[situacaoEtapa(etapa, hoje)]}
                      onPress={dados.podeLancar ? () => router.push(`/andamento/${obraId}/etapas/${etapa.id}`) : undefined}
                    />
                    {dados.podeLancar ? (
                      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                        <Botao rotulo="Subir" variante="fantasma" desabilitado={indice === 0} onPress={() => void formulario.executar(moverEtapa(base, usuario.id, etapa.id, -1), 'ficar')} />
                        <Botao rotulo="Descer" variante="fantasma" desabilitado={indice === etapas.length - 1} onPress={() => void formulario.executar(moverEtapa(base, usuario.id, etapa.id, 1), 'ficar')} />
                      </View>
                    ) : null}
                  </View>
                )
              })}
              {dados.podeMudarLista ? (
                <>
                  <Botao rotulo="Criar etapa" onPress={() => router.push(`/andamento/${obraId}/etapas/nova`)} />
                  <Botao rotulo="Ajustar pesos" variante="secundario" onPress={abrirPesos} />
                </>
              ) : null}
              {dados.podeConfirmar && !dados.confirmado ? (
                <Botao rotulo="Confirmar pesos" variante="secundario" desabilitado={somaGravada !== 100} onPress={() => void formulario.executar(confirmarPesos(base, usuario.id, obraId, relogioReal()), 'ficar')} />
              ) : null}
            </>
          )}
        </>
      )}
      {!dados.podeLancar ? <Text style={{ color: tema.apagado, fontSize: 13 }}>Seu perfil consulta o cronograma, sem alterar.</Text> : null}
    </Tela>
  )
}

export function FormularioEtapa({ obraId, etapaId }: { obraId: string; etapaId: string | null }) {
  const router = useRouter()
  const { formulario, dados } = useObraDoCronograma(obraId)
  const etapa = dados?.base.etapas.find((item) => item.id === etapaId && item.obraId === obraId)
  const [entrada, setEntrada] = useState<EntradaEtapa>(() => ({
    nome: etapa?.nome ?? '',
    bloco: etapa?.bloco ?? '',
    peso: textoPeso(etapa?.peso ?? null),
    inicio: formatarDataIso(etapa?.inicio ?? null),
    previsaoTermino: formatarDataIso(etapa?.previsaoTermino ?? null),
    dataConclusao: formatarDataIso(etapa?.dataConclusao ?? null),
    responsavelId: etapa?.responsavelId ?? null,
  }))
  const [confirmando, setConfirmando] = useState(false)
  if (!dados) return null
  const { base, usuario, obra } = dados
  if (!dados.podeLancar || (!etapaId && !dados.podeMudarLista)) return <SemPermissao />
  if (!obra || (etapaId && !etapa)) return <Tela titulo="Etapa"><Faixa tom="erro" texto="Etapa não encontrada." /></Tela>
  const mudar = (parcial: Partial<EntradaEtapa>) => setEntrada((atual) => ({ ...atual, ...parcial }))
  const voltar = () => (router.canGoBack() ? router.back() : router.replace(`/andamento/${obraId}/cronograma`))
  const pesoTravado = !dados.podeMudarLista
  const blocos = opcoesDeBloco(obra.estrutura)

  return (
    <Tela titulo={etapa ? 'Alterar etapa' : 'Nova etapa'} subtitulo={obra.nome}>
      <Campo rotulo="Nome da etapa" valor={entrada.nome} onChange={(nome) => mudar({ nome })} erro={formulario.erros.nome} />
      {blocos.length > 1 || entrada.bloco ? (
        <Seletor
          rotulo="Bloco"
          valor={entrada.bloco || null}
          opcoes={opcoesComValorAtual(blocos, entrada.bloco).map((bloco) => ({ valor: bloco, rotulo: bloco }))}
          onChange={(bloco) => mudar({ bloco: bloco ?? '' })}
          erro={formulario.erros.bloco}
          dica="Deixe sem bloco quando a etapa vale para a obra inteira."
          permitirVazio
        />
      ) : null}
      <CampoDecimal rotulo="Peso na obra (%)" valor={entrada.peso} onChange={(peso) => mudar({ peso })} erro={formulario.erros.peso} editavel={!pesoTravado} dica={pesoTravado ? 'Pesos confirmados: só o administrador altera.' : 'Pode ficar em branco e ser ajustado depois.'} />
      <CampoData rotulo="Início" valor={entrada.inicio} onChange={(inicio) => mudar({ inicio })} erro={formulario.erros.inicio} />
      <CampoData rotulo="Previsão de término" valor={entrada.previsaoTermino} onChange={(previsaoTermino) => mudar({ previsaoTermino })} erro={formulario.erros.previsaoTermino} />
      <CampoData rotulo="Concluída em" valor={entrada.dataConclusao} onChange={(dataConclusao) => mudar({ dataConclusao })} erro={formulario.erros.dataConclusao} dica="Deixe em branco enquanto a etapa não terminar." />
      <Seletor
        rotulo="Responsável"
        valor={entrada.responsavelId}
        opcoes={base.usuarios.filter((item) => item.ativo || item.id === entrada.responsavelId).map((item) => ({ valor: item.id, rotulo: item.nome }))}
        onChange={(responsavelId) => mudar({ responsavelId })}
        erro={formulario.erros.responsavelId}
        permitirVazio
      />
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      <Botao rotulo="Salvar etapa" desabilitado={formulario.salvando} onPress={() => void formulario.executar(salvarEtapa(base, usuario.id, obraId, etapaId, entrada, relogioReal()))} />
      {etapa && dados.podeExcluir ? (
        confirmando ? (
          <>
            <Faixa tom="alerta" texto={`Excluir a etapa "${etapa.nome}"?`} />
            <Botao rotulo="Sim, excluir" variante="perigo" onPress={() => void formulario.executar(removerEtapa(base, usuario.id, etapa.id))} />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setConfirmando(false)} />
          </>
        ) : (
          <Botao rotulo="Excluir etapa" variante="perigo" onPress={() => setConfirmando(true)} />
        )
      ) : null}
      <Botao rotulo="Voltar ao cronograma" variante="fantasma" onPress={voltar} />
    </Tela>
  )
}
