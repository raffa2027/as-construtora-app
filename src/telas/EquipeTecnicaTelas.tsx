import { comContaPagadora } from '@/domain/contaPagadora'
import { CampoContaPagadora } from '@/telas/CampoContaPagadora'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { ROTULO_SITUACAO_PARCELA } from '@/domain/empreitadas'
import {
  anexarAoContratoServico, anexarAoPagamentoServico, contratosServicoDaObra, editarContratoServico, excluirContratoServico, excluirGratificacao, excluirPagamentoServico, gerarParcelasMensais, gratificadoDoContratoServico,
  nomeDoContratadoServico, pagoDoContratoServico, parceirosDaFuncao, parcelasDoContratoServico, podeGerirEquipeTecnica, registrarGratificacao,
  removerAnexoDoContratoServico, ROTULO_FUNCAO, salvarContratoServico, tituloDoContratoServico,
} from '@/domain/equipeTecnica'
import { itensDoMenuDaObra } from '@/domain/menu'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis } from '@/domain/permissoes'
import type { ArquivoRevisao, BaseDados, ContratoServico, FuncaoServico } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { semGritar } from '@/domain/nomes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Faixa, SemPermissao, Seletor, Tela, Vazio } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { Quadro, Secao } from '@/ui/quadro'
import { Etiqueta } from '@/ui/lista'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

function numero(texto: string): number {
  const valor = interpretarNumero(texto)
  return typeof valor === 'number' ? valor : 0
}
function data(texto: string): string {
  const iso = interpretarData(texto)
  return iso && iso !== 'invalida' ? iso : ''
}

function Valores({ itens }: { itens: [string, number][] }) {
  return (
    <View style={estilos.valores}>
      {itens.map(([rotulo, valor]) => (
        <View key={rotulo} style={{ flex: 1 }}>
          <Text style={estilos.detalhe}>{rotulo}</Text>
          <Text style={estilos.nome} numberOfLines={1} adjustsFontSizeToFit>{formatarMoeda(valor)}</Text>
        </View>
      ))}
    </View>
  )
}

function useObraDaEquipe(base: BaseDados, obraId: string) {
  const { usuario, perfil } = useFormulario()
  const obra = usuario && perfil ? obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId) : undefined
  return { usuario, perfil, obra }
}

/** Lista dos contratos da equipe técnica de uma obra. Só o administrador. */
export function ListaEquipeTecnica({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  if (!podeGerirEquipeTecnica(base, usuario.id)) return <SemPermissao />
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <Tela titulo="Equipe técnica"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const contratos = contratosServicoDaObra(base, obraId)
  const hoje = hojeLocal()
  return (
    <Tela titulo="Equipe técnica" subtitulo={semGritar(obra.nome)} tituloMenor subtituloDiscreto compacto={false} filete lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}>
      <View style={{ gap: 8 }}>
        <Botao rotulo="Novo contrato" onPress={() => router.push(`/andamento/${obraId}/equipe/novo`)} />
        <Text style={estilos.detalhe}>Contratos do engenheiro e do encarregado, com as parcelas mensais e as gratificações. Só o administrador vê.</Text>
        {contratos.length === 0 ? <Vazio titulo="Nenhum contrato" texto="Cadastre o contrato do engenheiro ou do encarregado desta obra." /> : null}
        {contratos.map((contrato) => {
          const atrasadas = parcelasDoContratoServico(contrato, hoje).filter((linha) => linha.situacao === 'atrasada').length
          const pago = pagoDoContratoServico(contrato)
          return (
            <Pressable key={contrato.id} accessibilityRole="button" onPress={() => router.push(`/andamento/${obraId}/equipe/${contrato.id}`)}>
              <Quadro
                titulo={`${nomeDoContratadoServico(base, contrato)} · ${ROTULO_FUNCAO[contrato.funcao]}`}
                direita={atrasadas ? <Etiqueta texto={`${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}`} tom="ruim" /> : undefined}
              >
                <Text style={estilos.detalhe}>{`${tituloDoContratoServico(contrato.numero)} · ${formatarDataIso(contrato.inicio)} a ${formatarDataIso(contrato.fim)}`}</Text>
                <Valores itens={[['Por mês', contrato.valorMensal], ['Pago', pago], ['Falta', Math.max(0, contrato.valor - pago)]]} />
                {contrato.anexos.length === 0 ? <View style={{ flexDirection: 'row' }}><Etiqueta texto="Sem o contrato assinado" tom="ruim" /></View> : null}
              </Quadro>
            </Pressable>
          )
        })}
      </View>
    </Tela>
  )
}

/** Um contrato da equipe técnica (ou o formulário de um novo). */
export function ContratoDeServico({ obraId, contratoId }: { obraId: string; contratoId: string }) {
  const { base, usuario, perfil } = useFormulario()
  if (!base || !usuario || !perfil) return null
  if (!podeGerirEquipeTecnica(base, usuario.id)) return <SemPermissao />
  if (!obrasVisiveis(base, usuario, perfil).some((item) => item.id === obraId)) return <Tela titulo="Equipe técnica"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (contratoId === 'novo') return <Novo base={base} obraId={obraId} />
  const contrato = base.contratosServico.find((item) => item.id === contratoId && item.obraId === obraId)
  if (!contrato) return <Tela titulo="Equipe técnica"><Faixa tom="erro" texto="Contrato não encontrado." /></Tela>
  return <Detalhe base={base} contrato={contrato} />
}

function Novo({ base, obraId }: { base: BaseDados; obraId: string }) {
  const { usuario, obra } = useObraDaEquipe(base, obraId)
  const formulario = useFormulario()
  const [funcao, setFuncao] = useState<FuncaoServico>('engenheiro')
  const [pessoaId, setPessoaId] = useState('')
  const [mensal, setMensal] = useState('')
  const [inicio, setInicio] = useState('')
  const [fim, setFim] = useState('')
  const [obs, setObs] = useState('')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  if (!usuario) return null
  const parceiros = parceirosDaFuncao(base, funcao)
  const previa = gerarParcelasMensais(numero(mensal), data(inicio), data(fim))

  async function salvar() {
    const resultado = salvarContratoServico(base, usuario!.id, obraId, { funcao, pessoaId, valorMensal: numero(mensal), inicio: data(inicio), fim: data(fim), observacao: obs, anexos }, relogio)
    if (resultado.ok && anexos.length === 0) {
      const sim = await confirmar('Salvar sem o contrato assinado?', 'A foto ou o PDF do contrato é importante. Se salvar agora sem ele, você receberá um alerta até anexar.', 'Salvar sem anexo', 'Voltar e anexar')
      if (!sim) return
    }
    await formulario.executar(resultado)
  }

  return (
    <Tela titulo="Novo contrato de serviço" subtitulo={semGritar(obra?.nome ?? '')} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 10 }}>
        <Seletor rotulo="Função" valor={funcao} opcoes={[{ valor: 'engenheiro', rotulo: 'Engenheiro' }, { valor: 'encarregado', rotulo: 'Encarregado' }]} onChange={(v) => { setFuncao(v as FuncaoServico); setPessoaId('') }} />
        <Seletor
          rotulo="Parceiro" valor={pessoaId} opcoes={parceiros.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={(v) => setPessoaId(v ?? '')} erro={formulario.erros.pessoaId}
          dica={parceiros.length === 0 ? `Nenhum parceiro cadastrado como ${funcao}. Cadastre em Parceiros.` : undefined}
        />
        <CampoValor rotulo="Valor mensal (R$)" valor={mensal} onChange={setMensal} erro={formulario.erros.valorMensal} />
        <CampoData rotulo="Data de início" valor={inicio} onChange={setInicio} erro={formulario.erros.inicio} />
        <CampoData rotulo="Data final" valor={fim} onChange={setFim} erro={formulario.erros.fim} dica="Uma parcela por mês, no mesmo dia do início, até esta data." />
        {previa.ok ? <Text style={estilos.detalhe}>{previa.datas.length} parcela(s) mensais · total {formatarMoeda(previa.total)}</Text> : null}
        <Campo rotulo="Observação (opcional)" valor={obs} onChange={setObs} multilinha />
        <Quadro titulo="Contrato assinado">
          {anexos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, p) => p !== i))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
        </Quadro>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar contrato'} onPress={salvar} desabilitado={formulario.salvando} />
      </View>
    </Tela>
  )
}

function Detalhe({ base, contrato }: { base: BaseDados; contrato: ContratoServico }) {
  const { usuario, obra } = useObraDaEquipe(base, contrato.obraId)
  const router = useRouter()
  const formulario = useFormulario()
  const gratificacaoForm = useFormulario()
  const edicaoForm = useFormulario()
  const [editando, setEditando] = useState(false)
  const [abertas, setAbertas] = useState<string[]>([])
  const aberta = (secao: string) => abertas.includes(secao)
  const alternar = (secao: string) => () => setAbertas((atual) => (atual.includes(secao) ? atual.filter((item) => item !== secao) : [...atual, secao]))
  const [ePessoa, setEPessoa] = useState(contrato.pessoaId)
  const [eMensal, setEMensal] = useState(mascararValor(String(Math.round(contrato.valorMensal * 100))))
  const [eInicio, setEInicio] = useState(formatarDataIso(contrato.inicio))
  const [eFim, setEFim] = useState(formatarDataIso(contrato.fim))
  const [eObs, setEObs] = useState(contrato.observacao)
  const [gValor, setGValor] = useState('')
  const [gData, setGData] = useState(() => formatarDataIso(hojeLocal()))
  const [gMotivo, setGMotivo] = useState('')
  const [gConta, setGConta] = useState<string | null>(null)
  const [gAnexos, setGAnexos] = useState<ArquivoRevisao[]>([])
  if (!usuario) return null
  const hoje = hojeLocal()
  const parcelas = parcelasDoContratoServico(contrato, hoje)
  const pago = pagoDoContratoServico(contrato)
  const proxima = parcelas.find((linha) => linha.situacao !== 'paga')
  const pagas = parcelas.filter((linha) => linha.situacao === 'paga').length
  const semComprovante = contrato.pagamentos.some((item) => item.anexos.length === 0)
  const abrir = (anexoId: string) => router.push(`/andamento/${contrato.obraId}/equipe/anexo/${anexoId}`)

  const temLancamento = contrato.pagamentos.length > 0 || contrato.gratificacoes.length > 0
  function abrirEdicao() {
    setEPessoa(contrato.pessoaId)
    setEMensal(mascararValor(String(Math.round(contrato.valorMensal * 100))))
    setEInicio(formatarDataIso(contrato.inicio))
    setEFim(formatarDataIso(contrato.fim))
    setEObs(contrato.observacao)
    setEditando(true)
  }
  async function salvarEdicao() {
    const resultado = editarContratoServico(base, usuario!.id, contrato.id, { pessoaId: ePessoa, valorMensal: numero(eMensal), inicio: data(eInicio), fim: data(eFim), observacao: eObs }, relogio)
    const salvou = await edicaoForm.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setEditando(false)
  }
  async function anexar(arquivos: ArquivoRevisao[]) {
    await formulario.executar(anexarAoContratoServico(base, usuario!.id, contrato.id, arquivos, relogio), 'ficar')
  }
  async function removerAnexo(anexoId: string) {
    const sim = await confirmar('Remover este anexo?', 'O documento deixa de ficar guardado neste contrato.', 'Remover', 'Cancelar')
    if (sim) await formulario.executar(removerAnexoDoContratoServico(base, usuario!.id, contrato.id, anexoId), 'ficar')
  }
  async function gratificar() {
    const lancada = registrarGratificacao(base, usuario!.id, contrato.id, { data: data(gData), valor: numero(gValor), motivo: gMotivo, anexos: gAnexos }, relogio)
    const resultado = comContaPagadora(lancada, 'gratificacao', contrato.obraId, gConta)
    const salvou = await gratificacaoForm.executar(resultado, 'ficar')
    if (salvou && resultado.ok) { setGValor(''); setGData(formatarDataIso(hojeLocal())); setGMotivo(''); setGAnexos([]); setGConta(null) }
  }
  async function excluirPag(id: string) {
    const sim = await confirmar('Excluir este pagamento?', 'O valor deixa de contar como pago e sai do resumo da obra.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirPagamentoServico(base, usuario!.id, contrato.id, id), 'ficar')
  }
  async function excluirGrat(id: string) {
    const sim = await confirmar('Excluir esta gratificação?', 'O valor sai do resumo da obra.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirGratificacao(base, usuario!.id, contrato.id, id), 'ficar')
  }
  async function excluir() {
    const sim = await confirmar('Excluir este contrato?', 'O contrato e os anexos deixam de existir. Só é possível se não houver pagamentos nem gratificações.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirContratoServico(base, usuario!.id, contrato.id))
  }

  return (
    <Tela titulo={tituloDoContratoServico(contrato.numero)} subtitulo={semGritar(obra?.nome ?? '')} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Quadro titulo={`${nomeDoContratadoServico(base, contrato)} · ${ROTULO_FUNCAO[contrato.funcao]}`} direita={proxima?.situacao === 'atrasada' ? <Etiqueta texto="Atrasada" tom="ruim" /> : undefined}>
          <Valores itens={[['Contrato', contrato.valor], ['Pago', pago], ['Falta', Math.max(0, contrato.valor - pago)]]} />
          <Text style={estilos.detalhe}>{`${formatarMoeda(contrato.valorMensal)} por mês · ${formatarDataIso(contrato.inicio)} a ${formatarDataIso(contrato.fim)}`}</Text>
          <Text style={estilos.detalhe}>{proxima ? `${proxima.situacao === 'atrasada' ? 'Parcela atrasada' : 'Próxima parcela'}: ${formatarDataIso(proxima.parcela.data)} · ${formatarMoeda(proxima.falta)}` : 'Todas as parcelas estão pagas.'}</Text>
        </Quadro>

        <Secao titulo="Combinado e edição" aberta={aberta('combinado')} onAlternar={alternar('combinado')}>
          {contrato.observacao ? <Text style={estilos.detalhe}>{contrato.observacao}</Text> : null}
          {!editando ? <Botao pequeno rotulo="Editar contrato" variante="secundario" onPress={abrirEdicao} testID="editar-contrato-servico" /> : null}
        {editando ? (
          <View style={{ gap: 10 }}>
            <Text style={estilos.detalhe}>Parcelas que já têm pagamento não mudam. As outras são refeitas pelo novo valor e pelas novas datas.</Text>
            <Seletor
              rotulo="Parceiro" valor={ePessoa} opcoes={parceirosDaFuncao(base, contrato.funcao).map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={(v) => setEPessoa(v ?? contrato.pessoaId)}
              erro={edicaoForm.erros.pessoaId} editavel={!temLancamento} dica={temLancamento ? 'Só dá para trocar o parceiro enquanto não há pagamento nem gratificação.' : undefined}
            />
            <CampoValor rotulo="Valor mensal (R$)" valor={eMensal} onChange={setEMensal} erro={edicaoForm.erros.valorMensal} />
            <CampoData rotulo="Data de início" valor={eInicio} onChange={setEInicio} erro={edicaoForm.erros.inicio} />
            <CampoData rotulo="Data final" valor={eFim} onChange={setEFim} erro={edicaoForm.erros.fim} />
            <Campo rotulo="Observação (opcional)" valor={eObs} onChange={setEObs} multilinha />
            {edicaoForm.erro ? <Faixa tom="erro" texto={edicaoForm.erro} /> : null}
            <Botao rotulo={edicaoForm.salvando ? 'Salvando…' : 'Salvar alterações'} onPress={salvarEdicao} desabilitado={edicaoForm.salvando} />
            <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEditando(false)} desabilitado={edicaoForm.salvando} />
          </View>
        ) : null}
        </Secao>

        <Secao
          titulo="Contrato assinado" aberta={aberta('assinado')} onAlternar={alternar('assinado')}
          detalhe={contrato.anexos.length === 0 ? 'falta anexar' : `${contrato.anexos.length} ${contrato.anexos.length === 1 ? 'anexo' : 'anexos'}`}
          alerta={contrato.anexos.length === 0}
        >
          {contrato.anexos.length === 0 ? <Faixa tom="alerta" texto="Sem o contrato assinado. Anexe a foto ou o PDF." /> : null}
          {contrato.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} onRemover={() => removerAnexo(anexo.id)} />)}
          <EscolherAnexo aoEscolher={anexar} desabilitado={formulario.salvando} />
        </Secao>

        <Secao titulo="Parcelas" aberta={aberta('parcelas')} onAlternar={alternar('parcelas')} detalhe={`${pagas} de ${parcelas.length} pagas`}>
          {parcelas.map((linha) => (
            <View key={linha.parcela.id} style={estilos.pagamento}>
              <Text style={estilos.nome}>{linha.parcela.rotulo} · {formatarMoeda(linha.parcela.valor)} · {formatarDataIso(linha.parcela.data)}</Text>
              <Text style={[estilos.detalhe, linha.situacao === 'atrasada' ? { color: tema.perigo } : null]}>
                {ROTULO_SITUACAO_PARCELA[linha.situacao]}{linha.situacao === 'paga' ? '' : ` · falta ${formatarMoeda(linha.falta)}`}
              </Text>
            </View>
          ))}
        </Secao>

        <Secao
          titulo="Pagamentos" aberta={aberta('pagamentos')} onAlternar={alternar('pagamentos')}
          detalhe={semComprovante ? 'falta comprovante' : `${contrato.pagamentos.length} ${contrato.pagamentos.length === 1 ? 'feito' : 'feitos'}`}
          alerta={semComprovante}
        >
          {contrato.pagamentos.length === 0 ? <Text style={estilos.detalhe}>Nenhum pagamento registrado.</Text> : null}
          {contrato.pagamentos.map((item) => (
            <View key={item.id} style={estilos.pagamento}>
              <Text style={estilos.nome}>{formatarMoeda(item.valor)} · {formatarDataIso(item.data)}{item.parcelaId ? ` · ${contrato.parcelas.find((p) => p.id === item.parcelaId)?.rotulo ?? ''}` : ' · avulso'}</Text>
              {item.contaPaga ? <Text style={estilos.detalhe}>{`Conta: ${item.contaPaga}`}</Text> : null}
              {item.observacao ? <Text style={estilos.detalhe}>{item.observacao}</Text> : null}
              {item.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} />)}
              <EscolherAnexo aoEscolher={(arquivos) => formulario.executar(anexarAoPagamentoServico(base, usuario!.id, contrato.id, item.id, arquivos, relogio), 'ficar')} desabilitado={formulario.salvando} />
              <Pressable accessibilityRole="button" onPress={() => excluirPag(item.id)}><Text style={estilos.remover}>Excluir pagamento</Text></Pressable>
            </View>
          ))}
          <Text style={estilos.detalhe}>Os pagamentos são registrados em Contas a pagar, no Financeiro.</Text>
        </Secao>

        <Secao titulo="Gratificações" aberta={aberta('gratificacoes')} onAlternar={alternar('gratificacoes')} detalhe={formatarMoeda(gratificadoDoContratoServico(contrato))}>
          <Text style={estilos.detalhe}>Ficam fora do valor contratado e podem ser lançadas a qualquer momento, inclusive no fim da obra.</Text>
          {contrato.gratificacoes.map((item) => (
            <View key={item.id} style={estilos.pagamento}>
              <Text style={estilos.nome}>{formatarMoeda(item.valor)} · {formatarDataIso(item.data)}</Text>
              <Text style={estilos.detalhe}>{item.motivo}</Text>
              {item.contaPaga ? <Text style={estilos.detalhe}>{`Conta: ${item.contaPaga}`}</Text> : null}
              {item.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} />)}
              <Pressable accessibilityRole="button" onPress={() => excluirGrat(item.id)}><Text style={estilos.remover}>Excluir gratificação</Text></Pressable>
            </View>
          ))}
          <View style={estilos.pagamento}>
            <Text style={estilos.nome}>Registrar gratificação</Text>
            <CampoValor rotulo="Valor (R$)" valor={gValor} onChange={setGValor} erro={gratificacaoForm.erros.valor} />
            <CampoData rotulo="Data" valor={gData} onChange={setGData} erro={gratificacaoForm.erros.data} />
            <CampoContaPagadora base={base} obraId={contrato.obraId} valor={gConta} onChange={setGConta} />
            <Campo rotulo="Motivo" valor={gMotivo} onChange={setGMotivo} erro={gratificacaoForm.erros.motivo} multilinha />
            {gAnexos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setGAnexos((atual) => atual.filter((_, p) => p !== i))} />)}
            <EscolherAnexo aoEscolher={(arquivos) => setGAnexos((atual) => [...atual, ...arquivos])} desabilitado={gratificacaoForm.salvando} />
            {gratificacaoForm.erro ? <Faixa tom="erro" texto={gratificacaoForm.erro} /> : null}
            <Botao rotulo={gratificacaoForm.salvando ? 'Salvando…' : 'Registrar gratificação'} onPress={gratificar} desabilitado={gratificacaoForm.salvando} />
          </View>
        </Secao>

        <Pressable accessibilityRole="button" accessibilityLabel="Excluir contrato" hitSlop={8} onPress={excluir} disabled={formulario.salvando}><Text style={estilos.excluirContrato}>Excluir contrato</Text></Pressable>
      </View>
    </Tela>
  )
}

export function VerAnexoDoServico({ obraId, anexoId }: { obraId: string; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const contrato = base.contratosServico.find((item) => item.obraId === obraId && (
    item.anexos.some((a) => a.id === anexoId) || item.pagamentos.some((p) => p.anexos.some((a) => a.id === anexoId)) || item.gratificacoes.some((g) => g.anexos.some((a) => a.id === anexoId))
  ))
  const anexo = contrato ? [...contrato.anexos, ...contrato.pagamentos.flatMap((p) => p.anexos), ...contrato.gratificacoes.flatMap((g) => g.anexos)].find((a) => a.id === anexoId) : undefined
  return <VisorDeAnexo anexo={anexo} subtitulo={contrato ? `${nomeDoContratadoServico(base, contrato)} · ${tituloDoContratoServico(contrato.numero)}` : ''} permitido={podeGerirEquipeTecnica(base, usuario.id)} />
}

const estilos = estilosDoTema(() => ({
  valores: { flexDirection: 'row', gap: 8 },
  excluirContrato: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 8 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  pagamento: { gap: 6, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
}))
