# AGENTS.md

## Projeto

Aplicação Angular 18 standalone com TailwindCSS para monitorar publicações de CD no GitLab via API.

## Comandos

```bash
npm install
npm start
npm run build
```

Use `./node_modules/.bin/ng build` para validação local quando o gerenciador de pacotes não estiver disponível no PATH.

## Arquitetura

- Estado principal em NgRx Store.
- Reidratação via `sessionStorage`.
- Token informado pelo usuário e mantido apenas no navegador.
- API GitLab encapsulada em `src/app/services/gitlab-api.service.ts`.
- Modelos em `src/app/models/gitlab-dashboard.models.ts`.
- UI principal em `src/app/app.component.*`.

## Regras Importantes

- A URL base do GitLab fica em `src/environments/environment.ts`.
- A flag `useGitLabMock` alterna entre API real e dados mockados locais.
- Projetos devem ser cadastrados com grupo, projeto e ambiente.
- Grupo e projeto devem ser selecionáveis por combobox pesquisável; grupos vêm da API e projetos dependem do grupo selecionado.
- Ambientes suportados: `production`, `homologation`, `development`.
- Não trocar a tag de rollback durante um deploy ou re-deploy ativo; ela deve permanecer como a última tag cujo pipeline teve job `deploy` com sucesso no ambiente configurado antes da publicação e cujo commit esteja na branch `master`.
- Não usar fallback por nome de tag para rollback. A tag deve estar associada a um job de deploy bem-sucedido no ambiente do projeto e merge na `master`.
- Monitoramento de publicação deve usar o job do stage `deploy` no ambiente, não o status geral do pipeline.
- O monitoramento deve continuar após um deploy finalizar e detectar novos pipelines.
- O log por projeto deve ser preservado no store/sessionStorage e exportável em Markdown.

## UI

- Usar TailwindCSS.
- Manter cards com até 3 por linha em desktop.
- Manter cards responsivos com largura mínima legível quando houver muitos projetos.
- Cards recém-incluídos recebem pulse curto.
- Cards em deploy recebem pulse contínuo até o deploy acabar.
- Modais de Configuração e Projetos são abertas pelos botões no topo.
