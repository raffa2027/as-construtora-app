import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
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
import { acoesDoModulo, permissoesVazias, pode } from '@/domain/permissoes'
import { nomeExibicaoPessoa } from '@/domain/pessoa'
import { sha256 } from '@/domain/senha'
import { nuvemLigada } from '@/nuvem/cliente'
import { gerirUsuarioNaNuvem } from '@/nuvem/usuarios'
import type { Acao, EfeitoOverride, Modulo, Permissoes } from '@/domain/tipos'
import { GRUPOS_MODULO, ROTULO_MODULO, rotuloAcao } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { escolherImagem, tirarFotoDePerfil } from '@/telas/escolherImagem'
import { Avatar } from '@/ui/marca'
import { Botao, Campo, Cartao, Faixa, Interruptor, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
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
    <Tela titulo="Usuários" subtitulo="Pessoas, perfis e permissões.">
      {podeLancar ? <Botao rotulo="Novo usuário" onPress={() => router.push('/usuarios/novo')} testID="novo-usuario" /> : null}
      <Botao rotulo="Perfis e permissões" variante="secundario" onPress={() => router.push('/usuarios/perfis')} testID="abrir-perfis" />
      {usuarios.map((item) => {
        const perfilItem = base.perfis.find((perfilAtual) => perfilAtual.id === item.perfilId)
        return (
          <Cartao
            key={item.id}
            lado={<Avatar nome={item.nome} foto={item.foto} tamanho={44} />}
            titulo={item.nome}
            detalhe={`${item.email} · ${perfilItem?.nome ?? 'Sem perfil'}${item.ativo ? '' : ' · inativo'}`}
            extra={item.administradorGeral ? 'Acesso total' : 'Abrir'}
            onPress={() => router.push(`/usuarios/${item.id}`)}
          />
        )
      })}
      {!base.usuarios.some((item) => base.perfis.find((perfilItem) => perfilItem.id === item.perfilId)?.codigo === 'financeiro') ? (
        <Faixa texto="O perfil Administrativo-financeiro existe. A pessoa do financeiro ainda não foi cadastrada." />
      ) : null}
    </Tela>
  )
}

export function FormularioUsuario({ usuarioId }: { usuarioId?: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario, perfil } = formulario
  const editado = base?.usuarios.find((item) => item.id === usuarioId)
  const [nome, setNome] = useState(editado?.nome ?? '')
  const [email, setEmail] = useState(editado?.email ?? '')
  const [senha, setSenha] = useState('')
  const [senhaAtual, setSenhaAtual] = useState('')
  const [perfilId, setPerfilId] = useState(editado?.perfilId ?? base?.perfis.find((item) => item.codigo === 'engenheiro')?.id ?? '')
  const [ativo, setAtivo] = useState(editado?.ativo ?? true)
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
  const [senhaGerada, setSenhaGerada] = useState<string | null>(null)
  if (!base || !usuario || !perfil) return null
  if (usuarioId && !editado) return <Tela titulo="Usuário"><Faixa tom="erro" texto="Usuário não encontrado." /></Tela>
  const podeGerir = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
  const editandoASi = usuarioId === usuario.id
  const bloqueioAtivo = editado ? bloqueioDeAtivacao(base, usuario.id, editado.id) : null
  const podeAtivar = editado ? !bloqueioAtivo : pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'aprovar')
  if (!podeGerir && !editandoASi) {
    if (!editado || !podeAtivar) return <SemPermissao />
    return (
      <Tela titulo={editado.nome} subtitulo={base.perfis.find((item) => item.id === editado.perfilId)?.nome}>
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
    const entrada: EntradaUsuario = { nome, email, senha, perfilId, ativo, obraIds, parceiroId, overrides: extras }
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
  function aplicarFoto(escolhida: { nomeArquivo: string; mime: string; base64: string; tamanho: number }) {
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
  return (
    <Tela titulo={editado?.nome ?? 'Novo usuário'}>
      {geral ? <Faixa texto="O administrador geral tem acesso total permanente. Dá para trocar o nome, o e-mail e a senha. Não dá para desativar, restringir ou mudar o perfil." /> : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {editado ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar nome={editado.nome} foto={base.usuarios.find((item) => item.id === editado.id)?.foto ?? null} tamanho={64} />
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={{ color: tema.apagado }}>A foto é opcional. Sem ela, aparecem as iniciais.</Text>
            {erroFoto ? <Text style={{ color: tema.perigo }}>{erroFoto}</Text> : null}
            {podeFoto ? (
              <>
                <Botao
                  rotulo="Tirar foto"
                  variante="secundario"
                  testID="tirar-foto"
                  onPress={() => {
                    void tirarFotoDePerfil().then(({ foto, erro }) => {
                      if (erro) return setErroFoto(erro)
                      if (foto) aplicarFoto(foto)
                    })
                  }}
                />
                <Botao
                  rotulo={editado.foto ? 'Trocar foto (galeria)' : 'Escolher da galeria'}
                  variante="secundario"
                  testID="enviar-foto"
                  onPress={() => {
                    void escolherImagem(['image/png', 'image/jpeg']).then((escolhida) => {
                      if (escolhida) aplicarFoto(escolhida)
                    })
                  }}
                />
              </>
            ) : null}
            {podeFoto && editado.foto ? (
              <Botao rotulo="Remover foto" variante="perigo" testID="remover-foto" onPress={() => void formulario.executar(definirFoto(base, usuario.id, editado.id, null, relogioReal()), 'ficar')} />
            ) : null}
          </View>
        </View>
      ) : (
        <Faixa texto="A foto é opcional e pode ser incluída depois de criar o usuário, por ele mesmo ou pelo administrador." />
      )}
      <Campo rotulo="Nome" valor={nome} onChange={setNome} erro={formulario.erros.nome} testID="usuario-nome" />
      <Campo rotulo="E-mail" valor={email} onChange={setEmail} erro={formulario.erros.email} semMaiusculas teclado="email-address" testID="usuario-email" />
      {editandoASi && editado ? (
        <Campo rotulo="Senha atual" valor={senhaAtual} onChange={setSenhaAtual} senha testID="usuario-senha-atual" dica="Obrigatória para trocar a sua senha ou o seu e-mail." />
      ) : null}
      <Campo rotulo={editado ? 'Nova senha' : 'Senha provisória'} valor={senha} onChange={setSenha} senha erro={formulario.erros.senha} testID="usuario-senha" dica={editado ? 'Deixe em branco para manter a senha. O administrador não vê a senha gravada.' : 'Mínimo de 8 caracteres. A troca é obrigatória no primeiro acesso.'} />
      {podeGerir ? (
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
      ) : null}
      {geral ? null : (
        <>
          <Seletor rotulo="Perfil" valor={perfilId || null} opcoes={base.perfis.filter((item) => usuario.administradorGeral || item.codigo !== 'admin').map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={(valor) => setPerfilId(valor ?? '')} erro={formulario.erros.perfilId} editavel={podeGerir} dica={base.perfis.find((item) => item.id === perfilId)?.codigo === 'admin' ? 'Este administrador só vê e mexe nas obras marcadas abaixo.' : undefined} />
          {perfilId ? <Botao rotulo="Ver o que este perfil permite" variante="secundario" testID="ver-permissoes-perfil" onPress={() => router.push(`/usuarios/perfis/${perfilId}`)} /> : null}
          <Interruptor rotulo="Ativo" valor={ativo} onChange={setAtivo} desabilitado={!podeAtivar} />
          {!podeAtivar ? <Text style={{ color: tema.apagado, fontSize: 13 }}>{bloqueioAtivo ?? 'Seu perfil não pode ativar ou inativar usuários.'}</Text> : null}
          <Text style={{ color: tema.tinta, fontWeight: '700' }}>Obras em que atua</Text>
          <Text style={{ color: tema.apagado, fontSize: 13 }}>Quem não é administrador geral só vê estas obras.</Text>
          {base.obras.length === 0 ? <Faixa texto="Ainda não há obra cadastrada." /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {base.obras.map((obra) => {
              const marcada = obraIds.includes(obra.id)
              return (
                <Pressable key={obra.id} disabled={!podeGerir} onPress={() => alternarObra(obra.id)} style={{ backgroundColor: marcada ? tema.primaria : tema.branco, borderRadius: 999, borderWidth: 1, borderColor: tema.primaria, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Text style={{ color: marcada ? tema.sobrePrimaria : tema.primaria, fontWeight: '700' }}>{obra.nome}</Text>
                </Pressable>
              )
            })}
          </View>
          {podeGerir ? (
            <>
              <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Permissão extra ou restrição</Text>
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
                  <Seletor rotulo="Módulo" valor={extraModulo} permitirVazio rotuloVazio="Escolha o módulo" opcoes={GRUPOS_MODULO.flatMap((grupo) => grupo.modulos).map((modulo) => ({ valor: modulo, rotulo: ROTULO_MODULO[modulo] }))} onChange={(valor) => {
                    const modulo = (valor as Modulo | null) ?? null
                    setExtraModulo(modulo)
                    if (!modulo || (extraAcao && !acoesDoModulo(modulo).includes(extraAcao))) setExtraAcao(null)
                  }} />
                  <Seletor rotulo="Ação" valor={extraAcao} permitirVazio rotuloVazio={extraModulo ? 'Escolha a ação' : 'Escolha o módulo primeiro'} opcoes={extraModulo ? acoesDoModulo(extraModulo).map((acao) => ({ valor: acao, rotulo: rotuloAcao(extraModulo, acao) })) : []} onChange={(valor) => setExtraAcao((valor as Acao | null) ?? null)} />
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
            </>
          ) : null}
        </>
      )}
      {senhaGerada ? <Faixa tom="alerta" texto={`Senha provisória, visível só agora: ${senhaGerada}. Ela não fica gravada em texto.`} /> : null}
      {editado && podeGerir && !editado.administradorGeral ? (
        <View style={{ gap: 8 }}>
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
        </View>
      ) : null}
      <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar usuário'} desabilitado={formulario.salvando} testID="salvar-usuario" onPress={salvar} />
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
    <Tela titulo="Perfis" subtitulo="Dá para criar um perfil novo, por exemplo Vendas, sem alterar código.">
      {podeLancar ? <Botao rotulo="Novo perfil" onPress={() => router.push('/usuarios/perfis/novo')} testID="novo-perfil" /> : null}
      {podeLancar ? <Botao rotulo="Restrições de documentos por obra ou tipo" variante="secundario" onPress={() => router.push('/documentos/revogacoes')} testID="abrir-revogacoes" /> : null}
      {base.perfis.map((item) => (
        <Cartao
          key={item.id}
          titulo={item.nome}
          detalhe={item.acessoTotal ? 'Acesso total, permanente.' : item.sistema ? 'Perfil inicial. As permissões podem ser ajustadas.' : 'Perfil criado no app.'}
          extra="Abrir"
          onPress={() => router.push(`/usuarios/perfis/${item.id}`)}
          testID={`perfil-${item.codigo ?? item.id}`}
        />
      ))}
    </Tela>
  )
}

export function FormularioPerfil({ perfilId }: { perfilId?: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const existente = base?.perfis.find((item) => item.id === perfilId)
  const [nome, setNome] = useState(existente?.nome ?? '')
  const [permissoes, setPermissoes] = useState<Permissoes>(() => structuredClone(existente?.permissoes ?? permissoesVazias()))
  const [mostrarProximas, setMostrarProximas] = useState(false)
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
  const grupos = GRUPOS_MODULO.filter((grupo) => mostrarProximas || grupo.detalhe === 'Etapa 1' || grupo.detalhe === 'Etapa 2')
  return (
    <Tela titulo={existente?.nome ?? 'Novo perfil'} subtitulo="Ver, lançar, aprovar e excluir, por módulo.">
      {bloqueado ? <Faixa texto="O administrador geral permanece com acesso total. Este perfil não pode ser reduzido nem excluído." /> : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      <Campo rotulo="Nome do perfil" valor={nome} onChange={setNome} erro={formulario.erros.nome} editavel={!existente?.sistema && !bloqueado} testID="perfil-nome" />
      {grupos.map((grupo) => (
        <View key={grupo.titulo} style={{ gap: 8 }}>
          {grupo.detalhe === 'Etapa 1' ? null : (
            <>
              <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>{grupo.titulo}</Text>
              <Text style={{ color: tema.apagado }}>{grupo.detalhe}</Text>
            </>
          )}
          {grupo.modulos.map((modulo) => (
            <View key={modulo} style={{ gap: 6 }}>
              <Text style={{ color: tema.tinta, fontWeight: '700' }}>{ROTULO_MODULO[modulo]}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {acoesDoModulo(modulo).map((acao) => (
                  <View key={acao} style={{ width: '48%' }}>
                    <Interruptor
                      rotulo={rotuloAcao(modulo, acao)}
                      valor={permissoes[modulo][acao]}
                      desabilitado={bloqueado || formulario.salvando}
                      onChange={() => alternar(modulo, acao)}
                    />
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      ))}
      <Botao rotulo={mostrarProximas ? 'Ocultar módulos das próximas etapas' : 'Mostrar módulos das próximas etapas'} variante="secundario" onPress={() => setMostrarProximas((atual) => !atual)} testID="modulos-futuros" />
      {bloqueado || existente?.sistema ? null : <Botao rotulo={formulario.salvando ? 'Salvando…' : existente ? 'Salvar o nome' : 'Salvar perfil'} desabilitado={formulario.salvando} testID="salvar-perfil" onPress={salvar} />}
      {existente && !existente.sistema ? (
        <Botao rotulo="Excluir perfil" variante="perigo" onPress={() => void formulario.executar(excluirPerfil(base, usuario.id, existente.id), '/usuarios/perfis')} />
      ) : null}
      {!existente ? <Vazio titulo="Perfil novo começa sem acessos" texto="Marque ver, lançar, aprovar ou excluir. O que não for marcado fica fechado." /> : null}
    </Tela>
  )
}
