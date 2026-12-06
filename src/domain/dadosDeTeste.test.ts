import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { concluirObra } from '@/domain/encerramento'
import { criarObrasDeTeste, obrasDeTeste } from '@/domain/dadosDeTeste'
import { relogioReal } from '@/domain/operacoes'

describe('dados de teste', () => {
  it('cria uma obra que não conclui e outra que conclui', () => {
    const base = criarBaseInicial()
    const admin = base.usuarios.find((item) => item.administradorGeral)!.id
    const hoje = '2026-12-04'
    const resultado = criarObrasDeTeste(base, admin, hoje, relogioReal())
    if (!resultado.ok) throw new Error(resultado.erro)
    expect(obrasDeTeste(resultado.base)).toBe(2)
    const [incompleta, completa] = resultado.base.obras
    expect(concluirObra(resultado.base, admin, incompleta!.id, hoje).ok).toBe(false)
    expect(concluirObra(resultado.base, admin, completa!.id, hoje).ok).toBe(true)
  })

  it('não cria duas vezes nem para quem não é o administrador', () => {
    const base = criarBaseInicial()
    const admin = base.usuarios.find((item) => item.administradorGeral)!.id
    const criado = criarObrasDeTeste(base, admin, '2026-12-04', relogioReal())
    if (!criado.ok) throw new Error(criado.erro)
    expect(criarObrasDeTeste(criado.base, admin, '2026-12-04', relogioReal()).ok).toBe(false)
    expect(criarObrasDeTeste(base, 'ninguem', '2026-12-04', relogioReal()).ok).toBe(false)
  })
})
