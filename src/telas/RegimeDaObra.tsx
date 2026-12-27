import { useState } from 'react'
import { View } from 'react-native'
import { contasQueVencemDepoisDaBaixa, recorrentesQueABaixaPausa } from '@/domain/baixaDaSpe'
import { formatarDataIso, formatarMoeda, interpretarData } from '@/domain/datas'
import { nomeDaEmpresa } from '@/domain/empresas'
import { formatarCnpj, soDigitos } from '@/domain/pessoa'
import { dadosFiscaisDaObra, entradaDoRegime, nomeDoCnpj, opcoesDeSituacao, regimeDaEmpresa, ROTULO_REGIME, rotuloDaSituacao, salvarRegimeComEmpresa, temCnpjProprio, encerrarCnpjDaObra, desfazerEncerramentoDoCnpj, unidadesSemVendaConcluida, type EntradaRegime } from '@/domain/regimeObra'
import type { BaseDados, ContaRecorrente, Empresa, Obra, SituacaoCnpjDaObra } from '@/domain/tipos'
import { EscolherEmpresa } from '@/telas/EscolherEmpresa'
import { useFormulario } from '@/telas/usarFormulario'
import { confirmar } from '@/ui/confirmar'
import { Botao, Campo, CampoData, Faixa, Seletor } from '@/ui/componentes'
import { DadoDaFicha, ficha, SecaoDaFicha } from '@/ui/ficha'

const nomeDaConta = (base: BaseDados, conta: ContaRecorrente) =>
  [base.categoriasDespesa.find((item) => item.id === conta.categoriaId)?.nome, conta.detalhe].filter(Boolean).join(' · ')

/** O que a baixa da SPE faz com as contas, mostrado antes de confirmar. */
function AvisoDaBaixa({ base, obraId, data }: { base: BaseDados; obraId: string; data: string }) {
  const pausadas = recorrentesQueABaixaPausa(base, obraId)
  const dia = interpretarData(data)
  const depois = dia && dia !== 'invalida' ? contasQueVencemDepoisDaBaixa(base, obraId, dia) : []
  return (
    <>
      {pausadas.length ? <Faixa tom="alerta" texto={`A baixa pausa as contas que se repetem desta SPE:\n${pausadas.map((item) => `• ${nomeDaConta(base, item)} · ${formatarMoeda(item.valor)}`).join('\n')}`} /> : null}
      {depois.length ? <Faixa tom="alerta" texto={`Em aberto com vencimento depois da baixa (nada é apagado; exclua as que não forem devidas):\n${depois.map((item) => `• ${formatarDataIso(item.vencimento ?? item.data)} · ${item.descricao} · ${formatarMoeda(item.valor)}`).join('\n')}`} /> : null}
    </>
  )
}

/** Regime e CNPJ da obra. Só o administrador chega aqui: são dados fiscais. */
export function RegimeEcnpjDaObra({ obra, abrirEncerramento }: { obra: Obra; /** Vem do alerta: já abre a janela de encerramento. */ abrirEncerramento?: boolean }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [editando, setEditando] = useState(false)
  const [encerrando, setEncerrando] = useState(Boolean(abrirEncerramento))
  const [dataEncerramento, setDataEncerramento] = useState('')
  const [entrada, setEntrada] = useState<EntradaRegime>(() => entradaDoRegime(base ? dadosFiscaisDaObra(base, obra.id) : undefined, formatarDataIso))
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  if (!base || !usuario?.administradorGeral) return null
  const dados = dadosFiscaisDaObra(base, obra.id)
  const atualizar = <K extends keyof EntradaRegime>(campo: K, valor: EntradaRegime[K]) => setEntrada((atual) => ({ ...atual, [campo]: valor }))
  const cnpj = dados?.cnpjDaObra
  const faltam = unidadesSemVendaConcluida(base, obra.id)
  const empresaDaObra = base.empresas.find((item) => item.id === obra.empresaDeVendasId)
  // A empresa que já corresponde ao que está salvo: a do CNPJ da obra ou, sem CNPJ próprio, a que vende.
  const empresaSalva = temCnpjProprio(dados?.regime)
    ? base.empresas.find((item) => item.cnpj === soDigitos(cnpj?.cnpj ?? ''))?.id ?? null
    : obra.empresaDeVendasId ?? null
  function escolher(empresa: Empresa | null) {
    // Voltando à empresa salva, volta o que estava.
    if (dados?.regime && (empresa?.id ?? null) === empresaSalva) {
      setEntrada(entradaDoRegime(dados, formatarDataIso))
      setEmpresaId(empresaSalva)
      return
    }
    setEmpresaId(empresa?.id ?? null)
    const regime = empresa ? regimeDaEmpresa(empresa) : null
    const proprio = empresa && temCnpjProprio(regime)
    setEntrada((atual) => ({
      ...atual, regime, cnpj: proprio ? formatarCnpj(empresa.cnpj) : '', razaoSocial: proprio ? empresa.razaoSocial : '',
      situacao: proprio && atual.situacao === 'em_abertura' ? 'ativo' : atual.situacao,
    }))
  }
  function editar() {
    setEntrada(entradaDoRegime(dados, formatarDataIso))
    setEmpresaId(empresaSalva)
    // Obra que já tinha a empresa e não o regime: ele sai dela.
    if (!dados?.regime && empresaDaObra) escolher(empresaDaObra)
    setEditando(true)
  }
  const linhas = [
    { titulo: 'Empresa responsável', valor: empresaDaObra ? nomeDaEmpresa(empresaDaObra) : '' },
    { titulo: 'Regime', valor: dados?.regime ? ROTULO_REGIME[dados?.regime] : '' },
    ...(dados?.regime && dados.regime !== 'ret' ? [{ titulo: 'Imposto sobre a Caixa', valor: `${String(dados.impostoPercentual ?? 6).replace('.', ',')}%${dados.impostoPercentual === undefined ? ' (padrão)' : ''}` }] : []),
    ...(temCnpjProprio(dados?.regime) ? [
      { titulo: `CNPJ da ${nomeDoCnpj(dados?.regime)}`, valor: cnpj?.cnpj ?? '' },
      { titulo: 'Razão social', valor: cnpj?.razaoSocial ?? '' },
      { titulo: 'Situação', valor: cnpj ? rotuloDaSituacao(dados?.regime, cnpj.situacao) : '' },
      { titulo: 'Abertura', valor: cnpj?.abertoEm ? formatarDataIso(cnpj.abertoEm) : '' },
      ...(cnpj?.situacao === 'encerrado' ? [{ titulo: dados?.regime === 'spe' ? 'Baixa' : 'Encerramento', valor: cnpj.encerradoEm ? formatarDataIso(cnpj.encerradoEm) : '' }] : []),
    ] : []),
  ]
  return (
    <View>
      <SecaoDaFicha titulo="Empresa e regime" direita="Só administrador" />
      {!editando ? (
        <>
          {linhas.map((item) => <DadoDaFicha key={item.titulo} titulo={item.titulo} valor={item.valor} />)}
          <View style={ficha.bloco}>
          {formulario.erro && !encerrando ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          {cnpj && temCnpjProprio(dados?.regime) && cnpj.situacao !== 'encerrado' && faltam.length > 0 ? (
            <Faixa tom="alerta" texto={`Só dá para ${dados?.regime === 'spe' ? 'dar baixa na SPE' : 'encerrar a filial'} depois que todas as unidades tiverem a venda concluída. Faltam: ${faltam.join(', ')}.`} />
          ) : null}
          {cnpj && temCnpjProprio(dados?.regime) && cnpj.situacao !== 'encerrado' && !encerrando && faltam.length === 0 ? (
            <Botao rotulo={dados?.regime === 'spe' ? 'Dar baixa na SPE' : 'Encerrar a filial'} testID="encerrar-cnpj" onPress={() => { setDataEncerramento(''); setEncerrando(true) }} />
          ) : null}
          {encerrando && cnpj && cnpj.situacao !== 'encerrado' && faltam.length === 0 ? (
            <View style={{ gap: 10 }}>
              <Faixa texto={`Registre só depois que o contador confirmar ${dados?.regime === 'spe' ? 'a baixa da SPE' : 'o encerramento da filial'}. Isto não encerra nada nos órgãos oficiais.`} />
              {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
              <CampoData rotulo={dados?.regime === 'spe' ? 'Data da baixa' : 'Data do encerramento'} valor={dataEncerramento} onChange={setDataEncerramento} erro={formulario.erros.encerradoEm} />
              {dados?.regime === 'spe' ? <AvisoDaBaixa base={base} obraId={obra.id} data={dataEncerramento} /> : null}
              <Botao rotulo={formulario.salvando ? 'Salvando…' : dados?.regime === 'spe' ? 'Confirmar a baixa' : 'Confirmar o encerramento'} desabilitado={formulario.salvando} testID="confirmar-encerrar-cnpj"
                onPress={async () => { if (await formulario.executar(encerrarCnpjDaObra(base, usuario.id, obra.id, dataEncerramento), 'ficar')) setEncerrando(false) }} />
              <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEncerrando(false)} />
            </View>
          ) : null}
          {cnpj?.situacao === 'encerrado' ? (
            <Botao rotulo="Desfazer o encerramento" variante="fantasma" testID="desfazer-encerramento-cnpj"
              onPress={async () => { if (await confirmar('Desfazer o encerramento?', 'O CNPJ volta a ficar ativo e o aviso de encerramento pode voltar a aparecer.', 'Desfazer', 'Voltar')) await formulario.executar(desfazerEncerramentoDoCnpj(base, usuario.id, obra.id), 'ficar') }} />
          ) : null}
          {!encerrando ? <Botao rotulo={dados?.regime ? 'Alterar empresa e CNPJ' : 'Informar a empresa'} variante="secundario" onPress={editar} testID="editar-regime" /> : null}
          </View>
        </>
      ) : (
        <View style={ficha.bloco}>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <EscolherEmpresa base={base} obraId={obra.id} valor={empresaId} onEscolher={escolher} erro={formulario.erros.regime} />
          {temCnpjProprio(entrada.regime) ? (
            <>
              <Faixa texto={entrada.regime === 'spe' ? 'A SPE tem CNPJ novo, que é baixado quando a obra acaba.' : 'A obra tem uma filial só para ela, que é encerrada quando a obra acaba.'} />
              <Campo rotulo="CNPJ" valor={entrada.cnpj} onChange={() => {}} editavel={false} erro={formulario.erros.cnpj} dica="Vem da empresa escolhida." />
              <Campo rotulo="Razão social" valor={entrada.razaoSocial} onChange={() => {}} editavel={false} erro={formulario.erros.razaoSocial} />
              <Seletor rotulo="Situação do CNPJ" valor={entrada.situacao} opcoes={opcoesDeSituacao(entrada.regime)} onChange={(valor) => atualizar('situacao', (valor ?? 'em_abertura') as SituacaoCnpjDaObra)} />
              <CampoData rotulo="Data de abertura" valor={entrada.abertoEm} onChange={(valor) => atualizar('abertoEm', valor)} erro={formulario.erros.abertoEm} />
              {entrada.situacao === 'encerrado' ? <CampoData rotulo={entrada.regime === 'spe' ? 'Data da baixa' : 'Data do encerramento'} valor={entrada.encerradoEm} onChange={(valor) => atualizar('encerradoEm', valor)} erro={formulario.erros.encerradoEm} /> : null}
              {entrada.regime === 'spe' && entrada.situacao === 'encerrado' && cnpj?.situacao !== 'encerrado' ? <AvisoDaBaixa base={base} obraId={obra.id} data={entrada.encerradoEm} /> : null}
            </>
          ) : null}
          {entrada.regime && entrada.regime !== 'ret' ? (
            <Campo rotulo="Imposto sobre o valor da Caixa (%)" valor={entrada.imposto ?? ''} onChange={(valor) => atualizar('imposto', valor.replace(/[^\d,]/g, ''))} teclado="decimal-pad" erro={formulario.erros.imposto} dica="Vazio: vale 6%. Combine o percentual com o seu contador." />
          ) : null}
          {entrada.regime === 'ret' ? <Faixa texto="No RET, a alíquota (1% ou 4%) é escolhida em cada venda, no cartão Valor da Caixa." /> : null}
          <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar'} desabilitado={formulario.salvando} testID="salvar-regime" onPress={() => void formulario.executar(salvarRegimeComEmpresa(base, usuario.id, obra.id, entrada, empresaId), 'ficar').then((ok) => { if (ok) setEditando(false) })} />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEditando(false)} />
        </View>
      )}
    </View>
  )
}
