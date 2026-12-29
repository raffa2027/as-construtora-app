import { describe, expect, it } from 'vitest'
import { acoesNaTela, AJUDA_PERMISSOES } from '@/domain/ajudaPermissoes'
import { acoesDoModulo, permissoesPadrao } from '@/domain/permissoes'
import { MODULOS } from '@/domain/tipos'

describe('explicação das permissões', () => {
  it('toda permissão que o engenheiro e o encarregado recebem e que muda algo aparece na tela', () => {
    const semEfeito = ['cotacoes', 'nf_compra', 'empreitadas', 'pagamento_compra', 'despesas', 'avisos', 'contas_pagar', 'contas_receber']
    for (const codigo of ['engenheiro', 'encarregado'] as const) {
      const permissoes = permissoesPadrao(codigo)
      for (const modulo of MODULOS.filter((item) => Object.values(permissoes[item]).some(Boolean))) {
        expect(Boolean(AJUDA_PERMISSOES[modulo]) || semEfeito.includes(modulo), `${codigo}: ${modulo}`).toBe(true)
      }
    }
  })

  it('pix tem uma chave só, e unidades não tem exclusão', () => {
    expect(acoesNaTela('dados_bancarios')).toEqual(['ver'])
    expect(acoesNaTela('unidades')).toEqual(['ver', 'lancar'])
    expect(acoesDoModulo('unidades')).not.toContain('excluir')
  })
})
