import { useRouter } from 'expo-router'
import { createElement, useState } from 'react'
import { Platform, View, useWindowDimensions } from 'react-native'
import { WebView } from 'react-native-webview'
import { compartilharTexto, gerarPdf } from '@/dados/pdf'
import { itensDoMenuDaObra } from '@/domain/menu'
import { podeVerOrcamento } from '@/domain/orcamento'
import { podeVerPedido } from '@/domain/pedidos'
import { obrasVisiveis } from '@/domain/permissoes'
import { htmlDoComparativo, textoDoComparativo } from '@/domain/relatorioComparativo'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { MenuLateral } from '@/ui/menuLateral'

/** Orçado × realizado da obra, em documento, com as formas de enviar (PDF ou texto). */
export function ComparativoDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const { height } = useWindowDimensions()
  const [gerando, setGerando] = useState(false)
  const [aviso, setAviso] = useState<{ tom: 'info' | 'erro'; texto: string } | null>(null)
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Orçado × realizado"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerOrcamento(base, usuario.id, obraId) || !podeVerPedido(base, usuario.id, obraId)) return <SemPermissao />
  const hoje = hojeLocal()
  const html = htmlDoComparativo(base, obra, hoje)

  async function enviarTexto() {
    setAviso(null)
    try {
      if ((await compartilharTexto(textoDoComparativo(base!, obra!, hoje))) === 'copiado') setAviso({ tom: 'info', texto: 'Texto copiado. Cole no WhatsApp ou onde quiser.' })
    } catch {
      setAviso({ tom: 'erro', texto: 'Não foi possível compartilhar.' })
    }
  }

  async function enviarPdf() {
    setAviso(null)
    setGerando(true)
    try {
      await gerarPdf(html)
    } catch {
      setAviso({ tom: 'erro', texto: 'Não foi possível gerar o PDF neste aparelho.' })
    } finally {
      setGerando(false)
    }
  }

  return (
    <Tela
      titulo="Orçado × realizado"
      subtitulo={obra.nome}
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
      rodape={(
        <View style={{ gap: 8 }}>
          {aviso ? <Faixa tom={aviso.tom} texto={aviso.texto} /> : null}
          <Botao rotulo="Enviar PDF por WhatsApp ou outro app" onPress={() => void enviarPdf()} desabilitado={gerando} testID="enviar-pdf-comparativo" />
          <Botao rotulo="Enviar só o texto" variante="secundario" onPress={() => void enviarTexto()} />
          <Botao rotulo="Empreitadas e pagamentos" variante="secundario" onPress={() => router.push(`/andamento/${obraId}/pagamentos-empreitada`)} />
        </View>
      )}
    >
      <View style={{ height: Math.max(360, height - 380), borderWidth: 1, borderColor: '#d8d8d8', borderRadius: 8, overflow: 'hidden', backgroundColor: '#ffffff' }}>
        {Platform.OS === 'web'
          ? createElement('iframe', { srcDoc: html, style: { width: '100%', height: '100%', border: 'none' }, title: 'Orçado × realizado' })
          : <WebView originWhitelist={['*']} source={{ html }} style={{ flex: 1 }} scalesPageToFit />}
      </View>
    </Tela>
  )
}
