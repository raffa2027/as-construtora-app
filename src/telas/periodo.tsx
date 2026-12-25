import { estilosDoTema } from '@/ui/estilosDoTema'
import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso, interpretarData } from '@/domain/datas'
import { CampoData } from '@/ui/componentes'
import { Filtros } from '@/ui/lista'

export type AtalhoDePeriodo = 'ano' | 'passado' | 'outro' | 'tudo'

function datasDoAtalho(atalho: AtalhoDePeriodo, hoje: string): { de: string; ate: string } {
  const ano = Number(hoje.slice(0, 4))
  if (atalho === 'ano') return { de: `${ano}-01-01`, ate: `${ano}-12-31` }
  if (atalho === 'passado') return { de: `${ano - 1}-01-01`, ate: `${ano - 1}-12-31` }
  return { de: '', ate: '' }
}

/** Primeiro e último dia de um mês (aaaa-mm). */
export function limitesDoMes(mes: string): { de: string; ate: string } {
  const ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate()
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, '0')}` }
}

/** Período das telas de contas: um atalho (este ano, ano passado, tudo) ou duas datas escolhidas, para a lista não acumular com o tempo. */
export function usePeriodo(hoje: string, inicial: 'ano' | 'passado' | 'tudo' = 'ano') {
  const comeco = datasDoAtalho(inicial, hoje)
  const [atalho, setAtalho] = useState<AtalhoDePeriodo>(inicial)
  const [de, setDe] = useState(comeco.de ? formatarDataIso(comeco.de) : '')
  const [ate, setAte] = useState(comeco.ate ? formatarDataIso(comeco.ate) : '')
  const dataDe = interpretarData(de)
  const dataAte = interpretarData(ate)
  const deIso = typeof dataDe === 'string' ? dataDe : ''
  const ateIso = typeof dataAte === 'string' ? dataAte : ''
  function escolher(proximo: AtalhoDePeriodo) {
    setAtalho(proximo)
    if (proximo === 'outro') return
    const datas = datasDoAtalho(proximo, hoje)
    setDe(datas.de ? formatarDataIso(datas.de) : '')
    setAte(datas.ate ? formatarDataIso(datas.ate) : '')
  }
  return {
    inicial, atalho, de, ate, deIso, ateIso, escolher,
    /** Põe um período de datas (aaaa-mm-dd), como o de um mês escolhido no resumo. */
    definir: (inicio: string, fim: string) => { setAtalho('outro'); setDe(inicio ? formatarDataIso(inicio) : ''); setAte(fim ? formatarDataIso(fim) : '') },
    limitado: Boolean(deIso || ateIso),
    mudarDe: (valor: string) => { setDe(valor); setAtalho('outro') },
    mudarAte: (valor: string) => { setAte(valor); setAtalho('outro') },
    /** A data (aaaa-mm-dd) está dentro do período? Sem data, só vale quando o período não tem limite. */
    dentro: (data: string) => (data ? (!deIso || data >= deIso) && (!ateIso || data <= ateIso) : !deIso && !ateIso),
  }
}

export type Periodo = ReturnType<typeof usePeriodo>

export function FiltroDePeriodo({ periodo }: { periodo: Periodo }) {
  return (
    <View style={{ gap: 8 }}>
      <Filtros
        valor={periodo.atalho}
        onChange={(valor) => periodo.escolher(valor as AtalhoDePeriodo)}
        opcoes={[
          ...(periodo.inicial === 'tudo' ? [{ valor: 'tudo', nome: 'Tudo' }] : []),
          { valor: 'ano', nome: 'Este ano' }, { valor: 'passado', nome: 'Ano passado' },
          ...(periodo.atalho === 'outro' ? [{ valor: 'outro', nome: 'Período escolhido' }] : []),
        ]}
      />
      <View style={estilos.linha}>
        <View style={{ flex: 1, flexBasis: 0 }}><CampoData dica="" rotulo="De" valor={periodo.de} onChange={periodo.mudarDe} /></View>
        <View style={{ flex: 1, flexBasis: 0 }}><CampoData dica="" rotulo="Até" valor={periodo.ate} onChange={periodo.mudarAte} /></View>
      </View>
    </View>
  )
}

const estilos = estilosDoTema(() => ({ linha: { flexDirection: 'row', gap: 8 } }))
