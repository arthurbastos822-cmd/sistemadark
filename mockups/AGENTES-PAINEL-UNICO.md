# Agentes — mockup do painel único

Proposta visual para substituir a grade de cartões da aba **Agentes** por um único painel de trabalho: orquestração à esquerda, equipe à direita.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `mockups/agentes-painel-unico.html` | Mockup navegável (abrir no navegador). Clique nas linhas da equipe para trocar a conversa. |
| `mockups/agentes-painel-unico-desktop.png` | Estado padrão: conversa com o Orquestrador. |
| `mockups/agentes-painel-unico-direto.png` | Estado de conversa direta (`?agent=roteirista`). |
| `mockups/agentes-painel-unico-tablet.png` | 1024px: equipe continua na direita. |
| `mockups/agentes-painel-unico-mobile.png` | 414px: equipe vira trilho de avatares à direita. |

## Conceito

```
┌──────────────────────────────────────────────────────────────────────┐
│ Agentes                                    [Pacote] [Design] [+ Novo]│
├───────────────────────────────────────────┬──────────────────────────┤
│ ORQUESTRADOR (chefe)                      │ Equipe          5 agentes│
│  avatar · Chefe da equipe · ativo         │ [buscar…]        [filtro]│
│  [Nova conversa] [Instruções] [⋯]         │                          │
│                                           │ ┌ Orquestrador · chefe ┐ │
│  Hoje                                     │ │ coordena e responde  │ │
│  Você: fecha o vídeo de sexta…            │ └──────────────────────┘ │
│  Orquestrador: dividi com a equipe…       │ Roteirista   ativo  18   │
│  ┌ Delegação em andamento ─────────────┐  │ Narrador     ativo  11   │
│  │ Roteirista   concluído   100%       │  │ Thumbnailer  ativo   9   │
│  │ Narrador     em execução  66%       │  │ SEO          ativo   5   │
│  │ Thumbnailer  na fila       0%       │  │ Revisor      rascunho 3  │
│  └─────────────────────────────────────┘  │                          │
│  Orquestrador: ajuste repassado…          │ o chefe aciona todos;    │
│                                           │ clique para falar direto │
│  [mensagem…]                     [Enviar] │ [Personalizar equipe]    │
└───────────────────────────────────────────┴──────────────────────────┘
```

## Interações

1. **Padrão:** o painel abre no fio do Orquestrador. Ele é o único interlocutor obrigatório.
2. **Falar direto:** clicar em uma linha da tabela troca o fio da esquerda para aquele agente, sem sair da aba.
3. **Voltar ao chefe:** uma faixa acima do composer indica “conversa direta” e oferece **Voltar ao Orquestrador**.
4. **Delegações:** aparecem como um bloco dentro da conversa do Orquestrador, com agente, tarefa, estado e progresso.
5. **Gestão:** editar, pausar, duplicar, personalizar boneco e excluir continuam no menu `⋯` de cada linha (e no menu do cabeçalho do fio).
6. **Busca e filtros:** a busca da direita filtra a equipe; os controles de topo (pacote padrão, design automático, novo agente) permanecem.

## Posicionamento da equipe

A equipe **nunca desce para baixo da conversa**. Ela permanece na coluna direita em todos os tamanhos:

- **≥1120px:** rail do app + conversa + equipe.
- **761–1119px:** rail do app recolhe; conversa + equipe continuam lado a lado.
- **≤760px:** a equipe vira um trilho de avatares de 66px à direita. O chefe fica fixo no topo, os demais agentes aparecem como bonecos clicáveis (com `title`/`aria-label`), e a conversa ocupa o restante.

## Reaproveitamento técnico

- `components/agents/AgentsView.js` fornece a lista, criação, edição, status, duplicação, mascotes e pacotes.
- `components/agents/AgentChat.js` fornece conversas, mensagens, envio, exportação e instruções.
- `AgentMascot`, `MascotCustomizer`, `AvatarGallery` continuam intactos.
- APIs atuais (`/api/agents`, `/api/agents/[id]/conversations`, `/api/conversations/[id]/messages`) atendem o fluxo básico.
- O campo `isPrimary` já marca um agente principal por canal e pode definir quem é o Orquestrador daquele canal.
- `ConversationMessage.role` já aceita `orchestrator`, então o fio pode distinguir mensagens do chefe sem migração.

## O que precisa de decisão antes de implementar

- **Quem é o Orquestrador:** um agente `isPrimary` do canal ativo, um agente global fixo, ou um agente criado automaticamente pela aba?
- **Delegação real x visual:** o bloco de delegação deve apenas refletir mensagens já trocadas, ou o Orquestrador precisa de uma ferramenta/endpoint para acionar outros agentes de verdade?
- **Destino da grade antiga:** manter a visão em cartões acessível por um botão “Gerenciar equipe”, ou aposentá-la?
- **Escopo do filtro:** a equipe mostra todos os agentes ou só os do canal selecionado?

## Próximo passo

Com o mockup aprovado, a implementação pode ser feita em duas etapas:

1. **Layout:** novo `AgentsView` com painel único, tabela lateral, troca de fio e estados responsivos, sem tocar em APIs.
2. **Orquestração:** indicar o chefe (`isPrimary` ou configuração), bloco de delegação e, se aprovado, endpoint para o Orquestrador acionar outros agentes.
