# A&S Obras

App interno da Andrade Silva Construtora (A&S), de Rafael Andrade, para a gestão das obras do Minha Casa Minha Vida. Esta entrega é a **Etapa 1 — Base** da spec v1.1.

O app é React Native com Expo, em português, fora das lojas. O Rafael testa no iPhone pelo Expo Go. Colaboradores usam Android, também pelo Expo Go nesta etapa.

## Por que esta stack

- **Expo (SDK 58) e TypeScript.** É a decisão 20. O mesmo projeto abre no iPhone e no Android, sem publicar na App Store nem na Play Store.
- **Supabase (plano gratuito)** como base remota: Postgres para os cadastros e Storage para a logo e as fotos. Não há mensalidade enquanto o uso couber no gratuito, e não é preciso servidor próprio.
- **Cache no aparelho (AsyncStorage)** é o que a Etapa 1 usa de fato para obras, pessoas, documentos, usuários e também para a logo e as fotos. O canteiro abre o que já foi carregado sem internet.
- A **Etapa 2** pede fila offline e sincronização. O acesso aos dados passa por funções de domínio e por `sincronizarImagens`. O formato da fila está em `src/dados/sincronizacao.ts`. Nada disso é apagado quando a sincronização entrar.
- As tabelas do Postgres ficam com segurança ligada e **sem** política de leitura. O app ainda não envia cadastros ao banco. Logo e fotos são a única coisa que o Storage aceita, e só nos caminhos da logo e da foto. Assim a chave pública do app não abre Pix, documentos nem senhas.

Não há segredo no repositório. A senha inicial abaixo é só do modo local de demonstração.

## O que o Rafael configura

1. Conta em [supabase.com](https://supabase.com) (plano gratuito) e um projeto.
2. No SQL Editor, rodar `supabase/migrations/0001_etapa1_base.sql`.
3. Em Project Settings → API, copiar a URL e a chave `anon` `public`.
4. Na raiz do app, copiar o exemplo e preencher:

```bash
cp .env.example .env
```

```
EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon
```

5. Organização Expo `andrade-silva-construtora`. O projeto ainda não precisa ser publicado. `app.json` já traz `owner` `andrade-silva-construtora` e slug `as-obras`.
6. Trocar a senha inicial do Rafael em Usuários antes do uso no canteiro. O e-mail `email@email.com` é um espaço reservado: o e-mail real não está na spec.

Sem o `.env`, o app abre do mesmo jeito. Tudo fica no aparelho. Quando as variáveis existirem, logo e fotos passam a ser enviadas ao Storage e continuam em cache para abrir sem rede.

No app, a logo padrão é transparente: marca completa no login e monograma no cabeçalho. Fundo claro usa cinza e dourado; fundo escuro, como o cabeçalho, usa branco e dourado. Em Configurações dá para enviar também a versão de fundo escuro; se não enviar, vale a mesma. Ícone, ícone adaptativo e splash usam o monograma cinza, porque o fundo deles é branco. Trocar ícone ou splash exige um build novo; não muda pelo Expo Go.

## Como abrir

```bash
npm install
npm start
```

No iPhone, abra o **Expo Go** e leia o QR code. No Android, o mesmo. No computador:

```bash
npm run web
```

### Acesso inicial

O login de demonstração do administrador master é `email@email.com`. A senha provisória fica só no seed local e a troca é obrigatória no primeiro acesso. O administrador não vê senhas gravadas. Recuperação por e-mail existe e nasce desligada. A verificação em duas etapas da conta master está preparada e desligada.

O perfil Administrativo-financeiro existe. A pessoa do financeiro ainda não foi cadastrada. Engenheiro e encarregado também são perfis, sem usuário até o master criar.

## Fonte

A interface usa a Jost 3.5, sob a SIL Open Font License 1.1. Os arquivos estáticos e o `OFL.txt` ficam em `assets/fonts/`. Títulos em Jost Bold, texto em Jost Regular, itálico quando o estilo pede. A abertura espera as fontes; elas vão no pacote e funcionam sem internet.

## O que dá para fazer

- Entrar, sair, criar usuário e perfil novo com ver, lançar, aprovar e excluir, sem alterar código.
- O administrador master não perde o acesso total e é o único que cria outro administrador, marcando as obras dele.
- Cadastrar obra e unidades. A unidade pode ser excluída enquanto não tiver venda (a venda entra na etapa 5); com venda, só o cadastro é corrigido. A **Estrutura do prédio** (blocos, subsolos, andares, cobertura e andares extras escritos à mão) gera as listas de escolha de bloco e de andar das unidades, para não haver "Térreo" e "terreo" como valores diferentes. **+ Incluir campo** define o campo na obra; ele aparece em todas as unidades.
- Cadastro único de parceiros. O campo Parceiro aceita mais de uma opção no mesmo cadastro. Pessoa física ou jurídica; MEI é pessoa jurídica. O login de engenheiro ou encarregado é opcional.
- Documentos com revisão vigente e histórico. Excluir é lógico: a vigente vai ao histórico com autor, data e motivo.
- A tela inicial por categoria só mostra o que já existe nesta etapa e o que o perfil pode ver.
- **Configurações da empresa** (administrador, ou perfil com a permissão): logo horizontal para o cabeçalho e logo quadrada para o login. PNG ou SVG, proporção mantida, pré-visualização antes de salvar. Abaixo de 512 px no lado maior, o app avisa e não bloqueia. Se só uma versão for enviada, ela vale para os dois lugares. Sem logo enviada, o login mostra a marca oficial completa e o cabeçalho mostra só o monograma. No fundo escuro, a marca cinza vira branca e o dourado permanece. Dá para enviar, à parte, a versão de fundo escuro.
- **Foto de perfil opcional** em qualquer usuário. Sem foto, iniciais. O administrador inclui, troca e remove a de qualquer um. O próprio usuário troca e também remove a sua, porque a foto não é obrigatória. Aparece na lista, no cabeçalho e no cadastro da pessoa vinculada (engenheiro ou encarregado).

Obra concluída e empreendimento finalizado não se marcam neste formulário. São os botões da etapa 6, só do administrador geral.

## Verificação

```bash
npm test
npm run typecheck
npm run lint
```

Os testes cobrem permissões (incluindo o administrador geral), o formulário PF/MEI/empresa, revisões de documento, a escolha da logo horizontal/quadrada e a foto opcional.
