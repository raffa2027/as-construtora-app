import { useState } from 'react'
import { View } from 'react-native'
import { formatarDataIso } from '@/domain/datas'
import { formatarCnpj } from '@/domain/pessoa'
import { dadosFiscaisDaObra, entradaDoRegime, nomeDoCnpj, OPCOES_REGIME, opcoesDeSituacao, ROTULO_REGIME, rotuloDaSituacao, salvarRegimeDaObra, temCnpjProprio, encerrarCnpjDaObra, desfazerEncerramentoDoCnpj, unidadesSemVendaConcluida, type EntradaRegime } from '@/domain/regimeObra'
import type { Obra, RegimeDaObra, SituacaoCnpjDaObra } from '@/domain/tipos'
import { useFormulario } from '@/telas/usarFormulario'
import { confirmar } from '@/ui/confirmar'
import { Botao, Campo, CampoData, Faixa, Seletor } from '@/ui/componentes'
import { Lista } from '@/ui/lista'
import { tema } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** Regime e CNPJ da obra. Só o administrador chega aqui: são dados fiscais. */
export function RegimeEcnpjDaObra({ obra, abrirEncerramento }: { obra: Obra; /** Vem do alerta: já abre a janela de encerramento. */ abrirEncerramento?: boolean }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const [editando, setEditando] = useState(false)
  const [encerrando, setEncerrando] = useState(Boolean(abrirEncerramento))
  const [dataEncerramento, setDataEncerramento] = useState('')
  const [entrada, setEntrada] = useState<EntradaRegime>(() => entradaDoRegime(base ? dadosFiscaisDaObra(base, obra.id) : undefined, formatarDataIso))
  if (!base || !usuario?.administradorGeral) return null
  const dados = dadosFiscaisDaObra(base, obra.id)
  const atualizar = <K extends keyof EntradaRegime>(campo: K, valor: EntradaRegime[K]) => setEntrada((atual) => ({ ...atual, [campo]: valor }))
  const cnpj = dados?.cnpjDaObra
  const faltam = unidadesSemVendaConcluida(base, obra.id)
  const linhas = [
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
    <View style={{ gap: 8 }}>
      <Text style={{ color: tema.tinta, fontSize: 18, fontWeight: '700' }}>Regime e CNPJ da obra</Text>
      <Text style={{ color: tema.apagado, fontSize: 13 }}>Dado fiscal: só o administrador vê esta parte.</Text>
      {!editando ? (
        <>
          <Lista>
            {linhas.map((item, indice) => (
              <View key={item.titulo} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: indice ? 1 : 0, borderTopColor: tema.borda }}>
                <Text style={{ color: tema.apagado, fontSize: 13 }}>{item.titulo}</Text>
                <Text style={{ color: item.valor ? tema.tinta : tema.apagado, fontSize: 14, fontWeight: '700', flex: 1, textAlign: 'right' }}>{item.valor || 'Não informado'}</Text>
              </View>
            ))}
          </Lista>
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
          {!encerrando ? <Botao rotulo={dados?.regime ? 'Alterar regime e CNPJ' : 'Informar regime e CNPJ'} variante="secundario" onPress={() => { setEntrada(entradaDoRegime(dados, formatarDataIso)); setEditando(true) }} testID="editar-regime" /> : null}
        </>
      ) : (
        <View style={{ gap: 10 }}>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Seletor rotulo="Como a obra será vendida" valor={entrada.regime} permitirVazio rotuloVazio="Escolha o regime" opcoes={OPCOES_REGIME} onChange={(valor) => atualizar('regime', (valor as RegimeDaObra | null) ?? null)} erro={formulario.erros.regime} dica={entrada.regime === 'ret' ? 'A alíquota do RET (1% ou 4%, conforme a renda do comprador) é escolhida em cada venda.' : undefined} />
          {temCnpjProprio(entrada.regime) ? (
            <>
              <Faixa texto={entrada.regime === 'spe' ? 'A SPE tem CNPJ novo, que é baixado quando a obra acaba.' : 'A obra tem uma filial só para ela, que é encerrada quando a obra acaba.'} />
              <Campo rotulo="CNPJ" valor={entrada.cnpj} onChange={(valor) => atualizar('cnpj', formatarCnpj(valor))} teclado="number-pad" erro={formulario.erros.cnpj} />
              <Campo rotulo="Razão social" valor={entrada.razaoSocial} onChange={(valor) => atualizar('razaoSocial', valor)} erro={formulario.erros.razaoSocial} />
              <Seletor rotulo="Situação do CNPJ" valor={entrada.situacao} opcoes={opcoesDeSituacao(entrada.regime)} onChange={(valor) => atualizar('situacao', (valor ?? 'em_abertura') as SituacaoCnpjDaObra)} />
              <CampoData rotulo="Data de abertura" valor={entrada.abertoEm} onChange={(valor) => atualizar('abertoEm', valor)} erro={formulario.erros.abertoEm} />
              {entrada.situacao === 'encerrado' ? <CampoData rotulo={entrada.regime === 'spe' ? 'Data da baixa' : 'Data do encerramento'} valor={entrada.encerradoEm} onChange={(valor) => atualizar('encerradoEm', valor)} erro={formulario.erros.encerradoEm} /> : null}
            </>
          ) : null}
          {entrada.regime && entrada.regime !== 'ret' ? (
            <Campo rotulo="Imposto sobre o valor da Caixa (%)" valor={entrada.imposto ?? ''} onChange={(valor) => atualizar('imposto', valor.replace(/[^\d,]/g, ''))} teclado="decimal-pad" erro={formulario.erros.imposto} dica="Vazio: vale 6%. Combine o percentual com o seu contador." />
          ) : null}
          {entrada.regime === 'ret' ? <Faixa texto="No RET, a alíquota (1% ou 4%) é escolhida em cada venda, no cartão Valor da Caixa." /> : null}
          <Botao rotulo={formulario.salvando ? 'Salvando…' : 'Salvar regime'} desabilitado={formulario.salvando} testID="salvar-regime" onPress={() => void formulario.executar(salvarRegimeDaObra(base, usuario.id, obra.id, entrada), 'ficar').then((ok) => { if (ok) setEditando(false) })} />
          <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setEditando(false)} />
        </View>
      )}
    </View>
  )
}
