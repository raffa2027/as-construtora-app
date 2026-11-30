import type { BaseDados, ImagemGuardada, ImagemPronta, LogoEmpresa, MimeImagem, Perfil, Usuario } from '@/domain/tipos'
import { pode } from '@/domain/permissoes'

export const LADO_MINIMO_RECOMENDADO = 512
export const TAMANHO_MAXIMO_IMAGEM = 1_500_000

export type LugarLogo = 'cabecalho' | 'login'
export type VersaoLogo = 'horizontal' | 'quadrada' | 'horizontalEscura' | 'quadradaEscura'
export type VarianteLogo = 'clara' | 'escura'

export function somenteBase64(valor: string): string {
  let atual = valor.trim()
  while (atual.includes('base64,')) atual = atual.slice(atual.indexOf('base64,') + 7)
  return atual.replace(/\s/g, '')
}

export function base64ParaBytes(base64: string): Uint8Array | null {
  try {
    const limpo = somenteBase64(base64)
    if (!limpo || limpo.length % 4 === 1) return null
    const binario = globalThis.atob(limpo)
    const bytes = new Uint8Array(binario.length)
    for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

export function base64ParaTexto(base64: string): string | null {
  const bytes = base64ParaBytes(base64)
  if (!bytes) return null
  return new TextDecoder().decode(bytes)
}

export function bytesParaBase64(bytes: Uint8Array): string {
  let binario = ''
  const bloco = 0x8000
  for (let i = 0; i < bytes.length; i += bloco) {
    binario += String.fromCharCode(...bytes.subarray(i, i + bloco))
  }
  return globalThis.btoa(binario)
}

export function dimensoesPng(base64: string): { largura: number; altura: number } | null {
  const bytes = base64ParaBytes(base64)
  if (!bytes || bytes.length < 24) return null
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return null
  const largura = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(16)
  const altura = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(20)
  if (!largura || !altura) return null
  return { largura, altura }
}

export function dimensoesSvg(texto: string): { largura: number; altura: number } | null {
  const largura = /width=["']\s*([\d.]+)/i.exec(texto)
  const altura = /height=["']\s*([\d.]+)/i.exec(texto)
  if (largura && altura) return { largura: Number(largura[1]), altura: Number(altura[1]) }
  const viewBox = /viewBox=["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/i.exec(texto)
  if (!viewBox) return null
  return { largura: Number(viewBox[1]), altura: Number(viewBox[2]) }
}

function mimeDeNome(nome: string): MimeImagem | null {
  const ext = nome.toLowerCase().split('.').pop()
  if (ext === 'png') return 'image/png'
  if (ext === 'svg') return 'image/svg+xml'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  return null
}

export function normalizarMime(mime: string, nomeArquivo: string): MimeImagem | null {
  const limpo = mime.toLowerCase().split(';')[0]?.trim() ?? ''
  if (limpo === 'image/png' || limpo === 'image/svg+xml' || limpo === 'image/jpeg') return limpo
  if (limpo === 'image/jpg' || limpo === 'image/pjpeg') return 'image/jpeg'
  return mimeDeNome(nomeArquivo)
}

export function avisoTamanho(largura: number | null, altura: number | null): string | null {
  if (largura === null || altura === null) return null
  const maior = Math.max(largura, altura)
  if (maior >= LADO_MINIMO_RECOMENDADO) return null
  return `O lado maior tem ${maior} px. A recomendação é pelo menos ${LADO_MINIMO_RECOMENDADO} px. Dá para salvar mesmo assim.`
}

type EntradaArquivo = { nomeArquivo: string; mime: string; base64: string; tamanho?: number | null }

function lerImagem(entrada: EntradaArquivo, permitir: MimeImagem[]): { ok: true; imagem: ImagemPronta; aviso: string | null } | { ok: false; erro: string } {
  const mime = normalizarMime(entrada.mime, entrada.nomeArquivo)
  if (!mime || !permitir.includes(mime)) {
    return { ok: false, erro: permitir.includes('image/jpeg') ? 'Envie um PNG ou um JPG.' : 'A logo aceita PNG ou SVG.' }
  }
  const bytes = base64ParaBytes(entrada.base64)
  if (!bytes) return { ok: false, erro: 'Não foi possível ler a imagem.' }
  const tamanho = entrada.tamanho && entrada.tamanho > 0 ? entrada.tamanho : bytes.length
  if (tamanho > TAMANHO_MAXIMO_IMAGEM) return { ok: false, erro: 'A imagem passa de 1,5 MB.' }
  if (mime === 'image/png') {
    const dimensoes = dimensoesPng(entrada.base64)
    if (!dimensoes) return { ok: false, erro: 'O PNG não pôde ser lido.' }
    return {
      ok: true,
      aviso: avisoTamanho(dimensoes.largura, dimensoes.altura),
      imagem: { nomeArquivo: entrada.nomeArquivo.trim() || 'imagem.png', mime, base64: somenteBase64(entrada.base64), ...dimensoes },
    }
  }
  if (mime === 'image/svg+xml') {
    const texto = base64ParaTexto(entrada.base64)
    if (!texto || !/<svg[\s>]/i.test(texto)) return { ok: false, erro: 'O SVG não pôde ser lido.' }
    if (/<script/i.test(texto)) return { ok: false, erro: 'O SVG não pode conter script.' }
    const dimensoes = dimensoesSvg(texto)
    return {
      ok: true,
      aviso: avisoTamanho(dimensoes?.largura ?? null, dimensoes?.altura ?? null),
      imagem: {
        nomeArquivo: entrada.nomeArquivo.trim() || 'imagem.svg',
        mime,
        base64: somenteBase64(entrada.base64),
        largura: dimensoes?.largura ?? null,
        altura: dimensoes?.altura ?? null,
      },
    }
  }
  return {
    ok: true,
    aviso: null,
    imagem: { nomeArquivo: entrada.nomeArquivo.trim() || 'foto.jpg', mime, base64: somenteBase64(entrada.base64), largura: null, altura: null },
  }
}

/** Decisão 23: PNG (de preferência transparente) ou SVG. JPG não entra na logo. */
export function validarLogo(entrada: EntradaArquivo) {
  return lerImagem(entrada, ['image/png', 'image/svg+xml'])
}

export function validarFoto(entrada: EntradaArquivo) {
  return lerImagem(entrada, ['image/png', 'image/jpeg'])
}

type LogoEscolha = Pick<LogoEmpresa, 'horizontal' | 'quadrada'> & Partial<Pick<LogoEmpresa, 'horizontalEscura' | 'quadradaEscura'>>

export function logoPara(lugar: LugarLogo, logo: LogoEscolha | null | undefined, variante: VarianteLogo = 'clara'): ImagemGuardada | null {
  if (!logo) return null
  const clara = lugar === 'cabecalho' ? (logo.horizontal ?? logo.quadrada) : (logo.quadrada ?? logo.horizontal)
  if (variante === 'clara') return clara
  const escura = lugar === 'cabecalho' ? (logo.horizontalEscura ?? logo.quadradaEscura) : (logo.quadradaEscura ?? logo.horizontalEscura)
  return escura ?? clara
}

export function descreverUsoLogo(logo: LogoEscolha): string {
  if (!logo.horizontal && !logo.quadrada && !logo.horizontalEscura && !logo.quadradaEscura) {
    return 'Sem logo enviada, o aplicativo usa a marca oficial: cinza e dourado no fundo claro, branco e dourado no fundo escuro.'
  }
  const lugar = logo.horizontal && logo.quadrada
    ? 'O cabeçalho usa a horizontal. O login usa a quadrada.'
    : logo.horizontal
      ? 'Cabeçalho e login usam a versão horizontal, porque a quadrada não foi enviada.'
      : 'Cabeçalho e login usam a versão quadrada, porque a horizontal não foi enviada.'
  const escura = logo.horizontalEscura || logo.quadradaEscura
    ? ' No fundo escuro, entra a versão branca enviada.'
    : ' No fundo escuro, usa a mesma logo, porque a versão branca não foi enviada.'
  return lugar + escura
}

/** Encaixa a imagem na caixa sem esticar nem cortar, deixando margem. */
export function caber(largura: number, altura: number, caixaLargura: number, caixaAltura: number, margem: number): { largura: number; altura: number } {
  const utilLargura = Math.max(1, caixaLargura - margem * 2)
  const utilAltura = Math.max(1, caixaAltura - margem * 2)
  const escala = Math.min(utilLargura / largura, utilAltura / altura)
  return { largura: Math.max(1, largura * escala), altura: Math.max(1, altura * escala) }
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  if (partes.length === 1) return partes[0]!.slice(0, 2).toLocaleUpperCase('pt-BR')
  const primeira = partes[0]?.[0] ?? ''
  const ultima = partes[partes.length - 1]?.[0] ?? ''
  return `${primeira}${ultima}`.toLocaleUpperCase('pt-BR')
}

export function podeAlterarFoto(usuario: Usuario, perfil: Perfil, base: BaseDados, alvoId: string): boolean {
  if (usuario.administradorGeral || perfil.acessoTotal) return true
  if (!usuario.ativo) return false
  if (usuario.id === alvoId) return true
  return pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'usuarios', 'lancar')
}
