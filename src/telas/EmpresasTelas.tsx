import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { configuracaoDeVendas, ETAPAS_OBRIGATORIAS, HONORARIOS_PADRAO, definirEmpresaAtiva, definirEmpresaDaObra, empresasAtivas, excluirEmpresa, nomeDaEmpresa, podeGerirEmpresas, rotuloDaConta, salvarConfiguracaoDeVendas, salvarEmpresa, usoDaEmpresa, type EntradaConta } from '@/domain/empresas'
import { formatarNumero, interpretarNumero } from '@/domain/datas'
import { relogioReal } from '@/domain/operacoes'
import { MARCADORES_DO_CONTRATO, MODELO_PADRAO_DO_CONTRATO } from '@/domain/contratoDivida'
import { MARCADORES_DA_PROMISSORIA, MODELO_PADRAO_DA_PROMISSORIA } from '@/domain/promissorias'
import { ROTULO_ETAPA } from '@/domain/vendas'
import { formatarCep, formatarCnpj } from '@/domain/pessoa'
import { ETAPAS_DA_VENDA, ROTULO_TIPO_DE_CONTA, ROTULO_TIPO_DE_EMPRESA, TIPOS_DE_CONTA_DA_EMPRESA, TIPOS_DE_EMPRESA, UFS, type ChaveEtapaVenda, type Obra, type TipoDeContaDaEmpresa, type TipoDeEmpresa } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoDecimal, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

const contaVazia = (): EntradaConta => ({ apelido: '', banco: '', codigoBanco: '', agencia: '', conta: '', tipoConta: 'CORRENTE', pix: '' })

/** Empresas que vendem e recebem (construtora, SPEs, filiais do RET) e as contas bancárias de cada uma. Só o administrador cadastra. */
export function EmpresasTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [edicao, setEdicao] = useState<string | null>(null)
  const [tipo, setTipo] = useState<TipoDeEmpresa>('SPE')
  const [razao, setRazao] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [contas, setContas] = useState<EntradaConta[]>([])
  const [local, setLocal] = useState({ logradouro: '', numero: '', bairro: '', cidade: '', uf: '', cep: '' })
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />

  function abrir(id: string | 'nova') {
    const empresa = base!.empresas.find((item) => item.id === id)
    setEdicao(id)
    setTipo(empresa?.tipo ?? 'SPE')
    setRazao(empresa?.razaoSocial ?? '')
    setCnpj(empresa ? formatarCnpj(empresa.cnpj) : '')
    setContas(empresa ? empresa.contas.map((item) => ({ ...item })) : [])
    setLocal({ logradouro: empresa?.logradouro ?? '', numero: empresa?.numero ?? '', bairro: empresa?.bairro ?? '', cidade: empresa?.cidade ?? '', uf: empresa?.uf ?? '', cep: formatarCep(empresa?.cep ?? '') })
    formulario.setErro(null)
  }
  const mudarConta = (indice: number, mudanca: Partial<EntradaConta>) => setContas((lista) => lista.map((item, i) => (i === indice ? { ...item, ...mudanca } : item)))

  async function salvar() {
    const resultado = salvarEmpresa(base!, usuario!.id, { id: edicao && edicao !== 'nova' ? edicao : null, tipo, razaoSocial: razao, cnpj, ...local, contas }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEdicao(null)
  }

  async function excluir(id: string, nome: string) {
    if (await confirmar(`Excluir "${nome}"?`, 'Só dá para excluir empresa que nunca foi usada. Se já foi usada, inative.', 'Excluir', 'Cancelar')) await formulario.executar(excluirEmpresa(base!, usuario!.id, id), 'ficar')
  }
  async function alternar(id: string, ativa: boolean) {
    await formulario.executar(definirEmpresaAtiva(base!, usuario!.id, id, ativa), 'ficar')
  }

  return (
    <Tela titulo="Empresas e contas" subtitulo="A construtora, as SPEs e as filiais do RET, com as contas onde caem os recebimentos.">
      <RolarParaOTopoQuando quando={edicao} />
      <View style={{ gap: 12 }}>
        {formulario.erro && edicao === null ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {edicao === null ? <Botao rotulo="Nova empresa" onPress={() => abrir('nova')} testID="nova-empresa" /> : (
          <View style={estilos.painel}>
            <Text style={estilos.titulo}>{edicao === 'nova' ? 'Nova empresa' : 'Editar empresa'}</Text>
            <Seletor rotulo="Tipo" valor={tipo} opcoes={TIPOS_DE_EMPRESA.map((valor) => ({ valor, rotulo: ROTULO_TIPO_DE_EMPRESA[valor] }))} onChange={(valor) => setTipo((valor ?? 'SPE') as TipoDeEmpresa)} erro={formulario.erros.tipo} />
            <Campo rotulo="Razão social" valor={razao} onChange={setRazao} erro={formulario.erros.razaoSocial} />
            <Campo rotulo="CNPJ" valor={cnpj} onChange={(v) => setCnpj(formatarCnpj(v))} teclado="number-pad" erro={formulario.erros.cnpj} />
            <Text style={estilos.titulo}>Endereço da sede</Text>
            <Campo rotulo="Rua ou avenida" valor={local.logradouro} onChange={(v) => setLocal({ ...local, logradouro: v })} />
            <Campo rotulo="Número" valor={local.numero} onChange={(v) => setLocal({ ...local, numero: v })} />
            <Campo rotulo="Bairro" valor={local.bairro} onChange={(v) => setLocal({ ...local, bairro: v })} />
            <Campo rotulo="Cidade" valor={local.cidade} onChange={(v) => setLocal({ ...local, cidade: v })} />
            <Seletor rotulo="UF" valor={local.uf || null} permitirVazio opcoes={UFS.map((uf) => ({ valor: uf, rotulo: uf }))} onChange={(v) => setLocal({ ...local, uf: v ?? '' })} erro={formulario.erros.uf} />
            <Campo rotulo="CEP" valor={local.cep} onChange={(v) => setLocal({ ...local, cep: formatarCep(v) })} teclado="number-pad" erro={formulario.erros.cep} />
            <Text style={estilos.titulo}>Contas bancárias</Text>
            {contas.length === 0 ? <Text style={estilos.detalhe}>Nenhuma conta ainda.</Text> : null}
            {contas.map((conta, i) => (
              <View key={conta.id ?? `nova-${i}`} style={estilos.conta}>
                <Text style={estilos.nome}>{`Conta ${i + 1}`}</Text>
                <Campo rotulo="Nome da conta" valor={conta.apelido} onChange={(v) => mudarConta(i, { apelido: v })} erro={formulario.erros[`conta${i}apelido`]} dica='Por exemplo: "Conta SPE Tabata".' />
                <Seletor rotulo="Tipo da conta" valor={conta.tipoConta} opcoes={TIPOS_DE_CONTA_DA_EMPRESA.map((valor) => ({ valor, rotulo: ROTULO_TIPO_DE_CONTA[valor] }))} onChange={(valor) => mudarConta(i, { tipoConta: (valor ?? 'CORRENTE') as TipoDeContaDaEmpresa })} />
                <Campo rotulo="Código do banco (opcional)" valor={conta.codigoBanco ?? ''} onChange={(v) => mudarConta(i, { codigoBanco: v.replace(/\D/g, '').slice(0, 4) })} teclado="number-pad" erro={formulario.erros[`conta${i}codigo`]} dica="Por exemplo: 104 (Caixa), 001 (Banco do Brasil), 341 (Itaú)." />
                <Campo rotulo="Nome do banco" valor={conta.banco} onChange={(v) => mudarConta(i, { banco: v })} dica='Por exemplo: "Caixa Econômica Federal".' />
                <Campo rotulo="Agência" valor={conta.agencia} onChange={(v) => mudarConta(i, { agencia: v })} />
                <Campo rotulo="Conta" valor={conta.conta} onChange={(v) => mudarConta(i, { conta: v })} />
                <Campo rotulo="PIX (opcional)" valor={conta.pix} onChange={(v) => mudarConta(i, { pix: v })} />
                <Pressable accessibilityRole="button" onPress={() => setContas((lista) => lista.filter((_, j) => j !== i))}><Text style={estilos.remover}>Tirar esta conta</Text></Pressable>
              </View>
            ))}
            <Botao pequeno rotulo="Incluir conta" variante="secundario" onPress={() => setContas((lista) => [...lista, contaVazia()])} testID="incluir-conta" />
            <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar empresa'} onPress={salvar} desabilitado={formulario.salvando} testID="salvar-empresa" />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={() => { setEdicao(null); formulario.setErro(null) }} desabilitado={formulario.salvando} />
          </View>
        )}
        {base.empresas.length === 0 ? <Faixa texto="Nenhuma empresa cadastrada ainda." /> : null}
        <View style={{ gap: 8 }}>
          {[...base.empresas].sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR')).map((empresa) => (
            <View key={empresa.id} style={estilos.item}>
              <Text style={estilos.nome}>{empresa.razaoSocial}{empresa.inativa ? '  (inativa)' : ''}</Text>
              <Text style={estilos.detalhe}>{`${ROTULO_TIPO_DE_EMPRESA[empresa.tipo]} · ${formatarCnpj(empresa.cnpj)}`}</Text>
              {empresa.contas.map((conta) => <Text key={conta.id} style={estilos.detalhe}>{rotuloDaConta(conta)}</Text>)}
              {edicao === null ? (
                <View style={estilos.linha}>
                  <Pressable accessibilityRole="button" onPress={() => abrir(empresa.id)}><Text style={estilos.link}>Editar</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => void alternar(empresa.id, Boolean(empresa.inativa))}><Text style={estilos.link}>{empresa.inativa ? 'Reativar' : 'Inativar'}</Text></Pressable>
                  {usoDaEmpresa(base, empresa.id) === 0 ? <Pressable accessibilityRole="button" onPress={() => excluir(empresa.id, empresa.razaoSocial)}><Text style={estilos.remover}>Excluir</Text></Pressable> : null}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    </Tela>
  )
}

/** Juros e multa padrão das vendas: o valor extra do cliente já nasce com estes números. */
export function ConfiguracaoDeVendasTela() {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const atual = base ? configuracaoDeVendas(base) : null
  const [juros, setJuros] = useState<string | null>(null)
  const [multa, setMulta] = useState<string | null>(null)
  const [honorarios, setHonorarios] = useState<string | null>(null)
  const [comarca, setComarca] = useState<string | null>(null)
  const [modelo, setModelo] = useState<string | null>(null)
  const [verMarcadores, setVerMarcadores] = useState(false)
  const [modeloNota, setModeloNota] = useState<string | null>(null)
  const [verMarcadoresNota, setVerMarcadoresNota] = useState(false)
  const [desligadas, setDesligadas] = useState<ChaveEtapaVenda[] | null>(null)
  if (!base || !usuario || !atual) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const textoJuros = juros ?? (atual.jurosMensalPercentual !== null ? formatarNumero(atual.jurosMensalPercentual) : '')
  const textoMulta = multa ?? (atual.multaPercentual !== null ? formatarNumero(atual.multaPercentual) : '')
  const textoHonorarios = honorarios ?? formatarNumero(atual.honorariosPercentual ?? HONORARIOS_PADRAO)
  const textoComarca = comarca ?? atual.comarcaPadrao ?? ''
  const textoModelo = modelo ?? atual.modeloDoContrato ?? MODELO_PADRAO_DO_CONTRATO
  const textoModeloNota = modeloNota ?? atual.modeloDaPromissoria ?? MODELO_PADRAO_DA_PROMISSORIA
  const desligadasAgora = desligadas ?? atual.etapasDesligadas ?? []
  const alternar = (chave: ChaveEtapaVenda) => setDesligadas(desligadasAgora.includes(chave) ? desligadasAgora.filter((item) => item !== chave) : [...desligadasAgora, chave])
  const opcionais = ETAPAS_DA_VENDA.filter((chave) => !ETAPAS_OBRIGATORIAS.includes(chave))
  async function salvar() {
    const j = interpretarNumero(textoJuros)
    const m = interpretarNumero(textoMulta)
    const salvou = await formulario.executar(salvarConfiguracaoDeVendas(base!, usuario!.id, { jurosMensalPercentual: typeof j === 'number' ? j : null, multaPercentual: typeof m === 'number' ? m : null, etapasDesligadas: desligadasAgora, honorariosPercentual: (() => { const h = interpretarNumero(textoHonorarios); return typeof h === 'number' ? h : null })(), comarcaPadrao: textoComarca, modeloDoContrato: textoModelo.trim() === MODELO_PADRAO_DO_CONTRATO.trim() ? '' : textoModelo, modeloDaPromissoria: textoModeloNota.trim() === MODELO_PADRAO_DA_PROMISSORIA.trim() ? '' : textoModeloNota }), 'ficar')
    if (salvou) { setJuros(null); setMulta(null); setDesligadas(null); setHonorarios(null); setComarca(null); setModelo(null); setModeloNota(null) }
  }
  return (
    <Tela titulo="Configurações de vendas" subtitulo="Valores padrão, para não digitar a cada venda.">
      <View style={estilos.painel}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <CampoDecimal rotulo="Juros por atraso (% ao mês)" valor={textoJuros} onChange={setJuros} erro={formulario.erros.juros} />
        <CampoDecimal rotulo="Multa por atraso (%)" valor={textoMulta} onChange={setMulta} erro={formulario.erros.multa} />
        <Text style={estilos.detalhe}>O valor extra do cliente já vem com estes números. Em cada venda o administrador pode ajustar, e o que vale é o que foi salvo naquela venda.</Text>
        <CampoDecimal rotulo="Honorários de advogado no contrato (%)" valor={textoHonorarios} onChange={setHonorarios} erro={formulario.erros.honorarios} />
        <Campo rotulo="Comarca padrão dos contratos (foro)" valor={textoComarca} onChange={setComarca} />
        <Text style={estilos.detalhe}>A comarca pode ser trocada em cada obra, em Dados da obra. Sem nenhuma, vale a cidade da obra.</Text>
        <Text style={estilos.titulo}>Modelo do contrato de confissão de dívida</Text>
        <Text style={estilos.detalhe}>Um texto só, para todas as obras e empresas. Os marcadores entre chaves duplas, como {'{{DEVEDORES}}'}, são trocados pelos dados de cada venda ao gerar o PDF. Combine o texto com o seu advogado antes de usar.</Text>
        {formulario.erros.modelo ? <Faixa tom="erro" texto={formulario.erros.modelo} /> : null}
        <Campo rotulo="Texto do contrato" valor={textoModelo} onChange={setModelo} multilinha />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo="Voltar ao modelo padrão" variante="secundario" onPress={() => setModelo(MODELO_PADRAO_DO_CONTRATO)} testID="modelo-padrao" /></View>
          <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo={verMarcadores ? 'Esconder marcadores' : 'Ver marcadores'} variante="secundario" onPress={() => setVerMarcadores((v) => !v)} testID="ver-marcadores" /></View>
        </View>
        {verMarcadores ? (
          <View style={{ gap: 4 }}>
            {MARCADORES_DO_CONTRATO.map((item) => <Text key={item.marcador} style={estilos.detalhe}>{`{{${item.marcador}}} · ${item.descricao}`}</Text>)}
            <Text style={estilos.detalhe}>{'Uma linha que começa com [só com 2 devedores] só entra no contrato quando houver dois compradores (é como está a cláusula de solidariedade). Uma linha que começa com # vira o título. Separe os parágrafos com uma linha em branco.'}</Text>
          </View>
        ) : null}
        <Text style={estilos.titulo}>Modelo da nota promissória</Text>
        <Text style={estilos.detalhe}>O texto de cada nota promissória, uma por parcela, impressa quatro por folha. Use os marcadores entre chaves duplas. Combine o texto com o seu advogado.</Text>
        {formulario.erros.modeloPromissoria ? <Faixa tom="erro" texto={formulario.erros.modeloPromissoria} /> : null}
        <Campo rotulo="Texto da nota promissória" valor={textoModeloNota} onChange={setModeloNota} multilinha />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo="Voltar ao modelo padrão" variante="secundario" onPress={() => setModeloNota(MODELO_PADRAO_DA_PROMISSORIA)} testID="nota-padrao" /></View>
          <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo={verMarcadoresNota ? 'Esconder marcadores' : 'Ver marcadores'} variante="secundario" onPress={() => setVerMarcadoresNota((v) => !v)} testID="ver-marcadores-nota" /></View>
        </View>
        {verMarcadoresNota ? (
          <View style={{ gap: 4 }}>
            {MARCADORES_DA_PROMISSORIA.map((item) => <Text key={item.marcador} style={estilos.detalhe}>{`{{${item.marcador}}} · ${item.descricao}`}</Text>)}
            <Text style={estilos.detalhe}>{'Uma linha que começa com # vira o título. Separe os parágrafos com uma linha em branco. Cada nota precisa caber em um quarto da folha, então não escreva textos muito longos.'}</Text>
          </View>
        ) : null}
        <Text style={estilos.titulo}>Etapas do processo de venda</Text>
        <Text style={estilos.detalhe}>Escolha as etapas que a sua empresa acompanha. As desligadas somem do Andamento e não são exigidas. Isso não muda nada na aba Custos.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo="Completo" variante="secundario" onPress={() => setDesligadas([])} testID="etapas-completo" /></View>
          <View style={{ flex: 1, flexBasis: 0 }}><Botao pequeno rotulo="Simples" variante="secundario" onPress={() => setDesligadas(opcionais)} testID="etapas-simples" /></View>
        </View>
        {ETAPAS_DA_VENDA.map((chave) => {
          const fixa = ETAPAS_OBRIGATORIAS.includes(chave)
          const ligada = fixa || !desligadasAgora.includes(chave)
          return (
            <Pressable key={chave} accessibilityRole="switch" accessibilityState={{ checked: ligada, disabled: fixa }} disabled={fixa} onPress={() => alternar(chave)} testID={`etapa-${chave}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Text style={{ ...tipografia.titulo, color: ligada ? tema.sucesso : tema.apagado, width: 20, fontSize: 16 }}>{ligada ? '✓' : '○'}</Text>
              <Text style={{ ...tipografia.texto, color: ligada ? tema.tinta : tema.apagado, flex: 1 }}>{`${ROTULO_ETAPA[chave]}${fixa ? ' (sempre)' : ''}`}</Text>
            </Pressable>
          )
        })}
        <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar'} onPress={salvar} desabilitado={formulario.salvando} testID="salvar-config-vendas" />
      </View>
    </Tela>
  )
}

/** Na obra: a empresa que vende (construtora ou SPE). Só o administrador. */
export function EmpresaDeVendasDaObra({ obra }: { obra: Obra }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  if (!base || !usuario || !podeGerirEmpresas(base, usuario.id)) return null
  const empresas = empresasAtivas(base)
  const atual = base.empresas.find((item) => item.id === obra.empresaDeVendasId)
  return (
    <View>
      <SecaoDaFicha titulo="Empresa que vende a obra" />
      <View style={ficha.bloco}>
        {empresas.length === 0 && !atual ? <Faixa texto="Nenhuma empresa cadastrada ainda." /> : (
          <Seletor
            rotulo="Empresa" valor={obra.empresaDeVendasId ?? null} permitirVazio rotuloVazio="Nenhuma"
            opcoes={[...empresas, ...(atual && atual.inativa ? [atual] : [])].map((item) => ({ valor: item.id, rotulo: nomeDaEmpresa(item) }))}
            onChange={(valor) => void formulario.executar(definirEmpresaDaObra(base, usuario.id, obra.id, valor), 'ficar')}
          />
        )}
        <Text style={ficha.detalhe}>Vem como credor padrão do valor extra do cliente. Cadastre as empresas no menu Financeiro &gt; Empresas e contas.</Text>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      </View>
    </View>
  )
}

const estilos = StyleSheet.create({
  painel: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 10 },
  conta: { gap: 6, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  item: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 4 },
  linha: { flexDirection: 'row', gap: 18, marginTop: 4 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
})
