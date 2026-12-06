import { funcoesPadrao } from '@/domain/equipes'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { carregarBase, carregarSessao, carregarCacheNuvem, limparCacheNuvem, salvarBase, salvarCacheNuvem, salvarSessao } from '@/dados/armazenamento'
import { definirTokenRemoto, sincronizarImagens } from '@/dados/imagensRemotas'
import { criarBaseInicial } from '@/dados/seed'
import { enviarArquivosNovos } from '@/nuvem/arquivos'
import { supabase } from '@/nuvem/cliente'
import { montarBase } from '@/nuvem/mapeamento'
import { baixarLinhas, enviarDiferencas, semearFuncoes, semearNuvem } from '@/nuvem/sincronizacao'
import { tentarLogin } from '@/domain/acesso'
import { sha256 } from '@/domain/senha'
import type { BaseDados, Perfil, Usuario } from '@/domain/tipos'

type Sessao = {
  pronto: boolean
  erroLeitura: string | null
  base: BaseDados | null
  usuario: Usuario | null
  perfil: Perfil | null
  entrar: (email: string, senha: string) => Promise<string | null>
  sair: () => Promise<void>
  persistir: (base: BaseDados) => Promise<void>
  /** Puxa da nuvem as mudanças feitas por outras pessoas. Sem nuvem, não faz nada. */
  atualizar: () => Promise<string | null>
}

const Contexto = createContext<Sessao | null>(null)

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<BaseDados | null>(null)
  const [usuarioId, setUsuarioId] = useState<string | null>(null)
  const [pronto, setPronto] = useState(false)
  const [erroLeitura, setErroLeitura] = useState<string | null>(null)
  const usuarioIdRef = useRef<string | null>(null)
  const baseRef = useRef<BaseDados | null>(null)

  // As cópias em ref existem para os ouvintes (volta do app ao primeiro plano) enxergarem o valor atual.
  const guardarBase = useCallback((nova: BaseDados | null) => {
    baseRef.current = nova
    setBase(nova)
  }, [])
  const guardarUsuario = useCallback((id: string | null) => {
    usuarioIdRef.current = id
    setUsuarioId(id)
  }, [])

  /** Lê a nuvem e troca a base do aparelho. Devolve o motivo, se não der. */
  const puxar = useCallback(async (): Promise<string | null> => {
    if (!supabase) return null
    const baixado = await baixarLinhas(supabase)
    if ('erro' in baixado) return baixado.erro
    let nova = montarBase(baixado.linhas, baseRef.current)
    const ator = (await supabase.auth.getUser()).data.user
    const eu = nova.usuarios.find((item) => item.id === ator?.id)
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
    const completa = await sincronizarImagens(nova)
    guardarBase(completa)
    await salvarCacheNuvem(completa)
    return null
  }, [guardarBase])

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        if (supabase) {
          const { data } = await supabase.auth.getSession()
          if (!vivo) return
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
            if (!erro) guardarUsuario(data.session.user.id)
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
  }, [puxar, guardarBase, guardarUsuario])

  // O token do login vale por pouco tempo e é renovado sozinho; as imagens precisam do mais recente.
  useEffect(() => {
    if (!supabase) return undefined
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => definirTokenRemoto(sessao?.access_token ?? null))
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
  }, [puxar])

  const usuario = base?.usuarios.find((item) => item.id === usuarioId) ?? null
  const perfil = base?.perfis.find((item) => item.id === usuario?.perfilId) ?? null

  const entrar = useCallback(async (email: string, senha: string) => {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
      if (error || !data.session) return error?.message === 'Email not confirmed' ? 'Confirme o e-mail antes de entrar.' : 'E-mail ou senha não conferem.'
      definirTokenRemoto(data.session.access_token)
      const erro = await puxar()
      if (erro) return erro
      if (!baseRef.current?.usuarios.some((item) => item.id === data.session.user.id)) {
        await supabase.auth.signOut()
        guardarBase(null)
        await limparCacheNuvem()
        return 'Seu acesso não foi liberado ou está inativo. Fale com o administrador.'
      }
      guardarUsuario(data.session.user.id)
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
  }, [base, puxar, guardarBase, guardarUsuario])

  const sair = useCallback(async () => {
    guardarUsuario(null)
    if (supabase) {
      // Num aparelho compartilhado, os dados da obra não podem ficar para a próxima pessoa.
      await supabase.auth.signOut()
      definirTokenRemoto(null)
      await limparCacheNuvem()
      guardarBase(null)
      return
    }
    await salvarSessao(null)
  }, [guardarBase, guardarUsuario])

  const persistir = useCallback(async (nova: BaseDados) => {
    if (supabase && baseRef.current) {
      // Primeiro a nuvem: se falhar, o aparelho não mostra um dado que os outros não vão ver.
      const comArquivos = await enviarArquivosNovos(nova)
      const erro = await enviarDiferencas(supabase, baseRef.current, comArquivos)
      if (erro) throw new Error(erro)
      await salvarCacheNuvem(comArquivos)
      guardarBase(comArquivos)
      return
    }
    await salvarBase(nova)
    guardarBase(nova)
  }, [guardarBase])

  const atualizar = useCallback(() => puxar(), [puxar])

  const valor = useMemo<Sessao>(() => ({
    pronto,
    erroLeitura,
    base,
    usuario,
    perfil,
    entrar,
    sair,
    persistir,
    atualizar,
  }), [pronto, erroLeitura, base, usuario, perfil, entrar, sair, persistir, atualizar])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSessao(): Sessao {
  const valor = useContext(Contexto)
  if (!valor) throw new Error('Sessão fora do provedor.')
  return valor
}
