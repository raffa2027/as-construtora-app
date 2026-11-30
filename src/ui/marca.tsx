import { Image, View } from 'react-native'
import { Text } from '@/ui/texto'
import { SvgXml } from 'react-native-svg'
import { useSessao } from '@/estado/sessao'
import { base64ParaTexto, caber, iniciais, logoPara, type LugarLogo } from '@/domain/imagens'
import type { ImagemGuardada, LogoEmpresa } from '@/domain/tipos'
import { tema } from '@/ui/tema'

export function QuadroLogo({
  imagem,
  largura,
  altura,
  margem = 6,
  fundo = 'transparent',
  clara = false,
}: {
  imagem: ImagemGuardada | null
  largura: number
  altura: number
  margem?: number
  fundo?: string
  clara?: boolean
}) {
  const internoL = Math.max(1, largura - margem * 2)
  const internoA = Math.max(1, altura - margem * 2)
  const encaixe = imagem?.largura && imagem.altura ? caber(imagem.largura, imagem.altura, largura, altura, margem) : { largura: internoL, altura: internoA }
  return (
    <View style={{ width: largura, height: altura, padding: margem, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
      {!imagem ? (
        <Text style={{ color: clara ? '#FFFFFF' : tema.primaria, fontWeight: '800', fontSize: Math.max(13, altura * 0.34) }}>A&S</Text>
      ) : imagem.mime === 'image/svg+xml' ? (
        <SvgXml xml={base64ParaTexto(imagem.base64) ?? '<svg xmlns="http://www.w3.org/2000/svg" />'} width={internoL} height={internoA} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <Image accessibilityLabel="Logo da empresa" source={{ uri: `data:${imagem.mime};base64,${imagem.base64}` }} resizeMode="contain" style={{ width: encaixe.largura, height: encaixe.altura }} />
      )}
    </View>
  )
}

export function Marca({
  lugar,
  altura,
  logo,
  clara = false,
}: {
  lugar: LugarLogo
  altura: number
  logo?: LogoEmpresa | null
  clara?: boolean
}) {
  const { base } = useSessao()
  const efetiva = logo === undefined ? base?.logo : logo
  const imagem = logoPara(lugar, efetiva)
  const largura = lugar === 'cabecalho' ? Math.round(altura * 3.4) : altura
  return <QuadroLogo imagem={imagem} largura={largura} altura={altura} clara={clara || lugar === 'cabecalho'} />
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
