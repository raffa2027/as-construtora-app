import { Image, View, type ImageSourcePropType } from 'react-native'
import { Text } from '@/ui/texto'
import { SvgXml } from 'react-native-svg'
import { useSessao } from '@/estado/sessao'
import { base64ParaTexto, caber, iniciais, logoPara, type LugarLogo, type VarianteLogo } from '@/domain/imagens'
import type { ImagemGuardada, LogoEmpresa } from '@/domain/tipos'
import { tema } from '@/ui/tema'

/** PNGs oficiais transparentes. Fundo claro: cinza e dourado. Fundo escuro: branco e dourado. */
export const marcaOficial: Record<VarianteLogo, Record<LugarLogo, { fonte: ImageSourcePropType; largura: number; altura: number }>> = {
  clara: {
    cabecalho: { fonte: require('../../assets/marca/monograma.png'), largura: 503, altura: 453 },
    login: { fonte: require('../../assets/marca/logo-oficial.png'), largura: 773, altura: 597 },
  },
  escura: {
    cabecalho: { fonte: require('../../assets/marca/monograma-escuro.png'), largura: 503, altura: 453 },
    login: { fonte: require('../../assets/marca/logo-oficial-escura.png'), largura: 773, altura: 597 },
  },
}

export function QuadroLogo({
  imagem,
  largura,
  altura,
  margem = 6,
  fundo = 'transparent',
  clara = false,
  padrao = null,
  variante = 'clara',
}: {
  imagem: ImagemGuardada | null
  largura: number
  altura: number
  margem?: number
  fundo?: string
  clara?: boolean
  padrao?: LugarLogo | null
  variante?: VarianteLogo
}) {
  const internoL = Math.max(1, largura - margem * 2)
  const internoA = Math.max(1, altura - margem * 2)
  const oficial = !imagem && padrao ? marcaOficial[variante][padrao] : null
  const medidas = imagem?.largura && imagem.altura ? { largura: imagem.largura, altura: imagem.altura } : oficial
  const encaixe = medidas ? caber(medidas.largura, medidas.altura, largura, altura, margem) : { largura: internoL, altura: internoA }
  return (
    <View style={{ width: largura, height: altura, padding: margem, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
      {!imagem && !oficial ? (
        <Text style={{ color: clara ? tema.sobrePrimaria : tema.primaria, fontWeight: '800', fontSize: Math.max(13, altura * 0.34) }}>A&S</Text>
      ) : imagem?.mime === 'image/svg+xml' ? (
        <SvgXml xml={base64ParaTexto(imagem.base64) ?? '<svg xmlns="http://www.w3.org/2000/svg" />'} width={internoL} height={internoA} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <Image
          accessibilityLabel="Logo da empresa"
          source={imagem ? { uri: `data:${imagem.mime};base64,${imagem.base64}` } : oficial!.fonte}
          resizeMode="contain"
          style={{ width: encaixe.largura, height: encaixe.altura }}
        />
      )}
    </View>
  )
}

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
  const { base } = useSessao()
  const efetiva = logo === undefined ? base?.logo : logo
  const imagem = logoPara(lugar, efetiva, variante)
  const oficial = marcaOficial[variante][lugar]
  const proporcao = imagem?.largura && imagem.altura ? imagem.largura / imagem.altura : oficial.largura / oficial.altura
  const largura = lugar === 'cabecalho' ? Math.round(altura * Math.min(proporcao, 3.4)) : altura
  return <QuadroLogo imagem={imagem} largura={largura} altura={altura} clara={variante === 'escura'} padrao={imagem ? null : lugar} variante={variante} />
}

export function Avatar({ nome, foto, tamanho = 36, raio = tamanho / 2, escuro }: { nome: string; foto: ImagemGuardada | null; tamanho?: number; raio?: number; /** Fundo preto, para o grupo. */ escuro?: boolean }) {
  if (foto && foto.mime !== 'image/svg+xml') {
    return (
      <Image
        accessibilityLabel={`Foto de ${nome}`}
        source={{ uri: `data:${foto.mime};base64,${foto.base64}` }}
        resizeMode="cover"
        style={{ width: tamanho, height: tamanho, borderRadius: raio, backgroundColor: tema.suave }}
      />
    )
  }
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: raio, backgroundColor: escuro ? tema.tinta : tema.suave, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: escuro ? tema.branco : tema.primaria, fontWeight: '800', fontSize: Math.max(11, tamanho * 0.34) }}>{iniciais(nome)}</Text>
    </View>
  )
}
