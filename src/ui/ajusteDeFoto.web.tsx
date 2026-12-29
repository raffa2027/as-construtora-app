import { useEffect, useRef, useState } from 'react'
import { Modal, View } from 'react-native'
import { somenteBase64 } from '@/domain/imagens'
import { ajustarRecorte, arrastarRecorte, ladoDoRecorte, type Recorte } from '@/domain/recorte'
import type { PropsAjusteDeFoto } from '@/ui/ajusteDeFoto'
import { Botao, Faixa } from '@/ui/componentes'
import { tema } from '@/ui/tema'
import { Text } from '@/ui/texto'

export type { FotoEscolhida, PropsAjusteDeFoto } from '@/ui/ajusteDeFoto'

const LADO_SALVO = 512

/** Antes de salvar, a pessoa arrasta e amplia a foto dentro do círculo em que ela vai aparecer. */
export function AjusteDeFoto({ foto, onUsar, onCancelar }: PropsAjusteDeFoto) {
  return (
    <Modal visible={foto !== null} transparent animationType="fade" onRequestClose={onCancelar}>
      {foto ? <Ajuste key={foto.base64.length + foto.nomeArquivo} foto={foto} onUsar={onUsar} onCancelar={onCancelar} /> : null}
    </Modal>
  )
}

function Ajuste({ foto, onUsar, onCancelar }: PropsAjusteDeFoto & { foto: NonNullable<PropsAjusteDeFoto['foto']> }) {
  const [imagem, setImagem] = useState<HTMLImageElement | null>(null)
  const [recorte, setRecorte] = useState<Recorte>({ x: 0, y: 0, zoom: 1 })
  const [erro, setErro] = useState(false)
  const tela = useRef<HTMLCanvasElement | null>(null)
  const dedos = useRef(new Map<number, { x: number; y: number }>())
  const quadro = Math.min(300, Math.max(200, window.innerWidth - 72))

  useEffect(() => {
    const nova = new window.Image()
    nova.onload = () => {
      setImagem(nova)
      setRecorte({ x: nova.naturalWidth / 2, y: nova.naturalHeight / 2, zoom: 1 })
    }
    nova.onerror = () => setErro(true)
    nova.src = `data:${foto.mime || 'image/jpeg'};base64,${somenteBase64(foto.base64)}`
  }, [foto])

  function desenhar(destino: HTMLCanvasElement, lado: number) {
    const contexto = destino.getContext('2d')
    if (!contexto || !imagem) return
    destino.width = lado
    destino.height = lado
    // Fundo branco: a foto é salva em JPEG, que não tem transparência.
    contexto.fillStyle = '#FFFFFF'
    contexto.fillRect(0, 0, lado, lado)
    const corte = ladoDoRecorte(imagem.naturalWidth, imagem.naturalHeight, recorte.zoom)
    contexto.drawImage(imagem, recorte.x - corte / 2, recorte.y - corte / 2, corte, corte, 0, 0, lado, lado)
  }

  useEffect(() => {
    if (tela.current) desenhar(tela.current, quadro * 2)
  })

  const ampliar = (vezes: number) => {
    if (imagem) setRecorte((atual) => ajustarRecorte({ ...atual, zoom: atual.zoom * vezes }, imagem.naturalWidth, imagem.naturalHeight))
  }

  function mover(evento: React.PointerEvent) {
    const antes = dedos.current.get(evento.pointerId)
    if (!antes || !imagem) return
    const agora = { x: evento.clientX, y: evento.clientY }
    const outro = [...dedos.current].find(([id]) => id !== evento.pointerId)?.[1]
    dedos.current.set(evento.pointerId, agora)
    if (outro) {
      // Dois dedos: a distância entre eles amplia ou reduz.
      const distancia = Math.hypot(antes.x - outro.x, antes.y - outro.y)
      if (distancia > 0) ampliar(Math.hypot(agora.x - outro.x, agora.y - outro.y) / distancia)
      return
    }
    setRecorte((atual) => arrastarRecorte(atual, agora.x - antes.x, agora.y - antes.y, quadro, imagem.naturalWidth, imagem.naturalHeight))
  }

  const soltar = (evento: React.PointerEvent) => {
    dedos.current.delete(evento.pointerId)
  }

  function usar() {
    const saida = document.createElement('canvas')
    desenhar(saida, LADO_SALVO)
    const base64 = somenteBase64(saida.toDataURL('image/jpeg', 0.85))
    onUsar({ nomeArquivo: 'perfil.jpg', mime: 'image/jpeg', base64, tamanho: Math.floor(base64.length * 0.75) })
  }

  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <View style={{ backgroundColor: tema.branco, borderRadius: 16, padding: 16, gap: 12, width: quadro + 32 }}>
        <Text style={{ color: tema.tinta, fontSize: 17, fontWeight: '700' }}>Ajustar foto</Text>
        {erro ? <Faixa tom="erro" texto="Não foi possível abrir esta imagem. Escolha uma foto PNG ou JPG." /> : null}
        <div
          data-testid="ajuste-quadro"
          style={{ width: quadro, height: quadro, position: 'relative', overflow: 'hidden', touchAction: 'none', cursor: 'grab', borderRadius: 8 }}
          onPointerDown={(evento) => {
            evento.currentTarget.setPointerCapture(evento.pointerId)
            dedos.current.set(evento.pointerId, { x: evento.clientX, y: evento.clientY })
          }}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
          onWheel={(evento) => ampliar(evento.deltaY < 0 ? 1.08 : 1 / 1.08)}
        >
          <canvas ref={tela} style={{ width: quadro, height: quadro, display: 'block' }} />
          {/* O que fica fora do círculo aparece escurecido. */}
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', boxShadow: `0 0 0 ${quadro}px rgba(0,0,0,0.55)`, pointerEvents: 'none' }} />
        </div>
        <Text style={{ color: tema.apagado, fontSize: 13, textAlign: 'center' }}>Arraste para posicionar. Amplie com dois dedos ou pelos botões.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Botao rotulo="−" variante="secundario" onPress={() => ampliar(1 / 1.2)} testID="ajuste-menos" /></View>
          <View style={{ flex: 1 }}><Botao rotulo="+" variante="secundario" onPress={() => ampliar(1.2)} testID="ajuste-mais" /></View>
        </View>
        <Botao rotulo="Usar foto" desabilitado={!imagem} onPress={usar} testID="ajuste-usar" />
        <Botao rotulo="Cancelar" variante="fantasma" onPress={onCancelar} testID="ajuste-cancelar" />
      </View>
    </View>
  )
}
