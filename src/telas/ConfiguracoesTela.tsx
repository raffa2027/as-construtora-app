import { useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/ui/texto'
import { criarObrasDeTeste, obrasDeTeste } from '@/domain/dadosDeTeste'
import { criarObraDeVendasDeTeste, obraDeVendasDeTeste } from '@/domain/dadosDeVendasDeTeste'
import { descreverUsoLogo, logoPara, validarLogo } from '@/domain/imagens'
import { definirLogo, relogioReal } from '@/domain/operacoes'
import { pode } from '@/domain/permissoes'
import type { ImagemPronta, LogoEmpresa } from '@/domain/tipos'
import { logoVazia } from '@/domain/tipos'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { QuadroLogo } from '@/ui/marca'
import { tema, varianteDoFundo } from '@/ui/tema'
import { escolherImagem } from '@/telas/escolherImagem'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'

type Rascunho = {
  horizontal: ImagemPronta | null
  quadrada: ImagemPronta | null
  horizontalEscura: ImagemPronta | null
  quadradaEscura: ImagemPronta | null
}

const SLOTS: { chave: keyof Rascunho; titulo: string; teste: string }[] = [
  { chave: 'horizontal', titulo: 'Horizontal, fundo claro', teste: 'enviar-logo-horizontal' },
  { chave: 'quadrada', titulo: 'Quadrada, fundo claro', teste: 'enviar-logo-quadrada' },
  { chave: 'horizontalEscura', titulo: 'Horizontal, fundo escuro', teste: 'enviar-logo-horizontal-escura' },
  { chave: 'quadradaEscura', titulo: 'Quadrada, fundo escuro', teste: 'enviar-logo-quadrada-escura' },
]

function paraRascunho(imagem: LogoEmpresa[keyof Pick<LogoEmpresa, 'horizontal' | 'quadrada' | 'horizontalEscura' | 'quadradaEscura'>]): ImagemPronta | null {
  if (!imagem) return null
  return { nomeArquivo: imagem.nomeArquivo, mime: imagem.mime, base64: imagem.base64, largura: imagem.largura, altura: imagem.altura }
}

function rascunhoDaLogo(logo: LogoEmpresa): Rascunho {
  return {
    horizontal: paraRascunho(logo.horizontal),
    quadrada: paraRascunho(logo.quadrada),
    horizontalEscura: paraRascunho(logo.horizontalEscura),
    quadradaEscura: paraRascunho(logo.quadradaEscura),
  }
}

export function ConfiguracoesTela() {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [avisos, setAvisos] = useState<Partial<Record<keyof Rascunho, string>>>({})
  const [mensagem, setMensagem] = useState<string | null>(null)
  if (!base || !usuario || !perfil) return null
  const podeVer = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'configuracao_empresa', 'ver')
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'configuracao_empresa', 'lancar')
  if (!podeVer && !usuario.administradorGeral) return <SemPermissao />
  const atual = rascunho ?? rascunhoDaLogo(base.logo ?? logoVazia())
  const previa: LogoEmpresa = {
    ...logoVazia(),
    horizontal: atual.horizontal ? { ...atual.horizontal, atualizadaEm: '', sincronizadaEm: null } : null,
    quadrada: atual.quadrada ? { ...atual.quadrada, atualizadaEm: '', sincronizadaEm: null } : null,
    horizontalEscura: atual.horizontalEscura ? { ...atual.horizontalEscura, atualizadaEm: '', sincronizadaEm: null } : null,
    quadradaEscura: atual.quadradaEscura ? { ...atual.quadradaEscura, atualizadaEm: '', sincronizadaEm: null } : null,
  }
  const varianteCabecalho = varianteDoFundo(tema.primaria)
  const varianteLogin = varianteDoFundo(tema.fundo)
  const previaCabecalho = logoPara('cabecalho', previa, varianteCabecalho)
  const previaLogin = logoPara('login', previa, varianteLogin)

  async function enviar(versao: keyof Rascunho) {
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
      <Faixa texto="A horizontal clara entra no cabeçalho quando o fundo é claro, e a quadrada clara entra no login. No fundo escuro, como o cabeçalho preto, entram as versões de fundo escuro. Se elas não forem enviadas, o app usa a mesma logo. Se só uma versão clara for enviada, ela vale para os dois lugares." />
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {mensagem ? <Faixa texto={mensagem} /> : null}
      {SLOTS.map((slot) => (
        <View key={slot.chave} style={{ gap: 8 }}>
          <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>{slot.titulo}</Text>
          <Text style={{ color: tema.apagado }}>{atual[slot.chave] ? atual[slot.chave]?.nomeArquivo : 'Nenhuma'}</Text>
          {avisos[slot.chave] ? <Faixa tom="alerta" texto={avisos[slot.chave] ?? ''} /> : null}
          {podeLancar ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Botao rotulo={atual[slot.chave] ? 'Trocar' : 'Enviar'} testID={slot.teste} onPress={() => void enviar(slot.chave)} /></View>
              {atual[slot.chave] ? <View style={{ flex: 1 }}><Botao rotulo="Remover" variante="secundario" onPress={() => { setRascunho({ ...atual, [slot.chave]: null }); setAvisos((estado) => ({ ...estado, [slot.chave]: undefined })) }} /></View> : null}
            </View>
          ) : null}
        </View>
      ))}
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Pré-visualização, antes de salvar</Text>
      <Text style={{ color: tema.apagado }}>{descreverUsoLogo(previa)}</Text>
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Cabeçalho</Text>
      <View testID="previa-cabecalho" style={{ backgroundColor: tema.primaria, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'flex-start' }}>
        <QuadroLogo imagem={previaCabecalho} largura={previaCabecalho ? 180 : 64} altura={52} fundo={tema.primaria} padrao="cabecalho" variante={varianteCabecalho} />
      </View>
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Login</Text>
      <View testID="previa-login" style={{ alignSelf: 'flex-start', backgroundColor: tema.fundo, borderWidth: 1, borderColor: tema.borda, borderRadius: 12, padding: 12 }}>
        <QuadroLogo imagem={previaLogin} largura={160} altura={160} padrao="login" variante={varianteLogin} />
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
      {usuario.administradorGeral ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Dados de teste</Text>
          <Text style={{ color: tema.apagado, fontSize: 13 }}>
            Cria duas obras fictícias, com etapas, pesos e avanço: uma com etapas abaixo de 100% (o botão Concluir obra deve recusar) e outra com tudo em 100%. Os engenheiros cadastrados passam a atuar nelas. Os nomes terminam com (teste).
          </Text>
          {obrasDeTeste(base) > 0 ? (
            <Faixa texto="Os dados de teste já foram criados. Procure por (teste) no Cadastro de obras." />
          ) : (
            <Botao
              rotulo="Criar obras de teste"
              variante="secundario"
              desabilitado={formulario.salvando}
              testID="criar-dados-de-teste"
              onPress={() => void formulario.executar(criarObrasDeTeste(base, usuario.id, hojeLocal(), relogioReal()), 'ficar')}
            />
          )}
          <Text style={{ color: tema.apagado, fontSize: 13 }}>
            Cria uma obra fictícia já concluída, com seis apartamentos, vendas em várias situações, valor extra com parcelas recebidas, atrasada e baixada, custos por etapa, terreno e custos de venda. Serve para ver o relatório de Resultado das obras. Cria também a construtora e a filial do RET de teste.
          </Text>
          {obraDeVendasDeTeste(base) ? (
            <Faixa texto="A obra de teste de vendas já foi criada. Procure por [teste vendas] no Cadastro de obras e em Financeiro > Resultado das obras." />
          ) : (
            <Botao
              rotulo="Criar obra de teste com vendas e custos"
              variante="secundario"
              desabilitado={formulario.salvando}
              testID="criar-obra-de-vendas-de-teste"
              onPress={() => void formulario.executar(criarObraDeVendasDeTeste(base, usuario.id, hojeLocal(), relogioReal()), 'ficar')}
            />
          )}
        </View>
      ) : null}
    </Tela>
  )
}
