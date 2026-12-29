import { base64ParaBytes, bytesParaBase64, validarFoto, validarLogo } from '@/domain/imagens'
import type { BaseDados, ImagemGuardada, ImagemPronta } from '@/domain/tipos'
import { prefixoDoCliente } from '@/nuvem/pastaDoCliente'

type Configuracao = { url: string; chave: string }

function configuracao(): Configuracao | null {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/$/, '')
  const chave = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()
  if (!url || !chave) return null
  return { url, chave }
}

function sinal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms)
  const controle = new AbortController()
  setTimeout(() => controle.abort(), ms)
  return controle.signal
}

/** Token de quem fez login. Sem login, o Storage não responde. */
let token: string | null = null

export function definirTokenRemoto(novo: string | null): void {
  token = novo
}

/** Endereço do arquivo na pasta do cliente. Nulo quando não dá para saber qual é. */
async function endereco(cfg: Configuracao, caminho: string): Promise<string | null> {
  const prefixo = await prefixoDoCliente()
  return prefixo === null ? null : `${cfg.url}/storage/v1/object/as-obras/${prefixo}${caminho}`
}

function cabecalhos(cfg: Configuracao, mime?: string): Record<string, string> {
  return {
    apikey: cfg.chave,
    Authorization: `Bearer ${token ?? cfg.chave}`,
    ...(mime ? { 'Content-Type': mime, 'x-upsert': 'true' } : {}),
  }
}

async function enviar(cfg: Configuracao, caminho: string, imagem: ImagemGuardada): Promise<boolean> {
  const bytes = base64ParaBytes(imagem.base64)
  if (!bytes) return false
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  const destino = await endereco(cfg, caminho)
  if (!destino) return false
  try {
    const resposta = await fetch(destino, {
      method: 'POST',
      headers: cabecalhos(cfg, imagem.mime),
      body: new Blob([buffer]),
      signal: sinal(4000),
    })
    return resposta.ok
  } catch {
    return false
  }
}

async function apagar(cfg: Configuracao, caminho: string): Promise<boolean> {
  const destino = await endereco(cfg, caminho)
  if (!destino) return false
  try {
    const resposta = await fetch(destino, {
      method: 'DELETE',
      headers: cabecalhos(cfg),
      signal: sinal(4000),
    })
    return resposta.ok || resposta.status === 404
  } catch {
    return false
  }
}

async function baixar(cfg: Configuracao, caminho: string, nome: string): Promise<ImagemPronta | null> {
  const origem = await endereco(cfg, caminho)
  if (!origem) return null
  try {
    const resposta = await fetch(origem, {
      headers: cabecalhos(cfg),
      // Sem cópia guardada pelo navegador: um arquivo trocado tem o mesmo endereço.
      cache: 'no-store',
      signal: sinal(4000),
    })
    if (!resposta.ok) return null
    const bytes = new Uint8Array(await resposta.arrayBuffer())
    if (bytes.length === 0) return null
    const mime = (resposta.headers.get('content-type') ?? '').split(';')[0] ?? ''
    const validada = (caminho.startsWith('usuarios/') ? validarFoto : validarLogo)({
      nomeArquivo: nome,
      mime,
      base64: bytesParaBase64(bytes),
      tamanho: bytes.length,
    })
    return validada.ok ? validada.imagem : null
  } catch {
    return null
  }
}

async function slot(
  cfg: Configuracao,
  imagem: ImagemGuardada | null,
  apagarSlot: boolean,
  caminho: string,
  nome: string,
  agora: string,
  buscar: boolean,
): Promise<{ imagem: ImagemGuardada | null; apagar: boolean }> {
  if (imagem && !imagem.sincronizadaEm) {
    const ok = await enviar(cfg, caminho, imagem)
    return ok ? { imagem: { ...imagem, sincronizadaEm: agora }, apagar: false } : { imagem, apagar: false }
  }
  if (!imagem && apagarSlot) {
    const ok = await apagar(cfg, caminho)
    return { imagem: null, apagar: !ok }
  }
  if (!imagem && !apagarSlot) {
    if (!buscar) return { imagem: null, apagar: false }
    const remota = await baixar(cfg, caminho, nome)
    if (!remota) return { imagem: null, apagar: false }
    return { imagem: { ...remota, atualizadaEm: agora, sincronizadaEm: agora }, apagar: false }
  }
  return { imagem, apagar: apagarSlot }
}

/**
 * A tela lê o cache local. Esta função replica logo e fotos no Storage quando o Supabase está configurado.
 * Com `buscar` falso (ao salvar), só envia e apaga o que mudou aqui: procurar o que falta, a cada gravação, atrasava tudo.
 */
export async function sincronizarImagens(base: BaseDados, { buscar = true }: { buscar?: boolean } = {}): Promise<BaseDados> {
  const cfg = configuracao()
  if (!cfg || !token) return base
  const agora = new Date().toISOString()
  const logo = (imagem: ImagemGuardada | null, apagarLogo: boolean, nome: string) => slot(cfg, imagem, apagarLogo, `empresa/${nome}`, nome, agora, buscar)
  const [horizontal, quadrada, horizontalEscura, quadradaEscura, usuarios] = await Promise.all([
    logo(base.logo.horizontal, base.logo.apagarHorizontal, 'logo-horizontal'),
    logo(base.logo.quadrada, base.logo.apagarQuadrada, 'logo-quadrada'),
    logo(base.logo.horizontalEscura, base.logo.apagarHorizontalEscura, 'logo-horizontal-escura'),
    logo(base.logo.quadradaEscura, base.logo.apagarQuadradaEscura, 'logo-quadrada-escura'),
    Promise.all(base.usuarios.map(async (usuario) => {
      const foto = await slot(cfg, usuario.foto, usuario.apagarFoto, `usuarios/${usuario.id}/foto`, 'foto', agora, buscar)
      return { ...usuario, foto: foto.imagem, apagarFoto: foto.apagar }
    })),
  ])
  return {
    ...base,
    logo: {
      horizontal: horizontal.imagem,
      quadrada: quadrada.imagem,
      horizontalEscura: horizontalEscura.imagem,
      quadradaEscura: quadradaEscura.imagem,
      apagarHorizontal: horizontal.apagar,
      apagarQuadrada: quadrada.apagar,
      apagarHorizontalEscura: horizontalEscura.apagar,
      apagarQuadradaEscura: quadradaEscura.apagar,
    },
    usuarios,
  }
}
