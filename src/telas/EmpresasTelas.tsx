import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { configuracaoDeVendas, ETAPAS_OBRIGATORIAS, HONORARIOS_PADRAO, definirEmpresaAtiva, definirEmpresaDaObra, definirMatrizDaObra, empresasAtivas, LIMITE_DO_NOME_ABREVIADO, excluirEmpresa, nomeDaEmpresa, podeGerirEmpresas, rotuloDaConta, salvarConfiguracaoDeVendas, salvarEmpresa, usoDaEmpresa, type EntradaConta } from '@/domain/empresas'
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
import { Secao } from '@/ui/quadro'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

const contaVazia = (): EntradaConta => ({ apelido: '', banco: '', codigoBanco: '', agencia: '', conta: '', tipoConta: 'CORRENTE', pix: '' })

/** Empresas que vendem e recebem (construtora, SPEs, filiais do RET) e as contas bancárias de cada uma. Só o administrador cadastra. */
export function EmpresasTela({ novaDoTipo }: { /** Aberta de dentro da obra: já no cadastro novo, e volta para ela ao salvar. */ novaDoTipo?: TipoDeEmpresa }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario } = formulario
  const [edicao, setEdicao] = useState<string | null>(novaDoTipo ? 'nova' : null)
  const [tipo, setTipo] = useState<TipoDeEmpresa>(novaDoTipo ?? 'SPE')
  const [razao, setRazao] = useState('')
  const [abreviado, setAbreviado] = useState('')
  const [cnpj, setCnpj] = useState('')
  const [contas, setContas] = useState<EntradaConta[]>([])
  const [local, setLocal] = useState({ logradouro: '', numero: '', bairro: '', cidade: '', uf: '', cep: '' })
  // Partes do formulário abertas: 'empresa', 'endereco', 'contas' e 'conta-N'.
  const [partes, setPartes] = useState<string[]>(novaDoTipo ? ['empresa', 'endereco', 'contas'] : [])
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />

  function abrir(id: string | 'nova') {
    const empresa = base!.empresas.find((item) => item.id === id)
    setEdicao(id)
    setTipo(empresa?.tipo ?? 'SPE')
    setRazao(empresa?.razaoSocial ?? '')
    setAbreviado(empresa?.nomeAbreviado ?? '')
    setCnpj(empresa ? formatarCnpj(empresa.cnpj) : '')
    setContas(empresa ? empresa.contas.map((item) => ({ ...item })) : [])
    setLocal({ logradouro: empresa?.logradouro ?? '', numero: empresa?.numero ?? '', bairro: empresa?.bairro ?? '', cidade: empresa?.cidade ?? '', uf: empresa?.uf ?? '', cep: formatarCep(empresa?.cep ?? '') })
    // Empresa nova precisa de tudo: já vem aberta.
    setPartes(empresa ? [] : ['empresa', 'endereco', 'contas'])
    formulario.setErro(null)
  }
  const comErro = (...campos: string[]) => campos.some((campo) => Boolean(formulario.erros[campo]))
  const errosDaConta = (i: number) => Object.keys(formulario.erros).some((campo) => campo.startsWith(`conta${i}`))
  const aberta = (parte: string, erro: boolean) => erro || partes.includes(parte)
  const abrirOuFechar = (parte: string) => setPartes((lista) => (lista.includes(parte) ? lista.filter((item) => item !== parte) : [...lista, parte]))
  function incluirConta() {
    setPartes((lista) => [...lista, `conta-${contas.length}`])
    setContas((lista) => [...lista, contaVazia()])
  }
  function tirarConta(indice: number) {
    // As contas de baixo sobem uma posição: fecha todas para não abrir a errada.
    setPartes((lista) => lista.filter((item) => !item.startsWith('conta-')))
    setContas((lista) => lista.filter((_, j) => j !== indice))
  }
  const resumoDaEmpresa = [razao.trim(), cnpj].filter(Boolean).join(' · ') || 'Preencher'
  const resumoDoEndereco = [local.cidade.trim(), local.uf].filter(Boolean).join(' · ') || 'Não informado'
  const resumoDasContas = contas.length === 0 ? 'Nenhuma conta' : contas.length === 1 ? ['1 conta', contas[0]!.banco.trim()].filter(Boolean).join(' · ') : `${contas.length} contas`
  const mudarConta = (indice: number, mudanca: Partial<EntradaConta>) => setContas((lista) => lista.map((item, i) => (i === indice ? { ...item, ...mudanca } : item)))

  async function salvar() {
    const resultado = salvarEmpresa(base!, usuario!.id, { id: edicao && edicao !== 'nova' ? edicao : null, tipo, razaoSocial: razao, nomeAbreviado: abreviado, cnpj, ...local, contas }, relogio)
    const salvou = await formulario.executar(resultado, novaDoTipo ? undefined : 'ficar')
    if (salvou && resultado.ok && !novaDoTipo) setEdicao(null)
  }

  async function excluir(id: string, nome: string) {
    if (await confirmar(`Excluir "${nome}"?`, 'Só dá para excluir empresa que nunca foi usada. Se já foi usada, inative.', 'Excluir', 'Cancelar')) await formulario.executar(excluirEmpresa(base!, usuario!.id, id), 'ficar')
  }
  async function alternar(id: string, ativa: boolean) {
    await formulario.executar(definirEmpresaAtiva(base!, usuario!.id, id, ativa), 'ficar')
  }

  return (
    <Tela titulo="Empresas e contas" subtitulo="Quem vende e recebe" tituloMenor subtituloDiscreto compacto={false} filete>
      <RolarParaOTopoQuando quando={edicao} />
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {edicao === null ? (
          <>
            <Text style={estilos.detalhe}>A construtora, as SPEs e as filiais do RET, com as contas onde caem os recebimentos.</Text>
            <Botao rotulo="Nova empresa" onPress={() => abrir('nova')} testID="nova-empresa" />
          </>
        ) : (
          <>
            <Secao embaixo titulo="Empresa" detalhe={resumoDaEmpresa} aberta={aberta('empresa', comErro('tipo', 'razaoSocial', 'cnpj'))} onAlternar={() => abrirOuFechar('empresa')}>
              <Seletor rotulo="Tipo" valor={tipo} opcoes={TIPOS_DE_EMPRESA.map((valor) => ({ valor, rotulo: ROTULO_TIPO_DE_EMPRESA[valor] }))} onChange={(valor) => setTipo((valor ?? 'SPE') as TipoDeEmpresa)} erro={formulario.erros.tipo} />
              <Campo rotulo="Razão social" valor={razao} onChange={setRazao} erro={formulario.erros.razaoSocial} />
              <Campo rotulo="Nome abreviado (opcional)" valor={abreviado} onChange={(v) => setAbreviado(v.slice(0, LIMITE_DO_NOME_ABREVIADO))} dica={`Aparece no alto da tela inicial. Até ${LIMITE_DO_NOME_ABREVIADO} caracteres.`} />
              <Campo rotulo="CNPJ" valor={cnpj} onChange={(v) => setCnpj(formatarCnpj(v))} teclado="number-pad" erro={formulario.erros.cnpj} />
            </Secao>
            <Secao embaixo titulo="Endereço da sede" detalhe={resumoDoEndereco} aberta={aberta('endereco', comErro('uf', 'cep'))} onAlternar={() => abrirOuFechar('endereco')}>
              <Campo rotulo="Rua ou avenida" valor={local.logradouro} onChange={(v) => setLocal({ ...local, logradouro: v })} />
              <View style={estilos.dois}>
                <View style={estilos.metade}><Campo rotulo="Número" valor={local.numero} onChange={(v) => setLocal({ ...local, numero: v })} /></View>
                <View style={estilos.metade}><Campo rotulo="Bairro" valor={local.bairro} onChange={(v) => setLocal({ ...local, bairro: v })} /></View>
              </View>
              <Campo rotulo="Cidade" valor={local.cidade} onChange={(v) => setLocal({ ...local, cidade: v })} />
              <View style={estilos.dois}>
                <View style={estilos.metade}><Seletor rotulo="UF" valor={local.uf || null} permitirVazio opcoes={UFS.map((uf) => ({ valor: uf, rotulo: uf }))} onChange={(v) => setLocal({ ...local, uf: v ?? '' })} erro={formulario.erros.uf} /></View>
                <View style={estilos.metade}><Campo rotulo="CEP" valor={local.cep} onChange={(v) => setLocal({ ...local, cep: formatarCep(v) })} teclado="number-pad" erro={formulario.erros.cep} /></View>
              </View>
            </Secao>
            <Secao embaixo titulo="Contas bancárias" detalhe={resumoDasContas} aberta={aberta('contas', contas.some((_, i) => errosDaConta(i)))} onAlternar={() => abrirOuFechar('contas')}>
              {contas.map((conta, i) => (
                <Secao
                  key={conta.id ?? `nova-${i}`} embaixo titulo={conta.apelido.trim() || `Conta ${i + 1}`}
                  detalhe={[conta.banco.trim(), conta.agencia && `ag. ${conta.agencia}`, conta.conta].filter(Boolean).join(' · ') || 'Preencher'}
                  aberta={aberta(`conta-${i}`, errosDaConta(i))} onAlternar={() => abrirOuFechar(`conta-${i}`)}
                >
                  <Campo rotulo="Nome da conta" valor={conta.apelido} onChange={(v) => mudarConta(i, { apelido: v })} erro={formulario.erros[`conta${i}apelido`]} dica='Por exemplo: "Conta SPE Tabata".' />
                  <View style={estilos.dois}>
                    <View style={estilos.metade}><Campo rotulo="Código (opcional)" valor={conta.codigoBanco ?? ''} onChange={(v) => mudarConta(i, { codigoBanco: v.replace(/\D/g, '').slice(0, 4) })} teclado="number-pad" erro={formulario.erros[`conta${i}codigo`]} dica="Ex.: 104, 001, 341." /></View>
                    <View style={estilos.metade}><Campo rotulo="Nome do banco" valor={conta.banco} onChange={(v) => mudarConta(i, { banco: v })} dica="Ex.: Caixa." /></View>
                  </View>
                  <View style={estilos.dois}>
                    <View style={estilos.metade}><Campo rotulo="Agência" valor={conta.agencia} onChange={(v) => mudarConta(i, { agencia: v })} /></View>
                    <View style={estilos.metade}><Campo rotulo="Conta" valor={conta.conta} onChange={(v) => mudarConta(i, { conta: v })} /></View>
                  </View>
                  <View style={estilos.dois}>
                    <View style={estilos.metade}><Seletor rotulo="Tipo" valor={conta.tipoConta} opcoes={TIPOS_DE_CONTA_DA_EMPRESA.map((valor) => ({ valor, rotulo: ROTULO_TIPO_DE_CONTA[valor] }))} onChange={(valor) => mudarConta(i, { tipoConta: (valor ?? 'CORRENTE') as TipoDeContaDaEmpresa })} /></View>
                    <View style={estilos.metade}><Campo rotulo="PIX (opcional)" valor={conta.pix} onChange={(v) => mudarConta(i, { pix: v })} /></View>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => tirarConta(i)}><Text style={estilos.remover}>Tirar esta conta</Text></Pressable>
                </Secao>
              ))}
              <Botao pequeno rotulo="Incluir conta" variante="secundario" onPress={incluirConta} testID="incluir-conta" />
            </Secao>
            <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar empresa'} onPress={salvar} desabilitado={formulario.salvando} testID="salvar-empresa" />
            <Botao rotulo="Cancelar" variante="secundario" onPress={() => { formulario.setErro(null); if (novaDoTipo) router.back(); else setEdicao(null) }} desabilitado={formulario.salvando} />
          </>
        )}
        {edicao === null && base.empresas.length === 0 ? <Faixa texto="Nenhuma empresa cadastrada ainda." /> : null}
        <View style={{ gap: 8 }}>
          {(edicao === null ? [...base.empresas] : []).sort((a, b) => a.razaoSocial.localeCompare(b.razaoSocial, 'pt-BR')).map((empresa) => (
            <View key={empresa.id} style={estilos.item}>
              <View style={estilos.topo}>
                <Text style={[estilos.nome, { flex: 1 }]}>{empresa.razaoSocial}</Text>
                {empresa.inativa ? <Text style={estilos.selo}>Inativa</Text> : null}
              </View>
              <Text style={estilos.detalhe}>{`${ROTULO_TIPO_DE_EMPRESA[empresa.tipo]} · ${formatarCnpj(empresa.cnpj)}`}</Text>
              {empresa.contas.map((conta) => <Text key={conta.id} style={estilos.detalhe}>{rotuloDaConta(conta)}</Text>)}
                <View style={estilos.linha}>
                  <Pressable accessibilityRole="button" onPress={() => abrir(empresa.id)}><Text style={estilos.link}>Editar</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => void alternar(empresa.id, Boolean(empresa.inativa))}><Text style={estilos.link}>{empresa.inativa ? 'Reativar' : 'Inativar'}</Text></Pressable>
                  {usoDaEmpresa(base, empresa.id) === 0 ? <Pressable accessibilityRole="button" onPress={() => excluir(empresa.id, empresa.razaoSocial)}><Text style={estilos.remover}>Excluir</Text></Pressable> : null}
                </View>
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
  const [abertas, setAbertas] = useState<string[]>([])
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
  const aberta = (chave: string, comErro: boolean) => comErro || abertas.includes(chave)
  const abrirOuFechar = (chave: string) => setAbertas((lista) => (lista.includes(chave) ? lista.filter((item) => item !== chave) : [...lista, chave]))
  const resumoDosJuros = [textoJuros ? `${textoJuros}% ao mês` : 'sem juros', textoMulta ? `multa ${textoMulta}%` : 'sem multa', `honorários ${textoHonorarios}%`].join(' · ')
  const desligadasOpcionais = opcionais.filter((chave) => desligadasAgora.includes(chave)).length
  const resumoDasEtapas = desligadasOpcionais === 0 ? 'Completo · todas ligadas' : desligadasOpcionais === opcionais.length ? 'Simples' : `${desligadasOpcionais} ${desligadasOpcionais === 1 ? 'etapa desligada' : 'etapas desligadas'}`
  async function salvar() {
    const j = interpretarNumero(textoJuros)
    const m = interpretarNumero(textoMulta)
    const salvou = await formulario.executar(salvarConfiguracaoDeVendas(base!, usuario!.id, { jurosMensalPercentual: typeof j === 'number' ? j : null, multaPercentual: typeof m === 'number' ? m : null, etapasDesligadas: desligadasAgora, honorariosPercentual: (() => { const h = interpretarNumero(textoHonorarios); return typeof h === 'number' ? h : null })(), comarcaPadrao: textoComarca, modeloDoContrato: textoModelo.trim() === MODELO_PADRAO_DO_CONTRATO.trim() ? '' : textoModelo, modeloDaPromissoria: textoModeloNota.trim() === MODELO_PADRAO_DA_PROMISSORIA.trim() ? '' : textoModeloNota }), 'ficar')
    if (salvou) { setJuros(null); setMulta(null); setDesligadas(null); setHonorarios(null); setComarca(null); setModelo(null); setModeloNota(null) }
  }
  return (
    <Tela titulo="Configurações de vendas" subtitulo="Valores padrão" tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Secao embaixo titulo="Juros, multa e foro" detalhe={resumoDosJuros} aberta={aberta('juros', Boolean(formulario.erros.juros || formulario.erros.multa || formulario.erros.honorarios))} onAlternar={() => abrirOuFechar('juros')}>
          <View style={estilos.dois}>
            <View style={estilos.metade}><CampoDecimal rotulo="Juros (% ao mês)" valor={textoJuros} onChange={setJuros} erro={formulario.erros.juros} /></View>
            <View style={estilos.metade}><CampoDecimal rotulo="Multa por atraso (%)" valor={textoMulta} onChange={setMulta} erro={formulario.erros.multa} /></View>
          </View>
          <Text style={estilos.detalhe}>O valor extra do cliente já vem com estes números. Em cada venda o administrador pode ajustar, e o que vale é o que foi salvo naquela venda.</Text>
          <CampoDecimal rotulo="Honorários de advogado no contrato (%)" valor={textoHonorarios} onChange={setHonorarios} erro={formulario.erros.honorarios} />
          <Campo rotulo="Comarca padrão dos contratos (foro)" valor={textoComarca} onChange={setComarca} />
          <Text style={estilos.detalhe}>A comarca pode ser trocada em cada obra, em Dados da obra. Sem nenhuma, vale a cidade da obra.</Text>
        </Secao>
        <Secao embaixo titulo="Contrato de confissão de dívida" detalhe={textoModelo.trim() === MODELO_PADRAO_DO_CONTRATO.trim() ? 'Modelo padrão' : 'Texto alterado'} aberta={aberta('contrato', Boolean(formulario.erros.modelo))} onAlternar={() => abrirOuFechar('contrato')}>
          <Text style={estilos.detalhe}>Um texto só, para todas as obras e empresas. Os marcadores entre chaves duplas, como {'{{DEVEDORES}}'}, são trocados pelos dados de cada venda ao gerar o PDF. Combine o texto com o seu advogado antes de usar.</Text>
          {formulario.erros.modelo ? <Faixa tom="erro" texto={formulario.erros.modelo} /> : null}
          <Campo rotulo="Texto do contrato" valor={textoModelo} onChange={setModelo} multilinha />
          <View style={estilos.dois}>
            <View style={estilos.metade}><Botao pequeno rotulo="Voltar ao modelo padrão" variante="secundario" onPress={() => setModelo(MODELO_PADRAO_DO_CONTRATO)} testID="modelo-padrao" /></View>
            <View style={estilos.metade}><Botao pequeno rotulo={verMarcadores ? 'Esconder marcadores' : 'Ver marcadores'} variante="secundario" onPress={() => setVerMarcadores((v) => !v)} testID="ver-marcadores" /></View>
          </View>
          {verMarcadores ? (
            <View style={{ gap: 4 }}>
              {MARCADORES_DO_CONTRATO.map((item) => <Text key={item.marcador} style={estilos.detalhe}>{`{{${item.marcador}}} · ${item.descricao}`}</Text>)}
              <Text style={estilos.detalhe}>{'Uma linha que começa com [só com 2 devedores] só entra no contrato quando houver dois compradores (é como está a cláusula de solidariedade). Uma linha que começa com # vira o título. Separe os parágrafos com uma linha em branco.'}</Text>
            </View>
          ) : null}
        </Secao>
        <Secao embaixo titulo="Nota promissória" detalhe={textoModeloNota.trim() === MODELO_PADRAO_DA_PROMISSORIA.trim() ? 'Modelo padrão' : 'Texto alterado'} aberta={aberta('nota', Boolean(formulario.erros.modeloPromissoria))} onAlternar={() => abrirOuFechar('nota')}>
          <Text style={estilos.detalhe}>O texto de cada nota promissória, uma por parcela, impressa quatro por folha. Use os marcadores entre chaves duplas. Combine o texto com o seu advogado.</Text>
          {formulario.erros.modeloPromissoria ? <Faixa tom="erro" texto={formulario.erros.modeloPromissoria} /> : null}
          <Campo rotulo="Texto da nota promissória" valor={textoModeloNota} onChange={setModeloNota} multilinha />
          <View style={estilos.dois}>
            <View style={estilos.metade}><Botao pequeno rotulo="Voltar ao modelo padrão" variante="secundario" onPress={() => setModeloNota(MODELO_PADRAO_DA_PROMISSORIA)} testID="nota-padrao" /></View>
            <View style={estilos.metade}><Botao pequeno rotulo={verMarcadoresNota ? 'Esconder marcadores' : 'Ver marcadores'} variante="secundario" onPress={() => setVerMarcadoresNota((v) => !v)} testID="ver-marcadores-nota" /></View>
          </View>
          {verMarcadoresNota ? (
            <View style={{ gap: 4 }}>
              {MARCADORES_DA_PROMISSORIA.map((item) => <Text key={item.marcador} style={estilos.detalhe}>{`{{${item.marcador}}} · ${item.descricao}`}</Text>)}
              <Text style={estilos.detalhe}>{'Uma linha que começa com # vira o título. Separe os parágrafos com uma linha em branco. Cada nota precisa caber em um quarto da folha, então não escreva textos muito longos.'}</Text>
            </View>
          ) : null}
        </Secao>
        <Secao embaixo titulo="Etapas do processo de venda" detalhe={resumoDasEtapas} aberta={aberta('etapas', false)} onAlternar={() => abrirOuFechar('etapas')}>
          <Text style={estilos.detalhe}>Escolha as etapas que a sua empresa acompanha. As desligadas somem do Andamento e não são exigidas. Isso não muda nada na aba Custos.</Text>
          <View style={estilos.dois}>
            <View style={estilos.metade}><Botao pequeno rotulo="Completo" variante="secundario" onPress={() => setDesligadas([])} testID="etapas-completo" /></View>
            <View style={estilos.metade}><Botao pequeno rotulo="Simples" variante="secundario" onPress={() => setDesligadas(opcionais)} testID="etapas-simples" /></View>
          </View>
          <View>
            {ETAPAS_DA_VENDA.map((chave) => {
              const fixa = ETAPAS_OBRIGATORIAS.includes(chave)
              const ligada = fixa || !desligadasAgora.includes(chave)
              return (
                <Pressable key={chave} accessibilityRole="switch" accessibilityState={{ checked: ligada, disabled: fixa }} disabled={fixa} onPress={() => alternar(chave)} testID={`etapa-${chave}`} style={estilos.etapa}>
                  <Text style={[estilos.marca, { color: ligada ? tema.sucesso : tema.apagado }]}>{ligada ? '✓' : '○'}</Text>
                  <Text style={[estilos.nomeEtapa, !ligada && { color: tema.apagado }]}>{`${ROTULO_ETAPA[chave]}${fixa ? ' (sempre)' : ''}`}</Text>
                </Pressable>
              )
            })}
          </View>
        </Secao>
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
      <SecaoDaFicha titulo="Empresa responsável pela obra" />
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

/** Na obra com filial do RET: qual construtora é a matriz, que compra e recebe. Só pergunta quando não há uma única. */
export function MatrizDaObra({ obra }: { obra: Obra }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  if (!base || !usuario || !podeGerirEmpresas(base, usuario.id)) return null
  if (base.empresas.find((item) => item.id === obra.empresaDeVendasId)?.tipo !== 'FILIAL_RET') return null
  const construtoras = empresasAtivas(base).filter((item) => item.tipo === 'CONSTRUTORA')
  if (construtoras.length === 1) return null
  return (
    <View>
      <SecaoDaFicha titulo="Matriz que compra e recebe" />
      <View style={ficha.bloco}>
        {construtoras.length === 0 ? <Faixa texto="Cadastre a matriz como Construtora em Empresas e contas." /> : (
          <Seletor
            rotulo="Matriz" valor={obra.matrizId ?? null} permitirVazio rotuloVazio="Escolher"
            opcoes={construtoras.map((item) => ({ valor: item.id, rotulo: nomeDaEmpresa(item) }))}
            onChange={(valor) => void formulario.executar(definirMatrizDaObra(base, usuario.id, obra.id, valor), 'ficar')}
          />
        )}
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      </View>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  dois: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  metade: { flex: 1, flexBasis: 0 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selo: { ...tipografia.texto, color: tema.apagado, fontSize: 11, borderWidth: 1, borderColor: tema.fio, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  etapa: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: tema.fio },
  marca: { ...tipografia.titulo, width: 20, fontSize: 16 },
  nomeEtapa: { ...tipografia.texto, color: tema.tinta, flex: 1, fontSize: 13 },
  item: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 12, paddingVertical: 9, gap: 3 },
  linha: { flexDirection: 'row', gap: 18, marginTop: 4 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
}))
