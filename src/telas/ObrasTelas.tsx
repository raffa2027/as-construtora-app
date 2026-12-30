import { obraConcluida } from '@/domain/tipos'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { apagarAvisoDaObra, guardarAvisoDaObra, lerAvisoDaObra } from '@/telas/avisoDaObra'
import { EncerramentoDaObra } from '@/telas/EncerramentoTela'
import { HabiteSeDaObra } from '@/telas/Garantia'
import { MatrizDaObra } from '@/telas/EmpresasTelas'
import { RegimeEcnpjDaObra } from '@/telas/RegimeDaObra'
import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { semGritar } from '@/domain/nomes'
import { criarObra, atualizarObra, atualizarUnidade, criarUnidade, relogioReal, removerUnidade, type EntradaObra, type EntradaUnidade } from '@/domain/operacoes'
import { agruparUnidades, criarLinhasEmBranco, indicesDuplicados, type LinhaUnidade } from '@/domain/unidades'
import { criarEtapasDoModelo, ETAPAS_MODELO } from '@/domain/etapas'
import { entradaDaEstrutura, estruturaDaEntrada, opcoesComValorAtual, opcoesDeAndar, opcoesDeBloco, type EntradaEstrutura } from '@/domain/estrutura'
import { obrasVisiveis, pode, podeCriarObra, podeEditarObra } from '@/domain/permissoes'
import { formatarCep, formatarCnpj, nomeExibicaoPessoa } from '@/domain/pessoa'
import type { BaseDados, Obra, StatusEmpreendimento, Unidade, Usuario } from '@/domain/tipos'
import { STATUS_EDITAVEIS_ETAPA1 } from '@/domain/tipos'
import { ROTULO_SITUACAO_VENDA, situacaoDaVenda, vendaAtiva } from '@/domain/vendas'
import { useSessao } from '@/estado/sessao'
import { useEmpresaEscolhida } from '@/estado/empresaEscolhida'
import { escolhaValida, nomeCurtoDaEmpresa } from '@/domain/empresaEscolhida'
import { definirEmpresaDaObra, definirMatrizDaObra, obraDaSpe } from '@/domain/empresas'
import { Botao, Campo, CampoData, CampoDecimal, CampoValor, Faixa, Interruptor, Seletor, SemPermissao, Selo, Tela, Vazio } from '@/ui/componentes'
import { DadoDaFicha, ficha, SecaoDaFicha } from '@/ui/ficha'
import { Etiqueta, STATUS_DA_OBRA } from '@/ui/lista'
import { tema } from '@/ui/tema'
import { useFormulario } from '@/telas/usarFormulario'
import { EscolherEmpresa } from '@/telas/EscolherEmpresa'
import { dadosFiscaisDaObra, entradaDoRegime, regimeDaEmpresa, salvarRegimeComEmpresa, temCnpjProprio } from '@/domain/regimeObra'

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
      <SecaoDaFicha titulo="Estrutura do prédio" />
      <View style={ficha.bloco}>
        <Text style={ficha.detalhe}>Daqui saem as listas de bloco e de andar das unidades. Ninguém digita andar nem bloco: escolhe na lista.</Text>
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
      </View>
    </>
  )
}

function entradaDaObra(obra: Obra | undefined, usuarios: Usuario[]): EntradaObra {
  return {
    nome: obra?.nome ?? '',
    endereco: obra?.endereco ?? '',
    numero: obra?.numero ?? '',
    quadra: obra?.quadra ?? '',
    lote: obra?.lote ?? '',
    bairro: obra?.bairro ?? '',
    cep: formatarCep(obra?.cep ?? ''),
    comarca: obra?.comarca ?? '',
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

export function FormularioObra({ obraId }: { obraId?: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario, perfil } = formulario
  const obra = base?.obras.find((item) => item.id === obraId)
  const [entrada, setEntrada] = useState<EntradaObra>(() => entradaDaObra(obra, base?.usuarios ?? []))
  // Só na obra nova: o regime e a empresa que vende, para já sair cadastrado. Depois se altera na ficha da obra.
  // A obra nova nasce na empresa escolhida na tela inicial.
  const escolha = useEmpresaEscolhida(usuario?.id ?? '')
  const daEscolha = !obraId && usuario?.administradorGeral && base ? base.empresas.find((item) => item.id === escolhaValida(base, escolha)) : undefined
  // Na SPE a obra é dela; na construtora fica em branco, porque pode ser a matriz ou uma filial do RET.
  const [empresaId, setEmpresaId] = useState<string | null>(daEscolha?.tipo === 'SPE' && base && !obraDaSpe(base, daEscolha.id) ? daEscolha.id : null)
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
  const completar = !obraId && usuario.administradorGeral && empresaId ? (atual: BaseDados, idDaObra: string) => {
    const empresa = atual.empresas.find((item) => item.id === empresaId)
    if (!empresa) return definirEmpresaDaObra(atual, usuario.id, idDaObra, empresaId)
    const regime = regimeDaEmpresa(empresa)
    const comCnpj = temCnpjProprio(regime)
    const salvo = salvarRegimeComEmpresa(atual, usuario.id, idDaObra, {
      ...entradaDoRegime(dadosFiscaisDaObra(atual, idDaObra), formatarDataIso), regime,
      cnpj: comCnpj ? formatarCnpj(empresa.cnpj) : '', razaoSocial: comCnpj ? empresa.razaoSocial : '', situacao: comCnpj ? 'ativo' : 'em_abertura',
    }, empresaId)
    // Com mais de uma construtora, a obra em RET fica na que está escolhida.
    const variasMatrizes = atual.empresas.filter((item) => item.tipo === 'CONSTRUTORA' && !item.inativa).length > 1
    return salvo.ok && regime === 'ret' && daEscolha?.tipo === 'CONSTRUTORA' && variasMatrizes ? definirMatrizDaObra(salvo.base, usuario.id, idDaObra, daEscolha.id) : salvo
  } : undefined
  return (
    <SecaoUnidades
      completar={completar}
      titulo={obra ? 'Editar obra' : 'Nova obra'}
      subtitulo={obra ? semGritar(obra.nome) : undefined}
      erro={formulario.erro}
      base={base}
      usuarioId={usuario.id}
      obraIdInicial={obraId ?? null}
      entrada={entrada}
      unidades={base.unidades}
      podeLancar={pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar')}
      salvando={formulario.salvando}
      onExecutar={formulario.executar}
      onErro={formulario.setErro}
    >
      <SecaoDaFicha titulo="Identificação" />
      <View style={ficha.bloco}>
        <Campo rotulo="Nome" valor={entrada.nome} onChange={(valor) => atualizar('nome', valor)} erro={formulario.erros.nome} testID="obra-nome" />
      </View>
      <SecaoDaFicha titulo="Endereço" />
      <View style={ficha.bloco}>
        <Campo rotulo="Endereço (rua, avenida)" valor={entrada.endereco} onChange={(valor) => atualizar('endereco', valor)} />
        <View style={estilos.par}>
          <View style={estilos.metade}>
            <Campo rotulo="Número" valor={entrada.numero ?? ''} onChange={(valor) => atualizar('numero', valor)} />
          </View>
          <View style={estilos.metade}>
            <Campo rotulo="Quadra" valor={entrada.quadra ?? ''} onChange={(valor) => atualizar('quadra', valor)} />
          </View>
        </View>
        <View style={estilos.par}>
          <View style={estilos.metade}>
            <Campo rotulo="Lote" valor={entrada.lote ?? ''} onChange={(valor) => atualizar('lote', valor)} />
          </View>
          <View style={estilos.metade}>
            <Campo rotulo="CEP" valor={entrada.cep ?? ''} onChange={(valor) => atualizar('cep', formatarCep(valor))} teclado="number-pad" />
          </View>
        </View>
        <Campo rotulo="Bairro ou loteamento" valor={entrada.bairro ?? ''} onChange={(valor) => atualizar('bairro', valor)} />
        <View style={estilos.par}>
          <View style={estilos.metade}>
            <Campo rotulo="Cidade" valor={entrada.cidade} onChange={(valor) => atualizar('cidade', valor)} />
          </View>
          <View style={estilos.metade}>
            <Seletor
              rotulo="UF"
              valor={entrada.uf || null}
              permitirVazio
              opcoes={['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'].map((uf) => ({ valor: uf, rotulo: uf }))}
              onChange={(valor) => atualizar('uf', valor ?? '')}
              erro={formulario.erros.uf}
            />
          </View>
        </View>
        <Campo rotulo="Comarca do contrato (foro)" valor={entrada.comarca ?? ''} onChange={(valor) => atualizar('comarca', valor)} />
      </View>
      <SecaoDaFicha titulo="Situação e prazos" />
      <View style={ficha.bloco}>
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
        <View style={estilos.par}>
          <View style={estilos.metade}>
            <CampoData rotulo="Início" valor={entrada.inicio} onChange={(valor) => atualizar('inicio', valor)} erro={formulario.erros.inicio} />
          </View>
          <View style={estilos.metade}>
            <CampoData rotulo="Previsão de término" valor={entrada.previsaoTermino} onChange={(valor) => atualizar('previsaoTermino', valor)} erro={formulario.erros.previsaoTermino} />
          </View>
        </View>
        <CampoData rotulo="Início de vendas" valor={entrada.dataInicioVendas} onChange={(valor) => atualizar('dataInicioVendas', valor)} erro={formulario.erros.dataInicioVendas} />
      </View>
      <SecaoDaFicha titulo="Área e valor" />
      <View style={ficha.bloco}>
        <View style={estilos.par}>
          <View style={estilos.metade}>
            <CampoDecimal rotulo="Área total (m²)" valor={entrada.areaTotal} onChange={(valor) => atualizar('areaTotal', valor)} erro={formulario.erros.areaTotal} />
          </View>
          <View style={estilos.metade}>
            <CampoValor rotulo="Capital previsto (R$)" valor={entrada.capitalInvestido} onChange={(valor) => atualizar('capitalInvestido', valor)} erro={formulario.erros.capitalInvestido} />
          </View>
        </View>
        <Text style={ficha.detalhe}>Os dois são opcionais. Sem a área total, os indicadores por m² usam a soma das unidades. O capital previsto é o valor planejado; o investimento real vem dos lançamentos.</Text>
      </View>
      <SecaoDaFicha titulo="Responsáveis" />
      <View style={ficha.bloco}>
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
        <Text style={ficha.forte}>Equipe da obra</Text>
        <Text style={ficha.detalhe}>É o mesmo vínculo de Obras em que atua, na ficha do usuário.</Text>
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
      </View>
      <SecaoEstrutura estrutura={entrada.estrutura} onChange={(estrutura) => atualizar('estrutura', estrutura)} erro={formulario.erros.estrutura} editavel />
      <SecaoDaFicha titulo="Campos da obra" />
      <View style={ficha.bloco}>
        <Text style={ficha.detalhe}>O campo entra em todas as unidades desta obra.</Text>
        {entrada.campos.map((campo, indice) => (
          <Campo key={campo.id ?? indice} rotulo="Nome do campo" valor={campo.nome} erro={formulario.erros[`campo-${indice}`] ?? formulario.erros.campos} onChange={(valor) => atualizar('campos', entrada.campos.map((item, i) => i === indice ? { ...item, nome: valor } : item))} />
        ))}
        <Botao rotulo="+ Incluir campo" variante="secundario" testID="incluir-campo-obra" onPress={() => atualizar('campos', [...entrada.campos, { id: `campo-${Date.now()}`, nome: '' }])} />
      </View>
      {!obraId && usuario.administradorGeral ? (
        <>
          <SecaoDaFicha titulo="Empresa e regime" direita="Só administrador" />
          <View style={[ficha.bloco, { gap: 8 }]}>
            {daEscolha && obraDaSpe(base, daEscolha.id) ? <Faixa tom="alerta" texto={`A SPE escolhida já é da obra ${obraDaSpe(base, daEscolha.id)!.nome}. Para uma obra nova, troque a empresa na tela inicial ou inclua outra SPE.`} /> : null}
            {daEscolha ? <Text style={ficha.forte}>{`Obra nova em: ${nomeCurtoDaEmpresa(daEscolha)}`}</Text> : null}
            <EscolherEmpresa
              base={base} valor={empresaId} onEscolher={(empresa) => setEmpresaId(empresa?.id ?? null)}
              somente={daEscolha ? (empresa) => (daEscolha.tipo === 'SPE' ? empresa.id === daEscolha.id : empresa.id === daEscolha.id || empresa.tipo === 'FILIAL_RET') : undefined}
              tipoDaNova={daEscolha?.tipo === 'SPE' ? 'SPE' : 'FILIAL_RET'}
            />
          </View>
        </>
      ) : null}
    </SecaoUnidades>
  )
}

export function DetalheObra({ obraId, abrirEncerramentoDoCnpj }: { obraId: string; abrirEncerramentoDoCnpj?: boolean }) {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [busca, setBusca] = useState('')
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const unidades = base.unidades.filter((item) => item.obraId === obra.id)
  const soma = unidades.reduce((total, unidade) => total + (unidade.area ?? 0), 0)
  const engenheiro = base.pessoas.find((pessoa) => pessoa.id === obra.engenheiroId)
  const verUnidades = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'ver')
  const grupos = agruparUnidades(unidades, opcoesDeBloco(obra.estrutura), opcoesDeAndar(obra.estrutura), busca)
  const dados = [
    { titulo: 'Endereço', valor: [[obra.endereco, obra.numero].filter(Boolean).join(', '), obra.quadra ? `Quadra ${obra.quadra}` : '', obra.lote ? `Lote ${obra.lote}` : '', obra.bairro, obra.cidade, obra.uf, obra.cep ? `CEP ${formatarCep(obra.cep)}` : ''].filter(Boolean).join(' · ') },
    { titulo: 'Comarca do contrato', valor: obra.comarca ?? '' },
    { titulo: 'Engenheiro', valor: engenheiro ? nomeExibicaoPessoa(engenheiro) : '' },
    { titulo: 'Início', valor: obra.inicio ? formatarDataIso(obra.inicio) : '' },
    { titulo: 'Previsão de término', valor: obra.previsaoTermino ? formatarDataIso(obra.previsaoTermino) : '' },
    { titulo: 'Área total', valor: obra.areaTotal !== null ? `${formatarNumero(obra.areaTotal)} m²` : '' },
    { titulo: 'Soma das áreas das unidades', valor: soma > 0 ? `${formatarNumero(soma)} m²` : '' },
    // Quanto foi investido só aparece para quem também edita a obra: o encarregado apenas consulta.
    ...(pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'lancar') ? [{ titulo: 'Capital previsto', valor: obra.capitalInvestido !== null ? formatarMoeda(obra.capitalInvestido) : '' }] : []),
  ]
  return (
    <Tela
      titulo="Dados da obra"
      tituloMenor
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      rodape={podeEditarObra(base, usuario, perfil, obra.id) ? <Botao rotulo="Editar dados da obra" onPress={() => router.push(`/obras/${obra.id}/editar`)} /> : undefined}
    >
      <View style={ficha.folha}>
        <AvisoDoCadastro obra={obra} temRegime={Boolean(dadosFiscaisDaObra(base, obra.id)?.regime)} />
        <View style={[ficha.bloco, ficha.linha]}><Etiqueta texto={STATUS_DA_OBRA[obra.status].nome} tom={STATUS_DA_OBRA[obra.status].tom} /></View>
        {obraConcluida(obra) ? <View style={{ paddingHorizontal: 14, paddingTop: 10 }}><EncerramentoDaObra obraId={obra.id} /></View> : null}
        {obraConcluida(obra) ? <><SecaoDaFicha titulo="Garantia da construção" /><HabiteSeDaObra obraId={obra.id} /></> : null}
        <SecaoDaFicha titulo="Identificação" />
        {dados.map((item) => <DadoDaFicha key={item.titulo} titulo={item.titulo} valor={item.valor} />)}
        {obra.observacoes ? <View style={ficha.bloco}><Text style={ficha.texto}>{obra.observacoes}</Text></View> : null}
        {usuario.administradorGeral ? <RegimeEcnpjDaObra obra={obra} abrirEncerramento={abrirEncerramentoDoCnpj} /> : null}
        {usuario.administradorGeral ? <MatrizDaObra obra={obra} /> : null}
        {verUnidades ? (
          <>
            <SecaoDaFicha titulo={`Unidades (${unidades.length})`} />
            {unidades.some((item) => item.area === null) ? <View style={ficha.bloco}><Faixa tom="alerta" texto={`${unidades.filter((item) => item.area === null).length} ${unidades.filter((item) => item.area === null).length === 1 ? 'unidade está' : 'unidades estão'} sem a área privativa. Preencha: ela é necessária para dividir o custo da obra entre os apartamentos.`} /></View> : null}
            {unidades.length > 8 ? <View style={ficha.bloco}><Campo rotulo="Buscar apartamento pelo número" valor={busca} onChange={setBusca} teclado="number-pad" /></View> : null}
            {unidades.length === 0 ? <View style={ficha.bloco}><Vazio titulo="Nenhuma unidade" texto="Cadastre o apartamento com número, andar ou bloco, tipologia e área." /></View> : null}
            {unidades.length > 0 && grupos.length === 0 ? <View style={ficha.bloco}><Vazio titulo="Nenhum apartamento com este número" texto="Apague a busca para ver todos." /></View> : null}
            {grupos.map((grupo) => (
              <View key={grupo.titulo}>
                <Text style={[ficha.detalhe, { fontWeight: '700', paddingHorizontal: 14, paddingTop: 10 }]}>{grupo.titulo}</Text>
                {grupo.unidades.map((unidade) => {
                  const detalhe = [unidade.area !== null ? `${formatarNumero(unidade.area)} m²` : '', unidade.caracteristicas ?? ''].filter(Boolean).join(' · ')
                  return (
                    <Pressable key={unidade.id} accessibilityRole="button" onPress={() => router.push(`/obras/${obra.id}/unidades/${unidade.id}`)} style={({ pressed }) => [ficha.bloco, ficha.linha, pressed && { opacity: 0.7 }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={ficha.forte}>{`Apto ${unidade.numero || 'sem número'}`}</Text>
                        {detalhe ? <Text style={ficha.detalhe}>{detalhe}</Text> : null}
                      </View>
                      {unidade.area === null ? <Etiqueta texto="Falta a área" tom="ruim" /> : <Etiqueta texto={situacaoDoApartamento(base, unidade.id).nome} tom={situacaoDoApartamento(base, unidade.id).livre ? 'bom' : 'neutro'} />}
                      <Text style={{ color: tema.douradoTexto, fontSize: 18 }}>›</Text>
                    </Pressable>
                  )
                })}
              </View>
            ))}
          </>
        ) : null}
        </View>
    </Tela>
  )
}

/** Livre, reservado ou vendido, conforme a venda em curso do apartamento. */
function situacaoDoApartamento(base: Pick<BaseDados, 'vendasUnidade'>, unidadeId: string | undefined): { nome: string; livre: boolean } {
  const situacao = situacaoDaVenda(unidadeId ? vendaAtiva(base, unidadeId) : undefined)
  return { nome: situacao === 'livre' ? 'Disponível' : ROTULO_SITUACAO_VENDA[situacao], livre: situacao === 'livre' }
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
      <Selo texto={situacaoDoApartamento(base, unidade?.id).nome.toUpperCase()} />
      <Text style={{ color: tema.tinta, fontSize: 16, fontWeight: '700' }}>
        {`Bloco ${entrada.bloco || '—'} · Andar ${entrada.andar || '—'} · Apartamento ${entrada.numero || '—'}`}
      </Text>
      <Faixa texto="Se houver erro, corrija o cadastro aqui. Para excluir, use Editar dados da obra: só dá se não houver venda, laudo, matrícula, documento ou despesa." />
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

/** O que ficou de fora ao salvar a obra nova, enquanto a pessoa está na ficha dela. */
function AvisoDoCadastro({ obra, temRegime }: { obra: Obra; temRegime: boolean }) {
  const [aviso] = useState(() => lerAvisoDaObra(obra.id))
  useEffect(() => () => apagarAvisoDaObra(obra.id), [obra.id])
  const empresa = aviso.empresa && !(obra.empresaDeVendasId && temRegime) ? aviso.empresa : null
  if (!empresa && !aviso.etapas) return null
  return (
    <View style={{ paddingHorizontal: 14, paddingTop: 10, gap: 8 }}>
      {empresa ? <Faixa tom="alerta" texto={`A obra foi salva, mas sem a empresa e o regime: ${empresa} Informe em Empresa e regime.`} /> : null}
      {aviso.etapas ? <Faixa tom="alerta" texto={`A obra foi salva, mas sem as etapas: ${aviso.etapas}`} /> : null}
    </View>
  )
}

/** A tela inteira da obra: o formulário entra como `children`, e as unidades e o botão de salvar ficam aqui. */
function SecaoUnidades({
  titulo,
  subtitulo,
  erro,
  children,
  base,
  usuarioId,
  obraIdInicial,
  entrada,
  unidades,
  podeLancar,
  salvando,
  onExecutar,
  onErro,
  completar,
}: {
  titulo: string
  subtitulo?: string
  erro: string | null
  children: ReactNode
  base: import('@/domain/tipos').BaseDados
  usuarioId: string
  obraIdInicial: string | null
  entrada: EntradaObra
  unidades: Unidade[]
  podeLancar: boolean
  salvando: boolean
  onExecutar: (resultado: import('@/domain/operacoes').Resultado, destino?: string) => Promise<boolean | void>
  onErro: (erro: string | null) => void
  /** O que mais se grava junto com a obra nova. */
  completar?: (base: import('@/domain/tipos').BaseDados, obraId: string) => import('@/domain/operacoes').Resultado
}) {
  const [idObra, setIdObra] = useState(obraIdInicial)
  const [quantidade, setQuantidade] = useState('')
  const [linhas, setLinhas] = useState<LinhaUnidade[]>(() => linhasDasUnidades(unidades.filter((item) => item.obraId === obraIdInicial)))
  const [aviso, setAviso] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState<number | null>(null)
  // As unidades já salvas ficam fechadas em uma linha; as novas vêm abertas.
  const [abertas, setAbertas] = useState<string[]>([])
  const abrir = (chave: string) => setAbertas((atual) => (atual.includes(chave) ? atual : [...atual, chave]))
  // Só na obra nova: já criar com as etapas do modelo.
  const [incluirModelo, setIncluirModelo] = useState(true)
  const etapasDoModelo = base.modeloEtapas.length || ETAPAS_MODELO.length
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
      const extra = completar?.(atualizada.base, idObra)
      const completa = extra?.ok ? extra.base : atualizada.base
      guardarAvisoDaObra(idObra, { etapas: lerAvisoDaObra(idObra).etapas, empresa: extra && !extra.ok ? extra.erro : undefined })
      await onExecutar({ ...atualizada, base: completa }, 'ficar')
      if (extra && !extra.ok) onErro(`A obra foi salva, mas sem o regime e a empresa: ${extra.erro}`)
      return { id: idObra, base: completa }
    }
    const criada = criarObra(base, usuarioId, entrada, relogioReal())
    if (!criada.ok || !criada.id) {
      await onExecutar(criada)
      return null
    }
    const comEtapas = incluirModelo ? criarEtapasDoModelo(criada.base, usuarioId, criada.id, relogioReal()) : null
    const semExtra = comEtapas?.ok ? comEtapas.base : criada.base
    const extra = completar?.(semExtra, criada.id)
    const nova = extra?.ok ? extra.base : semExtra
    setIdObra(criada.id)
    guardarAvisoDaObra(criada.id, { etapas: comEtapas && !comEtapas.ok ? comEtapas.erro : undefined, empresa: extra && !extra.ok ? extra.erro : undefined })
    await onExecutar({ ...criada, base: nova }, 'ficar')
    if (comEtapas && !comEtapas.ok) onErro(`A obra foi salva, mas sem as etapas: ${comEtapas.erro}`)
    if (extra && !extra.ok) onErro(`A obra foi salva, mas sem o regime e a empresa: ${extra.erro}`)
    return { id: criada.id, base: nova }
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
      abrir(linha.chave)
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
        abrir(linha.chave)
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
    <Tela
      titulo={titulo}
      tituloMenor
      subtitulo={subtitulo}
      subtituloDiscreto
      compacto={false}
      filete
      rodape={(
        <>
          {erro ? <Faixa tom="erro" texto={erro} /> : null}
          {aviso ? <Faixa tom="alerta" texto={aviso} /> : null}
          <Botao rotulo={salvando ? 'Salvando…' : 'Salvar obra'} desabilitado={salvando} testID="salvar-obra" onPress={() => void salvarObra()} />
        </>
      )}
    >
      <View style={ficha.folha}>
        {children}
        {obraIdInicial === null ? (
          <>
            <SecaoDaFicha titulo="Cronograma" />
            <View style={ficha.bloco}>
              <Interruptor rotulo="Incluir as etapas e sub-etapas do modelo" valor={incluirModelo} onChange={setIncluirModelo} desabilitado={idObra !== null} testID="incluir-etapas-do-modelo" />
              <Text style={ficha.detalhe}>{incluirModelo ? `${etapasDoModelo} etapas do modelo serão criadas.` : 'Você pode incluir depois, no Cronograma.'}</Text>
            </View>
          </>
        ) : null}
        <SecaoDaFicha titulo="Unidades" direita={String(linhas.length)} />
        <View style={ficha.bloco}>
          <Text style={ficha.detalhe}>A unidade pertence a esta obra e pode ser excluída enquanto não tiver venda. Se houver erro, corrija o cadastro ou exclua a linha. O número do apartamento não é gerado.</Text>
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
          {podeLancar && linhas.some((linha) => !linha.id) ? (
            <Botao
              rotulo={`Excluir as ${linhas.filter((linha) => !linha.id).length} linhas não salvas`}
              variante="secundario"
              testID="limpar-linhas-nao-salvas"
              onPress={() => setLinhas((atual) => atual.filter((linha) => linha.id))}
            />
          ) : null}
        </View>
        {linhas.map((linha, indice) => {
          const repetida = duplicadas.has(indice)
          const aberta = !linha.id || repetida || abertas.includes(linha.chave)
          const resumo = [linha.bloco, linha.andar, linha.area ? `${linha.area} m²` : ''].filter(Boolean).join(' · ')
          return (
            <View key={linha.chave}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: aberta }}
                testID={`abrir-unidade-${indice}`}
                disabled={!linha.id}
                onPress={() => setAbertas((atual) => (atual.includes(linha.chave) ? atual.filter((item) => item !== linha.chave) : [...atual, linha.chave]))}
                style={[ficha.bloco, ficha.linha]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={ficha.forte}>{linha.numero.trim() ? `Apto ${linha.numero}` : `Unidade ${indice + 1}`}</Text>
                  {resumo ? <Text style={ficha.detalhe}>{resumo}</Text> : null}
                </View>
                {linha.id ? <Text style={{ color: tema.douradoTexto }}>{aberta ? '▴' : '▾'}</Text> : null}
              </Pressable>
              {aberta ? (
              <View style={ficha.bloco}>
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
              ) : null}
            </View>
          )
        })}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  par: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metade: { flex: 1, minWidth: 0 },
}))

