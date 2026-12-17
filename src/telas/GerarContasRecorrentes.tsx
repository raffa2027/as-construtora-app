import { useEffect } from 'react'
import { gerarContasRecorrentes } from '@/domain/contasRecorrentes'
import { useSessao } from '@/estado/sessao'
import { hojeLocal } from '@/telas/hoje'

/** Para o administrador: cria as contas a pagar das contas recorrentes que ainda não foram criadas (o mês atual e o seguinte). */
export function GerarContasRecorrentes() {
  const { base, usuario, persistir } = useSessao()
  const pendente = Boolean(base && usuario?.administradorGeral && base.contasRecorrentes.some((item) => item.ativa))
  useEffect(() => {
    if (!pendente || !base || !usuario) return
    const resultado = gerarContasRecorrentes(base, hojeLocal(), { id: usuario.id, nome: usuario.nome }, new Date().toISOString())
    if (resultado.criadas > 0) void persistir(resultado.base).catch(() => undefined)
  }, [pendente, base, usuario, persistir])
  return null
}
