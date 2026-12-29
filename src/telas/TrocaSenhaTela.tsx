import { useState } from 'react'
import { trocarSenha } from '@/domain/acesso'
import { problemaDaSenha, REGRA_DA_SENHA, sha256 } from '@/domain/senha'
import { supabase } from '@/nuvem/cliente'
import { useSessao } from '@/estado/sessao'
import { Botao, Campo, Faixa, Tela } from '@/ui/componentes'

async function trocarSenhaNaNuvem(atual: string, nova: string, nome: string, email: string): Promise<string | null> {
  if (!supabase) return null
  const fraca = problemaDaSenha(nova, nome, email)
  if (fraca) return fraca
  if (nova === atual) return 'Escolha uma senha diferente da atual.'
  const conferiu = await supabase.auth.signInWithPassword({ email, password: atual })
  if (conferiu.error) return 'A senha atual não confere.'
  const { error } = await supabase.auth.updateUser({ password: nova })
  return error ? 'Não foi possível trocar a senha. Tente de novo.' : null
}

export function TrocaSenhaTela() {
  const { usuario, base, persistir } = useSessao()
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  if (!usuario || !base) return null

  async function salvar() {
    if (!base || !usuario) return
    setSalvando(true)
    if (supabase) {
      const problema = await trocarSenhaNaNuvem(atual, nova, usuario.nome, usuario.email)
      if (problema) {
        setSalvando(false)
        setErro(problema)
        return
      }
      try {
        await persistir({ ...base, usuarios: base.usuarios.map((item) => (item.id === usuario.id ? { ...item, trocaSenhaObrigatoria: false } : item)) })
      } catch (e) {
        const motivo = e instanceof Error && e.message ? ` Motivo: ${e.message}` : ''
        setErro(`A senha foi trocada, mas não foi possível concluir. Saia, entre de novo com a senha nova e repita a troca.${motivo}`)
      }
      setSalvando(false)
      return
    }
    const resultado = trocarSenha(base, usuario.id, sha256(atual), nova, {
      novoId: () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now()}`),
      agora: new Date().toISOString(),
    })
    setSalvando(false)
    if (!resultado.ok) {
      setErro(resultado.erro)
      return
    }
    await persistir(resultado.base)
  }

  return (
    <Tela titulo="Trocar senha" subtitulo="Obrigatório no primeiro acesso e depois de uma redefinição." voltar={false}>
      <Faixa texto="Escolha uma senha sua. O administrador não vê a senha." />
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      <Campo rotulo="Senha atual" valor={atual} onChange={setAtual} senha testID="senha-atual" />
      <Campo rotulo="Nova senha" valor={nova} onChange={setNova} senha testID="senha-nova" dica={REGRA_DA_SENHA} />
      <Botao rotulo={salvando ? 'Salvando…' : 'Trocar senha'} desabilitado={salvando} testID="confirmar-troca" onPress={() => void salvar()} />
    </Tela>
  )
}
