import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/ui/texto'
import { descreverUsoLogo, logoPara, validarLogo } from '@/domain/imagens'
import { definirLogo, relogioReal } from '@/domain/operacoes'
import { pode } from '@/domain/permissoes'
import type { ImagemPronta, LogoEmpresa } from '@/domain/tipos'
import { logoVazia } from '@/domain/tipos'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { QuadroLogo } from '@/ui/marca'
import { tema } from '@/ui/tema'
import { escolherImagem } from '@/telas/escolherImagem'
import { useFormulario } from '@/telas/usarFormulario'

type Rascunho = { horizontal: ImagemPronta | null; quadrada: ImagemPronta | null }

function rascunhoDaLogo(logo: LogoEmpresa): Rascunho {
  return {
    horizontal: logo.horizontal ? { nomeArquivo: logo.horizontal.nomeArquivo, mime: logo.horizontal.mime, base64: logo.horizontal.base64, largura: logo.horizontal.largura, altura: logo.horizontal.altura } : null,
    quadrada: logo.quadrada ? { nomeArquivo: logo.quadrada.nomeArquivo, mime: logo.quadrada.mime, base64: logo.quadrada.base64, largura: logo.quadrada.largura, altura: logo.quadrada.altura } : null,
  }
}

export function ConfiguracoesTela() {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [avisos, setAvisos] = useState<{ horizontal?: string; quadrada?: string }>({})
  const [mensagem, setMensagem] = useState<string | null>(null)
  if (!base || !usuario || !perfil) return null
  const podeVer = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'configuracao_empresa', 'ver')
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'configuracao_empresa', 'lancar')
  if (!podeVer && !usuario.administradorGeral) return <SemPermissao />
  const atual = rascunho ?? rascunhoDaLogo(base.logo ?? logoVazia())
  const previa: LogoEmpresa = { ...logoVazia(), horizontal: atual.horizontal ? { ...atual.horizontal, atualizadaEm: '', sincronizadaEm: null } : null, quadrada: atual.quadrada ? { ...atual.quadrada, atualizadaEm: '', sincronizadaEm: null } : null }

  async function enviar(versao: 'horizontal' | 'quadrada') {
    const escolhida = await escolherImagem(['image/png', 'image/svg+xml'])
    if (!escolhida) return
    const validada = validarLogo(escolhida)
    if (!validada.ok) {
      formulario.setErro(validada.erro)
      return
    }
    formulario.setErro(null)
    setAvisos((estado) => ({ ...estado, [versao]: validada.aviso ?? undefined }))
    setRascunho({ ...atual, [versao]: validada.imagem })
    setMensagem(null)
  }

  return (
    <Tela titulo="Configurações" subtitulo="Logo da empresa">
      <Faixa texto="PNG com fundo transparente, de preferência, ou SVG. O lado maior deve ter pelo menos 512 px. Se for menor, a logo pode ser salva mesmo assim. A proporção é mantida: não estica nem corta." />
      <Faixa texto="A versão horizontal entra no cabeçalho. A quadrada entra no login e fica guardada para o ícone do aplicativo. Trocar o ícone e a tela de abertura exige um build novo; por enquanto eles continuam o placeholder do Expo. Se só uma versão for enviada, ela aparece nos dois lugares." />
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {mensagem ? <Faixa texto={mensagem} /> : null}
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Versão horizontal</Text>
      <Text style={{ color: tema.apagado }}>{atual.horizontal ? atual.horizontal.nomeArquivo : 'Nenhuma'}</Text>
      {avisos.horizontal ? <Faixa tom="alerta" texto={avisos.horizontal} /> : null}
      {podeLancar ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Botao rotulo={atual.horizontal ? 'Trocar horizontal' : 'Enviar horizontal'} testID="enviar-logo-horizontal" onPress={() => void enviar('horizontal')} /></View>
          {atual.horizontal ? <View style={{ flex: 1 }}><Botao rotulo="Remover" variante="secundario" onPress={() => { setRascunho({ ...atual, horizontal: null }); setAvisos((estado) => ({ ...estado, horizontal: undefined })) }} /></View> : null}
        </View>
      ) : null}
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Versão quadrada</Text>
      <Text style={{ color: tema.apagado }}>{atual.quadrada ? atual.quadrada.nomeArquivo : 'Nenhuma'}</Text>
      {avisos.quadrada ? <Faixa tom="alerta" texto={avisos.quadrada} /> : null}
      {podeLancar ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Botao rotulo={atual.quadrada ? 'Trocar quadrada' : 'Enviar quadrada'} testID="enviar-logo-quadrada" onPress={() => void enviar('quadrada')} /></View>
          {atual.quadrada ? <View style={{ flex: 1 }}><Botao rotulo="Remover" variante="secundario" onPress={() => { setRascunho({ ...atual, quadrada: null }); setAvisos((estado) => ({ ...estado, quadrada: undefined })) }} /></View> : null}
        </View>
      ) : null}
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Pré-visualização, antes de salvar</Text>
      <Text style={{ color: tema.apagado }}>{descreverUsoLogo(previa)}</Text>
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Cabeçalho</Text>
      <View testID="previa-cabecalho" style={{ backgroundColor: tema.primaria, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'flex-start' }}>
        <QuadroLogo imagem={logoPara('cabecalho', previa)} largura={logoPara('cabecalho', previa) ? 180 : 64} altura={52} clara fundo={tema.primaria} padrao="cabecalho" />
      </View>
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Login</Text>
      <View testID="previa-login" style={{ alignSelf: 'flex-start', backgroundColor: tema.fundo, borderWidth: 1, borderColor: tema.borda, borderRadius: 12, padding: 12 }}>
        <QuadroLogo imagem={logoPara('login', previa)} largura={160} altura={160} padrao="login" />
      </View>
      {podeLancar ? (
        <Botao
          rotulo={formulario.salvando ? 'Salvando…' : 'Salvar logo'}
          desabilitado={formulario.salvando || !rascunho}
          testID="salvar-logo"
          onPress={() => {
            const resultado = definirLogo(base, usuario.id, atual, relogioReal())
            void formulario.executar(resultado, 'ficar').then(() => {
              setRascunho(null)
              setMensagem('Logo salva neste aparelho. Sem rede, ela continua aparecendo. Com o Supabase configurado, as duas versões também vão para o armazenamento.')
            })
          }}
        />
      ) : (
        <Faixa texto="Seu perfil vê a logo, mas não altera. Peça a permissão Lançar em Configurações da empresa." />
      )}
    </Tela>
  )
}
