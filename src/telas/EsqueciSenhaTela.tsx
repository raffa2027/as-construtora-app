import { useState } from 'react'
import { REGRA_DA_SENHA } from '@/domain/senha'
import { criarTrocaPorCodigo, pedirCodigo } from '@/nuvem/recuperarSenha'
import { Botao, Campo, Faixa, Tela } from '@/ui/componentes'

/** Senha esquecida: pede o e-mail, recebe um código nele e escolhe a senha nova. */
export function EsqueciSenhaTela({ emailInicial, onVoltar }: { emailInicial: string; onVoltar: (emailComSenhaNova?: string) => void }) {
  const [trocar] = useState(criarTrocaPorCodigo)
  const [email, setEmail] = useState(emailInicial)
  const [enviado, setEnviado] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [nova, setNova] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function enviar() {
    if (!email.trim().includes('@')) return setErro('Informe o seu e-mail.')
    setOcupado(true)
    const problema = await pedirCodigo(email)
    setOcupado(false)
    setErro(problema)
    if (!problema) setEnviado(true)
  }

  async function salvar() {
    if (!codigo.trim()) return setErro('Digite o código que chegou no e-mail.')
    setOcupado(true)
    const problema = await trocar(email, codigo, nova)
    setOcupado(false)
    setErro(problema)
    if (!problema) onVoltar(email.trim())
  }

  return (
    <Tela titulo="Esqueci minha senha" voltar={false}>
      {enviado ? (
        <>
          <Faixa texto={`Se houver um acesso com ${email.trim()}, o código chega em instantes. Olhe também o spam.`} />
          <Campo rotulo="Código recebido por e-mail" valor={codigo} onChange={setCodigo} teclado="number-pad" testID="codigo" />
          <Campo rotulo="Nova senha" valor={nova} onChange={setNova} senha testID="senha-nova" dica={REGRA_DA_SENHA} />
          {erro ? <Faixa tom="erro" texto={erro} /> : null}
          <Botao rotulo={ocupado ? 'Salvando…' : 'Trocar senha'} desabilitado={ocupado} onPress={() => void salvar()} testID="trocar-por-codigo" />
          <Botao rotulo="Pedir outro código" variante="secundario" desabilitado={ocupado} onPress={() => { setCodigo(''); void enviar() }} testID="outro-codigo" />
        </>
      ) : (
        <>
          <Faixa texto="Informe o e-mail do seu acesso. Você vai receber um código para criar uma senha nova." />
          <Campo rotulo="E-mail" valor={email} onChange={setEmail} teclado="email-address" semMaiusculas testID="email-recuperar" />
          {erro ? <Faixa tom="erro" texto={erro} /> : null}
          <Botao rotulo={ocupado ? 'Enviando…' : 'Enviar código'} desabilitado={ocupado} onPress={() => void enviar()} testID="enviar-codigo" />
        </>
      )}
      <Botao rotulo="Voltar para a entrada" variante="fantasma" onPress={() => onVoltar()} testID="voltar-entrada" />
    </Tela>
  )
}
