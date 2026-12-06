import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { diferencas, montarBase, separarEmLinhas } from '@/nuvem/mapeamento'

describe('mapeamento para a nuvem', () => {
  it('não envia senha, foto nem tentativas do usuário', () => {
    const linhas = separarEmLinhas(criarBaseInicial())
    const usuario = linhas.usuarios_app?.[0]
    expect(usuario?.dados).not.toHaveProperty('senhaHash')
    expect(usuario?.dados).not.toHaveProperty('foto')
    expect(usuario?.dados).not.toHaveProperty('tentativasFalhas')
    expect(usuario?.auth_id).toBe(usuario?.id)
  })

  it('o que vai e volta da nuvem produz a mesma base, sem as senhas', () => {
    const base = criarBaseInicial()
    const volta = montarBase(separarEmLinhas(base), null)
    expect(volta.perfis).toEqual(base.perfis)
    expect(volta.avisos).toEqual(base.avisos)
    expect(volta.configuracao).toEqual(base.configuracao)
    expect(volta.usuarios[0]?.senhaHash).toBe('')
    expect(volta.usuarios[0]?.nome).toBe(base.usuarios[0]?.nome)
  })

  it('sobe só o que mudou e apaga o que sumiu', () => {
    const antes = criarBaseInicial()
    expect(diferencas(antes, antes)).toEqual({})
    const obra = { id: 'o1', nome: 'Obra' } as unknown as (typeof antes.obras)[number]
    const com = { ...antes, obras: [obra] }
    expect(Object.keys(diferencas(antes, com))).toEqual(['obras'])
    expect(diferencas(antes, com).obras?.gravar.map((linha) => linha.id)).toEqual(['o1'])
    expect(diferencas(com, antes).obras?.apagar).toEqual(['o1'])
  })

  it('mantém a foto em cache ao atualizar da nuvem', () => {
    const base = criarBaseInicial()
    const foto = { nomeArquivo: 'f', mime: 'image/png' as const, base64: 'abc', largura: 1, altura: 1, atualizadaEm: 'x', sincronizadaEm: 'x' }
    const anterior = { ...base, usuarios: base.usuarios.map((usuario) => ({ ...usuario, foto })) }
    expect(montarBase(separarEmLinhas(base), anterior).usuarios[0]?.foto).toEqual(foto)
  })
})
