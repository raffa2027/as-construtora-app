import * as DocumentPicker from 'expo-document-picker'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { formatarDataHora, formatarDataIso } from '@/domain/datas'
import { rotuloUnidade } from '@/domain/unidades'
import { revisaoVigente, rotuloRevisao, situacaoValidade, textoSituacaoValidade } from '@/domain/documentos'
import {
  criarDocumento,
  criarRevogacao,
  excluirDocumento,
  excluirRevogacao,
  novaRevisao,
  relogioReal,
  salvarTipoDocumento,
  type EntradaRevogacao,
  type EntradaTipoDocumento,
} from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { AmbitoDocumento, ArquivoRevisao, BaseDados, Documento, EscopoRevogacao } from '@/domain/tipos'
import { arquivoPodeSerAberto, guardarArquivo } from '@/dados/arquivos'
import { useSessao } from '@/estado/sessao'
import { AcoesDoArquivo } from '@/telas/ArquivoTelas'
import { Botao, Campo, CampoData, Cartao, Faixa, Interruptor, Seletor, SemPermissao, Selo, Tela, Vazio } from '@/ui/componentes'
import { Etiqueta, Filtros, Linha, Lista } from '@/ui/lista'
import { hojeLocal } from '@/telas/hoje'
import { tema } from '@/ui/tema'
import { useFormulario } from '@/telas/usarFormulario'

async function escolherArquivo(): Promise<ArquivoRevisao | null> {
  const resultado = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, base64: Platform.OS === 'web' })
  if (resultado.canceled) return null
  const asset = resultado.assets[0]
  if (!asset) return null
  return guardarArquivo({
    nomeArquivo: asset.name,
    mime: asset.mimeType ?? 'application/octet-stream',
    tamanho: asset.size ?? null,
    uri: asset.uri,
    base64: asset.base64 ?? null,
  })
}

function textoTamanho(bytes: number | null): string {
  if (bytes === null) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

/** Acesso ao cadastro único de tipos, no topo das telas de documentos. */
function LinkTiposDeDocumento() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'tipos_documento', 'ver')) return null
  return (
    <Lista>
      <Linha primeira titulo="Tipos de documento" detalhe="Cadastro único, usado em todas as obras." onPress={() => router.push('/documentos/tipos')} />
    </Lista>
  )
}

/** Cria um tipo sem sair da inclusão do documento. */
function NovoTipo({ ambito, formulario, aoCriar }: { ambito: AmbitoDocumento; formulario: ReturnType<typeof useFormulario>; aoCriar: (tipoId: string) => void }) {
  const vazio = { nome: '', temValidade: false, antecedencia: '', porUnidade: false }
  const [aberto, setAberto] = useState(false)
  const [novo, setNovo] = useState(vazio)
  const { base, usuario, perfil } = formulario
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'tipos_documento', 'lancar')) return null
  const mudar = (parcial: Partial<typeof vazio>) => setNovo((atual) => ({ ...atual, ...parcial }))
  function fechar() {
    setAberto(false)
    setNovo(vazio)
    formulario.setErro(null)
  }
  if (!aberto) return <Botao rotulo="+ Novo tipo" variante="fantasma" testID="novo-tipo" onPress={() => setAberto(true)} />
  return (
    <View style={{ gap: 10, backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12 }}>
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>{ambito === 'EMPRESA' ? 'Novo tipo da empresa' : 'Novo tipo para as obras'}</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>{ambito === 'EMPRESA' ? 'Fica disponível nos documentos da empresa.' : 'Fica disponível em todas as obras.'}</Text>
      <Campo rotulo="Nome do tipo" valor={novo.nome} onChange={(nome) => mudar({ nome })} erro={formulario.erros.nome} />
      {ambito === 'OBRA' ? <Interruptor rotulo="Um documento por unidade (apartamento)" valor={novo.porUnidade} onChange={(porUnidade) => mudar({ porUnidade })} /> : null}
      <Interruptor rotulo="Tem validade" valor={novo.temValidade} onChange={(temValidade) => mudar({ temValidade })} />
      {novo.temValidade ? <Campo rotulo="Antecedência do aviso (dias)" valor={novo.antecedencia} onChange={(antecedencia) => mudar({ antecedencia })} erro={formulario.erros.antecedencia} teclado="number-pad" /> : null}
      <Botao
        rotulo="Cadastrar tipo"
        desabilitado={formulario.salvando}
        testID="salvar-novo-tipo"
        onPress={() => {
          const resultado = salvarTipoDocumento(base, usuario.id, null, { ...novo, ambito, ativo: true }, relogioReal())
          void formulario.executar(resultado, 'ficar').then(() => {
            if (!resultado.ok || !resultado.id) return
            aoCriar(resultado.id)
            fechar()
          })
        }}
      />
      <Botao rotulo="Cancelar" variante="fantasma" onPress={fechar} />
    </View>
  )
}

function AtalhosDeDocumentos() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const podeRevogar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  return (
    <>
      {podeRevogar ? <Botao rotulo="Revogar acesso" variante="secundario" onPress={() => router.push('/documentos/revogacoes')} testID="abrir-revogacoes" /> : null}
    </>
  )
}

type FiltroValidade = '' | 'vencido' | 'avisar' | 'ok'

function grupoDaValidade(base: BaseDados, documento: Documento, hoje: string): Exclude<FiltroValidade, ''> {
  const tipo = base.tiposDocumento.find((item) => item.id === documento.tipoDocumentoId)
  const situacao = situacaoValidade(documento.validade, tipo?.antecedenciaDias ?? null, hoje).situacao
  return situacao === 'vencido' || situacao === 'avisar' ? situacao : 'ok'
}

function filtrosDeValidade(base: BaseDados, documentos: Documento[], escolhido: FiltroValidade, hoje: string) {
  const quantos = (grupo: FiltroValidade) => documentos.filter((documento) => grupoDaValidade(base, documento, hoje) === grupo).length
  return [
    { valor: '', nome: 'Todos', quantidade: documentos.length },
    ...([['vencido', 'Vencidos'], ['avisar', 'Vencem em breve'], ['ok', 'Em dia']] as const)
      .map(([valor, nome]) => ({ valor: valor as string, nome, quantidade: quantos(valor) }))
      .filter((opcao) => opcao.quantidade > 0 || opcao.valor === escolhido),
  ]
}

function LinhaDocumento({ base, documento, primeira }: { base: BaseDados; documento: Documento; primeira: boolean }) {
  const router = useRouter()
  const hoje = hojeLocal()
  const tipo = base.tiposDocumento.find((item) => item.id === documento.tipoDocumentoId)
  const vigente = revisaoVigente(base.revisoes.filter((item) => item.documentoId === documento.id))
  const unidade = documento.unidadeId ? base.unidades.find((item) => item.id === documento.unidadeId) : undefined
  const situacao = situacaoValidade(documento.validade, tipo?.antecedenciaDias ?? null, hoje)
  const etiqueta = situacao.situacao === 'vencido'
    ? <Etiqueta texto="Vencido" tom="ruim" />
    : situacao.situacao === 'avisar'
      ? <Etiqueta texto="Vence em breve" tom="atencao" />
      : situacao.situacao === 'ok' ? <Etiqueta texto="Em dia" tom="bom" /> : null
  return (
    <Linha
      primeira={primeira}
      titulo={documento.titulo}
      detalhe={[unidade ? rotuloUnidade(unidade) : '', vigente ? rotuloRevisao(vigente.numero) : 'sem revisão', documento.validade ? `validade ${formatarDataIso(documento.validade)}` : '', textoSituacaoValidade(situacao)].filter(Boolean).join(' · ')}
      direita={etiqueta}
      onPress={() => router.push(`/documentos/${documento.id}`)}
    />
  )
}

/** Documentos separados por tipo, cada um numa linha. */
function DocumentosPorTipo({ base, documentos, totalUnidades }: { base: BaseDados; documentos: Documento[]; totalUnidades: number }) {
  const tipos = base.tiposDocumento
    .filter((tipo) => documentos.some((documento) => documento.tipoDocumentoId === tipo.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return (
    <>
      {tipos.map((tipo) => {
        const doTipo = documentos
          .filter((documento) => documento.tipoDocumentoId === tipo.id)
          .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }))
        return (
          <View key={tipo.id} style={{ gap: 6 }}>
            <Text style={{ color: tema.apagado, fontSize: 13, fontWeight: '700' }}>
              {tipo.porUnidade ? `${tipo.nome} · ${doTipo.length} de ${totalUnidades} ${totalUnidades === 1 ? 'apartamento' : 'apartamentos'}` : `${tipo.nome} · ${doTipo.length}`}
            </Text>
            <Lista>
              {doTipo.map((documento, indice) => <LinhaDocumento key={documento.id} base={base} documento={documento} primeira={indice === 0} />)}
            </Lista>
          </View>
        )
      })}
    </>
  )
}

export function DocumentosDaEmpresa() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [filtro, setFiltro] = useState<FiltroValidade>('')
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_empresa', 'ver')) return <SemPermissao />
  const documentos = base.documentos
    .filter((documento) => documento.ambito === 'EMPRESA')
    .filter((documento) => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_empresa', 'ver', { tipoDocumentoId: documento.tipoDocumentoId }))
  const hoje = hojeLocal()
  const visiveis = documentos.filter((documento) => !filtro || grupoDaValidade(base, documento, hoje) === filtro)
  const podeIncluir = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_empresa', 'lancar')
  return (
    <Tela
      titulo="Documentos da empresa"
      subtitulo="A consulta mostra a revisão vigente."
      fixo={documentos.length ? <Filtros opcoes={filtrosDeValidade(base, documentos, filtro, hoje)} valor={filtro} onChange={(valor) => setFiltro(valor as FiltroValidade)} /> : undefined}
      rodape={podeIncluir ? <Botao rotulo="+ Incluir documento" testID="incluir-documento" onPress={() => router.push('/documentos/novo?ambito=EMPRESA')} /> : undefined}
    >
      <LinkTiposDeDocumento />
      {documentos.length === 0 ? <Vazio titulo="Nenhum documento" texto="Inclua o arquivo. A primeira versão vira rev. 01." /> : null}
      {documentos.length > 0 && visiveis.length === 0 ? <Vazio titulo="Nenhum documento neste filtro" texto="Toque em Todos para ver os demais." /> : null}
      <DocumentosPorTipo base={base} documentos={visiveis} totalUnidades={0} />
      <AtalhosDeDocumentos />
    </Tela>
  )
}

/** Tela dos documentos de uma obra. Com várias obras, a pessoa escolhe qual ver. */
function TelaDocumentosDeObra({ titulo, obraId, escolher }: { titulo: string; obraId: string | null; escolher?: (obraId: string | null) => void }) {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [filtro, setFiltro] = useState<FiltroValidade>('')
  if (!base || !usuario || !perfil) return null
  const obras = [...obrasVisiveis(base, usuario, perfil)].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const obra = obras.find((item) => item.id === obraId)
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_obra', 'ver', { obraId })) return <SemPermissao />
  const documentos = obra
    ? base.documentos.filter((documento) => documento.ambito === 'OBRA' && documento.obraId === obra.id
      && pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_obra', 'ver', { obraId: obra.id, tipoDocumentoId: documento.tipoDocumentoId }))
    : []
  const hoje = hojeLocal()
  const visiveis = documentos.filter((documento) => !filtro || grupoDaValidade(base, documento, hoje) === filtro)
  const podeIncluir = Boolean(obra) && pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_obra', 'lancar', { obraId })
  return (
    <Tela
      titulo={titulo}
      subtitulo={escolher ? 'Escolha a obra para ver os documentos dela.' : obra?.nome}
      fixo={documentos.length ? <Filtros opcoes={filtrosDeValidade(base, documentos, filtro, hoje)} valor={filtro} onChange={(valor) => setFiltro(valor as FiltroValidade)} /> : undefined}
      rodape={podeIncluir ? <Botao rotulo="+ Incluir documento" testID="incluir-documento-obra" onPress={() => router.push(`/documentos/novo?ambito=OBRA&obraId=${obraId}`)} /> : undefined}
    >
      {obras.length === 0 ? <Vazio titulo="Nenhuma obra no seu recorte" texto="O administrador vincula as obras em que você atua." /> : null}
      {escolher && obras.length ? <Seletor rotulo="Obra" valor={obraId} opcoes={obras.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={escolher} /> : null}
      {!escolher && !obra ? <Faixa tom="erro" texto="Obra não encontrada no seu recorte." /> : null}
      <LinkTiposDeDocumento />
      {obra && documentos.length === 0 ? <Vazio titulo="Nenhum documento" texto="Inclua o arquivo. A primeira versão vira rev. 01." /> : null}
      {documentos.length > 0 && visiveis.length === 0 ? <Vazio titulo="Nenhum documento neste filtro" texto="Toque em Todos para ver os demais." /> : null}
      <DocumentosPorTipo base={base} documentos={visiveis} totalUnidades={base.unidades.filter((unidade) => unidade.obraId === obraId).length} />
      <AtalhosDeDocumentos />
    </Tela>
  )
}

export function DocumentosDasObras() {
  const { base, usuario, perfil } = useSessao()
  const [escolhida, setEscolhida] = useState<string | null>(null)
  if (!base || !usuario || !perfil) return null
  const primeira = [...obrasVisiveis(base, usuario, perfil)].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))[0]?.id ?? null
  return <TelaDocumentosDeObra titulo="Documentos das obras" obraId={escolhida ?? primeira} escolher={setEscolhida} />
}

export function PaginaDocumentosDaObra({ obraId }: { obraId: string }) {
  return <TelaDocumentosDeObra titulo="Documentos da obra" obraId={obraId} />
}

export function FormularioDocumento({ ambitoInicial, obraIdInicial }: { ambitoInicial: string; obraIdInicial: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const [ambito, setAmbito] = useState<AmbitoDocumento>(ambitoInicial === 'EMPRESA' ? 'EMPRESA' : 'OBRA')
  const [obraId, setObraId] = useState<string | null>(obraIdInicial || null)
  const [tipoId, setTipoId] = useState<string | null>(null)
  const [unidadeId, setUnidadeId] = useState<string | null>(null)
  const [titulo, setTitulo] = useState('')
  const [validade, setValidade] = useState('')
  const [arquivo, setArquivo] = useState<ArquivoRevisao | null>(null)
  if (!base || !usuario || !perfil) return null
  const verEmpresa = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_empresa', 'lancar')
  const verObra = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'documentos_obra', 'lancar')
  if (!verEmpresa && !verObra) return <SemPermissao />
  const obras = obrasVisiveis(base, usuario, perfil)
  const tipos = base.tiposDocumento.filter((tipo) => tipo.ativo && tipo.ambito === ambito)
  const tipo = tipos.find((item) => item.id === tipoId)
  const unidadesDaObra = base.unidades.filter((item) => item.obraId === obraId).sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }))
  return (
    <Tela titulo="Incluir documento">
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {verEmpresa && verObra ? (
        <Seletor rotulo="Âmbito" valor={ambito} opcoes={[{ valor: 'EMPRESA', rotulo: 'Empresa' }, { valor: 'OBRA', rotulo: 'Obra' }]} onChange={(valor) => { setAmbito((valor ?? 'OBRA') as AmbitoDocumento); setTipoId(null); setUnidadeId(null) }} />
      ) : (
        <Faixa texto={ambito === 'EMPRESA' ? 'Documento da empresa.' : 'Documento da obra. Quem está no canteiro inclui e não exclui.'} />
      )}
      {ambito === 'OBRA' ? (
        <Seletor rotulo="Obra" valor={obraId} opcoes={obras.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => { setObraId(valor); setUnidadeId(null) }} erro={formulario.erros.obraId} />
      ) : null}
      <Seletor rotulo="Tipo" valor={tipoId} opcoes={tipos.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={(valor) => { setTipoId(valor); setUnidadeId(null) }} erro={formulario.erros.tipoDocumentoId} dica={tipos.length === 0 ? 'Cadastre o tipo antes. Só o administrador cria tipo, no padrão.' : undefined} />
      <NovoTipo key={ambito} ambito={ambito} formulario={formulario} aoCriar={(id) => { setTipoId(id); setUnidadeId(null) }} />
      {tipo?.porUnidade ? (
        <Seletor
          rotulo="Unidade (apartamento)"
          valor={unidadeId}
          opcoes={unidadesDaObra.map((item) => ({ valor: item.id, rotulo: rotuloUnidade(item) }))}
          onChange={(valor) => {
            setUnidadeId(valor)
            const escolhida = unidadesDaObra.find((item) => item.id === valor)
            if (escolhida && !titulo.trim()) setTitulo(`${tipo.nome} – ${rotuloUnidade(escolhida)}`)
          }}
          erro={formulario.erros.unidadeId}
          dica={!obraId ? 'Escolha a obra para listar os apartamentos.' : unidadesDaObra.length === 0 ? 'Esta obra ainda não tem unidades. Cadastre-as na obra.' : 'Este tipo é um documento por apartamento.'}
        />
      ) : null}
      <Campo rotulo="Título" valor={titulo} onChange={setTitulo} erro={formulario.erros.titulo} testID="documento-titulo" />
      {tipo?.temValidade ? <CampoData rotulo="Validade" valor={validade} onChange={setValidade} erro={formulario.erros.validade} dica="Obrigatória neste tipo. dia/mês/ano" /> : null}
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>Arquivo do documento</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>Anexe o PDF, a foto ou outro arquivo. Ele vira a revisão 01 do documento.</Text>
      {arquivo ? (
        <Faixa texto={`${arquivo.nomeArquivo}${arquivo.tamanho !== null ? ` · ${textoTamanho(arquivo.tamanho)}` : ''}`} />
      ) : null}
      {arquivo && !arquivoPodeSerAberto(arquivo) ? (
        <Faixa tom="alerta" texto="Arquivo grande demais para o navegador: ele fica só registrado. Use até 1 MB aqui, ou anexe pelo celular." />
      ) : null}
      <Botao rotulo={arquivo ? 'Trocar arquivo' : 'Escolher arquivo (PDF ou outro)'} variante="secundario" testID="anexar-arquivo" onPress={() => void escolherArquivo().then((escolhido) => escolhido && setArquivo(escolhido)).catch(() => formulario.setErro('Não foi possível guardar este arquivo no aparelho.'))} />
      {formulario.erros.arquivo ? <Text style={{ color: tema.perigo }}>{formulario.erros.arquivo}</Text> : null}
      <Botao
        rotulo={formulario.salvando ? 'Salvando…' : 'Salvar documento'}
        desabilitado={formulario.salvando || !tipoId}
        testID="salvar-documento"
        onPress={() => {
          if (!tipoId || !arquivo) {
            formulario.setErro('Anexe o arquivo da revisão.')
            return
          }
          const resultado = criarDocumento(base, usuario.id, {
            ambito,
            obraId: ambito === 'OBRA' ? obraId : null,
            tipoDocumentoId: tipoId,
            unidadeId: tipo?.porUnidade ? unidadeId : null,
            titulo,
            validade,
            arquivo,
          }, relogioReal())
          void formulario.executar(resultado, resultado.ok && resultado.id ? `/documentos/${resultado.id}` : undefined)
        }}
      />
    </Tela>
  )
}

export function DetalheDocumento({ documentoId }: { documentoId: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario, perfil } = formulario
  const [validade, setValidade] = useState('')
  const [arquivo, setArquivo] = useState<ArquivoRevisao | null>(null)
  const [motivo, setMotivo] = useState('')
  const [pedindoMotivo, setPedindoMotivo] = useState(false)
  if (!base || !usuario || !perfil) return null
  const documento = base.documentos.find((item) => item.id === documentoId)
  if (!documento) return <Tela titulo="Documento"><Faixa tom="erro" texto="Documento não encontrado." /></Tela>
  const modulo = documento.ambito === 'EMPRESA' ? 'documentos_empresa' : 'documentos_obra'
  const contexto = { obraId: documento.obraId, tipoDocumentoId: documento.tipoDocumentoId }
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'ver', contexto)) return <SemPermissao />
  const tipo = base.tiposDocumento.find((item) => item.id === documento.tipoDocumentoId)
  const revisoes = base.revisoes.filter((item) => item.documentoId === documento.id).sort((a, b) => b.numero - a.numero)
  const vigente = revisoes.find((item) => item.vigente)
  const podeIncluir = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'lancar', contexto)
  const podeExcluir = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'excluir', contexto)
  const obra = base.obras.find((item) => item.id === documento.obraId)
  const unidadeDoc = documento.unidadeId ? base.unidades.find((item) => item.id === documento.unidadeId) : undefined
  return (
    <Tela titulo={documento.titulo} subtitulo={tipo?.nome ?? 'Documento'}>
      <Selo texto={vigente ? rotuloRevisao(vigente.numero) : 'Sem revisão'} />
      <Text style={{ color: tema.apagado }}>{documento.ambito === 'EMPRESA' ? 'Empresa' : obra?.nome ?? 'Obra'}</Text>
      {unidadeDoc ? <Text style={{ color: tema.tinta }}>{`Unidade: ${rotuloUnidade(unidadeDoc)}`}</Text> : null}
      {documento.validade ? <Text style={{ color: tema.tinta }}>Validade: {formatarDataIso(documento.validade)}</Text> : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {vigente ? (
        <>
          <Cartao titulo={vigente.nomeArquivo} detalhe={`${formatarDataHora(vigente.criadaEm)} · ${vigente.autorNome}`} extra="Arquivo vigente" />
          <AcoesDoArquivo arquivo={vigente} aoVisualizar={() => router.push(`/documentos/ver/${vigente.id}`)} />
        </>
      ) : null}
      {podeIncluir ? (
        <>
          <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Nova revisão</Text>
          {tipo?.temValidade ? <CampoData rotulo="Validade da nova revisão" valor={validade} onChange={setValidade} /> : null}
          <Botao rotulo={arquivo ? arquivo.nomeArquivo : 'Anexar nova revisão'} variante="secundario" onPress={() => void escolherArquivo().then((escolhido) => escolhido && setArquivo(escolhido)).catch(() => formulario.setErro('Não foi possível guardar este arquivo no aparelho.'))} />
          <Botao
            rotulo={formulario.salvando ? 'Salvando…' : 'Publicar revisão'}
            desabilitado={formulario.salvando}
            onPress={() => {
              if (!arquivo) {
                formulario.setErro('Anexe o arquivo da nova revisão.')
                return
              }
              const resultado = novaRevisao(base, usuario.id, documento.id, { validade: validade || formatarDataIso(documento.validade), arquivo }, relogioReal())
              if (resultado.ok) {
                setArquivo(null)
                setValidade('')
              }
              void formulario.executar(resultado, `/documentos/${documento.id}`)
            }}
          />
        </>
      ) : null}
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Histórico</Text>
      {revisoes.map((revisao) => (
        <Pressable key={revisao.id} accessibilityRole="button" accessibilityLabel={`Visualizar ${rotuloRevisao(revisao.numero)}`} onPress={() => router.push(`/documentos/ver/${revisao.id}`)}>
          <View style={{ backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 4 }}>
            <Text style={{ color: tema.tinta, fontWeight: '700' }}>{rotuloRevisao(revisao.numero)} · {revisao.nomeArquivo}</Text>
            <Text style={{ color: tema.apagado }}>{formatarDataHora(revisao.criadaEm)} · {revisao.autorNome}{revisao.vigente ? ' · vigente' : ''}{revisao.excluida ? ` · excluída em ${formatarDataHora(revisao.excluidaEm ?? '')} por ${revisao.excluidaPorNome}: ${revisao.motivoExclusao}` : ''}</Text>
          </View>
        </Pressable>
      ))}
      {podeExcluir && !pedindoMotivo ? <Botao rotulo="Excluir documento" variante="perigo" testID="excluir-documento" onPress={() => setPedindoMotivo(true)} /> : null}
      {podeExcluir && pedindoMotivo ? (
        <>
          <Faixa tom="alerta" texto="A revisão vigente vai para o histórico, marcada como excluída. As anteriores permanecem. Nada é apagado." />
          <Campo rotulo="Motivo" valor={motivo} onChange={setMotivo} testID="motivo-exclusao" />
          <Botao rotulo="Confirmar exclusão" variante="perigo" testID="confirmar-exclusao" onPress={() => void formulario.executar(excluirDocumento(base, usuario.id, documento.id, motivo, relogioReal()), 'ficar')} />
        </>
      ) : null}
    </Tela>
  )
}

export function TiposDocumento() {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const [editando, setEditando] = useState<string | null>(null)
  const [entrada, setEntrada] = useState<EntradaTipoDocumento>({ nome: '', ambito: 'OBRA', temValidade: false, antecedencia: '', ativo: true, porUnidade: false })
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'tipos_documento', 'ver')) return <SemPermissao />
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'tipos_documento', 'lancar')
  const ambitoDaLista = (editando ? base.tiposDocumento.find((item) => item.id === editando)?.ambito : undefined) ?? entrada.ambito
  const nomeAmbito = ambitoDaLista === 'EMPRESA' ? 'empresa' : 'obra'
  const tipos = base.tiposDocumento
    .filter((tipo) => tipo.ambito === ambitoDaLista)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return (
    <Tela titulo="Tipos de documento" subtitulo="A antecedência do aviso substitui um prazo fixo.">
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {podeLancar ? (
        <>
          <Campo rotulo="Nome" valor={entrada.nome} onChange={(valor) => setEntrada((atual) => ({ ...atual, nome: valor }))} erro={formulario.erros.nome} testID="tipo-nome" />
          <Seletor rotulo="Âmbito" valor={entrada.ambito} opcoes={[{ valor: 'EMPRESA', rotulo: 'Empresa' }, { valor: 'OBRA', rotulo: 'Obra' }]} onChange={(valor) => setEntrada((atual) => ({ ...atual, ambito: (valor ?? 'OBRA') as AmbitoDocumento }))} />
          {entrada.ambito === 'OBRA' ? (
            <>
              <Interruptor rotulo="Um documento por unidade (apartamento)" valor={entrada.porUnidade} onChange={(valor) => setEntrada((atual) => ({ ...atual, porUnidade: valor }))} />
              {formulario.erros.porUnidade ? <Text style={{ color: tema.perigo }}>{formulario.erros.porUnidade}</Text> : null}
              {entrada.porUnidade ? <Text style={{ color: tema.apagado, fontSize: 13 }}>Ao incluir o documento, você escolhe a obra e depois o apartamento. Cada apartamento tem o seu, com a própria validade. Exemplo: vistoria da Caixa.</Text> : null}
            </>
          ) : null}
          <Interruptor rotulo="Tem validade" valor={entrada.temValidade} onChange={(valor) => setEntrada((atual) => ({ ...atual, temValidade: valor }))} />
          {entrada.temValidade ? <Campo rotulo="Antecedência do aviso (dias)" valor={entrada.antecedencia} onChange={(valor) => setEntrada((atual) => ({ ...atual, antecedencia: valor }))} erro={formulario.erros.antecedencia} teclado="numeric" dica="Ex.: licença ambiental 120, certidão 15. O aviso em si entra na etapa 6." testID="tipo-antecedencia" /> : null}
          {editando ? <Interruptor rotulo="Ativo" valor={entrada.ativo} onChange={(valor) => setEntrada((atual) => ({ ...atual, ativo: valor }))} /> : null}
          <Botao
            rotulo={formulario.salvando ? 'Salvando…' : editando ? 'Salvar tipo' : 'Cadastrar tipo'}
            testID="salvar-tipo"
            desabilitado={formulario.salvando}
            onPress={() => void formulario.executar(salvarTipoDocumento(base, usuario.id, editando, entrada, relogioReal()), '/documentos/tipos')}
          />
        </>
      ) : (
        <Faixa texto="No padrão, o financeiro vê os tipos e o administrador cria." />
      )}
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>{`Tipos já cadastrados para ${nomeAmbito}`}</Text>
      {tipos.length === 0 ? <Vazio titulo={`Nenhum tipo de ${nomeAmbito}`} texto="Crie o tipo antes de incluir o documento." /> : null}
      {tipos.map((tipo) => (
        <Cartao
          key={tipo.id}
          titulo={tipo.nome}
          detalhe={`${tipo.ambito === 'EMPRESA' ? 'Empresa' : 'Obra'}${tipo.temValidade ? ` · validade, aviso ${tipo.antecedenciaDias} dias antes` : ' · sem validade'}${tipo.porUnidade ? ' · por unidade' : ''}${tipo.ativo ? '' : ' · inativo'}`}
          extra={podeLancar ? 'Editar' : undefined}
          onPress={podeLancar ? () => {
            setEditando(tipo.id)
            setEntrada({ nome: tipo.nome, ambito: tipo.ambito, temValidade: tipo.temValidade, antecedencia: tipo.antecedenciaDias === null ? '' : String(tipo.antecedenciaDias), ativo: tipo.ativo, porUnidade: tipo.porUnidade })
          } : undefined}
        />
      ))}
    </Tela>
  )
}

export function RevogacoesDocumento() {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const [entrada, setEntrada] = useState<EntradaRevogacao>({ alvoTipo: 'perfil', alvoId: 'perfil-engenheiro', escopo: 'geral', obraId: null, tipoDocumentoId: null, podeVer: true, podeIncluir: false })
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')) return <SemPermissao />
  const alvos = entrada.alvoTipo === 'perfil'
    ? base.perfis.filter((item) => !item.acessoTotal).map((item) => ({ valor: item.id, rotulo: item.nome }))
    : base.usuarios.filter((item) => !item.administradorGeral).map((item) => ({ valor: item.id, rotulo: item.nome }))
  const tiposObra = base.tiposDocumento.filter((tipo) => tipo.ambito === 'OBRA')
  return (
    <Tela titulo="Revogar acesso" subtitulo="Tira do engenheiro, ou de outro perfil, o direito de ver e/ou incluir documentos da obra.">
      <Faixa texto="A revogação só restringe. Vale no geral, por obra ou por tipo. Se houver mais de uma, todas se somam: uma regra por tipo não devolve o que a regra geral já tirou. O administrador geral não é afetado. Excluir documento continua só com quem tem essa permissão." />
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      <Seletor rotulo="Revogar de" valor={entrada.alvoTipo} opcoes={[{ valor: 'perfil', rotulo: 'Um perfil' }, { valor: 'usuario', rotulo: 'Uma pessoa' }]} onChange={(valor) => setEntrada((atual) => ({ ...atual, alvoTipo: (valor ?? 'perfil') as 'perfil' | 'usuario', alvoId: '' }))} />
      <Seletor rotulo={entrada.alvoTipo === 'perfil' ? 'Perfil' : 'Pessoa'} valor={entrada.alvoId || null} opcoes={alvos} onChange={(valor) => setEntrada((atual) => ({ ...atual, alvoId: valor ?? '' }))} />
      <Seletor rotulo="Recorte" valor={entrada.escopo} opcoes={[{ valor: 'geral', rotulo: 'No geral' }, { valor: 'obra', rotulo: 'Por obra' }, { valor: 'tipo', rotulo: 'Por tipo' }]} onChange={(valor) => setEntrada((atual) => ({ ...atual, escopo: (valor ?? 'geral') as EscopoRevogacao }))} />
      {entrada.escopo === 'obra' ? <Seletor rotulo="Obra" valor={entrada.obraId} opcoes={base.obras.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => setEntrada((atual) => ({ ...atual, obraId: valor }))} /> : null}
      {entrada.escopo === 'tipo' ? <Seletor rotulo="Tipo da obra" valor={entrada.tipoDocumentoId} opcoes={tiposObra.map((tipo) => ({ valor: tipo.id, rotulo: tipo.nome }))} onChange={(valor) => setEntrada((atual) => ({ ...atual, tipoDocumentoId: valor }))} /> : null}
      <Interruptor rotulo="Pode ver" valor={entrada.podeVer} onChange={(valor) => setEntrada((atual) => ({ ...atual, podeVer: valor }))} />
      <Interruptor rotulo="Pode incluir" valor={entrada.podeIncluir} onChange={(valor) => setEntrada((atual) => ({ ...atual, podeIncluir: valor }))} />
      <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Registrar revogação'} desabilitado={formulario.salvando} testID="salvar-revogacao" onPress={() => void formulario.executar(criarRevogacao(base, usuario.id, entrada, relogioReal()), '/documentos/revogacoes')} />
      {base.revogacoesDocumento.length === 0 ? <Vazio titulo="Nenhuma revogação" texto="O engenheiro inclui documento da obra até que o administrador retire esse direito." /> : null}
      {base.revogacoesDocumento.map((regra) => {
        const alvo = regra.alvoTipo === 'perfil' ? base.perfis.find((item) => item.id === regra.alvoId)?.nome : base.usuarios.find((item) => item.id === regra.alvoId)?.nome
        const recorte = regra.escopo === 'geral' ? 'no geral' : regra.escopo === 'obra' ? `na obra ${base.obras.find((obra) => obra.id === regra.obraId)?.nome ?? ''}` : `no tipo ${base.tiposDocumento.find((tipo) => tipo.id === regra.tipoDocumentoId)?.nome ?? ''}`
        return (
          <Cartao
            key={regra.id}
            titulo={alvo ?? 'Alvo'}
            detalhe={`${recorte}. Ver: ${regra.podeVer ? 'sim' : 'não'}. Incluir: ${regra.podeIncluir ? 'sim' : 'não'}.`}
            extra="Excluir regra"
            onPress={() => void formulario.executar(excluirRevogacao(base, usuario.id, regra.id), '/documentos/revogacoes')}
          />
        )
      })}
    </Tela>
  )
}
