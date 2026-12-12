# Auditoria completa da aba de Voz / Text to Speech

Você é um auditor sênior full-stack de Next.js/React, Node.js e Prisma. Faça uma auditoria técnica e funcional completa da aba de Voz / Text to Speech deste projeto, cujo checkout atual é:

`C:\Users\arthur\orca\workspaces\sistema dark\staghorn`

## Objetivo

Descobrir se a aba de voz está funcionando de ponta a ponta e identificar qualquer erro geral, regressão, fluxo quebrado, contrato inconsistente, problema de segurança, problema de dados, falha de UX que impeça o uso ou integração configurada de forma incorreta.

## Escopo principal

Inspecione, no mínimo, estes pontos e todos os arquivos relacionados que encontrar:

- `app/text-to-speech/page.js` e os estilos/componentes usados pela página;
- `app/api/narrations/route.js`;
- `app/api/narrations/[id]/route.js`;
- `app/api/narrations/preview/route.js`;
- `app/api/voice-preview/route.js`, se ainda estiver ativo ou for referenciado;
- `lib/voicestudio.js`;
- `lib/voice-preview.cjs` e eventuais implementações antigas em `lib/minimax.js` ou `lib/elevenlabs.js`;
- `prisma/schema.prisma`, autenticação, validadores, helpers de API e arquivos públicos de áudio;
- testes, scripts, `.env.example`/`.env.local.example` e configurações que afetem essa funcionalidade.

## Regras de segurança e escopo

- Esta é uma auditoria. **Não altere nenhum arquivo, não faça commit, não faça reset/checkout, não apague dados e não corrija código nesta sessão.** Entregue achados e recomendações.
- Preserve integralmente todas as alterações pré-existentes do worktree.
- Não publique nada no YouTube ou em qualquer plataforma externa.
- Não faça testes destrutivos no banco. Não rode migrações, seed destrutivo, exclusões reais ou testes de isolamento contra o banco de desenvolvimento/produção.
- Não exponha valores de API keys, cookies, tokens ou segredos no relatório; apenas informe se estão ausentes/configurados.
- Requisições a APIs pagas/externalizadas só devem ser feitas se a configuração já existir e o teste for claramente pequeno, controlado e seguro. Caso contrário, use mocks/fixtures ou marque como não verificável.
- Se precisar iniciar o app, prefira o servidor existente. Se precisar executar um comando, explique no relatório exatamente o que foi executado e se ele alterou estado.
- Antes de considerar um problema resolvido, exija evidência observável. Não transforme uma análise estática em “funcionando”.
- Leia `AGENTS.md` e, se qualquer código precisasse ser modificado, leia a documentação instalada de Next.js em `node_modules/next/dist/docs/`. Nesta tarefa não faça mudanças de código.

## Fluxos da interface a verificar

Verifique por inspeção estática e, quando o ambiente permitir, manualmente no navegador:

1. Carregamento inicial da página, autenticação e tratamento de loading/erro/vazio.
2. Carregamento do catálogo de vozes e comportamento quando o VoiceStudio local está desligado, indisponível ou retorna payload inválido.
3. Normalização e apresentação de nome, idioma, gênero, categoria, imagem, voz personalizada e preview URL.
4. Pesquisa, filtro por idioma/gênero/favoritas/minhas, seleção de voz e persistência de favoritos no `localStorage`.
5. Reprodução, pausa, troca de voz, cache, concorrência e erro da prévia; conferir se o áudio realmente chega em MP3 reproduzível.
6. Texto, contagem de caracteres/palavras, nome do áudio, seleção de modelo, velocidade/volume/formato e demais controles visíveis: cada controle precisa estar conectado ao request ou ser claramente apenas visual.
7. Associação opcional com canal e ideia, incluindo listas vazias, IDs inválidos e isolamento do usuário.
8. Salvar rascunho, gerar narração, estados de sucesso/erro, duplo clique, request concorrente e feedback visual.
9. Aba Histórico: carregamento, paginação/limite, agrupamento por data, reprodução, pausa, duração, download, exclusão e comportamento quando o item não tem `audioPath`.
10. Responsividade, acessibilidade básica dos tabs/botões/inputs, teclado e mensagens em português. Verifique também sinais de corrupção de encoding UTF-8 nos textos da interface e nas mensagens de erro.

## Contratos backend e persistência

Para cada endpoint, compare o que a UI envia/espera com o que o servidor valida/retorna:

- `GET /api/narrations?voices=1`;
- `GET /api/narrations` com `limit`, `page`, `cursor`, `channelId` e `ideaId`;
- `POST /api/narrations` para rascunho e para `generate: true`;
- `GET`, `PUT/PATCH` e `DELETE /api/narrations/[id]`;
- `GET /api/narrations/preview?voice=...`;
- qualquer rota de preview antiga que ainda seja alcançável.

Avalie especificamente:

- autenticação e autorização por `userId` em todos os caminhos;
- validação de texto, título, voz, modelo, tamanho, IDs, velocidade, volume e formato;
- consistência entre `DEFAULT_MODEL`, modelos aceitos pela UI e modelos enviados ao VoiceStudio;
- comportamento quando a geração externa falha depois de o registro ser criado;
- transições de status (`draft`, `generating`, `done`, `failed`) e se elas correspondem ao que a UI exibe;
- atomicidade, registros órfãos, arquivos MP3 órfãos, sobrescrita/collision de nomes e cache compartilhado;
- segurança de `audioPath` e download de arquivos, traversal e possibilidade de acessar áudio de outro usuário;
- exclusão do registro versus exclusão do arquivo físico;
- paginação por `page` e por `cursor`, ordenação e duplicação/perda de itens;
- erros HTTP, formato JSON e mensagens que chegam ao frontend;
- relações Prisma com canal/ideia e proteção contra vincular recursos de outro usuário;
- concorrência, idempotência, retry e cliques duplicados;
- diferenças ou código morto entre VoiceStudio, MiniMax e ElevenLabs.

## Verificações práticas

Execute somente verificações seguras e apropriadas ao ambiente, por exemplo:

- testes existentes relacionados à aplicação;
- build/compilação e checagem de imports;
- inspeção de rotas e contratos;
- smoke test manual da página se houver servidor local e autenticação utilizável;
- requests locais sem mutação para GET e, se for indispensável testar POST/DELETE, use apenas dados de teste claramente isolados e deixe isso explícito.

Se uma verificação não puder ser feita por falta de banco, login, `MINIMAX_API_KEY`, VoiceStudio em `localhost:3900`, serviço externo ou outro pré-requisito, registre como **não verificável**, explique por quê e não invente resultado.

## Formato obrigatório da resposta

Entregue um relatório em português do Brasil com:

1. **Veredito executivo:** saudável, saudável com ressalvas, ou não saudável.
2. **O que foi realmente testado:** comandos, rotas, ambiente e resultado observável.
3. **Achados priorizados:** tabela com severidade `P0/P1/P2/P3`, arquivo e linha aproximada, evidência, impacto, reprodução e recomendação.
4. **Fluxos aprovados:** o que passou e por que há evidência suficiente.
5. **Fluxos bloqueados/não verificáveis:** pré-requisito ausente e o próximo teste necessário.
6. **Riscos de segurança/dados**, mesmo que não tenham sido explorados destrutivamente.
7. **Plano de correção ordenado**, sem implementar as correções.

Diferencie claramente fatos observados, inferências e pontos que dependem de configuração externa. Não dê um “parece funcionar” sem evidência.
