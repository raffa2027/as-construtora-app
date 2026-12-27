import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso } from '@/domain/datas'
import { nomeDaEmpresa } from '@/domain/empresas'
import { formatarCnpj, soDigitos } from '@/domain/pessoa'
import { dadosFiscaisDaObra, entradaDoRegime, nomeDoCnpj, OPCOES_REGIME, opcoesDeSituacao, ROTULO_REGIME, rotuloDaSituacao, salvarRegimeComEmpresa, temCnpjProprio, encerrarCnpjDaObra, desfazerEncerramentoDoCnpj, unidadesSemVendaConcluida, type EntradaRegime } from '@/domain/regimeObra'
import type { Obra, RegimeDaObra, SituacaoCnpjDaObra } from '@/domain/tipos'
import { EscolherEmpresa } from '@/telas/EscolherEmpresa'
import { useFormulario } from '@/telas/usarFormulario'
import { confirmar } from '@/ui/confirmar'
import { Botao, Campo, CampoData, Faixa, Seletor } from '@/ui/componentes'
import { DadoDaFicha, ficha, SecaoDaFicha } from '@/ui/ficha'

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
  function mudarRegime(regime: RegimeDaObra | null) {
    // Voltando ao regime salvo, volta o que estava; em outro, a empresa é outra.
    if (regime === (dados?.regime ?? null)) {
      setEntrada(entradaDoRegime(dados, formatarDataIso))
      setEmpresaId(empresaSalva)
      return
    }
    setEntrada((atual) => ({ ...atual, regime, cnpj: '', razaoSocial: '' }))
    setEmpresaId(null)
  }
  const linhas = [
    { titulo: 'Regime', valor: dados?.regime ? ROTULO_REGIME[dados?.regime] : '' },
    ...(dados?.regime ? [{ titulo: 'Empresa que vende', valor: empresaDaObra ? nomeDaEmpresa(empresaDaObra) : '' }] : []),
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
      <SecaoDaFicha titulo="Regime e CNPJ" direita="Só administrador" />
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
              <Botao rotulo={formulario.salvando ? 'Salvando…' : dados?.regime === 'spe' ? 'Confirmar a baixa' : 'Confirmar o encerramento'} desabilitado={formulario.salvando} testID="confirmar-encerrar-cnpj"
                onPress={async () => { if (await formulario.executar(encerrarCnpjDaObra(base, usuario.id, obra.id, dataEncerramento), 'ficar')) setEncerrando(false) }} />
              <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEncerrando(false)} />
            </View>
          ) : null}
          {cnpj?.situacao === 'encerrado' ? (
            <Botao rotulo="Desfazer o encerramento" variante="fantasma" testID="desfazer-encerramento-cnpj"
              onPress={async () => { if (await confirmar('Desfazer o encerramento?', 'O CNPJ volta a ficar ativo e o aviso de encerramento pode voltar a aparecer.', 'Desfazer', 'Voltar')) await formulario.executar(desfazerEncerramentoDoCnpj(base, usuario.id, obra.id), 'ficar') }} />
          ) : null}
          {!encerrando ? <Botao rotulo={dados?.regime ? 'Alterar regime e CNPJ' : 'Informar regime e CNPJ'} variante="secundario" onPress={() => { setEntrada(entradaDoRegime(dados, formatarDataIso)); setEmpresaId(empresaSalva); setEditando(true) }} testID="editar-regime" /> : null}
          </View>
        </>
      ) : (
        <View style={ficha.bloco}>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Seletor rotulo="Como a obra será vendida" valor={entrada.regime} permitirVazio rotuloVazio="Escolha o regime" opcoes={OPCOES_REGIME} onChange={(valor) => mudarRegime(valor as RegimeDaObra | null)} erro={formulario.erros.regime} />
          {entrada.regime ? (
            <EscolherEmpresa base={base} regime={entrada.regime} valor={empresaId} onEscolher={(empresa) => {
              setEmpresaId(empresa?.id ?? null)
              if (!temCnpjProprio(entrada.regime)) return
              setEntrada((atual) => ({
                ...atual, cnpj: empresa ? formatarCnpj(empresa.cnpj) : '', razaoSocial: empresa?.razaoSocial ?? '',
                situacao: empresa && atual.situacao === 'em_abertura' ? 'ativo' : atual.situacao,
              }))
            }} />
          ) : null}
          {temCnpjProprio(entrada.regime) ? (
            <>
              <Faixa texto={entrada.regime === 'spe' ? 'A SPE tem CNPJ novo, que é baixado quando a obra acaba.' : 'A obra tem uma filial só para ela, que é encerrada quando a obra acaba.'} />
              <Campo rotulo="CNPJ" valor={entrada.cnpj} onChange={() => {}} editavel={false} erro={formulario.erros.cnpj} dica="Vem da empresa escolhida." />
              <Campo rotulo="Razão social" valor={entrada.razaoSocial} onChange={() => {}} editavel={false} erro={formulario.erros.razaoSocial} />
              <Seletor rotulo="Situação do CNPJ" valor={entrada.situacao} opcoes={opcoesDeSituacao(entrada.regime)} onChange={(valor) => atualizar('situacao', (valor ?? 'em_abertura') as SituacaoCnpjDaObra)} />
              <CampoData rotulo="Data de abertura" valor={entrada.abertoEm} onChange={(valor) => atualizar('abertoEm', valor)} erro={formulario.erros.abertoEm} />
              {entrada.situacao === 'encerrado' ? <CampoData rotulo={entrada.regime === 'spe' ? 'Data da baixa' : 'Data do encerramento'} valor={entrada.encerradoEm} onChange={(valor) => atualizar('encerradoEm', valor)} erro={formulario.erros.encerradoEm} /> : null}
            </>
          ) : null}
          {entrada.regime && entrada.regime !== 'ret' ? (
            <Campo rotulo="Imposto sobre o valor da Caixa (%)" valor={entrada.imposto ?? ''} onChange={(valor) => atualizar('imposto', valor.replace(/[^\d,]/g, ''))} teclado="decimal-pad" erro={formulario.erros.imposto} dica="Vazio: vale 6%. Combine o percentual com o seu contador." />
          ) : null}
          {entrada.regime === 'ret' ? <Faixa texto="No RET, a alíquota (1% ou 4%) é escolhida em cada venda, no cartão Valor da Caixa." /> : null}
          <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar regime'} desabilitado={formulario.salvando} testID="salvar-regime" onPress={() => void formulario.executar(salvarRegimeComEmpresa(base, usuario.id, obra.id, entrada, empresaId), 'ficar').then((ok) => { if (ok) setEditando(false) })} />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEditando(false)} />
        </View>
      )}
    </View>
  )
}
