import { pode } from '@/domain/permissoes'
import type { Resultado } from '@/domain/operacoes'
import type { Aparencia, BaseDados, IdTema } from '@/domain/tipos'

export type Tema = {
  id: IdTema
  nome: string
  /** Cabeçalho, botões principais e itens marcados. */
  primaria: string
  primariaPress: string
  /** Filete do cabeçalho e da faixa dos quadros. */
  dourado: string
  /** A cor de destaque em tom que se lê sobre fundo claro. */
  douradoTexto: string
  douradoFundo: string
  /** A cor de destaque quando precisa aparecer como marca (contador, dia de hoje). */
  destaqueForte: string
}

/** Temas prontos. A empresa escolhe um; as cores de pago, atraso e aviso não mudam. */
export const TEMAS: readonly Tema[] = [
  { id: 'preto', nome: 'Preto e dourado', primaria: '#1A1A1A', primariaPress: '#000000', dourado: '#B9985A', douradoTexto: '#7D622B', douradoFundo: '#F3ECDC', destaqueForte: '#B9985A' },
  { id: 'marinho', nome: 'Azul marinho', primaria: '#14263F', primariaPress: '#0B1729', dourado: '#C9A227', douradoTexto: '#76600F', douradoFundo: '#EEF0F6', destaqueForte: '#C9A227' },
  { id: 'verde', nome: 'Verde escuro', primaria: '#173B2C', primariaPress: '#0D261C', dourado: '#B08D57', douradoTexto: '#6F5730', douradoFundo: '#ECF2EC', destaqueForte: '#B08D57' },
  { id: 'vinho', nome: 'Vinho', primaria: '#4A1520', primariaPress: '#320D15', dourado: '#C2A06A', douradoTexto: '#76592D', douradoFundo: '#F5ECEC', destaqueForte: '#C2A06A' },
  { id: 'grafite', nome: 'Grafite e cinza claro', primaria: '#40464D', primariaPress: '#2B3036', dourado: '#C9CED3', douradoTexto: '#40464D', douradoFundo: '#ECEEF0', destaqueForte: '#40464D' },
  { id: 'azul', nome: 'Azul e cinza', primaria: '#1F4E79', primariaPress: '#163A5B', dourado: '#8FA3B8', douradoTexto: '#465D76', douradoFundo: '#EDF1F6', destaqueForte: '#465D76' },
]

export const NOME_PADRAO_DA_EMPRESA = 'Andrade Silva Construtora'

export function aparenciaPadrao(): Aparencia {
  return { tema: 'preto', nomeEmpresa: '' }
}

export function temaPorId(id: string | undefined): Tema {
  return TEMAS.find((item) => item.id === id) ?? TEMAS[0]
}

export function nomeDaEmpresa(base: { aparencia?: Aparencia } | null | undefined): string {
  return base?.aparencia?.nomeEmpresa.trim() || NOME_PADRAO_DA_EMPRESA
}

export function definirAparencia(base: BaseDados, autorId: string, entrada: Aparencia): Resultado {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = base.perfis.find((item) => item.id === usuario?.perfilId)
  if (!usuario || !perfil || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'configuracao_empresa', 'lancar')) {
    return { ok: false, erro: 'Seu perfil não permite alterar a aparência.' }
  }
  const nomeEmpresa = entrada.nomeEmpresa.trim()
  if (nomeEmpresa.length > 60) return { ok: false, erro: 'O nome da construtora pode ter até 60 letras.', erros: { nomeEmpresa: 'Use até 60 letras.' } }
  return { ok: true, base: { ...base, aparencia: { tema: temaPorId(entrada.tema).id, nomeEmpresa } } }
}
