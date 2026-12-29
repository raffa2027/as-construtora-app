import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Text } from '@/ui/texto'
import { alteracoesNaoVistas, marcarAlteracaoVista } from '@/domain/alteracoesParceiro'
import { atividadesOrdenadas, chaveDaAtividade } from '@/domain/atividades'
import { formatarDataHora } from '@/domain/datas'
import { relogioReal, salvarPessoa } from '@/domain/operacoes'
import { pode } from '@/domain/permissoes'
import {
  camposDoCadastro,
  formatarCnpj,
  formatarCpf,
  formatarTelefone,
  nomeExibicaoPessoa,
  parceiroCombinaComBusca,
  alternarPapel,
  papeisExigemVinculo,
  PAPEIS_SO_ADMINISTRADOR,
  pessoaParaRascunho,
  rascunhoVazio,
  temPapelSoAdministrador,
  usuarioCompativelComPapeis,
  type IdCampoPessoa,
  type RascunhoPessoa,
} from '@/domain/pessoa'
import { ROTULO_PAPEL, type BaseDados, type PapelPessoa, type Pessoa, type TipoPessoa } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { Avatar } from '@/ui/marca'
import { Botao, Campo, CampoDecimal, Faixa, Interruptor, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Quadro, Secao } from '@/ui/quadro'
import { tema, tipografia } from '@/ui/tema'
import { useFormulario } from '@/telas/usarFormulario'

const ROTULO_CAMPO: Record<IdCampoPessoa, string> = {
  nome: 'Nome',
  cpf: 'CPF',
  razaoSocial: 'Razão social',
  nomeFantasia: 'Nome fantasia',
  cnpj: 'CNPJ',
  inscricao: 'Inscrição, se houver',
  contato: 'Telefone',
  pix: 'Pix',
  banco: 'Banco',
  agencia: 'Agência',
  conta: 'Conta',
  servicosOuMateriais: 'Serviços ou materiais',
  emiteNf: 'Emite nota fiscal',
  usuarioId: 'Usuário do app',
  email: 'E-mail',
  creci: 'CRECI, se tiver',
  comissaoPercentual: 'Comissão combinada (%)',
}

/** Abas da lista: cada uma junta os tipos de parceiro que se procuram juntos. */
const ABAS_DE_PARCEIROS: { chave: string; nome: string; papeis: PapelPessoa[] }[] = [
  { chave: 'todos', nome: 'Todos', papeis: [] },
  { chave: 'material', nome: 'Material', papeis: ['MATERIAL'] },
  { chave: 'mao-de-obra', nome: 'Mão de obra', papeis: ['EMPREITEIRO', 'PRESTADOR'] },
  { chave: 'equipe', nome: 'Equipe técnica', papeis: ['ENGENHEIRO', 'ENCARREGADO'] },
  { chave: 'vendas', nome: 'Vendas', papeis: ['CORRETOR', 'CORRESPONDENTE'] },
]

/** No formulário, os mesmos grupos das abas, sem o "Todos". */
const GRUPOS_DE_PARCEIROS = ABAS_DE_PARCEIROS.slice(1)
const NOME_CURTO_DO_PAPEL: Partial<Record<PapelPessoa, string>> = { MATERIAL: 'Fornecedor', CORRESPONDENTE: 'Correspondente' }
const TIPOS_NA_ORDEM: [TipoPessoa, string][] = [['PF', 'Física'], ['EMPRESA', 'Empresa'], ['MEI', 'MEI']]

function aplicarMascara(campo: IdCampoPessoa, texto: string): string {
  if (campo === 'cpf') return formatarCpf(texto)
  if (campo === 'cnpj') return formatarCnpj(texto)
  if (campo === 'contato') return formatarTelefone(texto)
  return texto
}

/** Atividades que o empreiteiro executa: as escolhidas ficam em linhas, e o campo de busca, com a seta, abre a lista do banco de atividades. */
function AtividadesDoParceiro({ base, selecionadas, onChange, editavel }: { base: BaseDados; selecionadas: string[]; onChange: (ids: string[]) => void; editavel: boolean }) {
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState(false)
  const todas = atividadesOrdenadas(base)
  const escolhidas = selecionadas.map((id) => todas.find((item) => item.id === id)).filter((item): item is NonNullable<typeof item> => Boolean(item))
  const termo = chaveDaAtividade(busca)
  const opcoes = todas.filter((item) => !item.inativo && !selecionadas.includes(item.id) && (!termo || chaveDaAtividade(item.nome).includes(termo)))
  const incluir = (id: string) => {
    onChange([...selecionadas, id])
    setBusca('')
    setAberta(false)
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Atividades que executa{escolhidas.length > 0 ? ` (${escolhidas.length})` : ''}</Text>
      {escolhidas.length === 0 ? <Text style={{ color: tema.apagado }}>Nenhuma atividade incluída ainda.</Text> : (
        <View style={{ backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' }}>
          {escolhidas.map((atividade, indice) => (
            <View key={atividade.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12, borderTopWidth: indice > 0 ? 1 : 0, borderTopColor: tema.borda }}>
              <Text style={{ color: tema.tinta, flex: 1 }}>{atividade.nome}{atividade.inativo ? ' (inativa)' : ''}</Text>
              {editavel ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Tirar ${atividade.nome}`} hitSlop={8} testID={`atividade-escolhida-${atividade.id}`} onPress={() => onChange(selecionadas.filter((id) => id !== atividade.id))}>
                  <Text style={{ color: tema.perigo, fontWeight: '700' }}>Tirar</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      )}
      {editavel ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Campo rotulo="Incluir atividade: digite para buscar" valor={busca} onChange={(texto) => { setBusca(texto); setAberta(true) }} semRolar testID="buscar-atividade" />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={aberta ? 'Fechar a lista de atividades' : 'Abrir a lista de atividades'}
              testID="abrir-lista-atividades"
              onPress={() => setAberta((atual) => !atual)}
              style={{ width: 48, height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: tema.primaria, alignItems: 'center', justifyContent: 'center', backgroundColor: aberta ? tema.primaria : tema.branco }}
            >
              <Text style={{ color: aberta ? tema.sobrePrimaria : tema.primaria, fontSize: 18, fontWeight: '700' }}>{aberta ? '▴' : '▾'}</Text>
            </Pressable>
          </View>
          {todas.length === 0 ? <Text style={{ color: tema.apagado }}>Nenhuma atividade cadastrada ainda. Cadastre em Atividades de empreitada.</Text> : null}
          {aberta ? (
            opcoes.length === 0 ? (
              <Text style={{ color: tema.apagado }}>{termo ? 'Nenhuma atividade encontrada com esse nome.' : 'Todas as atividades já foram incluídas.'}</Text>
            ) : (
              <ScrollView nestedScrollEnabled style={{ maxHeight: 280, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda }}>
                {opcoes.map((atividade, indice) => (
                  <Pressable
                    key={atividade.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Incluir ${atividade.nome}`}
                    testID={`atividade-incluir-${atividade.id}`}
                    onPress={() => incluir(atividade.id)}
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 14, borderTopWidth: indice > 0 ? 1 : 0, borderTopColor: tema.borda }}
                  >
                    <Text style={{ color: tema.tinta, flex: 1 }}>{atividade.nome}</Text>
                    <Text style={{ color: tema.primaria, fontWeight: '700' }}>Incluir</Text>
                  </Pressable>
                ))}
              </ScrollView>
            )
          ) : null}
        </>
      ) : null}
    </View>
  )
}

export function ListaPessoas() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [busca, setBusca] = useState('')
  const [aba, setAba] = useState('todos')
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'ver')) return <SemPermissao />
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'lancar')
  const atividadesDe = (pessoa: Pessoa) =>
    (pessoa.atividadeIds ?? []).map((id) => base.atividadesEmpreitada.find((item) => item.id === id)?.nome).filter((nome): nome is string => Boolean(nome))
  const executaAtividades = (pessoa: Pessoa) => pessoa.papeis.includes('EMPREITEIRO') || pessoa.papeis.includes('PRESTADOR')
  const papeisDaAba = ABAS_DE_PARCEIROS.find((item) => item.chave === aba)!.papeis
  const pessoas = base.pessoas
    .filter((pessoa) => papeisDaAba.length === 0 || pessoa.papeis.some((papel) => papeisDaAba.includes(papel)))
    .filter((pessoa) => parceiroCombinaComBusca(pessoa, atividadesDe(pessoa), busca))
    .sort((a, b) => nomeExibicaoPessoa(a).localeCompare(nomeExibicaoPessoa(b), 'pt-BR'))
  return (
    <Tela titulo="Cadastro de parceiros" subtitulo="Cadastro único" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {podeLancar ? <Botao rotulo="Novo parceiro" onPress={() => router.push('/cadastros/pessoas/nova')} testID="nova-pessoa" /> : null}
        <Campo rotulo="Buscar por nome, tipo, atividade, CPF/CNPJ…" valor={busca} onChange={setBusca} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={estilos.abas} contentContainerStyle={{ columnGap: 16 }}>
          {ABAS_DE_PARCEIROS.map((item) => (
            <Pressable key={item.chave} accessibilityRole="tab" accessibilityState={{ selected: aba === item.chave }} onPress={() => setAba(item.chave)} style={[estilos.aba, aba === item.chave && estilos.abaMarcada]} testID={`aba-parceiros-${item.chave}`}>
              <Text style={[estilos.abaTexto, aba === item.chave && estilos.abaTextoMarcado]}>{item.nome}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {pessoas.length === 0 ? <Vazio titulo="Nenhum parceiro" texto="O mesmo cadastro serve para material, empreiteiro, prestador, engenheiro e encarregado." /> : null}
        {pessoas.length > 0 ? (
          <View style={estilos.lista}>
            {pessoas.map((pessoa, indice) => {
              const complemento = executaAtividades(pessoa) && atividadesDe(pessoa).length ? atividadesDe(pessoa).join(', ') : pessoa.contato
              return (
                <Pressable key={pessoa.id} accessibilityRole="button" onPress={() => router.push(`/cadastros/pessoas/${pessoa.id}`)} style={[estilos.linha, indice > 0 && estilos.separador, indice % 2 === 1 && estilos.zebra]}>
                  <View style={{ flex: 1 }}>
                    <Text style={estilos.nome}>{nomeExibicaoPessoa(pessoa) || 'Sem nome'}</Text>
                    <Text style={estilos.detalhe} numberOfLines={2}>{[pessoa.papeis.map((papel) => ROTULO_PAPEL[papel]).join(', '), complemento].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Text style={estilos.abrir}>Abrir</Text>
                </Pressable>
              )
            })}
          </View>
        ) : null}
      </View>
    </Tela>
  )
}

export function FormularioPessoa({ pessoaId, fornecedorDePedido, corretorDaVenda }: { pessoaId?: string; /** Aberto de dentro de um pedido: começa como fornecedor de material e volta para ele ao salvar. */ fornecedorDePedido?: boolean; /** Aberto de dentro de uma venda: começa como corretor e volta para ela ao salvar. */ corretorDaVenda?: boolean }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const pessoa = base?.pessoas.find((item) => item.id === pessoaId)
  const [rascunho, setRascunho] = useState<RascunhoPessoa>(() => (pessoa ? pessoaParaRascunho(pessoa) : fornecedorDePedido ? { ...rascunhoVazio(), papeis: ['MATERIAL'], tipoPessoa: 'EMPRESA' } : corretorDaVenda ? { ...rascunhoVazio(), papeis: ['CORRETOR'] } : rascunhoVazio()))
  // Parceiro novo precisa de tudo: as partes já vêm abertas.
  const [partes, setPartes] = useState<string[]>(() => (pessoaId ? [] : ['pagamento', 'atividades']))
  const verBanco = useMemo(() => {
    if (!usuario || !perfil || !base) return false
    return pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'dados_bancarios', 'ver')
  }, [usuario, perfil, base])
  if (!base || !usuario || !perfil) return null
  if (pessoaId && !pessoa) return <Tela titulo="Parceiro"><Faixa tom="erro" texto="Parceiro não encontrado." /></Tela>
  const podeVer = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'ver')
  const podeLancarGeral = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'lancar')
  const administrador = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'aprovar')
  if (!podeVer || (!pessoa && !podeLancarGeral)) return <SemPermissao />
  // Engenheiro e encarregado: só o administrador cadastra e edita. Os demais só veem.
  const podeLancar = podeLancarGeral && (administrador || !pessoa || !temPapelSoAdministrador(pessoa.papeis))
  const naoVistas = alteracoesNaoVistas(base, usuario.id, pessoa?.id)
  const campos = camposDoCadastro(rascunho.tipoPessoa, rascunho.papeis).filter((campo) => verBanco || !pessoa || campo.grupo !== 'pagamento')
  const usuarios = base.usuarios.filter((item) => usuarioCompativelComPapeis(item, base.perfis.find((perfilItem) => perfilItem.id === item.perfilId), rascunho.papeis))
  function definir<K extends keyof RascunhoPessoa>(campo: K, valor: RascunhoPessoa[K]) {
    setRascunho((atual) => ({ ...atual, [campo]: valor }))
  }
  const vinculado = (pessoa?.usuarioId ? base.usuarios.find((item) => item.id === pessoa.usuarioId) : undefined)
    ?? base.usuarios.find((item) => pessoa && item.fornecedorId === pessoa.id)
  const abrirOuFechar = (parte: string) => setPartes((lista) => (lista.includes(parte) ? lista.filter((item) => item !== parte) : [...lista, parte]))
  const camposDePagamento = campos.filter((campo) => campo.grupo === 'pagamento')
  const resumoDoPagamento = rascunho.pix.trim() ? `Pix: ${rascunho.pix.trim()}` : rascunho.banco.trim() || 'Não informado'
  const resumoDasAtividades = rascunho.atividadeIds.length === 0 ? 'Nenhuma ainda' : `${rascunho.atividadeIds.length} ${rascunho.atividadeIds.length === 1 ? 'atividade' : 'atividades'}`
  const desenharCampo = (campo: (typeof campos)[number]) => {
    if (campo.id === 'emiteNf') {
      return <Interruptor key={campo.id} rotulo={ROTULO_CAMPO.emiteNf} valor={rascunho.emiteNf} onChange={(valor) => definir('emiteNf', valor)} desabilitado={!podeLancar} />
    }
    if (campo.id === 'usuarioId') {
      return (
        <Seletor
          key={campo.id}
          rotulo={ROTULO_CAMPO.usuarioId}
          valor={rascunho.usuarioId}
          editavel={podeLancar}
          opcoes={usuarios.map((item) => ({ valor: item.id, rotulo: `${item.nome} · ${item.email}` }))}
          onChange={(valor) => definir('usuarioId', valor)}
          erro={formulario.erros.usuarioId}
          dica={usuarios.length === 0 ? 'Crie antes um usuário ativo com o perfil correspondente. Um perfil novo, sem código de sistema, também pode ser vinculado.' : 'Engenheiro e encarregado são terceirizados e ficam ligados ao usuário do app.'}
        />
      )
    }
    if (campo.id === 'comissaoPercentual') {
      if (!usuario.administradorGeral) return null
      return <CampoDecimal key={campo.id} rotulo={ROTULO_CAMPO.comissaoPercentual} valor={rascunho.comissaoPercentual} onChange={(texto) => definir('comissaoPercentual', texto)} erro={formulario.erros.comissaoPercentual} editavel={podeLancar} dica="Percentual padrão deste corretor. Em cada venda dá para ajustar e somar um valor extra." testID="campo-comissaoPercentual" />
    }
    const valor = rascunho[campo.id]
    return (
      <Campo
        key={campo.id}
        rotulo={ROTULO_CAMPO[campo.id]}
        valor={typeof valor === 'string' ? valor : ''}
        onChange={(texto) => definir(campo.id, aplicarMascara(campo.id, texto))}
        teclado={campo.id === 'cpf' || campo.id === 'cnpj' ? 'number-pad' : campo.id === 'contato' ? 'phone-pad' : campo.id === 'email' ? 'email-address' : undefined}
        erro={formulario.erros[campo.id]}
        editavel={podeLancar}
        multilinha={campo.id === 'servicosOuMateriais'}
        dica={campo.id === 'inscricao' ? 'Estadual ou municipal, somente quando houver.' : undefined}
        testID={`campo-${campo.id}`}
      />
    )
  }
  return (
    <Tela titulo={pessoa ? 'Editar parceiro' : 'Novo parceiro'} subtitulo={pessoa ? nomeExibicaoPessoa(pessoa) || 'Pessoa física ou jurídica' : 'Pessoa física ou jurídica'} tituloMenor subtituloDiscreto compacto={false} filete>
      {pessoa ? (
        <Faixa texto={vinculado ? `Acesso ao app: ${vinculado.nome} · ${vinculado.email}.` : 'Sem acesso ao app. O login deste parceiro é opcional.'} />
      ) : null}
      {vinculado && papeisExigemVinculo(rascunho.papeis) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar nome={vinculado.nome} foto={vinculado.foto} tamanho={56} />
          <Text style={{ color: tema.tinta, flex: 1 }}>Usuário vinculado: {vinculado.nome}. Sem foto, aparecem as iniciais. A troca é feita no cadastro desse usuário.</Text>
        </View>
      ) : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      <Quadro titulo="Que parceiro é">
        {formulario.erros.papeis ? <Text style={{ color: tema.perigo }}>{formulario.erros.papeis}</Text> : null}
        {GRUPOS_DE_PARCEIROS.map((grupo) => {
          const papeis = grupo.papeis.filter((papel) => administrador || !PAPEIS_SO_ADMINISTRADOR.includes(papel) || rascunho.papeis.includes(papel))
          if (papeis.length === 0) return null
          return (
            <View key={grupo.chave} style={{ gap: 4 }}>
              <Text style={estilos.grupo}>{grupo.nome}</Text>
              <View style={estilos.grade}>
                {papeis.map((papel) => {
                  const marcado = rascunho.papeis.includes(papel)
                  return (
                    <Pressable
                      key={papel} disabled={!podeLancar} testID={`papel-${papel}`}
                      accessibilityRole="checkbox" accessibilityState={{ checked: marcado, disabled: !podeLancar }} accessibilityLabel={ROTULO_PAPEL[papel]}
                      onPress={() => definir('papeis', alternarPapel(rascunho.papeis, papel))}
                      style={[estilos.opcao, marcado && estilos.opcaoMarcada]}
                    >
                      <Text numberOfLines={1} adjustsFontSizeToFit style={[estilos.opcaoTexto, marcado && { color: tema.branco }]}>{`${marcado ? '✓ ' : ''}${NOME_CURTO_DO_PAPEL[papel] ?? ROTULO_PAPEL[papel]}`}</Text>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          )
        })}
      </Quadro>
      <Quadro titulo="Pessoa">
        <View style={estilos.chave}>
          {TIPOS_NA_ORDEM.map(([tipo, nome]) => (
            <Pressable
              key={tipo} accessibilityRole="radio" accessibilityState={{ selected: rascunho.tipoPessoa === tipo, disabled: !podeLancar }} disabled={!podeLancar}
              testID={`tipo-${tipo}`} onPress={() => definir('tipoPessoa', tipo)} style={[estilos.parte, rascunho.tipoPessoa === tipo && estilos.opcaoMarcada]}
            >
              <Text style={[estilos.opcaoTexto, rascunho.tipoPessoa === tipo && { color: tema.branco }]}>{nome}</Text>
            </Pressable>
          ))}
        </View>
      </Quadro>
      <Quadro titulo="Dados">
        {campos.filter((campo) => campo.grupo !== 'pagamento').map(desenharCampo)}
      </Quadro>
      {!verBanco && pessoa ? <Faixa texto="Pix e dados bancários estão ocultos para o seu perfil. Uma alteração não apaga o que já foi lançado." /> : null}
      {camposDePagamento.length > 0 ? (
        <Secao embaixo titulo="Pagamento" detalhe={resumoDoPagamento} aberta={partes.includes('pagamento') || camposDePagamento.some((campo) => Boolean(formulario.erros[campo.id]))} onAlternar={() => abrirOuFechar('pagamento')}>
          {camposDePagamento.map(desenharCampo)}
        </Secao>
      ) : null}
      {rascunho.papeis.some((papel) => papel === 'EMPREITEIRO' || papel === 'PRESTADOR') ? (
        <Secao embaixo titulo="Atividades que executa" detalhe={resumoDasAtividades} aberta={partes.includes('atividades') || Boolean(formulario.erros.atividadeIds)} onAlternar={() => abrirOuFechar('atividades')}>
          <AtividadesDoParceiro base={base} selecionadas={rascunho.atividadeIds} onChange={(ids) => definir('atividadeIds', ids)} editavel={podeLancar} />
        </Secao>
      ) : null}
      {pessoa && !podeLancar && podeLancarGeral ? <Faixa texto="Parceiro Engenheiro ou Encarregado: só o administrador edita. Aqui você só consulta." /> : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {podeLancar ? (
        <Botao
          rotulo={formulario.salvando ? 'Salvando…' : 'Salvar parceiro'}
          desabilitado={formulario.salvando}
          testID="salvar-pessoa"
          onPress={() => {
            const resultado = salvarPessoa(base, usuario.id, pessoa?.id ?? null, rascunho, verBanco, relogioReal())
            void formulario.executar(resultado, pessoa || fornecedorDePedido || corretorDaVenda ? undefined : '/cadastros/pessoas')
          }}
        />
      ) : null}
      {pessoa?.modificadoEm ? <Faixa texto={`Modificado${pessoa.modificadoPorNome ? ` por ${pessoa.modificadoPorNome}` : ''} em ${formatarDataHora(pessoa.modificadoEm)}.`} /> : null}
      {naoVistas.map((alteracao) => (
        <View key={alteracao.id} style={{ backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 8 }}>
          <Text style={{ color: tema.tinta, fontWeight: '700' }}>{alteracao.porNome} alterou este parceiro em {formatarDataHora(alteracao.em)}</Text>
          {alteracao.mudancas.map((mudanca) => <Text key={mudanca} style={{ color: tema.tinta }}>• {mudanca}</Text>)}
          <Botao pequeno rotulo="Marcar como visto" variante="secundario" onPress={() => void formulario.executar(marcarAlteracaoVista(base, usuario.id, alteracao.id, relogioReal()), 'ficar')} testID={`visto-${alteracao.id}`} />
        </View>
      ))}
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  grupo: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 },
  // Duas colunas iguais; um grupo com uma opção só ocupa a primeira.
  opcao: { width: '49%', height: 40, borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, backgroundColor: tema.branco, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  opcaoMarcada: { backgroundColor: tema.primaria },
  opcaoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  chave: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden' },
  parte: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  abas: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { minHeight: 40, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.primaria },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  lista: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 10, paddingVertical: 7 },
  separador: { borderTopWidth: 1, borderTopColor: tema.fio },
  zebra: { backgroundColor: tema.papel },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  abrir: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textDecorationLine: 'underline' },
}))
