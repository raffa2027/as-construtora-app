import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarMoeda } from '@/domain/datas'
import type { ModoComposicao } from '@/domain/tipos'
import { nuvemLigada } from '@/nuvem/cliente'
import { buscarItens, listarMeses, mesEmUso, type ClasseDeInsumo, type ResultadoDeBusca } from '@/nuvem/sinapi'
import { Campo, Faixa } from '@/ui/componentes'
import { Filtros } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

type Tipo = 'todos' | 'composicao' | 'insumo'

function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split('-')
  return `${numero}/${ano}`
}

function BotaoPequeno({ rotulo, onPress, destaque }: { rotulo: string; onPress: () => void; destaque?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} onPress={onPress} style={({ pressed }) => [estilos.botao, destaque && estilos.botaoDestaque, pressed && { opacity: 0.7 }]}>
      <Text style={[estilos.botaoTexto, destaque && { color: tema.sobrePrimaria }]}>{rotulo}</Text>
    </Pressable>
  )
}

/**
 * Busca na tabela SINAPI do mês em uso. Cada resultado vira uma linha do orçamento ao tocar em Adicionar.
 * A composição tem dois botões: só o material (padrão) ou inteira, com mão de obra.
 */
export function BuscaSinapi({ onAdicionar }: { onAdicionar: (dados: ResultadoDeBusca, mes: string, modo: ModoComposicao) => string | null }) {
  const [mes, setMes] = useState<string | null | undefined>(nuvemLigada ? undefined : null)
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<Tipo>('todos')
  const [classe, setClasse] = useState<ClasseDeInsumo | null>(null)
  const [resultado, setResultado] = useState<{ chave: string; itens: ResultadoDeBusca[] } | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    if (!nuvemLigada) return
    let ativo = true
    listarMeses()
      .then((lista) => { if (ativo) setMes(mesEmUso(lista)?.mes ?? null) })
      .catch((falha: unknown) => { if (ativo) { setErro(falha instanceof Error ? falha.message : 'Não foi possível consultar a tabela SINAPI.'); setMes(null) } })
    return () => { ativo = false }
  }, [])

  const palavras = texto.trim()
  const classeAtiva = tipo === 'insumo' ? classe : null
  const chave = `${mes}|${tipo}|${classeAtiva}|${palavras}`

  // Espera a pessoa parar de digitar e descarta resposta velha, para não empilhar consultas.
  useEffect(() => {
    if (!mes || palavras.length < 3) return
    let ativo = true
    const espera = setTimeout(() => {
      setBuscando(true)
      setErro(null)
      buscarItens(mes, palavras, tipo, 30, classeAtiva)
        .then((itens) => { if (ativo) setResultado({ chave, itens }) })
        .catch((falha: unknown) => { if (ativo) setErro(falha instanceof Error ? falha.message : 'A busca não respondeu.') })
        .finally(() => { if (ativo) setBuscando(false) })
    }, 250)
    return () => { ativo = false; clearTimeout(espera) }
  }, [mes, palavras, tipo, classeAtiva, chave])

  const achados = resultado && resultado.chave === chave ? resultado.itens : null

  if (!nuvemLigada) return <Faixa tom="alerta" texto="A busca na SINAPI precisa de internet e da conta da empresa." />
  if (mes === undefined) return <Text style={estilos.detalhe}>Carregando a tabela SINAPI…</Text>
  if (mes === null) return <Faixa tom="alerta" texto={erro ?? 'A tabela SINAPI ainda não foi importada. O administrador importa em Tabela SINAPI, no menu.'} />

  function adicionar(item: ResultadoDeBusca, modo: ModoComposicao) {
    const problema = onAdicionar(item, mes as string, modo)
    if (problema) {
      setAviso(problema)
      return
    }
    // Adicionado: a lista de resultados some e a busca fica limpa para o próximo item.
    setTexto('')
    setResultado(null)
    setAviso(`Adicionado: ${item.descricao.slice(0, 60)}. Informe a quantidade na lista abaixo.`)
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={estilos.detalhe}>Tabela SINAPI de {nomeDoMes(mes)} · Goiás, com desoneração</Text>
      <Campo rotulo="Buscar item" valor={texto} onChange={(valor) => { setTexto(valor); setAviso(null) }} dica="Mínimo de 3 letras. Palavras em qualquer ordem." />
      <Filtros
        opcoes={[{ valor: 'todos', nome: 'Todos' }, { valor: 'composicao', nome: 'Composições' }, { valor: 'insumo', nome: 'Insumos' }]}
        valor={tipo}
        onChange={(valor) => setTipo(valor as Tipo)}
      />
      {tipo === 'insumo' ? (
        <Filtros
          opcoes={[{ valor: 'todas', nome: 'Todas as classes' }, { valor: 'material', nome: 'Material' }, { valor: 'mao_de_obra', nome: 'Mão de obra' }, { valor: 'equipamento', nome: 'Equipamento' }]}
          valor={classe ?? 'todas'}
          onChange={(valor) => setClasse(valor === 'todas' ? null : (valor as ClasseDeInsumo))}
        />
      ) : null}
      {tipo === 'todos' ? <Text style={estilos.detalhe}>Em Todos aparecem também itens raros, como serviços e encargos.</Text> : null}
      {erro ? <Faixa tom="erro" texto={`A busca não respondeu: ${erro}`} /> : null}
      {aviso ? <Faixa tom="info" texto={aviso} /> : null}
      {buscando ? <Text style={estilos.detalhe}>Buscando…</Text> : null}
      {achados && achados.length === 0 ? <Text style={estilos.detalhe}>Nada encontrado.</Text> : null}
      {achados?.map((item) => (
        <View key={`${item.tipo}-${item.codigo}`} style={estilos.resultado}>
          <Text style={estilos.descricao}>{item.descricao}</Text>
          <Text style={estilos.detalhe}>
            {[`${item.tipo === 'composicao' ? 'Composição' : 'Insumo'} ${item.codigo}`, item.unidade, item.preco === null ? 'sem preço em Goiás' : formatarMoeda(item.preco)].filter(Boolean).join(' · ')}
          </Text>
          {item.tipo === 'composicao' && item.preco !== null ? (
            <Text style={estilos.detalhe}>
              material {formatarMoeda(item.material)} · mão de obra {formatarMoeda(item.maoDeObra)}{item.equipamento > 0 ? ` · equipamento ${formatarMoeda(item.equipamento)} (não entra no “sem mão de obra”)` : ''}
            </Text>
          ) : null}
          {item.preco === null ? null : (
            <View style={estilos.botoes}>
              {item.tipo === 'composicao' ? (
                <>
                  <BotaoPequeno rotulo="Adicionar sem mão de obra" destaque onPress={() => adicionar(item, 'sem_mao_de_obra')} />
                  <BotaoPequeno rotulo="Adicionar com mão de obra" onPress={() => adicionar(item, 'com_mao_de_obra')} />
                </>
              ) : (
                <BotaoPequeno rotulo="Adicionar" destaque onPress={() => adicionar(item, 'sem_mao_de_obra')} />
              )}
            </View>
          )}
        </View>
      ))}
    </View>
  )
}

const estilos = StyleSheet.create({
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  descricao: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  resultado: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 4 },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  botao: { borderRadius: 10, borderWidth: 1, borderColor: tema.borda, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: tema.branco },
  botaoDestaque: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  botaoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
})
