import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { avancoTotal, lancamentosDaObra } from '@/domain/avanco'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { etapasDaObra } from '@/domain/etapas'
import { obrasVisiveis, pode, podeCriarObra } from '@/domain/permissoes'
import { STATUS_EMPREENDIMENTO, type Obra, type StatusEmpreendimento } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { Botao, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const STATUS: Record<StatusEmpreendimento, { nome: string; texto: string; fundo: string }> = {
  'EM PLANEJAMENTO': { nome: 'Planejamento', texto: tema.info, fundo: tema.infoFundo },
  'EM EXECUÇÃO': { nome: 'Execução', texto: tema.sucesso, fundo: tema.sucessoFundo },
  PARALISADA: { nome: 'Paralisada', texto: tema.perigo, fundo: tema.perigoFundo },
  'OBRA CONCLUÍDA': { nome: 'Concluída', texto: tema.alerta, fundo: tema.alertaFundo },
  'EMPREENDIMENTO FINALIZADO': { nome: 'Finalizada', texto: tema.tinta, fundo: tema.suave },
}

export function ListaObras() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [filtro, setFiltro] = useState<StatusEmpreendimento | null>(null)
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'ver')) return <SemPermissao />
  const todas = obrasVisiveis(base, usuario, perfil)
  const visiveis = todas.filter((obra) => !filtro || obra.status === filtro).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const quantas = (status: StatusEmpreendimento) => todas.filter((obra) => obra.status === status).length
  const verAvanco = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'avanco', 'ver')

  function avanco(obra: Obra): number | null {
    const ultimo = verAvanco ? lancamentosDaObra(base!, obra.id)[0] : undefined
    return ultimo ? avancoTotal(etapasDaObra(base!, obra.id), ultimo.percentuais) : null
  }

  return (
    <Tela
      titulo="Cadastro de obras"
      subtitulo={`${todas.length} ${todas.length === 1 ? 'obra' : 'obras'}`}
      fixo={todas.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.filtros}>
          <Filtro nome="Todas" quantidade={todas.length} marcado={!filtro} onPress={() => setFiltro(null)} />
          {STATUS_EMPREENDIMENTO.filter((status) => quantas(status) > 0 || status === filtro).map((status) => (
            <Filtro key={status} nome={STATUS[status].nome} quantidade={quantas(status)} marcado={filtro === status} onPress={() => setFiltro(status)} />
          ))}
        </ScrollView>
      ) : undefined}
      rodape={podeCriarObra(usuario, perfil, base) ? <Botao rotulo="+ Nova obra" onPress={() => router.push('/obras/nova')} testID="nova-obra" /> : undefined}
    >
      {visiveis.length === 0 ? (
        <Vazio titulo={todas.length ? 'Nenhuma obra neste filtro' : 'Nenhuma obra'} texto={usuario.administradorGeral ? 'Toque em Nova obra para cadastrar.' : 'Peça ao administrador para vincular as obras em que você atua.'} />
      ) : null}
      {visiveis.map((obra) => {
        const executado = avanco(obra)
        const local = [obra.cidade, obra.uf].filter(Boolean).join(' · ')
        return (
          <Pressable
            key={obra.id}
            accessibilityRole="button"
            accessibilityLabel={`${obra.nome}, ${STATUS[obra.status].nome}`}
            onPress={() => router.push(`/obras/${obra.id}`)}
            style={({ pressed }) => [estilos.cartao, pressed && { opacity: 0.7 }]}
          >
            <View style={estilos.linha}>
              <Text style={estilos.nome} numberOfLines={2}>{obra.nome}</Text>
              <View style={[estilos.etiqueta, { backgroundColor: STATUS[obra.status].fundo }]}>
                <Text style={[estilos.etiquetaTexto, { color: STATUS[obra.status].texto }]}>{STATUS[obra.status].nome}</Text>
              </View>
            </View>
            <Text style={estilos.detalhe}>{local || 'Endereço ainda não informado'}</Text>
            {executado === null ? null : (
              <View style={estilos.linha}>
                <View style={estilos.trilho}>
                  <View style={[estilos.preenchido, { width: `${Math.min(100, executado)}%` }]} />
                </View>
                <Text style={estilos.percentual}>{formatarNumero(executado)}%</Text>
              </View>
            )}
            {obra.previsaoTermino ? <Text style={estilos.detalhe}>Previsão de término {formatarDataIso(obra.previsaoTermino)}</Text> : null}
          </Pressable>
        )
      })}
    </Tela>
  )
}

function Filtro({ nome, quantidade, marcado, onPress }: { nome: string; quantidade: number; marcado: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: marcado }}
      accessibilityLabel={`${nome}, ${quantidade}`}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={[estilos.filtro, marcado && estilos.filtroMarcado]}
    >
      <Text style={[estilos.filtroTexto, marcado && { color: tema.sobrePrimaria }]}>{nome} {quantidade}</Text>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  filtros: { gap: 8 },
  filtro: { height: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco },
  filtroMarcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  filtroTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 14, gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 17, flex: 1 },
  etiqueta: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  etiquetaTexto: { ...tipografia.titulo, fontSize: 12 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  trilho: { flex: 1, height: 8, borderRadius: 4, backgroundColor: tema.suave },
  preenchido: { height: 8, borderRadius: 4, backgroundColor: tema.primaria },
  percentual: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
})
