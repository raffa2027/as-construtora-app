import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { bloquearUsuario, encerrarSessoes, redefinirSenha } from '@/domain/acesso'
import { validarFoto, podeAlterarFoto } from '@/domain/imagens'
import {
  atualizarPerfil,
  bloqueioDeAtivacao,
  definirAtivo,
  atualizarUsuario,
  criarPerfil,
  criarUsuario,
  definirFoto,
  excluirPerfil,
  relogioReal,
  type EntradaUsuario,
} from '@/domain/operacoes'
import { permissoesVazias, pode } from '@/domain/permissoes'
import { nomeExibicaoPessoa } from '@/domain/pessoa'
import { REGRA_DA_SENHA, sha256 } from '@/domain/senha'
import { nuvemLigada } from '@/nuvem/cliente'
import { gerirUsuarioNaNuvem } from '@/nuvem/usuarios'
import type { Acao, EfeitoOverride, Modulo, Permissoes } from '@/domain/tipos'
import { GRUPOS_MODULO, ROTULO_MODULO, rotuloAcao } from '@/domain/tipos'
import { acoesNaTela, AJUDA_PERMISSOES } from '@/domain/ajudaPermissoes'
import { useSessao } from '@/estado/sessao'
import { escolherImagem, tirarFotoDePerfil } from '@/telas/escolherImagem'
import { AjusteDeFoto, type FotoEscolhida } from '@/ui/ajusteDeFoto'
import { Avatar } from '@/ui/marca'
import { EscolhaDoTamanho } from '@/ui/escolhaDoTamanho'
import { Botao, Campo, Cartao, Faixa, Interruptor, Seletor, SemPermissao, Tela } from '@/ui/componentes'
import { semGritar } from '@/domain/nomes'
import { ListaDeCadastro } from '@/ui/listaDeCadastro'
import { Quadro, Secao } from '@/ui/quadro'
import { tema } from '@/ui/tema'
import { useFormulario } from '@/telas/usarFormulario'

export function ListaUsuarios() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'ver')) return <SemPermissao />
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  const usuarios = [...base.usuarios].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return (
    <Tela titulo="Usuários" subtitulo="Pessoas e permissões" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {podeLancar ? <Botao rotulo="Novo usuário" onPress={() => router.push('/usuarios/novo')} testID="novo-usuario" /> : null}
        <Botao rotulo="Perfis e permissões" variante="secundario" onPress={() => router.push('/usuarios/perfis')} testID="abrir-perfis" />
        <ListaDeCadastro
          linhas={usuarios.map((item) => {
            const perfilItem = base.perfis.find((perfilAtual) => perfilAtual.id === item.perfilId)
            return {
              chave: item.id,
              antes: <Avatar nome={item.nome} foto={item.foto} tamanho={34} />,
              nome: item.nome,
              detalhe: `${perfilItem?.nome ?? 'Sem perfil'}${item.administradorGeral ? ' · acesso total' : ''}${item.ativo ? '' : ' · inativo'}\n${item.email}`,
              acao: 'Abrir',
              aoEditar: () => router.push(`/usuarios/${item.id}`),
            }
          })}
        />
        {!base.usuarios.some((item) => base.perfis.find((perfilItem) => perfilItem.id === item.perfilId)?.codigo === 'financeiro') ? (
          <Faixa texto="O perfil Administrativo-financeiro existe. A pessoa do financeiro ainda não foi cadastrada." />
        ) : null}
      </View>
    </Tela>
  )
}

export function FormularioUsuario({ usuarioId }: { usuarioId?: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { sair } = useSessao()
  const { base, usuario, perfil } = formulario
  const editado = base?.usuarios.find((item) => item.id === usuarioId)
  const [nome, setNome] = useState(editado?.nome ?? '')
  const [email, setEmail] = useState(editado?.email ?? '')
  const [senha, setSenha] = useState('')
  const [senhaAtual, setSenhaAtual] = useState('')
  const [perfilId, setPerfilId] = useState(editado?.perfilId ?? base?.perfis.find((item) => item.codigo === 'engenheiro')?.id ?? '')
  const [ativo, setAtivo] = useState(editado?.ativo ?? true)
  const [fazVisitas, setFazVisitas] = useState(Boolean(editado?.fazVisitas))
  const [obraIds, setObraIds] = useState<string[]>(editado?.obraIds ?? [])
  const [parceiroId, setParceiroId] = useState<string | null>(
    editado ? (base?.pessoas.find((pessoa) => pessoa.usuarioId === editado.id)?.id ?? editado.fornecedorId) : null,
  )
  const [extras, setExtras] = useState<{ modulo: Modulo; acao: Acao; efeito: EfeitoOverride }[]>(() =>
    base && editado ? base.overridesPermissao.filter((item) => item.usuarioId === editado.id).map(({ modulo, acao, efeito }) => ({ modulo, acao, efeito })) : [],
  )
  const [incluindoRegra, setIncluindoRegra] = useState(false)
  const [extraModulo, setExtraModulo] = useState<Modulo | null>(null)
  const [extraAcao, setExtraAcao] = useState<Acao | null>(null)
  const [extraEfeito, setExtraEfeito] = useState<EfeitoOverride | null>(null)
  const [erroDaRegra, setErroDaRegra] = useState<string | null>(null)
  const [erroFoto, setErroFoto] = useState<string | null>(null)
  const [paraAjustar, setParaAjustar] = useState<FotoEscolhida | null>(null)
  const [senhaGerada, setSenhaGerada] = useState<string | null>(null)
  const [secao, setSecao] = useState<'parceiro' | 'extras' | 'seguranca' | null>(null)
  if (!base || !usuario || !perfil) return null
  if (usuarioId && !editado) return <Tela titulo="Usuário"><Faixa tom="erro" texto="Usuário não encontrado." /></Tela>
  const podeGerir = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  const editandoASi = usuarioId === usuario.id
  const bloqueioAtivo = editado ? bloqueioDeAtivacao(base, usuario.id, editado.id) : null
  const podeAtivar = editado ? !bloqueioAtivo : pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'aprovar')
  if (!podeGerir && !editandoASi) {
    if (!editado || !podeAtivar) return <SemPermissao />
    return (
      <Tela titulo={editado.nome} subtitulo={base.perfis.find((item) => item.id === editado.perfilId)?.nome} tituloMenor subtituloDiscreto compacto={false} filete>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Faixa texto="Seu perfil só ativa ou inativa este usuário." />
        <Interruptor rotulo="Ativo" valor={editado.ativo} onChange={(valor) => void formulario.executar(definirAtivo(base, usuario.id, editado.id, valor), 'ficar')} />
      </Tela>
    )
  }
  if (!usuarioId && !podeGerir) return <SemPermissao />
  const geral = Boolean(editado?.administradorGeral)
  const podeFoto = editado ? podeAlterarFoto(usuario, perfil, base, editado.id) : podeGerir
  function alternarObra(id: string) {
    setObraIds((atual) => (atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id]))
  }
  function salvar() {
    if (!base || !usuario) return
    const entrada: EntradaUsuario = { nome, email, senha, perfilId, ativo, obraIds, parceiroId, overrides: extras, fazVisitas }
    const trocaDoProprioAcesso = editandoASi && !!editado && (senha.length > 0 || email.trim().toLowerCase() !== editado.email)
    if (trocaDoProprioAcesso && !senhaAtual) {
      formulario.setErro('Informe a senha atual para trocar a senha ou o e-mail.')
      return
    }
    if (nuvemLigada) {
      void salvarNaNuvem(entrada)
      return
    }
    if (trocaDoProprioAcesso && editado && sha256(senhaAtual) !== editado.senhaHash) {
      formulario.setErro('A senha atual não confere.')
      return
    }
    const hash = senha ? sha256(senha) : null
    const resultado = editado
      ? atualizarUsuario(base, usuario.id, editado.id, entrada, hash, relogioReal())
      : criarUsuario(base, usuario.id, entrada, hash ?? '', relogioReal())
    void formulario.executar(resultado, editado ? undefined : '/usuarios')
  }
  function aplicarFoto(escolhida: FotoEscolhida) {
    setParaAjustar(null)
    if (!base || !usuario || !editado) return
    const validada = validarFoto(escolhida)
    if (!validada.ok) {
      setErroFoto(validada.erro)
      return
    }
    setErroFoto(null)
    void formulario.executar(definirFoto(base, usuario.id, editado.id, validada.imagem, relogioReal()), 'ficar')
  }
  /** Na nuvem, o acesso (e-mail e senha) é criado e alterado pelo servidor; depois se grava o cadastro. */
  async function salvarNaNuvem(entrada: EntradaUsuario) {
    if (!base || !usuario) return
    formulario.setErro(null)
    const relogio = relogioReal()
    if (!editado) {
      // Valida antes de criar o acesso, para não deixar acesso sem cadastro por um campo errado.
      const teste = criarUsuario(base, usuario.id, entrada, 'x', relogio)
      if (!teste.ok) return void formulario.executar(teste)
      const criado = await gerirUsuarioNaNuvem({ acao: 'criar', email: entrada.email, senha: entrada.senha, perfilId: entrada.perfilId })
      if (!criado.ok || !criado.id) return formulario.setErro(criado.ok ? 'O servidor não devolveu o acesso criado.' : criado.erro)
      const novoId = criado.id
      let primeira = true
      const resultado = criarUsuario(base, usuario.id, entrada, '', { ...relogio, novoId: () => { if (primeira) { primeira = false; return novoId } return relogio.novoId() } })
      void formulario.executar(resultado, '/usuarios')
      return
    }
    // Conferir os dados antes de mexer no acesso.
    const conferido = atualizarUsuario(base, usuario.id, editado.id, { ...entrada, senha: '' }, null, relogio)
    if (!conferido.ok) return void formulario.executar(conferido)
    if (entrada.email.trim().toLowerCase() !== editado.email) {
      const trocado = await gerirUsuarioNaNuvem({ acao: 'email', usuarioId: editado.id, email: entrada.email, senhaAtual })
      if (!trocado.ok) return formulario.setErro(trocado.erro)
    }
    if (entrada.senha) {
      const trocada = await gerirUsuarioNaNuvem({ acao: 'senha', usuarioId: editado.id, senha: entrada.senha, senhaAtual: editandoASi ? senhaAtual : undefined })
      if (!trocada.ok) return formulario.setErro(trocada.erro)
    }
    void formulario.executar(conferido)
  }
  const nomeDoParceiro = base.pessoas.find((pessoa) => pessoa.id === parceiroId)
  const alternarSecao = (chave: 'parceiro' | 'extras' | 'seguranca') => setSecao((atual) => (atual === chave ? null : chave))
  return (
    <Tela titulo={editado?.nome ?? 'Novo usuário'} subtitulo={editado ? base.perfis.find((item) => item.id === editado.perfilId)?.nome : 'Cadastro de acesso'} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {geral ? <Faixa texto="O administrador geral tem acesso total permanente. Dá para trocar o nome, o e-mail e a senha. Não dá para desativar, restringir ou mudar o perfil." /> : null}
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {editado ? (
          <Quadro titulo="Foto">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar nome={editado.nome} foto={editado.foto ?? null} tamanho={56} />
              {podeFoto ? (
                <View style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Botao
                      rotulo="Tirar foto"
                      variante="secundario"
                      testID="tirar-foto"
                      onPress={() => {
                        void tirarFotoDePerfil().then(({ foto, erro }) => {
                          if (erro) return setErroFoto(erro)
                          if (foto) setParaAjustar(foto)
                        })
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Botao
                      rotulo="Galeria"
                      variante="secundario"
                      testID="enviar-foto"
                      onPress={() => {
                        void escolherImagem(['image/png', 'image/jpeg']).then((escolhida) => {
                          if (escolhida) setParaAjustar(escolhida)
                        })
                      }}
                    />
                  </View>
                </View>
              ) : null}
            </View>
            {erroFoto ? <Text style={{ color: tema.perigo }}>{erroFoto}</Text> : null}
            {podeFoto && editado.foto ? (
              <Botao rotulo="Ajustar foto" variante="secundario" testID="ajustar-foto" onPress={() => { const { nomeArquivo, mime, base64 } = editado.foto!; setParaAjustar({ nomeArquivo, mime, base64, tamanho: 0 }) }} />
            ) : null}
            <AjusteDeFoto foto={paraAjustar} onUsar={aplicarFoto} onCancelar={() => setParaAjustar(null)} />
            {podeFoto && editado.foto ? (
              <Pressable accessibilityRole="button" hitSlop={8} testID="remover-foto" onPress={() => void formulario.executar(definirFoto(base, usuario.id, editado.id, null, relogioReal()), 'ficar')}>
                <Text style={{ color: tema.perigo, fontWeight: '700', textAlign: 'center' }}>Remover foto</Text>
              </Pressable>
            ) : null}
          </Quadro>
        ) : (
          <Faixa texto="A foto é opcional e pode ser incluída depois de criar o usuário, por ele mesmo ou pelo administrador." />
        )}
        {editandoASi ? (
          <Quadro titulo="Tamanho da letra">
            <EscolhaDoTamanho />
          </Quadro>
        ) : null}
        <Quadro titulo="Acesso">
          <Campo rotulo="Nome" valor={nome} onChange={setNome} erro={formulario.erros.nome} testID="usuario-nome" />
          <Campo rotulo="E-mail" valor={email} onChange={setEmail} erro={formulario.erros.email} semMaiusculas teclado="email-address" testID="usuario-email" />
          {editandoASi && editado ? (
            <Campo rotulo="Senha atual" valor={senhaAtual} onChange={setSenhaAtual} senha testID="usuario-senha-atual" dica="Obrigatória para trocar a sua senha ou o seu e-mail." />
          ) : null}
          <Campo rotulo={editado ? 'Nova senha' : 'Senha provisória'} valor={senha} onChange={setSenha} senha erro={formulario.erros.senha} testID="usuario-senha" dica={editado ? `Deixe em branco para manter a senha. Senha nova: ${REGRA_DA_SENHA.toLowerCase()}` : `${REGRA_DA_SENHA} A troca é obrigatória no primeiro acesso.`} />
          {geral && podeGerir ? (
            <>
              <Interruptor rotulo="Também faz visitas como engenheiro" valor={fazVisitas} onChange={setFazVisitas} />
              <Text style={{ color: tema.apagado, fontSize: 13 }}>Ligado, o diário de obra lançado por esta pessoa conta na meta de visitas.</Text>
            </>
          ) : null}
          {geral ? null : (
            <>
              <Seletor rotulo="Perfil" valor={perfilId || null} opcoes={base.perfis.filter((item) => usuario.administradorGeral || item.codigo !== 'admin').map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={(valor) => setPerfilId(valor ?? '')} erro={formulario.erros.perfilId} editavel={podeGerir} dica={base.perfis.find((item) => item.id === perfilId)?.codigo === 'admin' ? 'Este administrador só vê e mexe nas obras marcadas abaixo.' : undefined} />
              {perfilId ? <Botao rotulo="Ver o que este perfil permite" variante="secundario" testID="ver-permissoes-perfil" onPress={() => router.push(`/usuarios/perfis/${perfilId}`)} /> : null}
              <Interruptor rotulo="Ativo" valor={ativo} onChange={setAtivo} desabilitado={!podeAtivar} />
              {!podeAtivar ? <Text style={{ color: tema.apagado, fontSize: 13 }}>{bloqueioAtivo ?? 'Seu perfil não pode ativar ou inativar usuários.'}</Text> : null}
            </>
          )}
        </Quadro>
        {geral ? null : (
          <Quadro titulo="Obras em que atua">
            <Text style={{ color: tema.apagado, fontSize: 12 }}>Quem não é administrador geral só vê estas obras.</Text>
            {base.obras.length === 0 ? <Faixa texto="Ainda não há obra cadastrada." /> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>
              {base.obras.map((obra) => {
                const marcada = obraIds.includes(obra.id)
                return (
                  <Pressable key={obra.id} accessibilityRole="checkbox" accessibilityState={{ checked: marcada }} disabled={!podeGerir} onPress={() => alternarObra(obra.id)} style={{ width: '48.5%', minHeight: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: marcada ? tema.primaria : tema.branco, borderRadius: 4, borderWidth: 1, borderColor: tema.primaria, paddingHorizontal: 6, paddingVertical: 6 }}>
                    <Text style={{ color: marcada ? tema.branco : tema.tinta, fontWeight: '700', fontSize: 12, textAlign: 'center' }}>{marcada ? '✓ ' : ''}{semGritar(obra.nome)}</Text>
                  </Pressable>
                )
              })}
            </View>
          </Quadro>
        )}
        {podeGerir ? (
          <Secao titulo="Parceiro vinculado" embaixo detalhe={nomeDoParceiro ? nomeExibicaoPessoa(nomeDoParceiro) || 'Sem nome' : 'Nenhum'} aberta={secao === 'parceiro' || Boolean(formulario.erros.parceiroId)} onAlternar={() => alternarSecao('parceiro')}>
            <Seletor
              rotulo="Parceiro vinculado"
              valor={parceiroId}
              permitirVazio
              opcoes={base.pessoas.map((pessoa) => ({ valor: pessoa.id, rotulo: nomeExibicaoPessoa(pessoa) || 'Sem nome' }))}
              onChange={setParceiroId}
              erro={formulario.erros.parceiroId}
              editavel
              testID="usuario-parceiro"
              dica={base.pessoas.length === 0 ? 'Opcional. Cadastre o parceiro antes, em Cadastro de parceiros.' : 'Opcional. O login do engenheiro ou encarregado continua opcional e usa o perfil correspondente.'}
            />
          </Secao>
        ) : null}
        {!geral && podeGerir ? (
          <Secao titulo="Permissão extra ou restrição" embaixo detalhe={extras.length === 0 ? 'Nenhuma, usa só o perfil' : extras.length === 1 ? '1 regra' : `${extras.length} regras`} aberta={secao === 'extras' || Boolean(formulario.erros.overrides)} onAlternar={() => alternarSecao('extras')}>
            <Faixa texto="Isto vale só para esta pessoa e fica acima do perfil. Não alcança o administrador geral. As restrições de documentos, na tela Perfis, continuam podendo tirar ver e incluir." />
            {extras.map((extra, indice) => (
              <Cartao
                key={`${extra.modulo}-${extra.acao}-${indice}`}
                titulo={`${ROTULO_MODULO[extra.modulo]} · ${rotuloAcao(extra.modulo, extra.acao)}`}
                detalhe={extra.efeito === 'conceder' ? 'Conceder' : 'Revogar'}
                extra="Remover"
                onPress={() => setExtras((atual) => atual.filter((_, i) => i !== indice))}
              />
            ))}
            {formulario.erros.overrides ? <Text style={{ color: tema.perigo }}>{formulario.erros.overrides}</Text> : null}
            {extras.length === 0 && !incluindoRegra ? <Text style={{ color: tema.apagado, fontSize: 13 }}>Nenhuma permissão extra. Esta pessoa usa só as do perfil.</Text> : null}
            {!incluindoRegra ? <Botao rotulo="Incluir permissão para esta pessoa" variante="secundario" onPress={() => setIncluindoRegra(true)} testID="incluir-permissao" /> : (
              <View style={{ gap: 10 }}>
                <Seletor rotulo="Módulo" valor={extraModulo} permitirVazio rotuloVazio="Escolha o módulo" opcoes={GRUPOS_MODULO.flatMap((grupo) => grupo.modulos).filter((modulo) => AJUDA_PERMISSOES[modulo]).map((modulo) => ({ valor: modulo, rotulo: ROTULO_MODULO[modulo] }))} onChange={(valor) => {
                  const modulo = (valor as Modulo | null) ?? null
                  setExtraModulo(modulo)
                  if (!modulo || (extraAcao && !acoesNaTela(modulo).includes(extraAcao))) setExtraAcao(null)
                }} />
                <Seletor rotulo="Ação" valor={extraAcao} permitirVazio rotuloVazio={extraModulo ? 'Escolha a ação' : 'Escolha o módulo primeiro'} opcoes={extraModulo ? acoesNaTela(extraModulo).map((acao) => ({ valor: acao, rotulo: rotuloAcao(extraModulo, acao) })) : []} onChange={(valor) => setExtraAcao((valor as Acao | null) ?? null)} />
                <Seletor rotulo="Efeito" valor={extraEfeito} permitirVazio rotuloVazio="Escolha o efeito" opcoes={[{ valor: 'conceder', rotulo: 'Conceder' }, { valor: 'revogar', rotulo: 'Revogar' }]} onChange={(valor) => setExtraEfeito((valor as EfeitoOverride | null) ?? null)} />
                {erroDaRegra ? <Text style={{ color: tema.perigo }}>{erroDaRegra}</Text> : null}
                <Botao rotulo="Incluir regra" variante="secundario" onPress={() => {
                  if (!extraModulo || !extraAcao || !extraEfeito) { setErroDaRegra('Escolha o módulo, a ação e o efeito.'); return }
                  setExtras((atual) => [...atual.filter((item) => !(item.modulo === extraModulo && item.acao === extraAcao)), { modulo: extraModulo, acao: extraAcao, efeito: extraEfeito }])
                  setIncluindoRegra(false); setExtraModulo(null); setExtraAcao(null); setExtraEfeito(null); setErroDaRegra(null)
                }} />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => { setIncluindoRegra(false); setExtraModulo(null); setExtraAcao(null); setExtraEfeito(null); setErroDaRegra(null) }} />
              </View>
            )}
          </Secao>
        ) : null}
        {editado && podeGerir && !editado.administradorGeral ? (
          <Secao titulo="Segurança" embaixo detalhe={editado.bloqueado ? 'Usuário bloqueado' : 'Redefinir senha, bloquear, encerrar sessões'} alerta={editado.bloqueado} aberta={secao === 'seguranca'} onAlternar={() => alternarSecao('seguranca')}>
            <Botao rotulo="Redefinir senha" variante="secundario" testID="redefinir-senha" onPress={() => {
              const resultado = redefinirSenha(base, usuario.id, editado.id, { novoId: () => `id-${Date.now()}`, agora: new Date().toISOString() })
              if (!resultado.ok) { formulario.setErro(resultado.erro); return }
              void (async () => {
                if (nuvemLigada) {
                  const trocada = await gerirUsuarioNaNuvem({ acao: 'senha', usuarioId: editado.id, senha: resultado.senhaProvisoria })
                  if (!trocada.ok) return formulario.setErro(trocada.erro)
                }
                setSenhaGerada(resultado.senhaProvisoria)
                void formulario.executar(resultado, 'ficar')
              })()
            }} />
            <Botao rotulo={editado.bloqueado ? 'Desbloquear' : 'Bloquear'} variante="secundario" testID="bloquear-usuario" onPress={() => void formulario.executar(bloquearUsuario(base, usuario.id, editado.id, !editado.bloqueado, { novoId: () => `id-${Date.now()}`, agora: new Date().toISOString() }), 'ficar')} />
            <Botao rotulo="Encerrar sessões" variante="secundario" testID="encerrar-sessoes" onPress={() => void formulario.executar(encerrarSessoes(base, usuario.id, editado.id, { novoId: () => `id-${Date.now()}`, agora: new Date().toISOString() }), 'ficar')} />
          </Secao>
        ) : null}
        {senhaGerada ? <Faixa tom="alerta" texto={`Senha provisória, visível só agora: ${senhaGerada}. Ela não fica gravada em texto.`} /> : null}
        <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar usuário'} desabilitado={formulario.salvando} testID="salvar-usuario" onPress={salvar} />
        {editandoASi ? <Botao rotulo="Sair" variante="secundario" testID="sair" onPress={() => void sair().then((aviso) => { if (aviso) formulario.setErro(aviso) })} /> : null}
      </View>
    </Tela>
  )
}

export function ListaPerfis() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'ver')) return <SemPermissao />
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  return (
    <Tela titulo="Perfis" subtitulo="O que cada perfil pode fazer" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {podeLancar ? <Botao rotulo="Novo perfil" onPress={() => router.push('/usuarios/perfis/novo')} testID="novo-perfil" /> : null}
        {podeLancar ? <Botao rotulo="Restrições de documentos por obra" variante="secundario" onPress={() => router.push('/documentos/revogacoes')} testID="abrir-revogacoes" /> : null}
        <ListaDeCadastro
          linhas={base.perfis.map((item) => ({
            chave: item.id,
            nome: item.nome,
            detalhe: item.acessoTotal ? 'Acesso total, permanente.' : item.sistema ? 'Perfil inicial. As permissões podem ser ajustadas.' : 'Perfil criado no app.',
            acao: 'Abrir',
            aoEditar: () => router.push(`/usuarios/perfis/${item.id}`),
            testID: `perfil-${item.codigo ?? item.id}`,
          }))}
        />
      </View>
    </Tela>
  )
}

export function FormularioPerfil({ perfilId }: { perfilId?: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const existente = base?.perfis.find((item) => item.id === perfilId)
  const [nome, setNome] = useState(existente?.nome ?? '')
  const [permissoes, setPermissoes] = useState<Permissoes>(() => structuredClone(existente?.permissoes ?? permissoesVazias()))
  const [ajuda, setAjuda] = useState<Modulo | null>(null)
  const [aberto, setAberto] = useState<Modulo | null>(null)
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')) return <SemPermissao />
  if (perfilId && !existente) return <Tela titulo="Perfil"><Faixa tom="erro" texto="Perfil não encontrado." /></Tela>
  const bloqueado = Boolean(existente?.acessoTotal)
  function alternar(modulo: Modulo, acao: Acao) {
    const anterior = permissoes
    const novas = { ...anterior, [modulo]: { ...anterior[modulo], [acao]: !anterior[modulo][acao] } }
    setPermissoes(novas)
    // Perfil novo só grava no botão, porque antes precisa de nome.
    if (!base || !usuario || !existente) return
    void formulario.executar(atualizarPerfil(base, usuario.id, existente.id, existente.nome, novas), 'ficar', '').then((ok) => { if (!ok) setPermissoes(anterior) })
  }
  function salvar() {
    if (!base || !usuario) return
    if (!existente) {
      const criado = criarPerfil(base, usuario.id, nome, relogioReal())
      if (!criado.ok || !criado.id) {
        void formulario.executar(criado)
        return
      }
      const comPermissoes = atualizarPerfil(criado.base, usuario.id, criado.id, nome, permissoes)
      void formulario.executar(comPermissoes, `/usuarios/perfis/${criado.id}`)
      return
    }
    void formulario.executar(atualizarPerfil(base, usuario.id, existente.id, nome, permissoes))
  }
  const grupos = GRUPOS_MODULO.map((grupo) => ({ ...grupo, modulos: grupo.modulos.filter((modulo) => AJUDA_PERMISSOES[modulo]) })).filter((grupo) => grupo.modulos.length > 0)
  return (
    <Tela titulo={existente?.nome ?? 'Novo perfil'} subtitulo="Perfil" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {bloqueado ? <Faixa texto="O administrador geral permanece com acesso total. Este perfil não pode ser reduzido nem excluído." /> : null}
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Campo rotulo="Nome do perfil" valor={nome} onChange={setNome} erro={formulario.erros.nome} editavel={!existente?.sistema && !bloqueado} testID="perfil-nome" />
        {!existente ? <Faixa texto="Perfil novo começa sem acessos. O que não for marcado fica fechado." /> : null}
        <Text style={{ color: tema.apagado, fontSize: 12 }}>{existente ? 'Toque num assunto e ligue ou desligue. Salva na hora.' : 'Toque num assunto e marque o que o perfil pode fazer.'}</Text>
        {grupos.map((grupo) => (
          <View key={grupo.titulo} style={{ gap: 8 }}>
            {grupo.titulo === 'Base' ? null : <Text style={{ color: tema.tinta, fontWeight: '700', marginTop: 6 }}>{grupo.titulo === 'Contratos e desembolso' ? 'Contratos e gastos' : grupo.titulo}</Text>}
            {grupo.modulos.map((modulo) => {
              const liberadas = acoesNaTela(modulo).filter((acao) => permissoes[modulo][acao]).map((acao) => rotuloAcao(modulo, acao))
              return (
                <Secao key={modulo} titulo={ROTULO_MODULO[modulo]} embaixo detalhe={liberadas.join(' · ') || 'Sem acesso'} aberta={aberto === modulo} onAlternar={() => setAberto((atual) => (atual === modulo ? null : modulo))} onAjuda={() => setAjuda(modulo)}>
                  {acoesNaTela(modulo).map((acao) => (
                    <Interruptor
                      key={acao}
                      rotulo={rotuloAcao(modulo, acao)}
                      valor={permissoes[modulo][acao]}
                      desabilitado={bloqueado || formulario.salvando}
                      onChange={() => alternar(modulo, acao)}
                    />
                  ))}
                </Secao>
              )
            })}
          </View>
        ))}
        <ExplicacaoDaPermissao modulo={ajuda} onFechar={() => setAjuda(null)} />
        {bloqueado || existente?.sistema ? null : <Botao rotulo={formulario.salvando ? 'Salvando…' : existente ? 'Salvar o nome' : 'Salvar perfil'} desabilitado={formulario.salvando} testID="salvar-perfil" onPress={salvar} />}
        {existente && !existente.sistema ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void formulario.executar(excluirPerfil(base, usuario.id, existente.id), '/usuarios/perfis')}>
            <Text style={{ color: tema.perigo, fontWeight: '700', textAlign: 'center', paddingVertical: 10 }}>Excluir perfil</Text>
          </Pressable>
        ) : null}
      </View>
    </Tela>
  )
}

/** A janela que abre na bolinha com "?" de cada item do perfil. */
function ExplicacaoDaPermissao({ modulo, onFechar }: { modulo: Modulo | null; onFechar: () => void }) {
  const ajuda = modulo ? AJUDA_PERMISSOES[modulo] : undefined
  return (
    <Modal visible={Boolean(ajuda)} transparent animationType="fade" onRequestClose={onFechar}>
      {modulo && ajuda ? (
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: tema.branco, borderRadius: 16, padding: 18, gap: 10, width: '100%', maxWidth: 420 }}>
            <Text style={{ color: tema.tinta, fontSize: 17, fontWeight: '700' }}>{ROTULO_MODULO[modulo]}</Text>
            <Text style={{ color: tema.tinta, fontSize: 14, lineHeight: 20 }}>{ajuda.texto}</Text>
            {acoesNaTela(modulo).map((acao) => (
              <Text key={acao} style={{ color: tema.tinta, fontSize: 14, lineHeight: 20 }}>
                <Text style={{ fontWeight: '700' }}>{`${rotuloAcao(modulo, acao)}: `}</Text>
                {ajuda.acoes[acao]}
              </Text>
            ))}
            <Botao rotulo="Entendi" onPress={onFechar} testID="fechar-ajuda" />
          </View>
        </View>
      ) : null}
    </Modal>
  )
}
