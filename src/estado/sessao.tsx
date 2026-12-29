import { funcoesPadrao } from '@/domain/equipes'
import { modeloPadrao } from '@/domain/modeloEtapas'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { carregarBase, carregarPendencias, carregarSessao, carregarCacheNuvem, carregarUltimoUsuario, guardarDeLado, limparCacheNuvem, carregarMarca, salvarMarca, type MarcaDoAparelho, retomarGuardado, salvarBase, salvarCacheNuvem, salvarPendencias, salvarSessao, salvarUltimoUsuario } from '@/dados/armazenamento'
import { definirTokenRemoto, sincronizarImagens } from '@/dados/imagensRemotas'
import { criarBaseInicial } from '@/dados/seed'
import { enviarArquivosNovos } from '@/nuvem/arquivos'
import { supabase } from '@/nuvem/cliente'
import { montarBase } from '@/nuvem/mapeamento'
import { anotarRecebida, juntarRecebidas, semRecebidas } from '@/nuvem/tempoReal'
import { calcularPendencias, falhaDeRede, juntarPendencias, totalPendencias, type Pendencias } from '@/nuvem/pendencias'
import { baixarLinhas, enviarPendencias, semearFuncoes, semearModeloEtapas, semearNuvem } from '@/nuvem/sincronizacao'
import { tentarLogin } from '@/domain/acesso'
import { sha256 } from '@/domain/senha'
import { aplicarTema } from '@/ui/tema'
import type { BaseDados, Perfil, Usuario } from '@/domain/tipos'

type Sessao = {
  pronto: boolean
  erroLeitura: string | null
  base: BaseDados | null
  usuario: Usuario | null
  perfil: Perfil | null
  entrar: (email: string, senha: string) => Promise<string | null>
  /** Verdadeiro quando o login acabou sem a pessoa ter tocado em Sair. */
  sessaoTerminou: boolean
  /** Logomarca e nome de quem usou o aparelho por último (a entrada não tem dados ainda). */
  marcaLembrada: MarcaDoAparelho | null
  /** Devolve um aviso se não puder sair (alterações ainda não enviadas); nulo se saiu. */
  sair: () => Promise<string | null>
  /** Quantas alterações feitas sem internet ainda não chegaram na nuvem. */
  pendentes: number
  /** Motivo de a fila não ter subido, se houver. */
  erroDeEnvio: string | null
  enviarAgora: () => Promise<void>
  descartarPendencias: () => Promise<void>
  persistir: (base: BaseDados) => Promise<void>
  /** Puxa da nuvem as mudanças feitas por outras pessoas. Sem nuvem, não faz nada. */
  atualizar: () => Promise<string | null>
  /** A base mais nova, para quem grava em fila. */
  lerBase: () => BaseDados | null
  /** Se a linha foi gravada só neste aparelho e ainda espera a internet. */
  naFila: (tabela: string, id: string) => boolean
}

const Contexto = createContext<Sessao | null>(null)

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<BaseDados | null>(null)
  const [usuarioId, setUsuarioId] = useState<string | null>(null)
  const [pronto, setPronto] = useState(false)
  const [erroLeitura, setErroLeitura] = useState<string | null>(null)
  const usuarioIdRef = useRef<string | null>(null)
  const baseRef = useRef<BaseDados | null>(null)
  const pendRef = useRef<Pendencias>({})
  const enviandoRef = useRef(false)
  const [pendentes, setPendentes] = useState(0)
  const [erroDeEnvio, setErroDeEnvio] = useState<string | null>(null)
  // Conta as gravações feitas neste aparelho. Uma leitura da nuvem que começou antes de uma gravação não pode sobrescrever o resultado dela.
  const gravacoesRef = useRef(0)

  // As cópias em ref existem para os ouvintes (volta do app ao primeiro plano) enxergarem o valor atual.
  const recebidasRef = useRef(semRecebidas())
  const buscouImagensRef = useRef(false)
  const [marcaLembrada, setMarcaLembrada] = useState<MarcaDoAparelho | null>(null)
  useEffect(() => {
    void carregarMarca().then((marca) => setMarcaLembrada((atual) => atual ?? marca))
  }, [])
  const guardarBase = useCallback((nova: BaseDados | null) => {
    if (!nova) {
      recebidasRef.current = semRecebidas()
      buscouImagensRef.current = false
    }
    const completa = nova && juntarRecebidas(nova, recebidasRef.current)
    baseRef.current = completa
    setBase(completa)
    if (completa) {
      // A entrada não tem dados: a logomarca e o nome ficam lembrados no aparelho.
      const marca = { logo: completa.logo, aparencia: completa.aparencia }
      setMarcaLembrada(marca)
      void salvarMarca(marca)
    }
  }, [])
  const guardarUsuario = useCallback((id: string | null) => {
    usuarioIdRef.current = id
    setUsuarioId(id)
  }, [])

  const guardarPendencias = useCallback(async (nova: Pendencias) => {
    pendRef.current = nova
    setPendentes(totalPendencias(nova))
    await salvarPendencias(nova)
  }, [])

  const [sessaoTerminou, setSessaoTerminou] = useState(false)

  /** Deixa no aparelho só o que é de quem está entrando. */
  const assumirAparelho = useCallback(async (usuarioId: string) => {
    const anterior = await carregarUltimoUsuario()
    if (anterior && anterior !== usuarioId) await guardarDeLado(anterior)
    await retomarGuardado(usuarioId)
    pendRef.current = await carregarPendencias()
    setPendentes(totalPendencias(pendRef.current))
  }, [])

  /** Tenta subir a fila de alterações feitas sem internet. Devolve o motivo se ainda sobrar algo. */
  const enviarFila = useCallback(async (): Promise<string | null> => {
    if (!supabase || !baseRef.current || totalPendencias(pendRef.current) === 0) return null
    if (enviandoRef.current) return 'Envio em andamento.'
    enviandoRef.current = true
    try {
      const comArquivos = await enviarArquivosNovos(baseRef.current)
      const fila = juntarPendencias(pendRef.current, calcularPendencias(baseRef.current, comArquivos))
      const falha = await enviarPendencias(supabase, comArquivos, fila)
      if (falha) {
        setErroDeEnvio(falha.semConexao ? null : falha.erro)
        return falha.erro
      }
      await guardarPendencias({})
      setErroDeEnvio(null)
      await salvarCacheNuvem(comArquivos)
      guardarBase(comArquivos)
      return null
    } catch (falha) {
      const mensagem = falha instanceof Error ? falha.message : 'Não foi possível enviar.'
      setErroDeEnvio(falhaDeRede(mensagem) ? null : mensagem)
      return mensagem
    } finally {
      enviandoRef.current = false
    }
  }, [guardarBase, guardarPendencias])

  /** Procura logo e fotos que faltam neste aparelho: uma vez por abertura, sem segurar o resto. */
  const buscarImagens = useCallback(async () => {
    if (buscouImagensRef.current || !baseRef.current) return
    buscouImagensRef.current = true
    const achadas = await sincronizarImagens(baseRef.current)
    const atual = baseRef.current
    if (!atual) return
    const fotos = new Map(achadas.usuarios.map((item) => [item.id, item.foto]))
    const completa = {
      ...atual,
      logo: {
        ...atual.logo,
        horizontal: atual.logo.horizontal ?? achadas.logo.horizontal,
        quadrada: atual.logo.quadrada ?? achadas.logo.quadrada,
        horizontalEscura: atual.logo.horizontalEscura ?? achadas.logo.horizontalEscura,
        quadradaEscura: atual.logo.quadradaEscura ?? achadas.logo.quadradaEscura,
      },
      usuarios: atual.usuarios.map((item) => ({ ...item, foto: item.foto ?? (item.apagarFoto ? null : fotos.get(item.id) ?? null) })),
    }
    guardarBase(completa)
    await salvarCacheNuvem(completa)
  }, [guardarBase])

  /** O login acabou (ou passou a ser de outra pessoa): volta à entrada. O que está no aparelho fica onde está. */
  const encerrarPorFora = useCallback(() => {
    if (!usuarioIdRef.current) return
    // Uma leitura em andamento não pode trazer os dados de volta.
    gravacoesRef.current += 1
    pendRef.current = {}
    setPendentes(0)
    setErroDeEnvio(null)
    guardarUsuario(null)
    guardarBase(null)
    setSessaoTerminou(true)
  }, [guardarBase, guardarUsuario])

  /** Lê a nuvem e troca a base do aparelho. Devolve o motivo, se não der. */
  const lerNuvem = useCallback(async (): Promise<string | null> => {
    if (!supabase) return null
    const gravacoesNoInicio = gravacoesRef.current
    // Alterações feitas sem internet sobem antes; enquanto sobrar alguma, não se troca a base do aparelho.
    if (totalPendencias(pendRef.current) > 0) {
      const sobra = await enviarFila()
      if (sobra) return `Há alterações aguardando envio. ${sobra}`
    }
    const baixado = await baixarLinhas(supabase)
    if ('erro' in baixado) return baixado.erro
    let nova = montarBase(baixado.linhas, baseRef.current)
    const ator = (await supabase.auth.getUser()).data.user
    const eu = nova.usuarios.find((item) => item.id === ator?.id)
    // Logado e sem o próprio cadastro: o acesso foi bloqueado no servidor (cliente desativado).
    if (ator && !eu) {
      encerrarPorFora()
      await supabase.auth.signOut({ scope: 'local' })
      return 'Seu acesso não foi liberado ou está inativo. Fale com o administrador.'
    }
    if (eu?.administradorGeral && nova.perfis.length === 0) {
      const erro = await semearNuvem(supabase, criarBaseInicial())
      if (erro) return erro
      const outra = await baixarLinhas(supabase)
      if ('erro' in outra) return outra.erro
      nova = montarBase(outra.linhas, baseRef.current)
    }
    if (eu?.administradorGeral && nova.funcoesEquipe.length === 0) {
      const erro = await semearFuncoes(supabase, { ...nova, funcoesEquipe: funcoesPadrao() })
      if (erro) return erro
      const outra = await baixarLinhas(supabase)
      if ('erro' in outra) return outra.erro
      nova = montarBase(outra.linhas, baseRef.current)
    }
    if (eu?.administradorGeral && nova.modeloEtapas.length === 0) {
      const erro = await semearModeloEtapas(supabase, { ...nova, modeloEtapas: modeloPadrao() })
      if (erro) return erro
      const outra = await baixarLinhas(supabase)
      if ('erro' in outra) return outra.erro
      nova = montarBase(outra.linhas, baseRef.current)
    }
    const completa = await sincronizarImagens(nova, { buscar: false })
    // Houve gravação durante a leitura: esta leitura ficou velha. A próxima, em até 1 minuto, traz o estado certo.
    if (gravacoesRef.current !== gravacoesNoInicio) return null
    // A logomarca mudou em outro aparelho: a antiga saiu daqui e a nova precisa ser baixada.
    if (JSON.stringify(baseRef.current?.logoVersoes) !== JSON.stringify(completa.logoVersoes)) buscouImagensRef.current = false
    guardarBase(completa)
    await salvarCacheNuvem(completa)
    void buscarImagens()
    return null
  }, [guardarBase, enviarFila, buscarImagens, encerrarPorFora])

  // Uma leitura por vez: quem pede enquanto outra está em andamento recebe o resultado dela.
  const lendoRef = useRef<Promise<string | null> | null>(null)
  const puxar = useCallback((): Promise<string | null> => {
    lendoRef.current ??= lerNuvem().finally(() => {
      lendoRef.current = null
    })
    return lendoRef.current
  }, [lerNuvem])

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        if (supabase) {
          const { data, error: erroSessao } = await supabase.auth.getSession()
          if (!vivo) return
          if (data.session) await assumirAparelho(data.session.user.id)
          else {
            pendRef.current = await carregarPendencias()
            setPendentes(totalPendencias(pendRef.current))
            // Havia alguém aqui e o login não vale mais (sem ser falta de internet).
            if (erroSessao?.name !== 'AuthRetryableFetchError' && await carregarUltimoUsuario()) setSessaoTerminou(true)
          }
          if (!data.session && erroSessao?.name === 'AuthRetryableFetchError') {
            // Sem internet para renovar o login: abre com os dados guardados neste aparelho.
            const cache = await carregarCacheNuvem()
            const ultimo = await carregarUltimoUsuario()
            if (cache && ultimo && vivo) {
              guardarBase(cache)
              guardarUsuario(ultimo)
              setPronto(true)
            }
            return
          }
          if (data.session) {
            definirTokenRemoto(data.session.access_token)
            const cache = await carregarCacheNuvem()
            if (cache && vivo) {
              guardarBase(cache)
              guardarUsuario(data.session.user.id)
              setPronto(true)
            }
            const erro = await puxar()
            if (!vivo) return
            if (!erro) {
              guardarUsuario(data.session.user.id)
              await salvarUltimoUsuario(data.session.user.id)
            }
            else if (!cache) setErroLeitura(erro)
          }
          return
        }
        const carregada = await carregarBase()
        const dados = await sincronizarImagens(carregada)
        if (dados !== carregada) await salvarBase(dados)
        const sessao = await carregarSessao()
        if (!vivo) return
        guardarBase(dados)
        const usuario = dados.usuarios.find((item) => item.id === sessao?.usuarioId)
        if (usuario && (usuario.ativo || usuario.administradorGeral) && !usuario.bloqueado && usuario.sessaoVersao === (sessao?.versao ?? 0)) guardarUsuario(usuario.id)
        else if (sessao) await salvarSessao(null)
      } catch {
        if (vivo) setErroLeitura('Não foi possível ler os dados neste aparelho.')
      } finally {
        if (vivo) setPronto(true)
      }
    })()
    return () => {
      vivo = false
    }
  }, [puxar, guardarBase, guardarUsuario, assumirAparelho])

  // O token do login vale por pouco tempo e é renovado sozinho; as imagens precisam do mais recente.
  useEffect(() => {
    if (!supabase) return undefined
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      definirTokenRemoto(sessao?.access_token ?? null)
      // Saiu por fora (login vencido, senha trocada) ou outra pessoa entrou em outra aba deste navegador.
      if (evento === 'SIGNED_OUT' || (sessao && usuarioIdRef.current && sessao.user.id !== usuarioIdRef.current)) encerrarPorFora()
    })
    const aoMudarEstado = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        void supabase?.auth.startAutoRefresh()
        if (baseRef.current && usuarioIdRef.current) void puxar()
      } else void supabase?.auth.stopAutoRefresh()
    })
    return () => {
      data.subscription.unsubscribe()
      aoMudarEstado.remove()
    }
  }, [puxar, encerrarPorFora])

  // Mensagens chegam na hora pelo Realtime; a leitura periódica continua como reserva.
  useEffect(() => {
    const nuvem = supabase
    if (!nuvem || !usuarioId) return undefined
    const canal = nuvem.channel(`conversas-${usuarioId}`)
    for (const tabela of ['mensagens_conversa', 'mensagens_apagadas']) {
      canal.on('postgres_changes', { event: '*', schema: 'public', table: tabela }, (aviso) => {
        anotarRecebida(recebidasRef.current, tabela, (aviso.new as { dados?: unknown }).dados)
        if (baseRef.current) guardarBase(baseRef.current)
      })
    }
    // Ao conectar (e reconectar), lê uma vez o que passou enquanto não havia ligação.
    canal.subscribe((estado) => {
      if (estado === 'SUBSCRIBED') void puxar()
    })
    return () => {
      recebidasRef.current = semRecebidas()
      void nuvem.removeChannel(canal)
    }
  }, [usuarioId, puxar, guardarBase])

  const lerBase = useCallback(() => baseRef.current, [])
  const naFila = useCallback((tabela: string, id: string) => {
    const pendencia = pendRef.current[tabela]
    return Boolean(pendencia && (pendencia.novas.includes(id) || pendencia.alteradas.includes(id)))
  }, [])

  // Antes de desenhar as telas, para nenhuma sair com as cores do tema anterior.
  if (base) aplicarTema(base.aparencia?.tema)
  const usuario = base?.usuarios.find((item) => item.id === usuarioId) ?? null
  const perfil = base?.perfis.find((item) => item.id === usuario?.perfilId) ?? null

  const entrar = useCallback(async (email: string, senha: string) => {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
      if (error || !data.session) return error?.message === 'Email not confirmed' ? 'Confirme o e-mail antes de entrar.' : 'E-mail ou senha não conferem.'
      definirTokenRemoto(data.session.access_token)
      await assumirAparelho(data.session.user.id)
      // Com alterações por enviar, a base guardada volta primeiro: é dela que o envio lê o conteúdo.
      const haFila = totalPendencias(pendRef.current) > 0
      guardarBase(haFila ? await carregarCacheNuvem() : null)
      const erro = await puxar()
      const reconhecido = () => baseRef.current?.usuarios.some((item) => item.id === data.session.user.id)
      // Se o envio da fila for recusado, a pessoa entra assim mesmo para ver o motivo e resolver.
      if (erro && !(haFila && reconhecido())) return erro
      if (!reconhecido()) {
        await supabase.auth.signOut()
        guardarBase(null)
        await limparCacheNuvem()
        return 'Seu acesso não foi liberado ou está inativo. Fale com o administrador.'
      }
      guardarUsuario(data.session.user.id)
      setSessaoTerminou(false)
      if (erro) setErroDeEnvio(erro)
      await salvarUltimoUsuario(data.session.user.id)
      return null
    }
    const dados = base
    if (!dados) return 'Os dados ainda não carregaram.'
    const achado = tentarLogin(dados, email, sha256(senha), {
      novoId: () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now()}`),
      agora: new Date().toISOString(),
    })
    guardarBase(achado.base)
    await salvarBase(achado.base)
    if (!achado.ok) return achado.erro
    guardarUsuario(achado.usuario.id)
    await salvarSessao({ usuarioId: achado.usuario.id, versao: achado.usuario.sessaoVersao })
    return null
  }, [base, puxar, guardarBase, guardarUsuario, assumirAparelho])

  const sair = useCallback(async (): Promise<string | null> => {
    if (supabase && totalPendencias(pendRef.current) > 0) {
      const sobra = await enviarFila()
      if (sobra) return 'Há alterações feitas sem internet que ainda não foram enviadas. Conecte-se e tente sair de novo, para não perdê-las.'
    }
    guardarUsuario(null)
    setSessaoTerminou(false)
    if (supabase) {
      // Num aparelho compartilhado, os dados da obra não podem ficar para a próxima pessoa.
      await supabase.auth.signOut()
      definirTokenRemoto(null)
      await limparCacheNuvem()
      await guardarPendencias({})
      guardarBase(null)
      return null
    }
    await salvarSessao(null)
    return null
  }, [guardarBase, guardarUsuario, enviarFila, guardarPendencias])

  const gravar = useCallback(async (pedida: BaseDados) => {
    // Mensagem que chegou enquanto a tela montava a gravação não pode parecer apagada por ela.
    const nova = juntarRecebidas(pedida, recebidasRef.current)
    if (supabase && baseRef.current) {
      // Tenta a nuvem primeiro. Se não houver internet, a alteração fica neste aparelho, na fila, e sobe depois.
      // Recusa do servidor (sem permissão, dado inválido) continua sendo erro: nada é gravado.
      let fila = juntarPendencias(pendRef.current, calcularPendencias(baseRef.current, nova))
      let final = nova
      try {
        final = await enviarArquivosNovos(nova)
        fila = juntarPendencias(fila, calcularPendencias(nova, final))
        const falha = await enviarPendencias(supabase, final, fila)
        if (falha && !falha.semConexao) throw new Error(falha.erro)
        if (!falha) fila = {}
      } catch (falha) {
        if (!(falha instanceof Error) || !falhaDeRede(falha.message)) {
          const { data, error } = await supabase.auth.getSession()
          if (data.session || error) throw falha
          encerrarPorFora()
          throw new Error('Sua sessão terminou. Entre de novo.')
        }
        final = nova
      }
      await guardarPendencias(fila)
      setErroDeEnvio(null)
      await salvarCacheNuvem(final)
      guardarBase(final)
      return
    }
    await salvarBase(nova)
    guardarBase(nova)
  }, [guardarBase, guardarPendencias, encerrarPorFora])

  const persistir = useCallback(async (nova: BaseDados) => {
    gravacoesRef.current += 1
    try {
      await gravar(nova)
    } finally {
      gravacoesRef.current += 1
    }
  }, [gravar])

  const enviarAgora = useCallback(async () => {
    const sobra = await enviarFila()
    if (!sobra) await puxar()
  }, [enviarFila, puxar])

  const descartarPendencias = useCallback(async () => {
    await guardarPendencias({})
    setErroDeEnvio(null)
    await puxar()
  }, [guardarPendencias, puxar])

  // Enquanto houver alterações na fila, tenta de novo a cada meio minuto.
  useEffect(() => {
    if (pendentes === 0 || !supabase) return undefined
    const relogio = setInterval(() => {
      if (AppState.currentState === 'active') void enviarAgora()
    }, 30000)
    return () => clearInterval(relogio)
  }, [pendentes, enviarAgora])

  // Com o app aberto e sem nada na fila, busca o que mudou na nuvem a cada minuto (ex.: o administrador editou a obra).
  useEffect(() => {
    if (pendentes > 0 || !supabase) return undefined
    const relogio = setInterval(() => {
      if (AppState.currentState === 'active' && baseRef.current && usuarioIdRef.current) void puxar()
    }, 60000)
    return () => clearInterval(relogio)
  }, [pendentes, puxar])

  const atualizar = useCallback(() => puxar(), [puxar])

  const valor = useMemo<Sessao>(() => ({
    pronto,
    erroLeitura,
    base,
    usuario,
    perfil,
    entrar,
    sessaoTerminou,
    marcaLembrada,
    sair,
    pendentes,
    erroDeEnvio,
    enviarAgora,
    descartarPendencias,
    persistir,
    atualizar,
    lerBase,
    naFila,
  }), [pronto, erroLeitura, base, usuario, perfil, entrar, sessaoTerminou, marcaLembrada, sair, pendentes, erroDeEnvio, enviarAgora, descartarPendencias, persistir, atualizar, lerBase, naFila])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSessao(): Sessao {
  const valor = useContext(Contexto)
  if (!valor) throw new Error('Sessão fora do provedor.')
  return valor
}
