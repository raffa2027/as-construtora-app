import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { criarObra, atualizarObra, atualizarUnidade, criarUnidade, relogioReal, removerUnidade, type EntradaObra, type EntradaUnidade } from '@/domain/operacoes'
import { criarLinhasEmBranco, indicesDuplicados, type LinhaUnidade } from '@/domain/unidades'
import { entradaDaEstrutura, estruturaDaEntrada, opcoesComValorAtual, opcoesDeAndar, opcoesDeBloco, type EntradaEstrutura } from '@/domain/estrutura'
import { obrasVisiveis, pode, podeCriarObra, podeEditarObra } from '@/domain/permissoes'
import { nomeExibicaoPessoa } from '@/domain/pessoa'
import type { Obra, StatusEmpreendimento, Unidade, Usuario } from '@/domain/tipos'
import { STATUS_EDITAVEIS_ETAPA1, STATUS_EMPREENDIMENTO } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { Botao, Campo, CampoData, CampoDecimal, CampoValor, Cartao, Faixa, Interruptor, Seletor, SemPermissao, Selo, Tela, Vazio } from '@/ui/componentes'
import { tema } from '@/ui/tema'
import { DocumentosDaObra } from '@/telas/DocumentosTelas'
import { useFormulario } from '@/telas/usarFormulario'

function textoDoErro(resultado: { erro: string; erros?: Record<string, string> }, indice: number): string {
  const detalhe = resultado.erros ? Object.values(resultado.erros).join(' ') : ''
  return detalhe ? `Unidade ${indice + 1}: ${detalhe}` : resultado.erro
}

function listaDeOpcoes(opcoes: string[]): { valor: string; rotulo: string }[] {
  return opcoes.map((opcao) => ({ valor: opcao, rotulo: opcao }))
}

function SecaoEstrutura({ estrutura, onChange, erro, editavel }: { estrutura: EntradaEstrutura; onChange: (estrutura: EntradaEstrutura) => void; erro?: string; editavel: boolean }) {
  const andares = opcoesDeAndar(estruturaDaEntrada(estrutura))
  function trocar(lista: 'blocos' | 'andaresExtras', indice: number, valor: string) {
    onChange({ ...estrutura, [lista]: estrutura[lista].map((item, i) => (i === indice ? valor : item)) })
  }
  function tirar(lista: 'blocos' | 'andaresExtras', indice: number) {
    onChange({ ...estrutura, [lista]: estrutura[lista].filter((_, i) => i !== indice) })
  }
  const soNumeros = (texto: string) => texto.replace(/\D/g, '')
  return (
    <>
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>Estrutura do prédio</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>Daqui saem as listas de bloco e de andar das unidades. Ninguém digita andar nem bloco: escolhe na lista.</Text>
      {estrutura.blocos.map((bloco, indice) => (
        <View key={`bloco-${indice}`} style={{ gap: 8 }}>
          <Campo rotulo={`Bloco ${indice + 1}`} valor={bloco} onChange={(valor) => trocar('blocos', indice, valor)} editavel={editavel} testID={`estrutura-bloco-${indice}`} />
          {editavel ? <Botao rotulo="Excluir bloco" variante="secundario" onPress={() => tirar('blocos', indice)} /> : null}
        </View>
      ))}
      {editavel ? <Botao rotulo="+ Incluir bloco" variante="secundario" testID="incluir-bloco" onPress={() => onChange({ ...estrutura, blocos: [...estrutura.blocos, ''] })} /> : null}
      <Campo rotulo="Subsolos" valor={estrutura.subsolos} onChange={(valor) => onChange({ ...estrutura, subsolos: soNumeros(valor) })} teclado="number-pad" editavel={editavel} dica="Quantos andares abaixo do térreo. Zero se não tem." testID="estrutura-subsolos" />
      <Campo rotulo="Andares acima do térreo" valor={estrutura.andares} onChange={(valor) => onChange({ ...estrutura, andares: soNumeros(valor) })} teclado="number-pad" editavel={editavel} dica="Sem contar o térreo nem a cobertura." testID="estrutura-andares" />
      <Interruptor rotulo="Tem cobertura" valor={estrutura.cobertura} onChange={(valor) => onChange({ ...estrutura, cobertura: valor })} desabilitado={!editavel} />
      {estrutura.andaresExtras.map((extra, indice) => (
        <View key={`extra-${indice}`} style={{ gap: 8 }}>
          <Campo rotulo={`Andar extra ${indice + 1}`} valor={extra} onChange={(valor) => trocar('andaresExtras', indice, valor)} editavel={editavel} dica="Por exemplo Mezanino ou Pilotis." testID={`estrutura-extra-${indice}`} />
          {editavel ? <Botao rotulo="Excluir andar extra" variante="secundario" onPress={() => tirar('andaresExtras', indice)} /> : null}
        </View>
      ))}
      {editavel ? <Botao rotulo="+ Incluir andar extra" variante="secundario" testID="incluir-andar-extra" onPress={() => onChange({ ...estrutura, andaresExtras: [...estrutura.andaresExtras, ''] })} /> : null}
      <Text style={{ color: tema.apagado, fontSize: 13 }}>{`Andares na lista (${andares.length}): ${andares.join(', ')}.`}</Text>
      {erro ? <Text style={{ color: tema.perigo }}>{erro}</Text> : null}
    </>
  )
}

function entradaDaObra(obra: Obra | undefined, usuarios: Usuario[]): EntradaObra {
  return {
    nome: obra?.nome ?? '',
    endereco: obra?.endereco ?? '',
    cidade: obra?.cidade ?? '',
    uf: obra?.uf ?? '',
    status: obra?.status ?? 'EM PLANEJAMENTO',
    inicio: formatarDataIso(obra?.inicio),
    previsaoTermino: formatarDataIso(obra?.previsaoTermino),
    dataInicioVendas: formatarDataIso(obra?.dataInicioVendas),
    areaTotal: obra?.areaTotal === null || obra?.areaTotal === undefined ? '' : formatarNumero(obra.areaTotal),
    capitalInvestido: obra?.capitalInvestido === null || obra?.capitalInvestido === undefined ? '' : formatarNumero(obra.capitalInvestido),
    engenheiroId: obra?.engenheiroId ?? null,
    observacoes: obra?.observacoes ?? '',
    campos: obra?.campos.map((campo) => ({ ...campo })) ?? [],
    estrutura: entradaDaEstrutura(obra?.estrutura),
    equipeIds: obra ? usuarios.filter((item) => !item.administradorGeral && item.obraIds.includes(obra.id)).map((item) => item.id) : [],
  }
}

export function ListaObras() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [status, setStatus] = useState<string>('TODAS')
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'ver')) {
    return <SemPermissao />
  }
  const visiveis = obrasVisiveis(base, usuario, perfil)
    .filter((obra) => status === 'TODAS' || obra.status === status)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const podeCriar = podeCriarObra(usuario, perfil, base)
  return (
    <Tela titulo="Obras" subtitulo="No recorte de quem não é o administrador geral, só aparecem as obras vinculadas ao usuário.">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {['TODAS', ...STATUS_EMPREENDIMENTO].map((item) => (
          <View key={item} style={{ flexGrow: 1 }}>
            <Botao rotulo={item === 'TODAS' ? 'Todas' : item} variante={status === item ? 'primario' : 'secundario'} onPress={() => setStatus(item)} />
          </View>
        ))}
      </View>
      {podeCriar ? <Botao rotulo="Nova obra" onPress={() => router.push('/obras/nova')} testID="nova-obra" /> : null}
      {visiveis.length === 0 ? (
        <Vazio titulo="Nenhuma obra neste filtro" texto="Se você não é o administrador geral, peça para vincularem as obras em que você atua." />
      ) : (
        visiveis.map((obra) => (
          <Cartao
            key={obra.id}
            titulo={obra.nome}
            detalhe={[obra.cidade, obra.uf].filter(Boolean).join(' · ') || 'Endereço ainda não informado'}
            extra={obra.status}
            onPress={() => router.push(`/obras/${obra.id}`)}
          />
        ))
      )}
    </Tela>
  )
}

export function FormularioObra({ obraId }: { obraId?: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario, perfil } = formulario
  const obra = base?.obras.find((item) => item.id === obraId)
  const [entrada, setEntrada] = useState<EntradaObra>(() => entradaDaObra(obra, base?.usuarios ?? []))
  if (!base || !usuario || !perfil) return null
  if (obraId && !obra) return <Tela titulo="Obra"><Faixa tom="erro" texto="Obra não encontrada." /></Tela>
  const permitido = obraId ? podeEditarObra(base, usuario, perfil, obraId) : podeCriarObra(usuario, perfil, base)
  if (!permitido) return <SemPermissao />
  const engenheiros = base.pessoas.filter((pessoa) => pessoa.papeis.includes('ENGENHEIRO'))
  const podeEquipe = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  const masters = base.usuarios.filter((item) => item.administradorGeral)
  const equipe = base.usuarios.filter((item) => !item.administradorGeral).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  function alternarEquipe(id: string) {
    if (!podeEquipe) return
    atualizar('equipeIds', entrada.equipeIds.includes(id) ? entrada.equipeIds.filter((item) => item !== id) : [...entrada.equipeIds, id])
  }
  const statusTravado = Boolean(obra && !(STATUS_EDITAVEIS_ETAPA1 as readonly string[]).includes(obra.status))
  function atualizar<K extends keyof EntradaObra>(campo: K, valor: EntradaObra[K]) {
    setEntrada((atual) => ({ ...atual, [campo]: valor }))
  }
  return (
    <Tela titulo={obra ? 'Editar obra' : 'Nova obra'}>
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      <Campo rotulo="Nome" valor={entrada.nome} onChange={(valor) => atualizar('nome', valor)} erro={formulario.erros.nome} testID="obra-nome" />
      <Campo rotulo="Endereço" valor={entrada.endereco} onChange={(valor) => atualizar('endereco', valor)} />
      <Campo rotulo="Cidade" valor={entrada.cidade} onChange={(valor) => atualizar('cidade', valor)} />
      <Seletor
        rotulo="UF"
        valor={entrada.uf || null}
        permitirVazio
        opcoes={['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'].map((uf) => ({ valor: uf, rotulo: uf }))}
        onChange={(valor) => atualizar('uf', valor ?? '')}
        erro={formulario.erros.uf}
      />
      {statusTravado ? (
        <Faixa texto={`Status atual: ${obra?.status}. A mudança para obra concluída ou empreendimento finalizado fica na etapa de encerramento, só com o administrador geral.`} />
      ) : (
        <Seletor
          rotulo="Status"
          valor={entrada.status}
          opcoes={STATUS_EDITAVEIS_ETAPA1.map((item) => ({ valor: item, rotulo: item }))}
          onChange={(valor) => atualizar('status', (valor ?? 'EM PLANEJAMENTO') as StatusEmpreendimento)}
          erro={formulario.erros.status}
          dica="Obra concluída e empreendimento finalizado não se marcam por aqui."
        />
      )}
      <CampoData rotulo="Início" valor={entrada.inicio} onChange={(valor) => atualizar('inicio', valor)} erro={formulario.erros.inicio} />
      <CampoData rotulo="Previsão de término" valor={entrada.previsaoTermino} onChange={(valor) => atualizar('previsaoTermino', valor)} erro={formulario.erros.previsaoTermino} />
      <CampoData rotulo="Início de vendas" valor={entrada.dataInicioVendas} onChange={(valor) => atualizar('dataInicioVendas', valor)} erro={formulario.erros.dataInicioVendas} />
      <CampoDecimal rotulo="Área total (m²)" valor={entrada.areaTotal} onChange={(valor) => atualizar('areaTotal', valor)} erro={formulario.erros.areaTotal} dica="Opcional. Se ficar vazia, os indicadores por m² usarão a soma das unidades." />
      <CampoValor rotulo="Capital previsto (R$)" valor={entrada.capitalInvestido} onChange={(valor) => atualizar('capitalInvestido', valor)} erro={formulario.erros.capitalInvestido} dica="Opcional. Valor planejado para a obra. O investimento real virá dos lançamentos." />
      <Seletor
        rotulo="Engenheiro"
        valor={entrada.engenheiroId}
        permitirVazio
        opcoes={engenheiros.map((pessoa) => ({ valor: pessoa.id, rotulo: nomeExibicaoPessoa(pessoa) }))}
        onChange={(valor) => atualizar('engenheiroId', valor)}
        erro={formulario.erros.engenheiroId}
        dica={engenheiros.length === 0
          ? 'Nenhum engenheiro no cadastro. Cadastre o parceiro marcando "Engenheiro" e volte aqui.'
          : `${engenheiros.length} ${engenheiros.length === 1 ? 'engenheiro cadastrado' : 'engenheiros cadastrados'}. Toque para escolher e vincular à obra.`}
      />
      {engenheiros.length === 0 ? (
        <Botao rotulo="Cadastrar engenheiro" variante="secundario" onPress={() => router.push('/cadastros/pessoas/nova')} testID="cadastrar-engenheiro" />
      ) : null}
      <Campo rotulo="Observações" valor={entrada.observacoes} onChange={(valor) => atualizar('observacoes', valor)} multilinha />
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>Equipe da obra</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>É o mesmo vínculo de Obras em que atua, na ficha do usuário.</Text>
      {masters.map((item) => (
        <Text key={item.id} style={{ color: tema.apagado }}>{item.nome} vê todas as obras</Text>
      ))}
      {equipe.length === 0 ? <Faixa texto="Não há outros usuários para marcar." /> : null}
      {!podeEquipe ? <Faixa texto="Só quem gerencia usuários altera a equipe." /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {equipe.map((item) => {
          const marcada = entrada.equipeIds.includes(item.id)
          return (
            <Pressable
              key={item.id}
              disabled={!podeEquipe}
              testID={`equipe-${item.id}`}
              onPress={() => alternarEquipe(item.id)}
              style={{ height: 40, justifyContent: 'center', backgroundColor: marcada ? tema.primaria : tema.branco, borderRadius: 999, borderWidth: 1, borderColor: tema.primaria, paddingHorizontal: 12, opacity: podeEquipe ? 1 : 0.7 }}
            >
              <Text numberOfLines={1} style={{ color: marcada ? tema.sobrePrimaria : tema.primaria, fontWeight: '700', fontSize: 14, lineHeight: 18 }}>{item.nome}</Text>
            </Pressable>
          )
        })}
      </View>
      <SecaoEstrutura estrutura={entrada.estrutura} onChange={(estrutura) => atualizar('estrutura', estrutura)} erro={formulario.erros.estrutura} editavel />
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>Campos da obra</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>O campo entra em todas as unidades desta obra.</Text>
      {entrada.campos.map((campo, indice) => (
        <Campo key={campo.id ?? indice} rotulo="Nome do campo" valor={campo.nome} erro={formulario.erros[`campo-${indice}`] ?? formulario.erros.campos} onChange={(valor) => atualizar('campos', entrada.campos.map((item, i) => i === indice ? { ...item, nome: valor } : item))} />
      ))}
      <Botao rotulo="+ Incluir campo" variante="secundario" testID="incluir-campo-obra" onPress={() => atualizar('campos', [...entrada.campos, { id: `campo-${Date.now()}`, nome: '' }])} />
      <SecaoUnidades
        base={base}
        usuarioId={usuario.id}
        obraIdInicial={obraId ?? null}
        entrada={entrada}
        unidades={base.unidades}
        podeLancar={pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar')}
        salvando={formulario.salvando}
        onExecutar={formulario.executar}
        onErro={formulario.setErro}
      />
    </Tela>
  )
}

export function DetalheObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const unidades = base.unidades.filter((item) => item.obraId === obra.id).sort((a, b) => a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true }))
  const soma = unidades.reduce((total, unidade) => total + (unidade.area ?? 0), 0)
  const engenheiro = base.pessoas.find((pessoa) => pessoa.id === obra.engenheiroId)
  const verUnidades = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'ver')
  const lancarUnidade = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar')
  return (
    <Tela titulo={obra.nome} subtitulo={obra.status}>
      <Selo texto={obra.status} />
      <Text style={{ color: tema.tinta, fontSize: 15, lineHeight: 22 }}>
        {[obra.endereco, obra.cidade, obra.uf].filter(Boolean).join(' · ') || 'Endereço não informado'}
      </Text>
      <Text style={{ color: tema.apagado, fontSize: 14, lineHeight: 20 }}>
        {obra.inicio ? `Início ${formatarDataIso(obra.inicio)}` : 'Início não informado'}
        {obra.previsaoTermino ? ` · previsão ${formatarDataIso(obra.previsaoTermino)}` : ''}
      </Text>
      {obra.areaTotal !== null ? <Text style={{ color: tema.tinta }}>Área total: {formatarNumero(obra.areaTotal)} m²</Text> : null}
      {unidades.some((unidade) => unidade.area !== null) ? (
        <Text style={{ color: tema.apagado, fontSize: 14 }}>Soma das áreas informadas nas unidades: {formatarNumero(soma)} m²</Text>
      ) : null}
      {obra.capitalInvestido !== null ? <Text style={{ color: tema.tinta }}>Capital previsto: {formatarMoeda(obra.capitalInvestido)}</Text> : null}
      {engenheiro ? <Text style={{ color: tema.tinta }}>Engenheiro: {nomeExibicaoPessoa(engenheiro)}</Text> : null}
      {obra.observacoes ? <Text style={{ color: tema.tinta, lineHeight: 20 }}>{obra.observacoes}</Text> : null}
      {podeEditarObra(base, usuario, perfil, obra.id) ? <Botao rotulo="Editar ficha" variante="secundario" onPress={() => router.push(`/obras/${obra.id}/editar`)} /> : null}
      {verUnidades ? (
        <>
          <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700', marginTop: 8 }}>Unidades</Text>
          {lancarUnidade ? <Botao rotulo="Nova unidade" onPress={() => router.push(`/obras/${obra.id}/unidades/nova`)} testID="nova-unidade" /> : null}
          {unidades.length === 0 ? <Vazio titulo="Nenhuma unidade" texto="Cadastre o apartamento com número, andar ou bloco, tipologia e área." /> : null}
          {unidades.map((unidade) => (
            <Cartao
              key={unidade.id}
              titulo={`Apto ${unidade.numero || 'sem número'}`}
              detalhe={[unidade.bloco ? `Bloco ${unidade.bloco}` : '', unidade.andar ? `Andar ${unidade.andar}` : '', unidade.area !== null ? `${formatarNumero(unidade.area)} m²` : ''].filter(Boolean).join(' · ') || 'Sem complemento'}
              extra="DISPONÍVEL"
              onPress={() => router.push(`/obras/${obra.id}/unidades/${unidade.id}`)}
            />
          ))}
        </>
      ) : null}
      <DocumentosDaObra obraId={obra.id} />
    </Tela>
  )
}

function entradaDaUnidade(unidade?: Unidade): EntradaUnidade {
  return {
    bloco: unidade?.bloco ?? '',
    andar: unidade?.andar || unidade?.andarOuBloco || '',
    numero: unidade?.numero ?? '',
    caracteristicas: unidade?.caracteristicas || unidade?.tipologia || '',
    area: unidade?.area === null || unidade?.area === undefined ? '' : formatarNumero(unidade.area),
    valorPedido: unidade?.valorPedido === null || unidade?.valorPedido === undefined ? '' : formatarNumero(unidade.valorPedido),
    dataDisponibilidade: formatarDataIso(unidade?.dataDisponibilidade),
    valoresCampos: unidade?.valoresCampos.map((campo) => ({ ...campo })) ?? [],
  }
}

export function FormularioUnidade({ obraId, unidadeId }: { obraId: string; unidadeId?: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const unidade = base?.unidades.find((item) => item.id === unidadeId && item.obraId === obraId)
  const [entrada, setEntrada] = useState<EntradaUnidade>(() => entradaDaUnidade(unidade))
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Unidade"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (unidadeId && !unidade) return <Tela titulo="Unidade"><Faixa tom="erro" texto="Unidade não encontrada." /></Tela>
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar')
  const podeVer = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'ver')
  if (!podeVer || (podeLancar === false && !unidade)) return <SemPermissao />
  if (!unidade && !podeLancar) return <SemPermissao />
  return (
    <Tela titulo={unidade ? `Apto ${unidade.numero}` : 'Nova unidade'} subtitulo={obra.nome}>
      <Selo texto="DISPONÍVEL" />
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>
        {`Bloco ${entrada.bloco || '—'} · Andar ${entrada.andar || '—'} · Apartamento ${entrada.numero || '—'}`}
      </Text>
      <Faixa texto="A negociação da venda entra na etapa 5. Até lá a unidade permanece disponível. Se houver erro, corrija o cadastro. A unidade só pode ser excluída enquanto não tiver venda." />
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {opcoesDeBloco(obra.estrutura).length > 0 || entrada.bloco ? (
        <Seletor rotulo="Bloco" valor={entrada.bloco || null} opcoes={listaDeOpcoes(opcoesComValorAtual(opcoesDeBloco(obra.estrutura), entrada.bloco))} onChange={(valor) => setEntrada((atual) => ({ ...atual, bloco: valor ?? '' }))} erro={formulario.erros.bloco} editavel={podeLancar} testID="unidade-bloco" />
      ) : null}
      <Seletor rotulo="Andar" valor={entrada.andar || null} opcoes={listaDeOpcoes(opcoesComValorAtual(opcoesDeAndar(obra.estrutura), entrada.andar))} onChange={(valor) => setEntrada((atual) => ({ ...atual, andar: valor ?? '' }))} erro={formulario.erros.andar} editavel={podeLancar} testID="unidade-andar" dica="Para um andar que não está na lista, cadastre-o na estrutura do prédio, na obra." />
      <Campo rotulo="Número do apartamento" valor={entrada.numero} onChange={(valor) => setEntrada((atual) => ({ ...atual, numero: valor }))} erro={formulario.erros.numero} editavel={podeLancar} testID="unidade-numero" />
      <Campo rotulo="Características" valor={entrada.caracteristicas} onChange={(valor) => setEntrada((atual) => ({ ...atual, caracteristicas: valor }))} dica="Ex.: 2 quartos" editavel={podeLancar} />
      <CampoDecimal rotulo="Área (m²)" valor={entrada.area} onChange={(valor) => setEntrada((atual) => ({ ...atual, area: valor }))} erro={formulario.erros.area} editavel={podeLancar} />
      <CampoValor rotulo="Valor pedido (R$)" valor={entrada.valorPedido} onChange={(valor) => setEntrada((atual) => ({ ...atual, valorPedido: valor }))} erro={formulario.erros.valorPedido} editavel={podeLancar} />
      <CampoData rotulo="Data de disponibilidade" valor={entrada.dataDisponibilidade} onChange={(valor) => setEntrada((atual) => ({ ...atual, dataDisponibilidade: valor }))} erro={formulario.erros.dataDisponibilidade} editavel={podeLancar} />
      {obra.campos.length > 0 ? <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>Campos da obra</Text> : null}
      {obra.campos.map((campo) => (
        <Campo
          key={campo.id}
          rotulo={campo.nome}
          valor={entrada.valoresCampos.find((item) => item.campoId === campo.id)?.valor ?? ''}
          editavel={podeLancar}
          onChange={(valor) => setEntrada((atual) => ({
            ...atual,
            valoresCampos: [...atual.valoresCampos.filter((item) => item.campoId !== campo.id), { campoId: campo.id, valor }],
          }))}
        />
      ))}
      {podeLancar ? (
        <Botao
          rotulo={formulario.salvando ? 'Salvando…' : 'Salvar unidade'}
          desabilitado={formulario.salvando}
          testID="salvar-unidade"
          onPress={() => {
            const relogio = relogioReal()
            const resultado = unidade
              ? atualizarUnidade(base, usuario.id, unidade.id, entrada, relogio)
              : criarUnidade(base, usuario.id, obraId, entrada, relogio)
            void formulario.executar(resultado, unidade ? undefined : `/obras/${obraId}`)
          }}
        />
      ) : null}
    </Tela>
  )
}

function linhasDasUnidades(unidades: Unidade[]): LinhaUnidade[] {
  return unidades.map((unidade) => ({
    chave: unidade.id,
    id: unidade.id,
    bloco: unidade.bloco ?? '',
    andar: unidade.andar || unidade.andarOuBloco || '',
    numero: unidade.numero,
    area: unidade.area === null || unidade.area === undefined ? '' : formatarNumero(unidade.area),
    caracteristicas: unidade.caracteristicas || unidade.tipologia || '',
    valoresCampos: unidade.valoresCampos.map((campo) => ({ ...campo })),
  }))
}

function paraEntrada(linha: LinhaUnidade, campos: { id?: string }[]): EntradaUnidade {
  return {
    bloco: linha.bloco,
    andar: linha.andar,
    numero: linha.numero,
    caracteristicas: linha.caracteristicas,
    area: linha.area,
    valorPedido: '',
    dataDisponibilidade: '',
    valoresCampos: campos.filter((campo) => campo.id).map((campo) => ({
      campoId: campo.id ?? '',
      valor: linha.valoresCampos.find((item) => item.campoId === campo.id)?.valor ?? '',
    })),
  }
}

function SecaoUnidades({
  base,
  usuarioId,
  obraIdInicial,
  entrada,
  unidades,
  podeLancar,
  salvando,
  onExecutar,
  onErro,
}: {
  base: import('@/domain/tipos').BaseDados
  usuarioId: string
  obraIdInicial: string | null
  entrada: EntradaObra
  unidades: Unidade[]
  podeLancar: boolean
  salvando: boolean
  onExecutar: (resultado: import('@/domain/operacoes').Resultado, destino?: string) => Promise<void>
  onErro: (erro: string | null) => void
}) {
  const [idObra, setIdObra] = useState(obraIdInicial)
  const [quantidade, setQuantidade] = useState('')
  const [linhas, setLinhas] = useState<LinhaUnidade[]>(() => linhasDasUnidades(unidades.filter((item) => item.obraId === obraIdInicial)))
  const [aviso, setAviso] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState<number | null>(null)
  const duplicadas = new Set(indicesDuplicados(linhas))
  const estruturaAtual = estruturaDaEntrada(entrada.estrutura)
  const blocosLista = opcoesDeBloco(estruturaAtual)
  const andaresLista = opcoesDeAndar(estruturaAtual)

  function alterar(indice: number, campo: keyof Pick<LinhaUnidade, 'bloco' | 'andar' | 'numero' | 'area' | 'caracteristicas'>, valor: string) {
    setLinhas((atual) => atual.map((linha, i) => (i === indice ? { ...linha, [campo]: valor } : linha)))
  }

  function alterarCampo(indice: number, campoId: string, valor: string) {
    setLinhas((atual) => atual.map((linha, i) => (i === indice ? {
      ...linha,
      valoresCampos: [...linha.valoresCampos.filter((item) => item.campoId !== campoId), { campoId, valor }],
    } : linha)))
  }

  async function garantirObra(): Promise<{ id: string; base: import('@/domain/tipos').BaseDados } | null> {
    if (idObra) {
      const atualizada = atualizarObra(base, usuarioId, idObra, entrada)
      if (!atualizada.ok) {
        await onExecutar(atualizada)
        return null
      }
      await onExecutar(atualizada, 'ficar')
      return { id: idObra, base: atualizada.base }
    }
    const criada = criarObra(base, usuarioId, entrada, relogioReal())
    if (!criada.ok || !criada.id) {
      await onExecutar(criada)
      return null
    }
    setIdObra(criada.id)
    await onExecutar(criada, 'ficar')
    return { id: criada.id, base: criada.base }
  }

  async function salvarLinha(indice: number) {
    if (duplicadas.has(indice)) return
    const obra = await garantirObra()
    if (!obra) return
    const linha = linhas[indice]
    if (!linha) return
    const relogio = relogioReal()
    const resultado = linha.id
      ? atualizarUnidade(obra.base, usuarioId, linha.id, paraEntrada(linha, entrada.campos), relogio)
      : criarUnidade(obra.base, usuarioId, obra.id, paraEntrada(linha, entrada.campos), relogio)
    if (!resultado.ok) {
      setAviso(textoDoErro(resultado, indice))
      return
    }
    setLinhas((atual) => atual.map((item, i) => (i === indice ? { ...item, id: resultado.id ?? item.id } : item)))
    setAviso(null)
    await onExecutar(resultado, 'ficar')
  }

  async function excluirLinhaSalva(indice: number) {
    const linha = linhas[indice]
    setConfirmando(null)
    if (!linha?.id) return
    const resultado = removerUnidade(base, usuarioId, linha.id)
    if (!resultado.ok) {
      setAviso(resultado.erro)
      return
    }
    setAviso(null)
    setLinhas((atual) => atual.filter((_, i) => i !== indice))
    await onExecutar(resultado, 'ficar')
  }

  async function salvarObra() {
    const obra = await garantirObra()
    if (!obra) return
    let baseAtual = obra.base
    for (const [indice, linha] of linhas.entries()) {
      if (duplicadas.has(indice) || !linha.numero.trim()) continue
      const relogio = relogioReal()
      const resultado = linha.id
        ? atualizarUnidade(baseAtual, usuarioId, linha.id, paraEntrada(linha, entrada.campos), relogio)
        : criarUnidade(baseAtual, usuarioId, obra.id, paraEntrada(linha, entrada.campos), relogio)
      if (!resultado.ok) {
        setAviso(textoDoErro(resultado, indice))
        await onExecutar({ ok: true, base: baseAtual, id: obra.id }, 'ficar')
        return
      }
      baseAtual = resultado.base
      setLinhas((atual) => atual.map((item, i) => (i === indice ? { ...item, id: resultado.id ?? item.id } : item)))
    }
    if (duplicadas.size > 0) {
      setAviso('As linhas com bloco e número repetidos não foram salvas. Corrija só essas linhas.')
      await onExecutar({ ok: true, base: baseAtual, id: obra.id }, 'ficar')
      return
    }
    setAviso(null)
    await onExecutar({ ok: true, base: baseAtual, id: obra.id }, `/obras/${obra.id}`)
  }

  return (
    <>
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>Unidades</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>A unidade pertence a esta obra e pode ser excluída enquanto não tiver venda. Se houver erro, corrija o cadastro ou exclua a linha. O número do apartamento não é gerado.</Text>
      {podeLancar ? (
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Campo rotulo="Quantidade" valor={quantidade} onChange={setQuantidade} teclado="numeric" testID="quantidade-unidades" />
          </View>
          <View style={{ flex: 1 }}>
            <Botao
              rotulo="Criar linhas"
              variante="secundario"
              testID="gerar-unidades"
              onPress={() => {
                const total = Number(quantidade)
                if (!Number.isFinite(total) || total < 1) {
                  onErro('Informe a quantidade de unidades.')
                  return
                }
                onErro(null)
                setLinhas((atual) => [...atual, ...criarLinhasEmBranco(total, entrada.campos.filter((campo) => campo.id).map((campo) => ({ id: campo.id ?? '' })), atual.length)])
              }}
            />
          </View>
        </View>
      ) : null}
      {aviso ? <Faixa tom="alerta" texto={aviso} /> : null}
      {podeLancar && linhas.some((linha) => !linha.id) ? (
        <Botao
          rotulo={`Excluir as ${linhas.filter((linha) => !linha.id).length} linhas não salvas`}
          variante="secundario"
          testID="limpar-linhas-nao-salvas"
          onPress={() => setLinhas((atual) => atual.filter((linha) => linha.id))}
        />
      ) : null}
      {linhas.map((linha, indice) => {
        const repetida = duplicadas.has(indice)
        return (
          <View key={linha.chave} style={{ gap: 8, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: repetida ? tema.perigo : tema.borda, padding: 12 }}>
            <Text style={{ color: tema.tinta, fontWeight: '700' }}>{`Unidade ${indice + 1}`}</Text>
            {repetida ? <Faixa tom="alerta" texto="Bloco e número repetidos nesta obra. O salvar desta linha fica bloqueado até corrigir." /> : null}
            {blocosLista.length > 0 || linha.bloco ? (
              <Seletor rotulo="Bloco" valor={linha.bloco || null} opcoes={listaDeOpcoes(opcoesComValorAtual(blocosLista, linha.bloco))} onChange={(valor) => alterar(indice, 'bloco', valor ?? '')} editavel={podeLancar} testID={`unidade-bloco-${indice}`} />
            ) : null}
            <Seletor rotulo="Andar" valor={linha.andar || null} opcoes={listaDeOpcoes(opcoesComValorAtual(andaresLista, linha.andar))} onChange={(valor) => alterar(indice, 'andar', valor ?? '')} editavel={podeLancar} testID={`unidade-andar-${indice}`} />
            <Campo rotulo="Número do apartamento" valor={linha.numero} onChange={(valor) => alterar(indice, 'numero', valor)} editavel={podeLancar} testID={`unidade-numero-${indice}`} />
            <CampoDecimal rotulo="Área (m²)" valor={linha.area} onChange={(valor) => alterar(indice, 'area', valor)} editavel={podeLancar} testID={`unidade-area-${indice}`} />
            <Campo rotulo="Características" valor={linha.caracteristicas} onChange={(valor) => alterar(indice, 'caracteristicas', valor)} editavel={podeLancar} testID={`unidade-caracteristicas-${indice}`} />
            {entrada.campos.filter((campo) => campo.nome.trim() && campo.id).map((campo) => (
              <Campo
                key={campo.id}
                rotulo={campo.nome}
                valor={linha.valoresCampos.find((item) => item.campoId === campo.id)?.valor ?? ''}
                editavel={podeLancar}
                onChange={(valor) => alterarCampo(indice, campo.id ?? '', valor)}
              />
            ))}
            {podeLancar && linha.id ? (
              confirmando === indice ? (
                <View style={{ gap: 8 }}>
                  <Faixa tom="alerta" texto={`Excluir a unidade ${linha.numero || indice + 1}? Isso não pode ser desfeito.`} />
                  <Botao rotulo="Sim, excluir" variante="perigo" testID={`confirmar-exclusao-${indice}`} onPress={() => void excluirLinhaSalva(indice)} />
                  <Botao rotulo="Cancelar" variante="secundario" onPress={() => setConfirmando(null)} />
                </View>
              ) : (
                <Botao rotulo="Excluir linha" variante="perigo" testID={`excluir-linha-salva-${indice}`} onPress={() => setConfirmando(indice)} />
              )
            ) : null}
            {podeLancar && !linha.id ? (
              <Botao rotulo="Excluir linha" variante="perigo" testID={`remover-linha-${indice}`} onPress={() => setLinhas((atual) => atual.filter((_, i) => i !== indice))} />
            ) : null}
            {podeLancar ? (
              <Botao rotulo="Salvar linha" variante="secundario" desabilitado={salvando || repetida} testID={`salvar-linha-${indice}`} onPress={() => void salvarLinha(indice)} />
            ) : null}
          </View>
        )
      })}
      <Botao rotulo={salvando ? 'Salvando…' : 'Salvar obra'} desabilitado={salvando} testID="salvar-obra" onPress={() => void salvarObra()} />
    </>
  )
}

