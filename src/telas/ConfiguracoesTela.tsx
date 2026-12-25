import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { aparenciaPadrao, definirAparencia, nomeDaEmpresa, temaPorId, TEMAS } from '@/domain/aparencia'
import { criarObrasDeTeste, obrasDeTeste } from '@/domain/dadosDeTeste'
import { descreverUsoLogo, logoPara, validarLogo } from '@/domain/imagens'
import { definirLogo, relogioReal } from '@/domain/operacoes'
import { pode } from '@/domain/permissoes'
import type { Aparencia, ImagemPronta, LogoEmpresa } from '@/domain/tipos'
import { logoVazia } from '@/domain/tipos'
import { Botao, Campo, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { Quadro, Secao } from '@/ui/quadro'
import { QuadroLogo } from '@/ui/marca'
import { tema, tipografia, varianteDoFundo } from '@/ui/tema'
import { escolherImagem } from '@/telas/escolherImagem'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'

type Rascunho = {
  horizontal: ImagemPronta | null
  quadrada: ImagemPronta | null
  horizontalEscura: ImagemPronta | null
  quadradaEscura: ImagemPronta | null
}

const OUTRAS_VERSOES: { chave: keyof Rascunho; titulo: string; teste: string }[] = [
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
  const [escolha, setEscolha] = useState<Partial<Aparencia>>({})
  const [avisos, setAvisos] = useState<Partial<Record<keyof Rascunho, string>>>({})
  const [secao, setSecao] = useState<'versoes' | 'arquivo' | 'teste' | null>(null)
  if (!base || !usuario || !perfil) return null
  const podeVer = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'configuracao_empresa', 'ver')
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'configuracao_empresa', 'lancar')
  if (!podeVer && !usuario.administradorGeral) return <SemPermissao />
  const salva = base.aparencia ?? aparenciaPadrao()
  const aparencia: Aparencia = { ...salva, ...escolha }
  const cores = temaPorId(aparencia.tema)
  const atual = rascunho ?? rascunhoDaLogo(base.logo ?? logoVazia())
  const previa: LogoEmpresa = {
    ...logoVazia(),
    horizontal: atual.horizontal ? { ...atual.horizontal, atualizadaEm: '', sincronizadaEm: null } : null,
    quadrada: atual.quadrada ? { ...atual.quadrada, atualizadaEm: '', sincronizadaEm: null } : null,
    horizontalEscura: atual.horizontalEscura ? { ...atual.horizontalEscura, atualizadaEm: '', sincronizadaEm: null } : null,
    quadradaEscura: atual.quadradaEscura ? { ...atual.quadradaEscura, atualizadaEm: '', sincronizadaEm: null } : null,
  }
  const varianteCabecalho = varianteDoFundo(cores.primaria)
  const varianteLogin = varianteDoFundo(tema.fundo)
  const previaCabecalho = logoPara('cabecalho', previa, varianteCabecalho)
  const previaLogin = logoPara('login', previa, varianteLogin)
  const alternarSecao = (chave: 'versoes' | 'arquivo' | 'teste') => setSecao((aberta) => (aberta === chave ? null : chave))
  const mudou = rascunho !== null || aparencia.tema !== salva.tema || aparencia.nomeEmpresa !== salva.nomeEmpresa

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
  }

  function remover(versao: keyof Rascunho) {
    setRascunho({ ...atual, [versao]: null })
    setAvisos((estado) => ({ ...estado, [versao]: undefined }))
  }

  function salvar() {
    if (!base || !usuario) return
    const comLogo = rascunho ? definirLogo(base, usuario.id, atual, relogioReal()) : { ok: true as const, base }
    const resultado = comLogo.ok ? definirAparencia(comLogo.base, usuario.id, aparencia) : comLogo
    void formulario.executar(resultado, 'ficar', 'Aparência salva.').then((ok) => {
      if (!ok) return
      setRascunho(null)
      setEscolha({})
    })
  }

  function voltarAoPadrao() {
    if (!base || !usuario) return
    const resultado = definirAparencia(base, usuario.id, { ...salva, tema: 'preto' })
    void formulario.executar(resultado, 'ficar', 'Cores de volta ao preto e dourado.').then((ok) => {
      if (ok) setEscolha(({ tema: _tema, ...resto }) => resto)
    })
  }

  const botoesDaLogo = (versao: keyof Rascunho, teste: string) => (podeLancar ? (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <View style={{ flex: 1 }}><Botao rotulo={atual[versao] ? 'Trocar' : 'Enviar'} variante="secundario" testID={teste} onPress={() => void enviar(versao)} /></View>
      {atual[versao] ? <View style={{ flex: 1 }}><Botao rotulo="Remover" variante="secundario" onPress={() => remover(versao)} /></View> : null}
    </View>
  ) : null)
  const principal = atual.horizontal ? previa.horizontal : null

  return (
    <Tela titulo="Configurações de tela" subtitulo="Logo e cores" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {podeLancar ? null : <Faixa texto="Seu perfil vê a aparência, mas não altera. Peça a permissão Lançar em Configurações da empresa." />}
        <Quadro titulo="Empresa">
          <Campo rotulo="Nome da construtora" valor={aparencia.nomeEmpresa} onChange={(valor) => setEscolha((anterior) => ({ ...anterior, nomeEmpresa: valor }))} erro={formulario.erros.nomeEmpresa} editavel={podeLancar} dica="Aparece na entrada do aplicativo e nos PDFs." testID="nome-da-construtora" />
          {principal ? (
            <>
              <View style={estilos.imagem}><QuadroLogo imagem={principal} largura={220} altura={80} padrao="cabecalho" variante="clara" /></View>
              {botoesDaLogo('horizontal', 'enviar-logo-horizontal')}
            </>
          ) : (
            <Pressable accessibilityRole="button" disabled={!podeLancar} onPress={() => void enviar('horizontal')} style={estilos.solte} testID="enviar-logo-horizontal">
              <Text style={estilos.mais}>+</Text>
              <Text style={estilos.convite}>Coloque sua logomarca aqui</Text>
              <Text style={estilos.detalhe}>PNG ou SVG, de preferência com fundo transparente</Text>
            </Pressable>
          )}
          {avisos.horizontal ? <Faixa tom="alerta" texto={avisos.horizontal} /> : null}
        </Quadro>
        <Quadro titulo="Cores do aplicativo">
          <View style={estilos.grade}>
            {TEMAS.map((item) => {
              const marcado = item.id === aparencia.tema
              return (
                <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: marcado }} disabled={!podeLancar} onPress={() => setEscolha((anterior) => ({ ...anterior, tema: item.id }))} style={[estilos.cartao, marcado && estilos.cartaoMarcado]} testID={`tema-${item.id}`}>
                  <View style={{ height: 24, borderRadius: 4, backgroundColor: item.primaria }} />
                  <View style={{ height: 4, backgroundColor: item.dourado, marginTop: 2 }} />
                  <View style={{ flexDirection: 'row', gap: 4, marginVertical: 5 }}>
                    <View style={{ flex: 1, height: 12, borderRadius: 3, backgroundColor: item.primaria }} />
                    <View style={{ flex: 1, height: 12, borderRadius: 3, backgroundColor: item.douradoFundo }} />
                  </View>
                  <Text style={estilos.nomeDoTema}>{marcado ? '✓ ' : ''}{item.nome}</Text>
                </Pressable>
              )
            })}
          </View>
        </Quadro>
        <Quadro titulo="Pré-visualização">
          <View style={estilos.amostra}>
            <View testID="previa-cabecalho" style={{ backgroundColor: cores.primaria, padding: 12, gap: 4, alignItems: 'flex-start', borderBottomWidth: 4, borderBottomColor: cores.dourado }}>
              <QuadroLogo imagem={previaCabecalho} largura={previaCabecalho ? 150 : 56} altura={40} fundo={cores.primaria} padrao="cabecalho" variante={varianteCabecalho} />
              <Text style={estilos.tituloDaAmostra}>Contas a pagar</Text>
              <Text style={{ color: tema.sobrePrimariaSuave, fontSize: 12 }}>{nomeDaEmpresa({ aparencia })}</Text>
            </View>
            <View style={{ padding: 8, gap: 8 }}>
              <View style={[estilos.botaoDaAmostra, { backgroundColor: cores.primaria }]}><Text style={estilos.textoDoBotao}>+ Novo lançamento</Text></View>
              <View style={estilos.quadroDaAmostra}>
                <Text style={[estilos.faixaDaAmostra, { backgroundColor: cores.douradoFundo, borderLeftColor: cores.dourado }]}>Residencial Exemplo</Text>
                <View style={estilos.linha}><Text style={estilos.item}>Cimento</Text><Text style={[estilos.situacao, { color: tema.perigo }]}>Vencido</Text></View>
                <View style={estilos.linha}><Text style={estilos.item}>Areia</Text><Text style={[estilos.situacao, { color: tema.sucesso }]}>Pago</Text></View>
              </View>
            </View>
          </View>
          <Text style={estilos.detalhe}>Vencido, pago e avisos mantêm as mesmas cores em todos os temas.</Text>
        </Quadro>
        <Secao titulo="Outras versões da logo" embaixo detalhe="Quadrada e fundo escuro, se quiser" aberta={secao === 'versoes'} onAlternar={() => alternarSecao('versoes')}>
          {OUTRAS_VERSOES.map((slot) => (
            <View key={slot.chave} style={{ gap: 6 }}>
              <Text style={estilos.nomeDoTema}>{slot.titulo}</Text>
              <Text style={estilos.detalhe}>{atual[slot.chave]?.nomeArquivo ?? 'Nenhuma'}</Text>
              {avisos[slot.chave] ? <Faixa tom="alerta" texto={avisos[slot.chave] ?? ''} /> : null}
              {botoesDaLogo(slot.chave, slot.teste)}
            </View>
          ))}
          <Text style={estilos.nomeDoTema}>Na tela de entrada</Text>
          <View testID="previa-login" style={estilos.entrada}>
            <QuadroLogo imagem={previaLogin} largura={140} altura={140} padrao="login" variante={varianteLogin} />
          </View>
        </Secao>
        <Secao titulo="Como preparar o arquivo" embaixo detalhe="PNG ou SVG, lado maior de 512 px" aberta={secao === 'arquivo'} onAlternar={() => alternarSecao('arquivo')}>
          <Faixa texto="PNG com fundo transparente, de preferência, ou SVG. O lado maior deve ter pelo menos 512 px. Se for menor, a logo pode ser salva mesmo assim. A proporção é mantida: não estica nem corta." />
          <Faixa texto="A horizontal clara entra no cabeçalho quando o fundo é claro, e a quadrada clara entra no login. No fundo escuro, como o cabeçalho, entram as versões de fundo escuro. Se elas não forem enviadas, o app usa a mesma logo. Se só uma versão clara for enviada, ela vale para os dois lugares." />
          <Text style={estilos.detalhe}>{descreverUsoLogo(previa)}</Text>
        </Secao>
        {podeLancar ? (
          <>
            <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar aparência'} desabilitado={formulario.salvando || !mudou} testID="salvar-aparencia" onPress={salvar} />
            <Pressable accessibilityRole="button" hitSlop={8} onPress={voltarAoPadrao} testID="voltar-ao-padrao">
              <Text style={estilos.padrao}>Voltar ao padrão</Text>
            </Pressable>
          </>
        ) : null}
        {usuario.administradorGeral ? (
          <Secao titulo="Dados de teste" embaixo detalhe="Criar obras fictícias" aberta={secao === 'teste'} onAlternar={() => alternarSecao('teste')}>
            <Text style={estilos.detalhe}>
              Cria duas obras fictícias, com etapas, pesos e avanço: uma com etapas abaixo de 100% (o botão Concluir obra deve recusar) e outra com tudo em 100%. Os engenheiros cadastrados passam a atuar nelas. Os nomes terminam com (teste).
            </Text>
            {obrasDeTeste(base) > 0 ? (
              <Faixa texto="Os dados de teste já foram criados. Procure por (teste) no Cadastro de obras." />
            ) : (
              <Botao rotulo="Criar obras de teste" variante="secundario" desabilitado={formulario.salvando} testID="criar-dados-de-teste" onPress={() => void formulario.executar(criarObrasDeTeste(base, usuario.id, hojeLocal(), relogioReal()), 'ficar')} />
            )}
          </Secao>
        ) : null}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  solte: { alignItems: 'center', gap: 2, paddingVertical: 18, paddingHorizontal: 10, borderWidth: 2, borderStyle: 'dashed', borderColor: tema.destaqueForte, borderRadius: 8 },
  mais: { ...tipografia.titulo, color: tema.tinta, fontSize: 24 },
  convite: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12, textAlign: 'center' },
  imagem: { alignItems: 'center', paddingVertical: 8, borderWidth: 1, borderColor: tema.fio, borderRadius: 8 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  cartao: { width: '48.5%', borderWidth: 1, borderColor: tema.fio, borderRadius: 8, padding: 6 },
  cartaoMarcado: { borderWidth: 3, borderColor: tema.tinta, padding: 4 },
  nomeDoTema: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textAlign: 'center' },
  amostra: { borderWidth: 1, borderColor: tema.fio, borderRadius: 8, overflow: 'hidden', backgroundColor: tema.papel },
  tituloDaAmostra: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 16 },
  botaoDaAmostra: { borderRadius: 4, paddingVertical: 9, alignItems: 'center' },
  textoDoBotao: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 13 },
  quadroDaAmostra: { borderWidth: 1, borderColor: tema.fio, borderRadius: 6, overflow: 'hidden', backgroundColor: tema.branco },
  faixaDaAmostra: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, borderLeftWidth: 4, paddingHorizontal: 8, paddingVertical: 6 },
  linha: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6 },
  item: { ...tipografia.texto, color: tema.tinta, fontSize: 12 },
  situacao: { ...tipografia.titulo, fontSize: 12 },
  entrada: { alignSelf: 'center', backgroundColor: tema.fundo, borderWidth: 1, borderColor: tema.fio, borderRadius: 8, padding: 10 },
  padrao: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', textDecorationLine: 'underline', paddingVertical: 10 },
}))
