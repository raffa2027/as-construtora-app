import { describe, expect, it } from 'vitest'
import { parceiroCombinaComBusca } from '@/domain/pessoa'
import type { Pessoa } from '@/domain/tipos'

const benedito = { id: 'p', tipoPessoa: 'PF', nome: 'Benedito', cpf: '529.982.247-25', razaoSocial: '', nomeFantasia: '', cnpj: '', contato: '(62) 99999-0000', servicosOuMateriais: 'tinta e massa', papeis: ['EMPREITEIRO'], pix: 'segredo@pix' } as unknown as Pessoa

describe('busca de parceiro', () => {
  it('acha por tipo, física/jurídica, atividade, documento, telefone e serviços, sem acento nem maiúsculas', () => {
    for (const busca of ['empreiteiro', 'FISICA', 'física', 'pintura', '529.982', '52998224725', '99999', 'tinta', 'bene']) {
      expect(parceiroCombinaComBusca(benedito, ['Pintura'], busca), busca).toBe(true)
    }
  })
  it('exige todas as palavras e não olha dados de pagamento', () => {
    expect(parceiroCombinaComBusca(benedito, ['Pintura'], 'empreiteiro pintura')).toBe(true)
    expect(parceiroCombinaComBusca(benedito, ['Pintura'], 'empreiteiro juridica')).toBe(false)
    expect(parceiroCombinaComBusca(benedito, ['Pintura'], 'segredo')).toBe(false)
    expect(parceiroCombinaComBusca({ ...benedito, papeis: ['MATERIAL'] } as Pessoa, ['Pintura'], 'pintura')).toBe(false)
  })
})
