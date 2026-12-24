This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Fluxo de trabalho com Git

- **Antes de começar qualquer coisa**, rode `git pull --rebase origin main`.
- **Toda alteração** termina com um commit na `main` e um `git push origin main`. Não deixe mudanças sem commit.
- Mensagem de commit em português, uma frase curta no imperativo, terminada em ponto.
- Rode `npx tsc --noEmit` e `npx vitest run` antes de commitar. Se falhar, não envie.
- Nunca use `--force` nem `--no-verify`. Nunca commite `.env`.
- A skill `enviar-projeto` (`.claude/skills/enviar-projeto/SKILL.md`) executa esse fluxo.

## Campos com máscara (regra do projeto)

Todo campo de formulário destes tipos deve ter máscara, sem exceção:

- **Data:** use `CampoData` (`src/ui/componentes.tsx`). Formato dd/mm/aaaa, com calendário no ícone do campo; avisa data impossível e segura o foco até corrigir.
- **Valor em reais:** use `CampoValor`. Só números, os dois últimos viram centavos.
  - Exceção: no orçamento, onde o engenheiro digita muitos valores e quantidades, use `CampoReaisLivre`: digita do jeito natural (25 fica 25; 25,5 fica 25,50) e, ao sair, completa para 0,00.
- **Hora:** use `CampoHora`. Formato 00:00.
- **Área (m²) e outros números com decimais:** use `CampoDecimal`. Sempre no formato 0,00.
- **Quantidade de itens (orçamento, estoque):** use `CampoQuantidade`. Digita do jeito natural (3 fica 3; 3,5 fica 3,5) e, ao sair, completa para 0,00.
- **CPF, CNPJ e telefone:** use `formatarCpf`, `formatarCnpj` e `formatarTelefone` (`src/domain/pessoa.ts`) no `onChange` do campo, com teclado numérico.

Nunca use `Campo` puro para esses dados. Ao criar uma tela nova, confira se algum campo cai nessas categorias.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
