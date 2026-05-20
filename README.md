# GitLab CD Dashboard

Dashboard Angular 18 para acompanhar publicações de CD no GitLab via API.

## Requisitos

- Node.js compativel com Angular 18
- npm, pnpm ou yarn disponível no terminal
- Personal Access Token do GitLab com permissão de leitura nos projetos

## Execucao

```bash
npm install
npm start
```

Abra `http://localhost:4200`.

## Configuração

A URL base padrão está em `src/environments/environment.ts`. O usuário informa o token e adiciona um ou mais pares `grupo/projeto` pela interface. O monitoramento consulta:

- Projeto por path: `/api/v4/projects/:group%2F:project`
- Tags: `/api/v4/projects/:id/repository/tags`
- Pipelines: `/api/v4/projects/:id/pipelines`

Quando um novo pipeline/deploy é detectado, o app envia uma notificação do navegador se a permissão estiver concedida.
