# GitLab CD Dashboard

Dashboard Angular 18 para acompanhar publicações de CD no GitLab via API.

## Requisitos

- Node.js compatível com Angular 18
- npm, pnpm ou yarn disponível no terminal
- Personal Access Token do GitLab com permissão de leitura nos projetos

## Execução

```bash
npm install
npm start
```

Abra `http://localhost:4200`.

## Configuração

A URL base padrão está em `src/environments/environment.ts`. O usuário informa o token pela modal de Configuração e cadastra um ou mais projetos pela modal de Projetos.

Para testar sem acessar o GitLab, habilite o mock em `src/environments/environment.ts`:

```ts
export const environment = {
  gitlabBaseUrl: 'https://gitlab.com',
  useGitLabMock: true
};
```

Cada projeto exige:

- Grupo, selecionado a partir dos grupos acessíveis pelo token
- Nome do projeto, carregado a partir do grupo selecionado
- Ambiente: `production`, `homologation` ou `development`

Os campos de grupo e projeto são pesquisáveis: digite para filtrar as opções carregadas da API do GitLab.

## Monitoramento

O app consulta a API do GitLab para:

- Projeto por path: `/api/v4/projects/:group%2F:project`
- Tags: `/api/v4/projects/:id/repository/tags`
- Pipelines: `/api/v4/projects/:id/pipelines`
- Pipelines por tag/ref: `/api/v4/projects/:id/pipelines?ref=:tag`
- Jobs do pipeline: `/api/v4/projects/:id/pipelines/:pipeline_id/jobs`
- Branches que contêm o commit da tag: `/api/v4/projects/:id/repository/commits/:sha/refs?type=branch`
- Deployments por ambiente: `/api/v4/projects/:id/deployments?environment=:environment`

Quando um novo job de deploy do ambiente é detectado, o card do projeto é atualizado e sinalizado com pulse. Se o job de deploy estiver em andamento, o pulse permanece até o job sair de estado ativo.

## Rollback

A tag de rollback é calculada somente a partir da última tag cujo pipeline tenha um job no stage `deploy` com `status=success` para o ambiente selecionado, anterior ao deploy ativo, e cujo commit esteja contido na branch `master`. Durante re-deploys na mesma janela de publicação, a tag fica congelada para não trocar para uma tag gerada durante a publicação.

Se não houver tag com job de deploy bem-sucedido naquele ambiente e merge na `master`, o dashboard não exibe rollback por fallback de nome de tag. Isso evita usar a tag do pipeline em andamento como rollback.

## Logs

Cada projeto mantém histórico dos pipelines detectados durante a sessão, reidratado por `sessionStorage`. O botão `Exportar Markdown` gera um arquivo `.md` com o estado atual e a lista de pipelines por projeto.
