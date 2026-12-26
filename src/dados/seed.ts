import { CONDICOES_INICIAIS } from '@/domain/condicoesPagamento'
import { funcoesPadrao } from '@/domain/equipes'
import { modeloPadrao } from '@/domain/modeloEtapas'
import { avisosPadrao } from '@/domain/avisos'
import { permissoesPadrao } from '@/domain/permissoes'
import { sha256 } from '@/domain/senha'
import { aparenciaPadrao } from '@/domain/aparencia'
import { logoVazia, type BaseDados, type CodigoPerfilSistema, type Perfil } from '@/domain/tipos'

export const ACESSO_INICIAL = {
  nome: 'Rafael Andrade',
  email: 'email@email.com',
  senha: '12345678',
}

const PERFIS: { id: string; codigo: CodigoPerfilSistema; nome: string }[] = [
  { id: 'perfil-admin', codigo: 'admin', nome: 'Administrador geral' },
  { id: 'perfil-financeiro', codigo: 'financeiro', nome: 'Administrativo-financeiro' },
  { id: 'perfil-engenheiro', codigo: 'engenheiro', nome: 'Engenheiro de obras' },
  { id: 'perfil-encarregado', codigo: 'encarregado', nome: 'Encarregado / almoxarife' },
]

function perfilInicial(item: (typeof PERFIS)[number]): Perfil {
  return {
    id: item.id,
    nome: item.nome,
    codigo: item.codigo,
    sistema: true,
    acessoTotal: false,
    permissoes: permissoesPadrao(item.codigo),
  }
}

export function criarBaseInicial(): BaseDados {
  return {
    versao: 1,
    perfis: PERFIS.map(perfilInicial),
    usuarios: [
      {
        id: 'usuario-rafael',
        nome: ACESSO_INICIAL.nome,
        email: ACESSO_INICIAL.email,
        senhaHash: sha256(ACESSO_INICIAL.senha),
        perfilId: 'perfil-admin',
        ativo: true,
        administradorGeral: true,
        obraIds: [],
        fornecedorId: null,
        foto: null,
        apagarFoto: false,
        trocaSenhaObrigatoria: true,
        bloqueado: false,
        tentativasFalhas: 0,
        bloqueioAte: null,
        sessaoVersao: 0,
      },
    ],
    obras: [],
    unidades: [],
    etapas: [],
    avancos: [],
    diarios: [],
    atendimentosPosObra: [],
    entradasEstoque: [],
    avisos: avisosPadrao(),
    pessoas: [],
    tiposDocumento: [],
    funcoesEquipe: funcoesPadrao(),
    modeloEtapas: modeloPadrao(),
    orcamentos: [],
    materiais: [],
    tiposMaterial: [],
    recebimentos: [],
    saidasEstoque: [],
    alteracoesParceiro: [],
    gruposDespesa: [],
    categoriasDespesa: [],
    despesas: [],
    atividadesEmpreitada: [],
    contratosEmpreitada: [],
    pagamentosEmpreitada: [],
    contratosServico: [],
    pagamentosCompra: [],
    condicoesPagamento: CONDICOES_INICIAIS,
    contasRecorrentes: [],
    dadosFiscaisObra: [],
    empresas: [],
    matriculasUnidade: [],
    configuracoesVendas: [],
    laudosUnidade: [],
    vendasUnidade: [],
    mensagens: [],
    mensagensApagadas: [],
    leiturasConversa: [],
    planosPagamentoCompra: [],
    pedidos: [],
    documentos: [],
    revisoes: [],
    revogacoesDocumento: [],
    overridesPermissao: [],
    logo: logoVazia(),
    aparencia: aparenciaPadrao(),
    eventosAcesso: [],
    recuperacoesEmail: [],
    configuracao: { recuperacaoEmailLigada: false, doisFatoresMasterAtivo: false },
  }
}

export function senhaAindaEhInicial(senhaHash: string): boolean {
  return senhaHash === sha256(ACESSO_INICIAL.senha)
}
