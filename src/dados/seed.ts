import { permissoesPadrao } from '@/domain/permissoes'
import { sha256 } from '@/domain/senha'
import { logoVazia, type BaseDados, type CodigoPerfilSistema, type Perfil } from '@/domain/tipos'

export const ACESSO_INICIAL = {
  nome: 'Rafael Andrade',
  email: 'rafael@andrade-silva.local',
  senha: 'demo-as-2026',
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
    acessoTotal: item.codigo === 'admin',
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
      },
    ],
    obras: [],
    unidades: [],
    pessoas: [],
    tiposDocumento: [],
    documentos: [],
    revisoes: [],
    revogacoesDocumento: [],
    overridesPermissao: [],
    logo: logoVazia(),
  }
}

export function senhaAindaEhInicial(senhaHash: string): boolean {
  return senhaHash === sha256(ACESSO_INICIAL.senha)
}
