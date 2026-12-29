import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Text } from '@/ui/texto'
import { ACESSO_INICIAL, senhaAindaEhInicial } from '@/dados/seed'
import { situacaoRemota } from '@/dados/sincronizacao'
import { nomeDaEmpresa } from '@/domain/aparencia'
import { useSessao } from '@/estado/sessao'
import { nuvemLigada } from '@/nuvem/cliente'
import { EsqueciSenhaTela } from '@/telas/EsqueciSenhaTela'
import { Botao, Campo, Faixa, Tela } from '@/ui/componentes'
import { Marca } from '@/ui/marca'
import { tema, varianteDoFundo } from '@/ui/tema'

export function LoginTela() {
  const { pronto, usuario, base, entrar, erroLeitura, sessaoTerminou, marcaLembrada } = useSessao()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [esqueci, setEsqueci] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const remoto = situacaoRemota()
  const rafael = base?.usuarios.find((item) => item.administradorGeral)
  const mostrarAcessoInicial = !nuvemLigada && Boolean(rafael && senhaAindaEhInicial(rafael.senhaHash))

  useEffect(() => {
    if (pronto && usuario) router.replace('/')
  }, [pronto, usuario, router])

  async function aoEntrar() {
    setEnviando(true)
    setAviso(null)
    const mensagem = await entrar(email, senha)
    setEnviando(false)
    if (mensagem) setErro(mensagem)
  }

  if (esqueci) {
    return (
      <EsqueciSenhaTela
        emailInicial={email}
        onVoltar={(novo) => {
          setEsqueci(false)
          setErro(null)
          if (!novo) return
          setEmail(novo)
          setSenha('')
          setAviso('Senha trocada. Entre com a senha nova.')
        }}
      />
    )
  }

  return (
    <Tela titulo="Entrar" subtitulo={nomeDaEmpresa(base ?? marcaLembrada) || undefined} voltar={false}>
      <View style={{ alignItems: 'center' }} testID="logo-login">
        <Marca lugar="login" altura={140} variante={varianteDoFundo(tema.fundo)} />
      </View>
      <Text style={{ color: tema.apagado, fontSize: 15, lineHeight: 22 }}>
        Gestão das obras do Minha Casa Minha Vida. Uso interno, no canteiro e no escritório.
      </Text>
      {erroLeitura ? <Faixa tom="erro" texto={erroLeitura} /> : null}
      {sessaoTerminou && !erro ? <Faixa tom="alerta" texto="Sua sessão terminou. Entre de novo." /> : null}
      <Campo rotulo="E-mail" valor={email} onChange={setEmail} teclado="email-address" semMaiusculas testID="email" />
      <Campo rotulo="Senha" valor={senha} onChange={setSenha} senha testID="senha" />
      {erro ? <Faixa tom="erro" texto={erro} /> : null}
      {aviso ? <Faixa texto={aviso} /> : null}
      <Botao rotulo={enviando ? 'Entrando…' : 'Entrar'} onPress={() => void aoEntrar()} desabilitado={enviando || !pronto} testID="entrar" />
      {nuvemLigada ? <Botao rotulo="Esqueci minha senha" variante="fantasma" onPress={() => setEsqueci(true)} testID="esqueci-senha" /> : null}
      {mostrarAcessoInicial ? (
        <View style={{ gap: 6 }}>
          <Faixa
            texto={`Primeiro acesso de ${ACESSO_INICIAL.nome} (${ACESSO_INICIAL.email}): use a senha provisória recebida e troque-a em seguida. O financeiro ainda não tem pessoa.`}
          />
        </View>
      ) : null}
      <Text style={{ color: tema.apagado, fontSize: 13, lineHeight: 18 }}>{remoto.aviso}</Text>
    </Tela>
  )
}
