# Crouton Alpha — Regras Específicas do Sistema Dark

## Preservação do sistema
- Preserve banco de dados, APIs configuradas e estrutura do 9router.
- Mudança que tocar essas áreas deve declarar no resultado o que permaneceu intacto.
- Rejeite alteração estrutural fora do pedido ou que viole restrição existente.

## Agentes locais
- Este projeto mantém agentes especializados em `.claude/agents/`.
- Use esses agentes conforme regras globais e especialização real da tarefa.
- Para mudanças críticas em banco, infraestrutura ou sistema existente, faça revisão e teste nos mesmos arquivos afetados.

## Recursos locais
- `.claude/skills/agent-flow/`: visualização de fluxo de agentes.
- `.claude/skills/jev-model-router/`: roteamento local de modelo e esforço.
- `.claude/skills/live-preview/`: captura de preview após mudanças frontend.
- `.claude/launch.json`: servidores locais `voice-studio`, `crouton-dashboard` e `eiffel-3d`.

## Relato
- Informe arquivos tocados, agentes usados, conflitos evitados, testes executados e limitações.
- Não exponha credenciais ou valores de segredo.
