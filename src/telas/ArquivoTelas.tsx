import { useEffect, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { arquivoPodeSerAberto, enviarArquivo, visualizarArquivo } from '@/dados/arquivos'
import type { Visualizacao } from '@/dados/arquivosComum'
import { rotuloRevisao } from '@/domain/documentos'
import { pode } from '@/domain/permissoes'
import type { ArquivoRevisao } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { Visualizador } from '@/ui/visualizador'

/** Botões de ver e enviar o arquivo de uma revisão. */
export function AcoesDoArquivo({ arquivo, aoVisualizar }: { arquivo: ArquivoRevisao; aoVisualizar?: () => void }) {
  const [aviso, setAviso] = useState<string | null>(null)
  if (!arquivoPodeSerAberto(arquivo)) {
    return <Faixa tom="alerta" texto="Este arquivo foi registrado sem o conteúdo e não pode ser aberto nem enviado. Publique uma nova revisão com o mesmo arquivo." />
  }
  return (
    <View style={{ gap: 8 }}>
      {aoVisualizar ? <Botao rotulo="Visualizar" onPress={aoVisualizar} testID="visualizar-arquivo" /> : null}
      <Botao
        rotulo="Enviar pelo WhatsApp"
        variante="secundario"
        testID="enviar-whatsapp"
        onPress={() => {
          setAviso(null)
          void enviarArquivo(arquivo).then(setAviso).catch(() => setAviso('O envio não foi concluído.'))
        }}
      />
      {aviso ? <Faixa tom="alerta" texto={aviso} /> : null}
    </View>
  )
}

export function VerArquivo({ revisaoId }: { revisaoId: string }) {
  const { base, usuario, perfil } = useSessao()
  const { height } = useWindowDimensions()
  const [visao, setVisao] = useState<Visualizacao | 'carregando' | 'erro'>('carregando')
  const revisao = base?.revisoes.find((item) => item.id === revisaoId)
  const documento = base?.documentos.find((item) => item.id === revisao?.documentoId)
  const permitido = Boolean(base && usuario && perfil && documento && pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, documento.ambito === 'EMPRESA' ? 'documentos_empresa' : 'documentos_obra', 'ver', { obraId: documento.obraId, tipoDocumentoId: documento.tipoDocumentoId }))

  useEffect(() => {
    if (!permitido || !revisao) return
    let ativo = true
    visualizarArquivo(revisao)
      .then((resultado) => ativo && setVisao(resultado))
      .catch(() => ativo && setVisao('erro'))
    return () => {
      ativo = false
    }
  }, [permitido, revisao])

  if (!revisao || !documento) return <Tela titulo="Arquivo"><Faixa tom="erro" texto="Arquivo não encontrado." /></Tela>
  if (!permitido) return <SemPermissao />
  return (
    <Tela titulo={documento.titulo} subtitulo={`${rotuloRevisao(revisao.numero)} · ${revisao.nomeArquivo}`}>
      <AcoesDoArquivo arquivo={revisao} />
      {visao === 'carregando' ? <Faixa texto="Abrindo o arquivo…" /> : null}
      {visao === 'erro' ? <Faixa tom="erro" texto="Não foi possível abrir. Se não houver um leitor para este formato, use o botão de envio." /> : null}
      {typeof visao === 'object' && visao.tipo === 'externo' ? <Faixa texto={visao.mensagem} /> : null}
      {typeof visao === 'object' && visao.tipo === 'indisponivel' ? <Faixa tom="erro" texto="Este arquivo não está mais neste aparelho." /> : null}
      {typeof visao === 'object' && visao.tipo === 'tela' ? <Visualizador uri={visao.uri} imagem={visao.imagem} altura={Math.max(320, height - 320)} /> : null}
    </Tela>
  )
}
