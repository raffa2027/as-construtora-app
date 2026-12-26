import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { materiaisPorTipo, precoMedio, textoDaQuantidade, type TipoNoRelatorio } from '@/domain/materiaisPorTipo'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { materiaisEmHtml } from '@/domain/relatorioMateriais'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { MenuLateral } from '@/ui/menuLateral'
import { entregarPdf } from '@/ui/pdf'
import { Secao } from '@/ui/quadro'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** Quanto de cada tipo de material chegou na obra e quanto custou. Só o administrador. */
export function MateriaisPorTipoTela({ obraId }: { obraId: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario, perfil } = formulario
  const [abertos, setAbertos] = useState<string[]>([])
  if (!base || !usuario || !perfil) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Materiais por tipo"><Faixa tom="erro" texto="Obra não encontrada." /></Tela>
  const { tipos, avulso, total } = materiaisPorTipo(base, obraId)
  const alternar = (chave: string) => setAbertos((lista) => (lista.includes(chave) ? lista.filter((item) => item !== chave) : [...lista, chave]))
  const gerarPdf = async () => {
    const html = materiaisEmHtml(base, obraId, hojeLocal())
    if (!html) return
    try { await entregarPdf(html, `Materiais por tipo - ${obra.nome}`) } catch (e) { formulario.setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.') }
  }
  const resumoDe = (tipo: TipoNoRelatorio) => {
    const quantidades = tipo.quantidades.map((q) => textoDaQuantidade(q.quantidade, q.unidade)).join(' · ')
    const unica = tipo.quantidades.length === 1 ? tipo.quantidades[0]! : null
    return `${formatarNumero(tipo.valor)}  ·  ${quantidades}${unica ? ` · média ${formatarNumero(precoMedio(unica.valor, unica.quantidade))}` : ''}`
  }

  return (
    <Tela
      titulo="Materiais por tipo"
      tituloMenor
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
      rodape={<Botao rotulo="Visualizar PDF" testID="pdf-materiais-por-tipo" onPress={() => void gerarPdf()} />}
    >
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="alerta" texto={formulario.erro} /> : null}
        <View style={estilos.total}>
          <Text style={estilos.titulo}>Total recebido</Text>
          <Text style={estilos.titulo}>{formatarNumero(total)}</Text>
        </View>
        {tipos.length === 0 && avulso.valor === 0 ? <Faixa texto="Nenhum material recebido nesta obra." /> : null}
        {tipos.map((tipo) => (
          <Secao key={tipo.chave} titulo={tipo.nome} detalhe={resumoDe(tipo)} embaixo aberta={abertos.includes(tipo.chave)} onAlternar={() => alternar(tipo.chave)}>
            {tipo.materiais.map((material) => (
              <View key={material.chave} style={{ gap: 4 }}>
                <Linha titulo={material.nome} detalhe={`${textoDaQuantidade(material.quantidade, material.unidade)} · média ${formatarNumero(precoMedio(material.valor, material.quantidade))}`} valor={material.valor} forte />
                {material.compras.map((compra) => (
                  <Linha key={compra.chave} titulo={`${formatarDataIso(compra.data)} · ${compra.descricao}`} detalhe={textoDaQuantidade(compra.quantidade, compra.unidade)} valor={compra.valor} />
                ))}
              </View>
            ))}
          </Secao>
        ))}
        {avulso.valor > 0 ? (
          <Secao titulo="Sem detalhamento (material avulso)" detalhe={formatarNumero(avulso.valor)} embaixo aberta={abertos.includes('avulso')} onAlternar={() => alternar('avulso')}>
            {avulso.itens.map((item) => <Linha key={item.chave} titulo={item.descricao} detalhe={formatarDataIso(item.data)} valor={item.valor} />)}
          </Secao>
        ) : null}
      </View>
    </Tela>
  )
}

function Linha({ titulo, detalhe, valor, forte }: { titulo: string; detalhe: string; valor: number; forte?: boolean }) {
  return (
    <View style={[estilos.linha, !forte && { paddingLeft: 12 }]}>
      <View style={{ flex: 1 }}>
        <Text style={forte ? estilos.nome : estilos.detalhe}>{titulo}</Text>
        <Text style={estilos.detalhe}>{detalhe}</Text>
      </View>
      <Text style={forte ? estilos.nome : estilos.detalhe}>{formatarNumero(valor)}</Text>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  total: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: tema.fio, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
}))
