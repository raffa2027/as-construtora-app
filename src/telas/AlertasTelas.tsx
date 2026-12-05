import { useRouter } from 'expo-router'
import { alertasDoUsuario } from '@/domain/alertas'
import { useSessao } from '@/estado/sessao'
import { hojeLocal } from '@/telas/hoje'
import { Cartao, Faixa, Tela, Vazio } from '@/ui/componentes'

export function Alertas() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const alertas = alertasDoUsuario(base, usuario, perfil, hojeLocal())
  return (
    <Tela titulo="Alertas" subtitulo="O que pede atenção hoje.">
      {alertas.length === 0 ? <Vazio titulo="Nenhum alerta" texto="Avanço pendente, etapa atrasada e documento vencendo aparecem aqui." /> : null}
      {alertas.map((alerta) => (
        <Cartao key={alerta.id} titulo={alerta.titulo} detalhe={alerta.detalhe} extra={alerta.grave ? 'Atrasado · Abrir' : 'Abrir'} onPress={() => router.push(alerta.rota)} />
      ))}
    </Tela>
  )
}

export function Conversas() {
  return (
    <Tela titulo="Conversas" subtitulo="Em breve">
      <Faixa texto="A troca de mensagens depende dos dados na nuvem, para chegar ao aparelho da outra pessoa. Por enquanto esta tela não envia nada." />
    </Tela>
  )
}
