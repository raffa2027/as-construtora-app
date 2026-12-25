import { createElement, useState } from 'react'
import { Platform, View, useWindowDimensions } from 'react-native'
import { WebView } from 'react-native-webview'
import { compartilharTexto, gerarPdf } from '@/dados/pdf'
import { podeVerOrcamento } from '@/domain/orcamento'
import { htmlDaEtapa, htmlDaObra, textoDaEtapa, textoDaObra } from '@/domain/relatorioOrcamento'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, Interruptor, SemPermissao, Tela } from '@/ui/componentes'

/** O orçamento da etapa (ou da obra inteira) como documento, igual ao PDF, com as formas de enviar. */
export function DocumentoDoOrcamento({ obraId, etapaId, incluirAndamento }: { obraId: string; etapaId?: string; incluirAndamento?: boolean }) {
  const { base, usuario } = useFormulario()
  const { height } = useWindowDimensions()
  const [comAndamento, setComAndamento] = useState(Boolean(incluirAndamento))
  const [gerando, setGerando] = useState(false)
  const [aviso, setAviso] = useState<{ tom: 'info' | 'erro'; texto: string } | null>(null)
  if (!base || !usuario) return null
  const obra = base.obras.find((item) => item.id === obraId)
  const etapa = etapaId ? base.etapas.find((item) => item.id === etapaId && item.obraId === obraId) : null
  if (!obra || (etapaId && !etapa)) return <Tela titulo="Orçamento"><Faixa tom="erro" texto="Não encontrado." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId)) return <SemPermissao />
  const hoje = hojeLocal()
  const html = etapaId ? htmlDaEtapa(base, obra, etapaId, comAndamento, hoje) : htmlDaObra(base, obra, hoje)
  const texto = etapaId ? textoDaEtapa(base, obra, etapaId, comAndamento, hoje) : textoDaObra(base, obra, hoje)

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
    setGerando(true)
    try {
      await gerarPdf(html, 'Orçamento')
    } catch {
      setAviso({ tom: 'erro', texto: 'Não foi possível gerar o PDF neste aparelho.' })
    } finally {
      setGerando(false)
    }
  }

  return (
    <Tela
      titulo={etapa?.nome ?? obra.nome}
      subtitulo={etapa ? 'Orçamento da etapa' : 'Orçamento da obra'}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      rodape={(
        <View style={{ gap: 8 }}>
          {aviso ? <Faixa tom={aviso.tom} texto={aviso.texto} /> : null}
          <Botao rotulo="Enviar PDF por WhatsApp ou outro app" onPress={() => void enviarPdf()} desabilitado={gerando} testID="enviar-pdf" />
          <Botao rotulo="Enviar só o texto" variante="secundario" onPress={() => void enviarTexto()} testID="enviar-texto" />
        </View>
      )}
    >
      <View style={{ gap: 8 }}>
        {etapaId ? <Interruptor rotulo="Incluir o que ainda está em elaboração" valor={comAndamento} onChange={setComAndamento} /> : null}
        <View style={{ height: Math.max(360, height - 380), borderWidth: 1, borderColor: '#d8d8d8', borderRadius: 8, overflow: 'hidden', backgroundColor: '#ffffff' }}>
          {Platform.OS === 'web'
            ? createElement('iframe', { srcDoc: html, style: { width: '100%', height: '100%', border: 'none' }, title: 'Orçamento' })
            : <WebView originWhitelist={['*']} source={{ html }} style={{ flex: 1 }} scalesPageToFit />}
        </View>
      </View>
    </Tela>
  )
}
