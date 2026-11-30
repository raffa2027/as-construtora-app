import { useState } from 'react'
import { trocarSenha } from '@/domain/acesso'
import { sha256 } from '@/domain/senha'
import { useSessao } from '@/estado/sessao'
import { Botao, Campo, Faixa, Tela } from '@/ui/componentes'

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
      <Faixa texto="Escolha uma senha sua, com pelo menos 8 caracteres. O administrador não vê a senha." />
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      <Campo rotulo="Senha atual" valor={atual} onChange={setAtual} senha testID="senha-atual" />
      <Campo rotulo="Nova senha" valor={nova} onChange={setNova} senha testID="senha-nova" dica="Mínimo de 8 caracteres." />
      <Botao rotulo={salvando ? 'Salvando…' : 'Trocar senha'} desabilitado={salvando} testID="confirmar-troca" onPress={() => void salvar()} />
    </Tela>
  )
}
