import { ROTULO_SITUACAO_CONTRATO } from '@/domain/empreitadas'
import type { ContratoEmpreitada, SituacaoContrato } from '@/domain/tipos'
import { Etiqueta, type Tom } from '@/ui/lista'

export const TOM_DO_CONTRATO: Record<SituacaoContrato, Tom> = { aguardando: 'atencao', aprovado: 'bom', devolvido: 'ruim' }

/** A situação do contrato ("Concluída" no lugar de "Aprovado") e, ao lado, "Paga" quando não falta nada. */
export function EtiquetasDoContrato({ contrato, falta }: { contrato: ContratoEmpreitada; falta: number | null }) {
  const aprovado = contrato.situacao === 'aprovado'
  return (
    <>
      {aprovado && contrato.concluidaEm
        ? <Etiqueta texto="Concluída" tom="bom" />
        : <Etiqueta texto={ROTULO_SITUACAO_CONTRATO[contrato.situacao]} tom={TOM_DO_CONTRATO[contrato.situacao]} />}
      {aprovado && falta !== null && falta <= 0.004 ? <Etiqueta texto="Paga" tom="bom" /> : null}
    </>
  )
}
