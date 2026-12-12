# Corrigir os erros críticos da aba de Voz / Text to Speech

## Estado atual e incidente anterior

Uma sessão anterior do Claude foi encerrada depois de executar `git checkout -- app/api/narrations/route.js`. O arquivo foi restaurado ao estado observado antes daquela sessão, mas não existe backup confiável de qualquer diff não commitado que possa ter sido sobrescrito. Trate o estado atual do worktree como fonte de verdade.

**É proibido usar `git checkout`, `git reset`, `git restore`, rebase ou comandos equivalentes para restaurar arquivos.** Não tente reconstruir alterações desconhecidas a partir do `HEAD`. Preserve tudo que já estiver no worktree.

Trabalhe neste mesmo checkout:

`C:\Users\arthur\orca\workspaces\sistema dark\staghorn`

Implemente e valide as correções críticas da aba de Voz / Text to Speech. O objetivo é deixar o fluxo de narração confiável e entregar evidência dos testes.

## Regras obrigatórias

- Preserve todas as alterações pré-existentes do worktree. Não faça reset, checkout, rebase ou commit.
- Antes de editar, faça uma inspeção somente leitura de `git status` e dos diffs dos arquivos que pretende tocar. Trabalhe apenas sobre o conteúdo atual.
- Não altere arquivos fora do escopo sem justificar.
- Não faça testes destrutivos no banco, não rode seed/migração destrutiva e não publique nada externamente.
- Use dados/mocks isolados quando uma verificação precisar mutar estado.
- Leia `AGENTS.md`. O projeto instrui consultar `node_modules/next/dist/docs/` antes de escrever código; se essa documentação não existir neste checkout, registre isso e siga as APIs já usadas pelo projeto.
- Confira o código atual antes de confiar em auditorias anteriores. Não repita achados que o código atual contradiga: `app/api/narrations/[id]/route.js` está ativo com GET/PUT/DELETE; o filtro `Minhas` já existe; e os providers legados têm guards de configuração.

## Correções prioritárias

1. **Falha durante POST com `generate: true`**
   - O registro não pode permanecer como `draft` depois de uma falha de geração.
   - Use estado `generating` durante a operação e `failed` quando o VoiceStudio falhar.
   - Se o áudio for criado mas a atualização no Prisma falhar, remova o arquivo gerado com segurança.
   - Preserve a autenticação e o isolamento por `userId`.

2. **Limpeza de áudio ao excluir ou regenerar**
   - Ao excluir uma narração, remova o arquivo apontado por `audioPath` somente se ele estiver dentro de `public/audio`.
   - Não permita path traversal nem caminhos controlados pelo usuário fora da raiz de áudio.
   - Ao regenerar, evite deixar MP3s órfãos; preserve o áudio anterior apenas se isso for necessário para manter consistência e documente a decisão.

3. **Transições de status**
   - Impedir que o cliente marque arbitrariamente uma narração como `done` sem `audioPath`.
   - Defina transições coerentes para `draft`, `generating`, `done` e `failed`.
   - Não quebre consumidores existentes sem verificar referências no projeto.

4. **Readiness do VoiceStudio**
   - Revise `ensureServer()` e seus timeouts para reduzir falhas falsas quando o backend headless demora a iniciar.
   - Evite múltiplos launches concorrentes.
   - Diferencie no backend/UI “iniciando”, “não instalado”, “indisponível” e “resposta inválida”.
   - Não deixe a requisição presa indefinidamente; use timeout/backoff controlado.

5. **Favoritos**
   - Se `localStorage` não puder ser gravado, não engula o erro silenciosamente.
   - Mostre feedback seguro ao usuário ou registre um estado de aviso sem quebrar a renderização.

6. **Reprodução**
   - Verifique a concorrência entre prévia e histórico. Se necessário, proteja eventos de áudio contra atualização de estado de um item antigo.
   - Evite que cliques rápidos façam o estado `playing` ficar associado à voz errada.

## Testes obrigatórios

Depois das alterações, execute, quando os pré-requisitos permitirem:

- `npm test`;
- `npm run test:worker`;
- `npm run build`;
- `git diff --check`;
- testes ou verificações focadas para:
  - falha de geração marcando `failed`;
  - limpeza segura do MP3;
  - tentativa de path traversal;
  - isolamento por usuário;
  - status `done` sem áudio;
  - timeout/readiness do VoiceStudio;
  - localStorage indisponível;
  - reprodução rápida de prévias e histórico.

Se algum teste não puder rodar por falta de banco, credencial, VoiceStudio ou dependência, informe exatamente o bloqueio e não invente aprovação. Não exponha secrets.

## Entrega obrigatória

Responda em português do Brasil com:

1. arquivos alterados e resumo de cada mudança;
2. testes executados com resultado real;
3. testes bloqueados e motivo;
4. riscos que permanecem;
5. linhas/arquivos dos pontos corrigidos;
6. confirmação explícita de que não houve reset, commit, publicação ou alteração fora do escopo.
