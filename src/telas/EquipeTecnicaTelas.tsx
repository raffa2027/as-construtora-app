import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { ROTULO_SITUACAO_PARCELA } from '@/domain/empreitadas'
import {
  anexarAoContratoServico, anexarAoPagamentoServico, contratosServicoDaObra, editarContratoServico, excluirContratoServico, excluirGratificacao, excluirPagamentoServico, gerarParcelasMensais, gratificadoDoContratoServico,
  nomeDoContratadoServico, pagoDoContratoServico, parceirosDaFuncao, parcelasDoContratoServico, podeGerirEquipeTecnica, registrarGratificacao, registrarPagamentoServico,
  removerAnexoDoContratoServico, ROTULO_FUNCAO, salvarContratoServico, tituloDoContratoServico,
} from '@/domain/equipeTecnica'
import { itensDoMenuDaObra } from '@/domain/menu'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis } from '@/domain/permissoes'
import type { ArquivoRevisao, BaseDados, ContratoServico, FuncaoServico } from '@/domain/tipos'
import { hojeLocal } from '@/telas/hoje'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Cartao, Faixa, SemPermissao, Seletor, Tela, Vazio } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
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
    <Tela titulo="Equipe técnica" subtitulo={obra.nome} lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} />}>
      <Text style={estilos.detalhe}>Contratos de prestação de serviço do engenheiro e do encarregado, com as parcelas mensais e as gratificações. Só o administrador vê esta tela.</Text>
      <Botao rotulo="Novo contrato" onPress={() => router.push(`/andamento/${obraId}/equipe/novo`)} />
      {contratos.length === 0 ? <Vazio titulo="Nenhum contrato" texto="Cadastre o contrato do engenheiro ou do encarregado desta obra." /> : null}
      {contratos.map((contrato) => {
        const atrasadas = parcelasDoContratoServico(contrato, hoje).filter((linha) => linha.situacao === 'atrasada').length
        return (
          <Cartao
            key={contrato.id}
            titulo={`${nomeDoContratadoServico(base, contrato)} · ${ROTULO_FUNCAO[contrato.funcao]}`}
            detalhe={`${tituloDoContratoServico(contrato.numero)} · ${formatarMoeda(contrato.valorMensal)} por mês · pago ${formatarMoeda(pagoDoContratoServico(contrato))} de ${formatarMoeda(contrato.valor)}`}
            detalhe2={[atrasadas ? `${atrasadas} parcela(s) atrasada(s)` : '', contrato.anexos.length === 0 ? 'Sem o contrato assinado' : ''].filter(Boolean).join(' · ') || undefined}
            onPress={() => router.push(`/andamento/${obraId}/equipe/${contrato.id}`)}
          />
        )
      })}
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
    <Tela titulo="Novo contrato de serviço" subtitulo={obra?.nome}>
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
        <View style={estilos.painel}>
          <Text style={estilos.titulo}>Contrato assinado</Text>
          {anexos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, p) => p !== i))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
        </View>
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
  const pagamentoForm = useFormulario()
  const gratificacaoForm = useFormulario()
  const edicaoForm = useFormulario()
  const [editando, setEditando] = useState(false)
  const [ePessoa, setEPessoa] = useState(contrato.pessoaId)
  const [eMensal, setEMensal] = useState(mascararValor(String(Math.round(contrato.valorMensal * 100))))
  const [eInicio, setEInicio] = useState(formatarDataIso(contrato.inicio))
  const [eFim, setEFim] = useState(formatarDataIso(contrato.fim))
  const [eObs, setEObs] = useState(contrato.observacao)
  const [pagoValor, setPagoValor] = useState('')
  const [pagoData, setPagoData] = useState(() => formatarDataIso(hojeLocal()))
  const [pagoParcela, setPagoParcela] = useState('')
  const [pagoObs, setPagoObs] = useState('')
  const [pagoAnexos, setPagoAnexos] = useState<ArquivoRevisao[]>([])
  const [gValor, setGValor] = useState('')
  const [gData, setGData] = useState(() => formatarDataIso(hojeLocal()))
  const [gMotivo, setGMotivo] = useState('')
  const [gAnexos, setGAnexos] = useState<ArquivoRevisao[]>([])
  if (!usuario) return null
  const hoje = hojeLocal()
  const parcelas = parcelasDoContratoServico(contrato, hoje)
  const pago = pagoDoContratoServico(contrato)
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
  /** Ao escolher a parcela, o valor vem preenchido com o que falta dela. Dá para mudar. */
  function escolherParcela(id: string | null) {
    setPagoParcela(id ?? '')
    const linha = parcelas.find((item) => item.parcela.id === id)
    if (linha) setPagoValor(mascararValor(String(Math.round(linha.falta * 100))))
  }
  async function pagar() {
    const resultado = registrarPagamentoServico(base, usuario!.id, contrato.id, { data: data(pagoData), valor: numero(pagoValor), observacao: pagoObs, parcelaId: pagoParcela || null, anexos: pagoAnexos }, relogio)
    const salvou = await pagamentoForm.executar(resultado, 'ficar')
    if (salvou && resultado.ok) { setPagoValor(''); setPagoData(formatarDataIso(hojeLocal())); setPagoParcela(''); setPagoObs(''); setPagoAnexos([]) }
  }
  async function gratificar() {
    const resultado = registrarGratificacao(base, usuario!.id, contrato.id, { data: data(gData), valor: numero(gValor), motivo: gMotivo, anexos: gAnexos }, relogio)
    const salvou = await gratificacaoForm.executar(resultado, 'ficar')
    if (salvou && resultado.ok) { setGValor(''); setGData(formatarDataIso(hojeLocal())); setGMotivo(''); setGAnexos([]) }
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
    <Tela titulo={`${nomeDoContratadoServico(base, contrato)} · ${ROTULO_FUNCAO[contrato.funcao]}`} subtitulo={`${obra?.nome ?? ''} · ${tituloDoContratoServico(contrato.numero)}`}>
      <View style={{ gap: 12 }}>
        <View style={estilos.painel}>
          <Text style={estilos.titulo}>Combinado</Text>
          <Text style={estilos.detalhe}>{formatarMoeda(contrato.valorMensal)} por mês · de {formatarDataIso(contrato.inicio)} a {formatarDataIso(contrato.fim)}</Text>
          <Text style={estilos.detalhe}>Total {formatarMoeda(contrato.valor)} · pago {formatarMoeda(pago)} · saldo {formatarMoeda(Math.max(0, contrato.valor - pago))}</Text>
          {contrato.observacao ? <Text style={estilos.detalhe}>{contrato.observacao}</Text> : null}
          {!editando ? <Botao pequeno rotulo="Editar contrato" variante="secundario" onPress={abrirEdicao} testID="editar-contrato-servico" /> : null}
        </View>

        {editando ? (
          <View style={estilos.painel}>
            <Text style={estilos.titulo}>Editar contrato</Text>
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

        <View style={estilos.painel}>
          <Text style={estilos.titulo}>Contrato assinado</Text>
          {contrato.anexos.length === 0 ? <Faixa tom="alerta" texto="Sem o contrato assinado. Anexe a foto ou o PDF." /> : null}
          {contrato.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} onRemover={() => removerAnexo(anexo.id)} />)}
          <EscolherAnexo aoEscolher={anexar} desabilitado={formulario.salvando} />
        </View>

        <View style={estilos.painel}>
          <Text style={estilos.titulo}>Parcelas</Text>
          {parcelas.map((linha) => (
            <View key={linha.parcela.id} style={estilos.pagamento}>
              <Text style={estilos.nome}>{linha.parcela.rotulo} · {formatarMoeda(linha.parcela.valor)} · {formatarDataIso(linha.parcela.data)}</Text>
              <Text style={[estilos.detalhe, linha.situacao === 'atrasada' ? { color: tema.perigo } : null]}>
                {ROTULO_SITUACAO_PARCELA[linha.situacao]}{linha.situacao === 'paga' ? '' : ` · falta ${formatarMoeda(linha.falta)}`}
              </Text>
            </View>
          ))}
        </View>

        <View style={estilos.painel}>
          <Text style={estilos.titulo}>Pagamentos</Text>
          {contrato.pagamentos.length === 0 ? <Text style={estilos.detalhe}>Nenhum pagamento registrado.</Text> : null}
          {contrato.pagamentos.map((item) => (
            <View key={item.id} style={estilos.pagamento}>
              <Text style={estilos.nome}>{formatarMoeda(item.valor)} · {formatarDataIso(item.data)}{item.parcelaId ? ` · ${contrato.parcelas.find((p) => p.id === item.parcelaId)?.rotulo ?? ''}` : ' · avulso'}</Text>
              {item.observacao ? <Text style={estilos.detalhe}>{item.observacao}</Text> : null}
              {item.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} />)}
              <EscolherAnexo aoEscolher={(arquivos) => formulario.executar(anexarAoPagamentoServico(base, usuario!.id, contrato.id, item.id, arquivos, relogio), 'ficar')} desabilitado={formulario.salvando} />
              <Pressable accessibilityRole="button" onPress={() => excluirPag(item.id)}><Text style={estilos.remover}>Excluir pagamento</Text></Pressable>
            </View>
          ))}
          <View style={estilos.pagamento}>
            <Text style={estilos.nome}>Registrar pagamento</Text>
            <Seletor rotulo="Parcela (opcional)" valor={pagoParcela} opcoes={[{ valor: '', rotulo: 'Pagamento avulso' }, ...parcelas.filter((l) => l.situacao !== 'paga').map((l) => ({ valor: l.parcela.id, rotulo: `${l.parcela.rotulo} · ${formatarDataIso(l.parcela.data)} · falta ${formatarMoeda(l.falta)}` }))]} onChange={escolherParcela} />
            <CampoValor rotulo="Valor pago (R$)" valor={pagoValor} onChange={setPagoValor} erro={pagamentoForm.erros.valor} />
            <CampoData rotulo="Data do pagamento" valor={pagoData} onChange={setPagoData} erro={pagamentoForm.erros.data} />
            <Campo rotulo="Observação (opcional)" valor={pagoObs} onChange={setPagoObs} />
            {pagoAnexos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setPagoAnexos((atual) => atual.filter((_, p) => p !== i))} />)}
            <EscolherAnexo aoEscolher={(arquivos) => setPagoAnexos((atual) => [...atual, ...arquivos])} desabilitado={pagamentoForm.salvando} />
            {pagamentoForm.erro ? <Faixa tom="erro" texto={pagamentoForm.erro} /> : null}
            <Botao rotulo={pagamentoForm.salvando ? 'Salvando…' : 'Registrar pagamento'} onPress={pagar} desabilitado={pagamentoForm.salvando} />
          </View>
        </View>

        <View style={estilos.painel}>
          <Text style={estilos.titulo}>Gratificações · {formatarMoeda(gratificadoDoContratoServico(contrato))}</Text>
          <Text style={estilos.detalhe}>Ficam fora do valor contratado e podem ser lançadas a qualquer momento, inclusive no fim da obra.</Text>
          {contrato.gratificacoes.map((item) => (
            <View key={item.id} style={estilos.pagamento}>
              <Text style={estilos.nome}>{formatarMoeda(item.valor)} · {formatarDataIso(item.data)}</Text>
              <Text style={estilos.detalhe}>{item.motivo}</Text>
              {item.anexos.map((anexo) => <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => abrir(anexo.id)} />)}
              <Pressable accessibilityRole="button" onPress={() => excluirGrat(item.id)}><Text style={estilos.remover}>Excluir gratificação</Text></Pressable>
            </View>
          ))}
          <View style={estilos.pagamento}>
            <Text style={estilos.nome}>Registrar gratificação</Text>
            <CampoValor rotulo="Valor (R$)" valor={gValor} onChange={setGValor} erro={gratificacaoForm.erros.valor} />
            <CampoData rotulo="Data" valor={gData} onChange={setGData} erro={gratificacaoForm.erros.data} />
            <Campo rotulo="Motivo" valor={gMotivo} onChange={setGMotivo} erro={gratificacaoForm.erros.motivo} multilinha />
            {gAnexos.map((anexo, i) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${i}`} anexo={anexo} onRemover={() => setGAnexos((atual) => atual.filter((_, p) => p !== i))} />)}
            <EscolherAnexo aoEscolher={(arquivos) => setGAnexos((atual) => [...atual, ...arquivos])} desabilitado={gratificacaoForm.salvando} />
            {gratificacaoForm.erro ? <Faixa tom="erro" texto={gratificacaoForm.erro} /> : null}
            <Botao rotulo={gratificacaoForm.salvando ? 'Salvando…' : 'Registrar gratificação'} onPress={gratificar} desabilitado={gratificacaoForm.salvando} />
          </View>
        </View>

        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        <Botao rotulo="Excluir contrato" variante="perigo" onPress={excluir} desabilitado={formulario.salvando} />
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

const estilos = StyleSheet.create({
  painel: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 10 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  pagamento: { gap: 6, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
})
