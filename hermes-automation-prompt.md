# Tarefa: corrigir e reorganizar a aba de Automação

Trabalhe diretamente neste workspace do projeto `staghorn`.

Use obrigatoriamente a skill instalada em `.agents/skills/shadcn/SKILL.md`. Leia-a completamente antes de editar. Antes de escrever código, leia `AGENTS.md` e as instruções relevantes do Next.js instalado. Preserve as alterações não relacionadas já existentes no worktree.

## Objetivo

Refatorar a aba de Automação para ficar organizada, responsiva e visualmente consistente com shadcn/ui, sem alterar regras de negócio, contratos de API, Prisma ou fluxos de automação.

Arquivos principais:

- `app/automacao/page.js`
- `app/automacao/automation.css`
- `components/automation/AutomationView.js`
- `components/automation/ConversationSidebar.js`
- `components/automation/OrchestratorChat.js`
- `components/automation/PipelinePanel.js`
- `components/automation/ResultsPanel.js`
- `components/automation/TaskPanel.js`
- `components/automation/AgentPanel.js`
- `components/automation/ThumbnailManager.js`

O projeto usa Next.js 14.2.5, React 18, JavaScript, Tailwind v3, App Router e alias `@`. Atualmente não há `components.json` nem componentes shadcn instalados. Rode `npx shadcn@latest info`, inicialize de forma compatível se necessário e preserve o tema escuro existente. Não sobrescreva indiscriminadamente `app/globals.css` nem estilos de outras páginas.

Antes de adicionar componentes, consulte a documentação com `npx shadcn@latest docs <componentes>`. Use os componentes shadcn adequados: Card, Button, Badge, Select, Alert, Empty, Skeleton, Separator, ScrollArea, Tooltip, Dialog/Sheet e Spinner, conforme a necessidade. Respeite a base e os aliases reais do projeto; não presuma lucide-react sem verificar a biblioteca de ícones existente.

## Correções visuais e estruturais

1. Reorganize o cabeçalho para separar claramente título/subtítulo, status, seletor de canal e ações. Dê destaque apenas à ação primária e transforme controles de colapso em botões acessíveis com Tooltip.
2. Transforme o contexto do canal em um Card compacto contendo avatar, nome, nicho, plataforma, status, conexão, contagem de agentes/tarefas e “Trocar canal”. Faça-o quebrar corretamente em telas menores.
3. Mantenha três áreas no desktop, mas com hierarquia clara:
   - esquerda: histórico de conversas com cabeçalho compacto e rolagem própria;
   - centro: chat do Orquestrador como foco, depois pipeline, aprovação, tarefas e resultados;
   - direita: agentes, estados e detalhes.
4. Abaixo de aproximadamente 1200px, empilhe ou converta laterais em seções colapsáveis/Sheets; não force colunas estreitas. Em mobile, não mostre duas laterais simultaneamente e não permita overflow horizontal.
5. Faça o chat parecer uma área de conversa real: cabeçalho discreto, área de mensagens previsível, entrada no final, quick actions organizadas, Spinner durante envio, Empty sem sessão e Alert para erro.
6. Refatore o pipeline para comunicar etapas concluídas, atuais, pendentes, em execução, aguardando revisão e com erro. No mobile, use lista vertical legível.
7. Destaque a aprovação do roteiro com Alert/Card semântico, prévia legível, botão primário “Aprovar roteiro”, botão secundário “Solicitar alteração”, estado de processamento e feedback de sucesso/erro.
8. Organize tarefas e resultados sem excesso de cards aninhados. Preserve artefatos, retry, aprovação, geração de thumbnail, seleção/comparação/substituição e todas as chamadas existentes.
9. Simplifique os cards de agentes: avatar, nome, função, modelo/provedor, estado, contagem e detalhe em Dialog/Sheet. Use uma hierarquia de badges consistente.
10. Padronize carregamento, erro, vazio, sessão ativa, modo demonstração, aprovação pendente, processamento e conclusão com Skeleton, Empty, Alert, Badge e Spinner.

## Regras shadcn obrigatórias

- Use tokens semânticos (`bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border`, `ring`, `primary`, `destructive`), não cores hexadecimais espalhadas.
- Prefira componentes existentes e composição de componentes; não recrie Card, Alert, Empty, Badge, Separator ou Skeleton manualmente.
- Não use `space-x-*`/`space-y-*`; use flex/grid com `gap-*`.
- Use `cn()` em classes condicionais.
- Use `size-*` quando largura e altura forem iguais.
- Use `FieldGroup`/`Field` em formulários quando aplicável.
- Todo Dialog/Sheet/Drawer precisa de título acessível.
- Todo Avatar precisa de AvatarFallback.
- Todo botão de loading deve usar Spinner, `disabled` e atributos recomendados pelo componente; não invente `isLoading`/`isPending`.
- Botões apenas com ícone precisam de `aria-label` e Tooltip.
- Não use z-index manual em overlays shadcn.
- Reduza regras duplicadas de `automation.css`; não crie uma segunda linguagem de tokens paralela.

## Preservação funcional

Não altere rotas, contratos de API, Prisma, autenticação, isolamento por usuário ou lógica de criação/seleção/exclusão/renomeação de sessões, envio de mensagens, aprovação, solicitação de alteração, retry, atualização do VideoProject ou gerenciamento de thumbnails. Não mexa em páginas fora deste escopo sem necessidade.

## Verificação obrigatória

Depois da implementação, rode:

- `npm run build`
- `git diff --check`

Verifique imports, componentes ausentes, console errors, overflow horizontal e a aba em desktop largo, notebook, tablet e mobile. Teste os estados sem canal, carregando, erro, sessão ativa, aprovação do roteiro, retry, painéis recolhidos, thumbnails e modo demonstração. Ao finalizar, informe arquivos alterados, componentes shadcn adicionados, testes executados e limitações restantes.

Quando concluir, responda neste workspace com um resumo objetivo do que foi feito e dos testes.
