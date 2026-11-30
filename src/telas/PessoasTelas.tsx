import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { Text } from '@/ui/texto'
import { relogioReal, salvarPessoa } from '@/domain/operacoes'
import { pode } from '@/domain/permissoes'
import {
  camposDoCadastro,
  nomeExibicaoPessoa,
  papeisExigemVinculo,
  pessoaParaRascunho,
  rascunhoVazio,
  usuarioCompativelComPapeis,
  type IdCampoPessoa,
  type RascunhoPessoa,
} from '@/domain/pessoa'
import type { TipoPessoa } from '@/domain/tipos'
import { PAPEIS_PESSOA, ROTULO_PAPEL, ROTULO_TIPO_PESSOA, TIPOS_PESSOA } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { Avatar } from '@/ui/marca'
import { Botao, Campo, Cartao, Faixa, Interruptor, Seletor, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { tema } from '@/ui/tema'
import { useFormulario } from '@/telas/usarFormulario'

const ROTULO_CAMPO: Record<IdCampoPessoa, string> = {
  nome: 'Nome',
  cpf: 'CPF',
  razaoSocial: 'Razão social',
  nomeFantasia: 'Nome fantasia',
  cnpj: 'CNPJ',
  inscricao: 'Inscrição, se houver',
  contato: 'Contato',
  pix: 'Pix',
  banco: 'Banco',
  agencia: 'Agência',
  conta: 'Conta',
  servicosOuMateriais: 'Serviços ou materiais',
  emiteNf: 'Emite nota fiscal',
  usuarioId: 'Usuário do app',
}

export function ListaPessoas() {
  const { base, usuario, perfil } = useSessao()
  const router = useRouter()
  const [busca, setBusca] = useState('')
  if (!base || !usuario || !perfil) return null
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'ver')) return <SemPermissao />
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'lancar')
  const termo = busca.trim().toLocaleLowerCase('pt-BR')
  const pessoas = base.pessoas
    .filter((pessoa) => !termo || nomeExibicaoPessoa(pessoa).toLocaleLowerCase('pt-BR').includes(termo) || pessoa.cpf.includes(termo) || pessoa.cnpj.includes(termo))
    .sort((a, b) => nomeExibicaoPessoa(a).localeCompare(nomeExibicaoPessoa(b), 'pt-BR'))
  return (
    <Tela titulo="Pessoas" subtitulo="Cadastro único de fornecedores e prestadores.">
      <Campo rotulo="Buscar" valor={busca} onChange={setBusca} />
      {podeLancar ? <Botao rotulo="Nova pessoa" onPress={() => router.push('/cadastros/pessoas/nova')} testID="nova-pessoa" /> : null}
      {pessoas.length === 0 ? <Vazio titulo="Nenhuma pessoa" texto="O mesmo cadastro serve para material, empreiteiro, prestador, engenheiro e encarregado." /> : null}
      {pessoas.map((pessoa) => (
        <Cartao
          key={pessoa.id}
          titulo={nomeExibicaoPessoa(pessoa) || 'Sem nome'}
          detalhe={`${pessoa.papeis.map((papel) => ROTULO_PAPEL[papel]).join(', ')} · ${ROTULO_TIPO_PESSOA[pessoa.tipoPessoa]}`}
          extra="Abrir"
          onPress={() => router.push(`/cadastros/pessoas/${pessoa.id}`)}
        />
      ))}
    </Tela>
  )
}

export function FormularioPessoa({ pessoaId }: { pessoaId?: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const pessoa = base?.pessoas.find((item) => item.id === pessoaId)
  const [rascunho, setRascunho] = useState<RascunhoPessoa>(() => (pessoa ? pessoaParaRascunho(pessoa) : rascunhoVazio()))
  const verBanco = useMemo(() => {
    if (!usuario || !perfil || !base) return false
    return pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'dados_bancarios', 'ver')
  }, [usuario, perfil, base])
  if (!base || !usuario || !perfil) return null
  if (pessoaId && !pessoa) return <Tela titulo="Pessoa"><Faixa tom="erro" texto="Cadastro não encontrado." /></Tela>
  const podeVer = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'ver')
  const podeLancar = pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'lancar')
  if (!podeVer || (!pessoa && !podeLancar)) return <SemPermissao />
  const campos = camposDoCadastro(rascunho.tipoPessoa, rascunho.papeis).filter((campo) => verBanco || campo.grupo !== 'pagamento')
  const usuarios = base.usuarios.filter((item) => usuarioCompativelComPapeis(item, base.perfis.find((perfilItem) => perfilItem.id === item.perfilId), rascunho.papeis))
  function definir<K extends keyof RascunhoPessoa>(campo: K, valor: RascunhoPessoa[K]) {
    setRascunho((atual) => ({ ...atual, [campo]: valor }))
  }
  const vinculado = rascunho.usuarioId ? base.usuarios.find((item) => item.id === rascunho.usuarioId) : undefined
  return (
    <Tela titulo={pessoa ? nomeExibicaoPessoa(pessoa) : 'Nova pessoa'} subtitulo="O formulário muda conforme o tipo de pessoa.">
      {vinculado && papeisExigemVinculo(rascunho.papeis) ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar nome={vinculado.nome} foto={vinculado.foto} tamanho={56} />
          <Text style={{ color: tema.tinta, flex: 1 }}>Usuário vinculado: {vinculado.nome}. Sem foto, aparecem as iniciais. A troca é feita no cadastro desse usuário.</Text>
        </View>
      ) : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Papéis</Text>
      {formulario.erros.papeis ? <Text style={{ color: tema.perigo }}>{formulario.erros.papeis}</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PAPEIS_PESSOA.map((papel) => {
          const marcado = rascunho.papeis.includes(papel)
          return (
            <Pressable
              key={papel}
              disabled={!podeLancar}
              testID={`papel-${papel}`}
              onPress={() => definir('papeis', marcado ? rascunho.papeis.filter((item) => item !== papel) : [...rascunho.papeis, papel])}
              style={{ backgroundColor: marcado ? tema.primaria : tema.branco, borderRadius: 999, borderWidth: 1, borderColor: tema.primaria, paddingHorizontal: 12, paddingVertical: 8 }}
            >
              <Text style={{ color: marcado ? tema.sobrePrimaria : tema.primaria, fontWeight: '700' }}>{ROTULO_PAPEL[papel]}</Text>
            </Pressable>
          )
        })}
      </View>
      <Text style={{ color: tema.tinta, fontWeight: '700' }}>Tipo de pessoa</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {TIPOS_PESSOA.map((tipo) => (
          <View key={tipo} style={{ flex: 1 }}>
            <Botao
              rotulo={ROTULO_TIPO_PESSOA[tipo]}
              variante={rascunho.tipoPessoa === tipo ? 'primario' : 'secundario'}
              onPress={() => podeLancar && definir('tipoPessoa', tipo as TipoPessoa)}
              testID={`tipo-${tipo}`}
            />
          </View>
        ))}
      </View>
      {!verBanco ? <Faixa texto="Pix e dados bancários estão ocultos para o seu perfil. Uma alteração não apaga o que já foi lançado." /> : null}
      {campos.map((campo) => {
        if (campo.id === 'emiteNf') {
          return <Interruptor key={campo.id} rotulo={ROTULO_CAMPO.emiteNf} valor={rascunho.emiteNf} onChange={(valor) => definir('emiteNf', valor)} desabilitado={!podeLancar} />
        }
        if (campo.id === 'usuarioId') {
          return (
            <Seletor
              key={campo.id}
              rotulo={ROTULO_CAMPO.usuarioId}
              valor={rascunho.usuarioId}
              editavel={podeLancar}
              opcoes={usuarios.map((item) => ({ valor: item.id, rotulo: `${item.nome} · ${item.email}` }))}
              onChange={(valor) => definir('usuarioId', valor)}
              erro={formulario.erros.usuarioId}
              dica={usuarios.length === 0 ? 'Crie antes um usuário ativo com o perfil correspondente. Um perfil novo, sem código de sistema, também pode ser vinculado.' : 'Engenheiro e encarregado são terceirizados e ficam ligados ao usuário do app.'}
            />
          )
        }
        const valor = rascunho[campo.id]
        return (
          <Campo
            key={campo.id}
            rotulo={ROTULO_CAMPO[campo.id]}
            valor={typeof valor === 'string' ? valor : ''}
            onChange={(texto) => definir(campo.id, texto)}
            erro={formulario.erros[campo.id]}
            editavel={podeLancar}
            multilinha={campo.id === 'servicosOuMateriais'}
            dica={campo.id === 'inscricao' ? 'Estadual ou municipal, somente quando houver.' : undefined}
            testID={`campo-${campo.id}`}
          />
        )
      })}
      {podeLancar ? (
        <Botao
          rotulo={formulario.salvando ? 'Salvando…' : 'Salvar pessoa'}
          desabilitado={formulario.salvando}
          testID="salvar-pessoa"
          onPress={() => {
            const resultado = salvarPessoa(base, usuario.id, pessoa?.id ?? null, rascunho, verBanco, relogioReal())
            void formulario.executar(resultado, pessoa ? undefined : '/cadastros/pessoas')
          }}
        />
      ) : null}
    </Tela>
  )
}
