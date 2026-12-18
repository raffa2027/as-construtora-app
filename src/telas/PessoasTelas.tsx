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
  papeisExigemVinculo,
  PAPEIS_SO_ADMINISTRADOR,
  pessoaParaRascunho,
  rascunhoVazio,
  temPapelSoAdministrador,
  usuarioCompativelComPapeis,
  type IdCampoPessoa,
  type RascunhoPessoa,
} from '@/domain/pessoa'
import { PAPEIS_PESSOA, ROTULO_PAPEL, ROTULO_TIPO_PESSOA, type BaseDados, type Pessoa } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { Avatar } from '@/ui/marca'
import { Botao, Campo, CampoDecimal, Cartao, Faixa, Interruptor, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { tema } from '@/ui/tema'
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
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'ver')) return <SemPermissao />
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'lancar')
  const atividadesDe = (pessoa: Pessoa) =>
    (pessoa.atividadeIds ?? []).map((id) => base.atividadesEmpreitada.find((item) => item.id === id)?.nome).filter((nome): nome is string => Boolean(nome))
  const executaAtividades = (pessoa: Pessoa) => pessoa.papeis.includes('EMPREITEIRO') || pessoa.papeis.includes('PRESTADOR')
  const pessoas = base.pessoas
    .filter((pessoa) => parceiroCombinaComBusca(pessoa, atividadesDe(pessoa), busca))
    .sort((a, b) => nomeExibicaoPessoa(a).localeCompare(nomeExibicaoPessoa(b), 'pt-BR'))
  return (
    <Tela titulo="Cadastro de parceiros" subtitulo="Cadastro único de parceiros.">
      <Campo rotulo="Buscar por nome, tipo, atividade, CPF/CNPJ…" valor={busca} onChange={setBusca} />
      {podeLancar ? <Botao rotulo="Novo parceiro" onPress={() => router.push('/cadastros/pessoas/nova')} testID="nova-pessoa" /> : null}
      {pessoas.length === 0 ? <Vazio titulo="Nenhum parceiro" texto="O mesmo cadastro serve para material, empreiteiro, prestador, engenheiro e encarregado." /> : null}
      {pessoas.map((pessoa) => (
        <Cartao
          key={pessoa.id}
          titulo={nomeExibicaoPessoa(pessoa) || 'Sem nome'}
          detalhe={`${pessoa.papeis.map((papel) => ROTULO_PAPEL[papel]).join(', ')} · ${ROTULO_TIPO_PESSOA[pessoa.tipoPessoa]}`}
          detalhe2={executaAtividades(pessoa) ? (atividadesDe(pessoa).length ? `Atividades: ${atividadesDe(pessoa).join(', ')}` : 'Sem atividades cadastradas') : undefined}
          extra="Abrir"
          onPress={() => router.push(`/cadastros/pessoas/${pessoa.id}`)}
        />
      ))}
    </Tela>
  )
}

export function FormularioPessoa({ pessoaId }: { pessoaId?: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const pessoa = base?.pessoas.find((item) => item.id === pessoaId)
  const [rascunho, setRascunho] = useState<RascunhoPessoa>(() => (pessoa ? pessoaParaRascunho(pessoa) : rascunhoVazio()))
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
  const campos = camposDoCadastro(rascunho.tipoPessoa, rascunho.papeis).filter((campo) => verBanco || campo.grupo !== 'pagamento')
  const usuarios = base.usuarios.filter((item) => usuarioCompativelComPapeis(item, base.perfis.find((perfilItem) => perfilItem.id === item.perfilId), rascunho.papeis))
  function definir<K extends keyof RascunhoPessoa>(campo: K, valor: RascunhoPessoa[K]) {
    setRascunho((atual) => ({ ...atual, [campo]: valor }))
  }
  const vinculado = (pessoa?.usuarioId ? base.usuarios.find((item) => item.id === pessoa.usuarioId) : undefined)
    ?? base.usuarios.find((item) => pessoa && item.fornecedorId === pessoa.id)
  const juridica = rascunho.tipoPessoa !== 'PF'
  return (
    <Tela titulo={pessoa ? 'Editar parceiro' : 'Novo parceiro'} subtitulo={pessoa ? nomeExibicaoPessoa(pessoa) || 'Pessoa física ou jurídica.' : 'Pessoa física ou jurídica. Dá para marcar mais de um parceiro.'}>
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
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Parceiro</Text>
      {formulario.erros.papeis ? <Text style={{ color: tema.perigo }}>{formulario.erros.papeis}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {PAPEIS_PESSOA.filter((papel) => administrador || !PAPEIS_SO_ADMINISTRADOR.includes(papel) || rascunho.papeis.includes(papel)).map((papel) => {
          const marcado = rascunho.papeis.includes(papel)
          return (
            <Pressable
              key={papel}
              disabled={!podeLancar}
              testID={`papel-${papel}`}
              onPress={() => definir('papeis', marcado ? rascunho.papeis.filter((item) => item !== papel) : [...rascunho.papeis, papel])}
              style={{ height: 40, justifyContent: 'center', backgroundColor: marcado ? tema.primaria : tema.branco, borderRadius: 999, borderWidth: 1, borderColor: tema.primaria, paddingHorizontal: 12 }}
            >
              <Text numberOfLines={1} style={{ color: marcado ? tema.sobrePrimaria : tema.primaria, fontWeight: '700', fontSize: 14, lineHeight: 18 }}>{ROTULO_PAPEL[papel]}</Text>
            </Pressable>
          )
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
        <Pressable
          accessibilityRole="button"
          disabled={!podeLancar}
          testID="tipo-PF"
          onPress={() => definir('tipoPessoa', 'PF')}
          style={{ flex: 1, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: rascunho.tipoPessoa === 'PF' ? tema.primaria : tema.branco, borderWidth: 1.5, borderColor: tema.primaria }}
        >
          <Text numberOfLines={1} style={{ color: rascunho.tipoPessoa === 'PF' ? tema.sobrePrimaria : tema.primaria, fontWeight: '700', fontSize: 15, lineHeight: 20 }}>Pessoa física</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={!podeLancar}
          testID="tipo-PJ"
          onPress={() => definir('tipoPessoa', rascunho.tipoPessoa === 'MEI' ? 'MEI' : 'EMPRESA')}
          style={{ flex: 1, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, backgroundColor: juridica ? tema.primaria : tema.branco, borderWidth: 1.5, borderColor: tema.primaria }}
        >
          <Text numberOfLines={1} style={{ color: juridica ? tema.sobrePrimaria : tema.primaria, fontWeight: '700', fontSize: 15, lineHeight: 20 }}>Pessoa jurídica</Text>
        </Pressable>
      </View>
      {juridica ? (
        <Interruptor rotulo="É MEI" valor={rascunho.tipoPessoa === 'MEI'} onChange={(valor) => definir('tipoPessoa', valor ? 'MEI' : 'EMPRESA')} desabilitado={!podeLancar} testID="tipo-MEI" />
      ) : null}
      {!verBanco ? <Faixa texto="Pix e dados bancários estão ocultos para o seu perfil. Uma alteração não apaga o que já foi lançado." /> : null}
      {campos.map((campo) => {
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
      })}
      {rascunho.papeis.some((papel) => papel === 'EMPREITEIRO' || papel === 'PRESTADOR') ? (
        <AtividadesDoParceiro base={base} selecionadas={rascunho.atividadeIds} onChange={(ids) => definir('atividadeIds', ids)} editavel={podeLancar} />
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
            void formulario.executar(resultado, pessoa ? undefined : '/cadastros/pessoas')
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
