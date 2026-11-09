# Crouton Alpha · Dark Channels SaaS

Versão completa de demonstração de uma plataforma SaaS de gerenciamento de canais dark para YouTube — Next.js 14 (App Router), JavaScript, interface em português do Brasil.

> Todos os dados são fictícios e marcados como demonstração. Não há autenticação, banco de dados, upload real, agendamento real, YouTube API ou integrações de áudio. Upload e geração de áudio são simulados no navegador.

## Rotas

| Rota | Página |
|---|---|
| `/` | Dashboard — hero, métricas, gráficos, agenda, campanhas e notificações de crescimento |
| `/canais` | Canais — grid com criar, editar e excluir (dados locais temporários), visão geral por canal |
| `/nichos` | Nichos — score, demanda, concorrência, investimento, potencial, crescimento, filtros, ordenação e comparativo |
| `/ideias` | Ideias — Kanban (Ideias → Roteiros → Produção → Publicados), criar e mover entre colunas |
| `/audio` | Áudio — editor com provedor ElevenLabs/MiniMax, voz, velocidade, tom/estilo, histórico e reprodução simulada |
| `/videos` | Vídeos — biblioteca com miniaturas e estados; formulário com upload e agendamento simulados (**drag & drop** com `react-dropzone`) |
| `/analytics` | Analytics — gráficos de views, inscritos e retenção; tabela de vídeos; desempenho semanal e comparativo entre canais |

Botões de funções não implementadas (notificações, configurações, campanhas rápidas, carteiras) exibem aviso visual via toast, sem erro de tela. Cada página pode ser aberta diretamente pela URL e o layout é responsivo para desktop e celular.

## Pré-requisitos

- **Node.js 18.17 ou superior** (recomendado 20 LTS)
- **npm** (vem com o Node)

## Instalar e executar

```bash
npm install
npm run dev
```

Abra **http://localhost:3000**.

### Produção

```bash
npm run build
npm start
```

## Dependências

- `next` — framework App Router
- `react` / `react-dom`
- `react-dropzone` — arrastar e soltar de arquivos no formulário de novo vídeo

## Estrutura

```
app/
  layout.js          ← tema global + metadados
  globals.css        ← estilos globais (fundo preto, painéis cinza, verde-limão)
  page.js            ← Dashboard
  canais/  nichos/  ideias/  audio/  videos/  analytics/
components/
  Shell.js           ← sidebar + barra superior (busca, criação rápida, notificações, configurações, avatar)
  Icons.js           ← ícones SVG
  UI.js              ← gráfico de barras, barras de progresso, modal, toast
lib/
  data.js            ← dados fictícios de demonstração
```

## Identidade visual

Fundo preto profundo, painéis cinza quase pretos, bordas discretas, cantos arredondados e detalhes verde-limão. Tipografia do sistema, sem fontes remotas.

## Notas

- Estado é local (React): nada persiste após recarregar a página.
- Gráficos são SVG/CSS puros, sem biblioteca de gráficos.
- Upload e geração de áudio são apenas simulações visuais.
