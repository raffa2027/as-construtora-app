import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { custoDaObra, type CustoPorM2 } from '@/domain/custoDaObra'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { custoEmHtml } from '@/domain/relatorioCusto'
import type { GrupoDoResumo } from '@/domain/resumoDespesas'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Tela } from '@/ui/componentes'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { MenuLateral } from '@/ui/menuLateral'
import { entregarPdf } from '@/ui/pdf'
import { Quadro, Secao } from '@/ui/quadro'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

// Nas linhas o "R$" sai: os títulos dos quadros já dizem que é dinheiro.
const numero = (valor: number) => formatarMoeda(valor).replace(/R\$\s?/, '')
const valorDe = (grupo: GrupoDoResumo) => Math.round((grupo.pago + grupo.aPagar) * 100) / 100

/** Quanto a obra custou, ou já custou: sem nada de venda. Só o administrador. */
export function CustoDaObraTela({ obraId }: { obraId: string }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario, perfil } = formulario
  const [abertos, setAbertos] = useState<string[]>([])
  if (!base || !usuario || !perfil) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const obra = base.obras.find((item) => item.id === obraId)
  const custo = custoDaObra(base, obraId)
  if (!obra || !custo) return <Tela titulo="Custo da obra"><Faixa tom="erro" texto="Obra não encontrada." /></Tela>
  const gerarPdf = async () => {
    const html = custoEmHtml(base, obraId, hojeLocal())
    if (!html) return
    try { await entregarPdf(html, `Custo da obra - ${obra.nome}`) } catch (e) { formulario.setErro(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.') }
  }
  const alternar = (id: string) => setAbertos((lista) => (lista.includes(id) ? lista.filter((item) => item !== id) : [...lista, id]))
  const grupos = [...custo.grupos, ...(custo.grupoTerreno ? [custo.grupoTerreno] : [])]
  const temTerreno = custo.terreno > 0

  return (
    <Tela
      titulo="Custo da obra"
      tituloMenor
      subtitulo={semGritar(obra.nome)}
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}
      rodape={<Botao rotulo="Visualizar PDF" testID="pdf-custo-da-obra" onPress={() => void gerarPdf()} />}
    >
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="alerta" texto={formulario.erro} /> : null}
        <View style={[estilos.situacao, { backgroundColor: custo.concluida ? tema.sucesso : tema.andamentoEmDia }]}>
          <Text style={estilos.situacaoTexto}>{custo.concluida ? 'OBRA CONCLUÍDA · custo final' : 'OBRA AINDA EM ANDAMENTO'}</Text>
          {custo.concluida && obra.dataRealTermino ? <Text style={estilos.situacaoDetalhe}>{`em ${formatarDataIso(obra.dataRealTermino)}`}</Text> : null}
        </View>
        <Quadro titulo="Resumo">
          <View style={{ gap: 4 }}>
            {custo.grupos.length === 0 && !temTerreno ? <Text style={estilos.rotulo}>Nenhuma despesa lançada nesta obra.</Text> : null}
            {custo.grupos.map((grupo) => <Linha key={grupo.grupoId} rotulo={grupo.nome} valor={numero(valorDe(grupo))} />)}
            <Total rotulo="Sem o terreno" valor={custo.semTerreno} />
            {temTerreno ? (
              <>
                <Linha rotulo="Terreno" valor={`+ ${numero(custo.terreno)}`} />
                <Total rotulo="Com o terreno" valor={custo.comTerreno} />
              </>
            ) : null}
            {custo.posObra > 0 ? (
              <>
                <Linha rotulo="Pós-obra" valor={`+ ${numero(custo.posObra)}`} />
                <Total rotulo="Total com pós-obra" valor={custo.totalComPosObra} />
              </>
            ) : null}
            {custo.aPagar > 0 ? <Linha rotulo="Desse custo, ainda a pagar" valor={numero(custo.aPagar)} cor={tema.perigo} /> : null}
          </View>
        </Quadro>
        <Quadro titulo={custo.concluida ? 'Custo por m²' : 'Custo por m² (parcial)'}>
          <View>
            <View style={estilos.linhaM2}>
              <View style={estilos.colunaNome} />
              <Text style={estilos.cabecalho}>{temTerreno ? 'Sem terreno' : 'Custo'}</Text>
              {temTerreno ? <Text style={estilos.cabecalho}>Com terreno</Text> : null}
            </View>
            <MetroQuadrado nome="Construído" m2={custo.m2Construido} falta="Preencha a área total no cadastro da obra." temTerreno={temTerreno} />
            <MetroQuadrado nome="Privativo" m2={custo.m2Privativo} falta="Cadastre a área privativa de todas as unidades." temTerreno={temTerreno} />
          </View>
        </Quadro>
        {grupos.length > 0 ? <Text style={estilos.titulo}>Despesas por categoria</Text> : null}
        {grupos.map((grupo) => (
          <Secao key={grupo.grupoId} titulo={grupo.nome} detalhe={numero(valorDe(grupo))} aberta={abertos.includes(grupo.grupoId)} onAlternar={() => alternar(grupo.grupoId)}>
            <View style={{ gap: 4 }}>
              {grupo.categorias.map((item) => <Linha key={item.categoriaId} rotulo={item.nome} valor={numero(item.pago + item.aPagar)} />)}
            </View>
          </Secao>
        ))}
      </View>
    </Tela>
  )
}

function Linha({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <View style={estilos.linha}>
      <Text style={[estilos.rotulo, { flex: 1 }, cor ? { color: cor } : null]}>{rotulo}</Text>
      <Text style={[estilos.valor, cor ? { color: cor } : null]}>{valor}</Text>
    </View>
  )
}

function Total({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <View style={estilos.total}>
      <Text style={estilos.titulo}>{rotulo}</Text>
      <Text style={estilos.titulo}>{numero(valor)}</Text>
    </View>
  )
}

function MetroQuadrado({ nome, m2, falta, temTerreno }: { nome: string; m2: CustoPorM2 | null; falta: string; temTerreno: boolean }) {
  return (
    <View style={[estilos.linhaM2, estilos.separador]}>
      <View style={estilos.colunaNome}>
        <Text style={estilos.valor}>{nome}</Text>
        <Text style={estilos.rotulo}>{m2 ? `${formatarNumero(m2.area)} m²` : falta}</Text>
      </View>
      {m2 ? <Text style={estilos.celula} numberOfLines={1} adjustsFontSizeToFit>{numero(m2.sem)}</Text> : null}
      {m2 && temTerreno ? <Text style={estilos.celula} numberOfLines={1} adjustsFontSizeToFit>{numero(m2.com)}</Text> : null}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  situacao: { borderRadius: 4, paddingHorizontal: 10, paddingVertical: 8 },
  situacaoTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 13 },
  situacaoDetalhe: { ...tipografia.texto, color: tema.branco, fontSize: 12 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2, paddingHorizontal: 8 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  total: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: tema.fio, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 8 },
  linhaM2: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  separador: { borderTopWidth: 1, borderTopColor: tema.fio },
  colunaNome: { flex: 1.3 },
  cabecalho: { ...tipografia.texto, color: tema.apagado, fontSize: 11, flex: 1, textAlign: 'right' },
  celula: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, flex: 1, textAlign: 'right' },
}))
