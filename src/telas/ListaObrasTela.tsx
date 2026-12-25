import { semGritar } from '@/domain/nomes'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { avancoPrevisto, avancoTotal, lancamentosDaObra } from '@/domain/avanco'
import { formatarDataIso } from '@/domain/datas'
import { etapasDaObra } from '@/domain/etapas'
import { hojeLocal } from '@/telas/hoje'
import { obrasVisiveis, pode, podeCriarObra } from '@/domain/permissoes'
import { STATUS_EMPREENDIMENTO } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { Botao, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { CartaoObra, Filtros, STATUS_DA_OBRA } from '@/ui/lista'

export function ListaObras() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [filtro, setFiltro] = useState('')
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'ver')) return <SemPermissao />
  const todas = obrasVisiveis(base, usuario, perfil)
  const visiveis = todas.filter((obra) => !filtro || obra.status === filtro).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const verAvanco = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'ver')
  const opcoes = [
    { valor: '', nome: 'Todas', quantidade: todas.length },
    ...STATUS_EMPREENDIMENTO
      .map((status) => ({ valor: status as string, nome: STATUS_DA_OBRA[status].nome, quantidade: todas.filter((obra) => obra.status === status).length }))
      .filter((opcao) => opcao.quantidade > 0 || opcao.valor === filtro),
  ]

  return (
    <Tela
      titulo="Cadastro de obras"
      tituloMenor subtituloDiscreto compacto={false} filete
      subtitulo={`${todas.length} ${todas.length === 1 ? 'obra' : 'obras'}`}
      fixo={todas.length ? <Filtros opcoes={opcoes} valor={filtro} onChange={setFiltro} /> : undefined}
      rodape={podeCriarObra(usuario, perfil, base) ? <Botao rotulo="+ Nova obra" onPress={() => router.push('/obras/nova')} testID="nova-obra" /> : undefined}
    >
      {visiveis.length === 0 ? (
        <Vazio titulo={todas.length ? 'Nenhuma obra neste filtro' : 'Nenhuma obra'} texto={usuario.administradorGeral ? 'Toque em Nova obra para cadastrar.' : 'Peça ao administrador para vincular as obras em que você atua.'} />
      ) : null}
      {visiveis.map((obra) => {
        const ultimo = verAvanco ? lancamentosDaObra(base, obra.id)[0] : undefined
        return (
          <CartaoObra
            key={obra.id}
            nome={obra.nome}
            status={obra.status}
            local={[semGritar(obra.cidade), obra.uf].filter(Boolean).join(' · ') || 'Endereço ainda não informado'}
            executado={ultimo ? avancoTotal(etapasDaObra(base, obra.id), ultimo.percentuais) : null}
            previsto={avancoPrevisto(etapasDaObra(base, obra.id), hojeLocal())}
            rodape={obra.previsaoTermino ? `Término ${formatarDataIso(obra.previsaoTermino)}` : undefined}
            onPress={() => router.push(`/obras/${obra.id}`)}
          />
        )
      })}
    </Tela>
  )
}
