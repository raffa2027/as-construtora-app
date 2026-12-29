import { avisosPadrao } from '@/domain/avisos'
import { describe, expect, it } from 'vitest'
import { avisoTamanho, caber, descreverUsoLogo, dimensoesPng, iniciais, logoPara, validarFoto, validarLogo } from '@/domain/imagens'
import { definirFoto, definirLogo, relogioReal } from '@/domain/operacoes'
import { permissoesPadrao, pode } from '@/domain/permissoes'
import { logoVazia, type BaseDados, type LogoEmpresa, type Perfil, type Usuario } from '@/domain/tipos'

const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function svg(texto: string): string {
  return globalThis.btoa(texto)
}

describe('logo da empresa', () => {
  it('lê o PNG, aceita SVG e rejeita JPG e script', () => {
    expect(dimensoesPng(PNG_1X1)).toEqual({ largura: 1, altura: 1 })
    const png = validarLogo({ nomeArquivo: 'marca.png', mime: 'image/png', base64: `data:image/png;base64,${PNG_1X1}` })
    expect(png.ok).toBe(true)
    if (png.ok) expect(png.aviso).toMatch(/1 px/)
    expect(avisoTamanho(512, 200)).toBeNull()
    expect(avisoTamanho(null, null)).toBeNull()

    const vetor = validarLogo({
      nomeArquivo: 'marca.svg',
      mime: 'image/svg+xml',
      base64: svg('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 600 200"></svg>'),
    })
    expect(vetor.ok).toBe(true)
    if (vetor.ok) {
      expect(vetor.imagem.largura).toBe(600)
      expect(vetor.aviso).toBeNull()
    }
    expect(validarLogo({ nomeArquivo: 'foto.jpg', mime: 'image/jpeg', base64: PNG_1X1 }).ok).toBe(false)
    const script = validarLogo({
      nomeArquivo: 'marca.svg',
      mime: 'image/svg+xml',
      base64: svg('<svg><script>alert(1)</script></svg>'),
    })
    expect(script.ok).toBe(false)
  })

  it('usa a versão do lugar e, se só houver uma, repete nos dois', () => {
    const horizontal = { nomeArquivo: 'h.png', mime: 'image/png' as const, base64: 'a', largura: 600, altura: 200, atualizadaEm: '', sincronizadaEm: null }
    const quadrada = { ...horizontal, nomeArquivo: 'q.png', largura: 512, altura: 512 }
    const logo: Pick<LogoEmpresa, 'horizontal' | 'quadrada'> = { horizontal, quadrada }
    expect(logoPara('cabecalho', logo)?.nomeArquivo).toBe('h.png')
    expect(logoPara('login', logo)?.nomeArquivo).toBe('q.png')
    expect(logoPara('login', { horizontal, quadrada: null })?.nomeArquivo).toBe('h.png')
    expect(logoPara('cabecalho', { horizontal: null, quadrada })?.nomeArquivo).toBe('q.png')
    expect(logoPara('login', { horizontal: null, quadrada: null })).toBeNull()
    expect(descreverUsoLogo({ horizontal, quadrada: null })).toMatch(/horizontal/)
    expect(descreverUsoLogo({ horizontal: null, quadrada: null })).toMatch(/nome da construtora/)
    expect(logoPara('cabecalho', { horizontal, quadrada: null, horizontalEscura: { ...horizontal, nomeArquivo: 'h-escura.png' } }, 'escura')?.nomeArquivo).toBe('h-escura.png')
    expect(logoPara('login', { horizontal, quadrada, horizontalEscura: null, quadradaEscura: null }, 'escura')?.nomeArquivo).toBe('q.png')
    expect(descreverUsoLogo({ horizontal, quadrada: null, horizontalEscura: null })).toMatch(/mesma logo/)
    expect(caber(1000, 200, 120, 36, 4).largura).toBeLessThanOrEqual(112)
    expect(caber(1000, 200, 120, 36, 4).altura).toBeLessThanOrEqual(28)
  })
})

function perfil(codigo: Perfil['codigo'], id: string): Perfil {
  return {
    id,
    nome: codigo ?? 'Novo',
    codigo,
    sistema: codigo !== null,
    acessoTotal: codigo === 'admin',
    permissoes: codigo ? permissoesPadrao(codigo) : permissoesPadrao('encarregado'),
  }
}

function usuario(parcial: Partial<Usuario> & Pick<Usuario, 'id' | 'perfilId'>): Usuario {
  return {
    nome: 'Pessoa',
    email: `${parcial.id}@andrade-silva.local`,
    senhaHash: 'x',
    ativo: true,
    administradorGeral: false,
    obraIds: [],
    fornecedorId: null,
    foto: null,
    apagarFoto: false,
    trocaSenhaObrigatoria: false,
    bloqueado: false,
    tentativasFalhas: 0,
    bloqueioAte: null,
    sessaoVersao: 0,
    ...parcial,
  }
}

function base(usuarios: Usuario[], perfis: Perfil[]): BaseDados {
  return {
    versao: 1,
    usuarios,
    perfis,
    obras: [],
    unidades: [],
    etapas: [],
    avancos: [],
    diarios: [],
    atendimentosPosObra: [],
    entradasEstoque: [],
    funcoesEquipe: [],
    modeloEtapas: [],
    orcamentos: [],
    materiais: [],
    tiposMaterial: [],
    recebimentos: [],
    alteracoesParceiro: [],
    gruposDespesa: [],
    categoriasDespesa: [],
    despesas: [],
    atividadesEmpreitada: [],
    contratosEmpreitada: [],
    pagamentosEmpreitada: [], contratosServico: [], pagamentosCompra: [], condicoesPagamento: [], contasRecorrentes: [], dadosFiscaisObra: [], empresas: [], matriculasUnidade: [], configuracoesVendas: [], laudosUnidade: [], vendasUnidade: [], mensagens: [], mensagensApagadas: [], leiturasConversa: [], planosPagamentoCompra: [],
    saidasEstoque: [],
    pedidos: [],
    avisos: avisosPadrao(),
    pessoas: [],
    tiposDocumento: [],
    documentos: [],
    revisoes: [],
    revogacoesDocumento: [],
    overridesPermissao: [],
    logo: logoVazia(),
    eventosAcesso: [],
    recuperacoesEmail: [],
    configuracao: { recuperacaoEmailLigada: false, doisFatoresMasterAtivo: false },
  }
}

describe('foto de perfil', () => {
  const adminPerfil = perfil('admin', 'p-admin')
  const engPerfil = perfil('engenheiro', 'p-eng')
  const rafael = usuario({ id: 'rafael', perfilId: 'p-admin', administradorGeral: true, nome: 'Rafael Andrade' })
  const engenheiro = usuario({ id: 'eng', perfilId: 'p-eng', nome: 'Ana Souza' })
  const dados = base([rafael, engenheiro], [adminPerfil, engPerfil])

  it('é opcional, cabe a qualquer perfil e o próprio usuário troca a sua', () => {
    expect(validarFoto({ nomeArquivo: 'eu.png', mime: 'image/png', base64: PNG_1X1 }).ok).toBe(true)
    expect(validarFoto({ nomeArquivo: 'eu.svg', mime: 'image/svg+xml', base64: svg('<svg></svg>') }).ok).toBe(false)
    expect(iniciais('Rafael Andrade')).toBe('RA')
    expect(iniciais('Ana')).toBe('AN')
    expect(iniciais('José da Silva')).toBe('JS')
    expect(pode(engenheiro, engPerfil, [], [], 'configuracao_empresa', 'ver')).toBe(false)
    const foto = validarFoto({ nomeArquivo: 'eu.jpg', mime: 'image/jpeg', base64: PNG_1X1 })
    expect(foto.ok).toBe(true)
    if (!foto.ok) return
    const propria = definirFoto(dados, engenheiro.id, engenheiro.id, foto.imagem, relogioReal())
    expect(propria.ok).toBe(true)
    const alheia = definirFoto(dados, engenheiro.id, rafael.id, foto.imagem, relogioReal())
    expect(alheia.ok).toBe(false)
    const peloAdmin = definirFoto(dados, rafael.id, engenheiro.id, foto.imagem, relogioReal())
    expect(peloAdmin.ok).toBe(true)
    if (peloAdmin.ok) expect(peloAdmin.base.usuarios.find((item) => item.id === engenheiro.id)?.foto?.nomeArquivo).toBe('eu.jpg')
  })

  it('só quem configura a empresa grava a logo', () => {
    const logo = validarLogo({ nomeArquivo: 'marca.png', mime: 'image/png', base64: PNG_1X1 })
    expect(logo.ok).toBe(true)
    if (!logo.ok) return
    const negado = definirLogo(dados, engenheiro.id, { horizontal: logo.imagem, quadrada: null, horizontalEscura: null, quadradaEscura: null }, relogioReal())
    expect(negado.ok).toBe(false)
    const gravada = definirLogo(dados, rafael.id, { horizontal: logo.imagem, quadrada: null, horizontalEscura: null, quadradaEscura: null }, relogioReal())
    expect(gravada.ok).toBe(true)
    if (gravada.ok) {
      expect(logoPara('login', gravada.base.logo)?.nomeArquivo).toBe('marca.png')
      expect(logoPara('cabecalho', gravada.base.logo)?.nomeArquivo).toBe('marca.png')
    }
  })
})
