import { describe, expect, it } from 'vitest'
import { diariosNaoVistos, marcarDiarioVisto } from '@/domain/diarioVisto'
import type { BaseDados, DiarioDeObra, Usuario } from '@/domain/tipos'

const admin = { id: 'adm', administradorGeral: true } as Usuario
const engenheiro = { id: 'eng', administradorGeral: false } as Usuario
const diario = (id: string, autorId: string, criadoEm: string) => ({ id, obraId: 'o1', autorId, criadoEm }) as DiarioDeObra
const base = {
  usuarios: [admin, engenheiro],
  diarios: [diario('antigo', 'eng', '2026-12-01T10:00:00Z'), diario('novo', 'eng', '2026-12-30T10:00:00Z'), diario('meu', 'adm', '2026-12-30T11:00:00Z')],
  leiturasConversa: [],
} as unknown as BaseDados

describe('alerta de diário novo', () => {
  it('só o administrador, só diário de outra pessoa e lançado depois do começo', () => {
    expect(diariosNaoVistos(base, admin).map((item) => item.id)).toEqual(['novo'])
    expect(diariosNaoVistos(base, engenheiro)).toEqual([])
  })
  it('some depois de aberto, e abrir de novo não grava nada', () => {
    const vista = marcarDiarioVisto(base, 'adm', 'novo', '2026-12-30T12:00:00Z')
    expect(diariosNaoVistos(vista, admin)).toEqual([])
    expect(marcarDiarioVisto(vista, 'adm', 'novo', '2026-12-30T13:00:00Z')).toBe(vista)
    expect(marcarDiarioVisto(base, 'eng', 'novo', '2026-12-30T12:00:00Z')).toBe(base)
  })
})
