import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { carregarBase, carregarSessao, salvarBase, salvarSessao } from '@/dados/armazenamento'
import { sincronizarImagens } from '@/dados/imagensRemotas'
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
}

const Contexto = createContext<Sessao | null>(null)

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [base, setBase] = useState<BaseDados | null>(null)
  const [usuarioId, setUsuarioId] = useState<string | null>(null)
  const [pronto, setPronto] = useState(false)
  const [erroLeitura, setErroLeitura] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const carregada = await carregarBase()
        const dados = await sincronizarImagens(carregada)
        if (dados !== carregada) await salvarBase(dados)
        const sessao = await carregarSessao()
        if (!vivo) return
        setBase(dados)
        const usuario = dados.usuarios.find((item) => item.id === sessao?.usuarioId)
        if (usuario && (usuario.ativo || usuario.administradorGeral) && !usuario.bloqueado && usuario.sessaoVersao === (sessao?.versao ?? 0)) setUsuarioId(usuario.id)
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
  }, [])

  const usuario = base?.usuarios.find((item) => item.id === usuarioId) ?? null
  const perfil = base?.perfis.find((item) => item.id === usuario?.perfilId) ?? null

  const entrar = useCallback(async (email: string, senha: string) => {
    const dados = base
    if (!dados) return 'Os dados ainda não carregaram.'
    const achado = tentarLogin(dados, email, sha256(senha), {
      novoId: () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now()}`),
      agora: new Date().toISOString(),
    })
    setBase(achado.base)
    await salvarBase(achado.base)
    if (!achado.ok) return achado.erro
    setUsuarioId(achado.usuario.id)
    await salvarSessao({ usuarioId: achado.usuario.id, versao: achado.usuario.sessaoVersao })
    return null
  }, [base])

  const sair = useCallback(async () => {
    setUsuarioId(null)
    await salvarSessao(null)
  }, [])

  const persistir = useCallback(async (nova: BaseDados) => {
    await salvarBase(nova)
    setBase(nova)
  }, [])

  const valor = useMemo<Sessao>(() => ({
    pronto,
    erroLeitura,
    base,
    usuario,
    perfil,
    entrar,
    sair,
    persistir,
  }), [pronto, erroLeitura, base, usuario, perfil, entrar, sair, persistir])

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSessao(): Sessao {
  const valor = useContext(Contexto)
  if (!valor) throw new Error('Sessão fora do provedor.')
  return valor
}
