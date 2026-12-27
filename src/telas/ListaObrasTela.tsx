import { semGritar } from '@/domain/nomes'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { avancoPrevisto, avancoTotal, lancamentosDaObra } from '@/domain/avanco'
import { formatarDataIso } from '@/domain/datas'
import { etapasDaObra } from '@/domain/etapas'
import { hojeLocal } from '@/telas/hoje'
import { obrasVisiveis, pode, podeCriarObra } from '@/domain/permissoes'
import { obraConcluida, STATUS_EMPREENDIMENTO } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { useNomeDaEmpresaEscolhida, useObrasDaEmpresa } from '@/telas/SeletorDeEmpresa'
import { Botao, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { ficha } from '@/ui/ficha'
import { Etiqueta, STATUS_DA_OBRA } from '@/ui/lista'
import { Anel, QuadroDoPainel } from '@/ui/painelDaObra'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

export function ListaObras() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [filtro, setFiltro] = useState('')
  const empresa = useNomeDaEmpresaEscolhida()
  const todas = useObrasDaEmpresa(usuario, base && usuario && perfil ? obrasVisiveis(base, usuario, perfil) : [])
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'ver')) return <SemPermissao />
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
      subtitulo={[empresa, `${todas.length} ${todas.length === 1 ? 'obra' : 'obras'}`].filter(Boolean).join(' · ')}
      fixo={todas.length ? (
        <View style={estilos.faixa}>
          {opcoes.map((opcao, indice) => (
            <Pressable key={opcao.valor} accessibilityRole="button" accessibilityState={{ selected: filtro === opcao.valor }} onPress={() => setFiltro(opcao.valor)} style={[estilos.opcao, indice > 0 && estilos.divisa, filtro === opcao.valor && estilos.marcada]}>
              <Text numberOfLines={1} style={[estilos.opcaoTexto, filtro === opcao.valor && { color: tema.sobrePrimaria }]}>{`${opcao.nome} ${opcao.quantidade}`}</Text>
            </Pressable>
          ))}
        </View>
      ) : undefined}
      rodape={podeCriarObra(usuario, perfil, base) ? <Botao rotulo="+ Nova obra" onPress={() => router.push('/obras/nova')} testID="nova-obra" /> : undefined}
    >
      {visiveis.length === 0 ? (
        <Vazio titulo={todas.length ? 'Nenhuma obra neste filtro' : 'Nenhuma obra'} texto={usuario.administradorGeral ? 'Toque em Nova obra para cadastrar.' : 'Peça ao administrador para vincular as obras em que você atua.'} />
      ) : null}
      <View style={{ gap: 8 }}>
        {visiveis.map((obra) => {
          const etapas = etapasDaObra(base, obra.id)
          const ultimo = verAvanco ? lancamentosDaObra(base, obra.id)[0] : undefined
          const concluida = obraConcluida(obra)
          const termino = concluida
            ? (obra.dataRealTermino ? `concluída em ${formatarDataIso(obra.dataRealTermino)}` : '')
            : (obra.previsaoTermino ? `término ${formatarDataIso(obra.previsaoTermino)}` : '')
          return (
            <QuadroDoPainel key={obra.id} rotulo={`${obra.nome}, ${STATUS_DA_OBRA[obra.status].nome}`} testID={`obra-${obra.id}`} onPress={() => router.push(`/obras/${obra.id}`)} style={estilos.cartao}>
              {verAvanco ? <Anel valor={ultimo ? avancoTotal(etapas, ultimo.percentuais) : 0} previsto={concluida ? null : avancoPrevisto(etapas, hojeLocal())} tamanho={60} /> : null}
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={estilos.nome}>{semGritar(obra.nome)}</Text>
                <Text style={ficha.detalhe}>{[[semGritar(obra.cidade), obra.uf].filter(Boolean).join(' · ') || 'Endereço ainda não informado', termino].filter(Boolean).join(' · ')}</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}><Etiqueta texto={STATUS_DA_OBRA[obra.status].nome} tom={STATUS_DA_OBRA[obra.status].tom} />{obra.speBaixadaEm ? <Etiqueta texto="SPE baixada" tom="atencao" /> : null}</View>
              </View>
            </QuadroDoPainel>
          )
        })}
      </View>
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  faixa: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  opcao: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  divisa: { borderLeftWidth: 1, borderLeftColor: tema.primaria },
  marcada: { backgroundColor: tema.primaria },
  opcaoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  cartao: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
}))
