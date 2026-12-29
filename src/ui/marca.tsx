import { Image, View } from 'react-native'
import { Text } from '@/ui/texto'
import { SvgXml } from 'react-native-svg'
import { useSessao } from '@/estado/sessao'
import { base64ParaTexto, caber, iniciais, logoPara, type LugarLogo, type VarianteLogo } from '@/domain/imagens'
import type { ImagemGuardada, LogoEmpresa } from '@/domain/tipos'
import { tema } from '@/ui/tema'

export function QuadroLogo({
  imagem,
  largura,
  altura,
  margem = 6,
  fundo = 'transparent',
}: {
  imagem: ImagemGuardada | null
  largura: number
  altura: number
  margem?: number
  fundo?: string
}) {
  const internoL = Math.max(1, largura - margem * 2)
  const internoA = Math.max(1, altura - margem * 2)
  const medidas = imagem?.largura && imagem.altura ? { largura: imagem.largura, altura: imagem.altura } : null
  const encaixe = medidas ? caber(medidas.largura, medidas.altura, largura, altura, margem) : { largura: internoL, altura: internoA }
  return (
    <View style={{ width: largura, height: altura, padding: margem, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
      {!imagem ? null : imagem.mime === 'image/svg+xml' ? (
        <SvgXml xml={base64ParaTexto(imagem.base64) ?? '<svg xmlns="http://www.w3.org/2000/svg" />'} width={internoL} height={internoA} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <Image
          accessibilityLabel="Logo da empresa"
          source={{ uri: `data:${imagem.mime};base64,${imagem.base64}` }}
          resizeMode="contain"
          style={{ width: encaixe.largura, height: encaixe.altura }}
        />
      )}
    </View>
  )
}

/** Lugar da logomarca enquanto nenhuma foi enviada. */
export function SemLogo({ tamanho, variante }: { tamanho: number; variante: VarianteLogo }) {
  const cor = variante === 'escura' ? tema.sobrePrimaria : tema.primaria
  return (
    <View accessibilityLabel="Sem logomarca" style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, borderWidth: tamanho > 60 ? 3 : 1.5, borderColor: cor, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: cor, fontWeight: '800', fontSize: Math.max(10, tamanho * 0.24) }}>LOGO</Text>
    </View>
  )
}

/** A marca da construtora. Sem logomarca enviada, fica um círculo escrito LOGO no lugar dela. */
export function Marca({
  lugar,
  altura,
  logo,
  variante,
}: {
  lugar: LugarLogo
  altura: number
  logo?: LogoEmpresa | null
  variante: VarianteLogo
}) {
  const { base, marcaLembrada } = useSessao()
  const imagem = logoPara(lugar, logo === undefined ? (base ?? marcaLembrada)?.logo : logo, variante)
  if (!imagem) return <SemLogo tamanho={lugar === 'cabecalho' ? altura : Math.round(altura * 0.8)} variante={variante} />
  const proporcao = imagem.largura && imagem.altura ? imagem.largura / imagem.altura : 1
  const largura = lugar === 'cabecalho' ? Math.round(altura * Math.min(proporcao, 3.4)) : altura
  return <QuadroLogo imagem={imagem} largura={largura} altura={altura} />
}

export function Avatar({ nome, foto, tamanho = 36 }: { nome: string; foto: ImagemGuardada | null; tamanho?: number }) {
  if (foto && foto.mime !== 'image/svg+xml') {
    return (
      <Image
        accessibilityLabel={`Foto de ${nome}`}
        source={{ uri: `data:${foto.mime};base64,${foto.base64}` }}
        resizeMode="cover"
        style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: tema.suave }}
      />
    )
  }
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: tema.suave, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: tema.primaria, fontWeight: '800', fontSize: Math.max(11, tamanho * 0.34) }}>{iniciais(nome)}</Text>
    </View>
  )
}
