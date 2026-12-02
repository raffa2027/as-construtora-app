---
name: enviar-projeto
description: Faz commit e push na main. Use sempre que o usuário pedir para enviar o projeto, subir, mandar para o GitHub ou fazer commit.
---

# Enviar o projeto

1. Rode `git status --short` e `git diff --stat` para ver o que mudou. Não commite `.env` nem arquivos com segredo.
2. Rode `git pull --rebase origin main` antes de commitar, para não divergir do remoto. Se houver conflito, pare e avise o usuário.
3. Rode `npx tsc --noEmit` e `npx vitest run`. Se falhar, mostre o erro e não envie.
4. Adicione os arquivos alterados pelo nome (evite `git add -A`) e faça o commit na `main`.
   - Mensagem em português, uma frase curta no imperativo, terminada em ponto. Exemplo: `Impede remover ou desativar unidade.`
   - Termine a mensagem com a linha de coautoria definida pelo ambiente.
5. Rode `git push origin main`.
6. Diga ao usuário o hash do commit e o que foi enviado.

Nunca use `--force`, nem `--no-verify`.
