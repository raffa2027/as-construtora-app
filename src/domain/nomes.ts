const MIUDAS = new Set(['da', 'das', 'de', 'do', 'dos', 'e'])
const ROMANO = /^(?=[ivx])x{0,3}(ix|iv|v?i{0,3})$/

/** Para exibir um nome digitado todo em maiúsculas sem pesar na tela. Nome já escrito com minúsculas fica como está. */
export function semGritar(nome: string): string {
  if (nome !== nome.toLocaleUpperCase('pt-BR')) return nome
  return nome
    .toLocaleLowerCase('pt-BR')
    .split(' ')
    .map((palavra, posicao) => {
      if (ROMANO.test(palavra)) return palavra.toLocaleUpperCase('pt-BR')
      if (posicao > 0 && MIUDAS.has(palavra)) return palavra
      return palavra.charAt(0).toLocaleUpperCase('pt-BR') + palavra.slice(1)
    })
    .join(' ')
}
