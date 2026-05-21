import { GitLabDeployment, GitLabEnvironment, GitLabGroup, GitLabPipeline, GitLabProject, GitLabTag } from '../models/gitlab-dashboard.models';

export const mockGroups: GitLabGroup[] = [
  {
    id: 100,
    name: 'Plataforma',
    path: 'plataforma',
    full_path: 'empresa/plataforma',
    web_url: 'https://gitlab.example.com/empresa/plataforma'
  },
  {
    id: 200,
    name: 'Pagamentos',
    path: 'pagamentos',
    full_path: 'empresa/pagamentos',
    web_url: 'https://gitlab.example.com/empresa/pagamentos'
  },
  {
    id: 300,
    name: 'Atendimento',
    path: 'atendimento',
    full_path: 'empresa/atendimento',
    web_url: 'https://gitlab.example.com/empresa/atendimento'
  }
];

export const mockProjects: GitLabProject[] = [
  createProject(1001, 'Portal Web', 'portal-web', 'empresa/plataforma/portal-web'),
  createProject(1002, 'API Gateway', 'api-gateway', 'empresa/plataforma/api-gateway'),
  createProject(1003, 'Worker Jobs', 'worker-jobs', 'empresa/plataforma/worker-jobs'),
  createProject(2001, 'Checkout API', 'checkout-api', 'empresa/pagamentos/checkout-api'),
  createProject(2002, 'Billing Service', 'billing-service', 'empresa/pagamentos/billing-service'),
  createProject(3001, 'CRM Backend', 'crm-backend', 'empresa/atendimento/crm-backend')
];

export const mockTagsByProjectId: Record<number, GitLabTag[]> = {
  1001: [createTag('v2.8.0', 'sha-portal-280'), createTag('v2.7.3', 'sha-portal-273')],
  1002: [createTag('v1.14.0', 'sha-gateway-114'), createTag('v1.13.2', 'sha-gateway-113')],
  1003: [createTag('v3.2.1', 'sha-worker-321')],
  2001: [createTag('v5.4.0', 'sha-checkout-540'), createTag('v5.3.8', 'sha-checkout-538')],
  2002: [createTag('v4.0.0', 'sha-billing-400')],
  3001: [createTag('v1.9.7', 'sha-crm-197')]
};

export const mockPipelinesByProjectId: Record<number, GitLabPipeline[]> = {
  1001: [createPipeline(8901, 431, 1001, 'running', 'v2.8.0', 'sha-portal-280')],
  1002: [createPipeline(8902, 118, 1002, 'success', 'v1.14.0', 'sha-gateway-114')],
  1003: [createPipeline(8903, 77, 1003, 'pending', 'v3.2.1', 'sha-worker-321')],
  2001: [createPipeline(8904, 612, 2001, 'success', 'v5.4.0', 'sha-checkout-540')],
  2002: [createPipeline(8905, 309, 2002, 'failed', 'v4.0.0', 'sha-billing-400')],
  3001: [createPipeline(8906, 205, 3001, 'success', 'v1.9.7', 'sha-crm-197')]
};

export const mockDeploymentsByProjectId: Record<number, GitLabDeployment[]> = {
  1001: [
    createDeployment(7001, 52, 'v2.7.3', 'sha-portal-273', 'production', '2026-05-20T12:00:00.000Z'),
    createDeployment(7002, 53, 'v2.8.0', 'sha-portal-280', 'homologation', '2026-05-21T10:00:00.000Z')
  ],
  1002: [
    createDeployment(7003, 21, 'v1.14.0', 'sha-gateway-114', 'production', '2026-05-21T08:00:00.000Z')
  ],
  1003: [
    createDeployment(7004, 14, 'v3.2.1', 'sha-worker-321', 'development', '2026-05-21T09:00:00.000Z')
  ],
  2001: [
    createDeployment(7005, 88, 'v5.4.0', 'sha-checkout-540', 'production', '2026-05-21T07:30:00.000Z')
  ],
  2002: [
    createDeployment(7006, 41, 'v4.0.0', 'sha-billing-400', 'homologation', '2026-05-20T16:20:00.000Z')
  ],
  3001: [
    createDeployment(7007, 33, 'v1.9.7', 'sha-crm-197', 'development', '2026-05-20T19:00:00.000Z')
  ]
};

function createProject(id: number, name: string, path: string, pathWithNamespace: string): GitLabProject {
  return {
    id,
    name,
    path,
    path_with_namespace: pathWithNamespace,
    web_url: `https://gitlab.example.com/${pathWithNamespace}`,
    default_branch: 'main'
  };
}

function createTag(name: string, sha: string): GitLabTag {
  return {
    name,
    message: null,
    target: sha,
    commit: {
      id: sha,
      short_id: sha.slice(0, 8),
      title: `Release ${name}`,
      created_at: '2026-05-20T10:00:00.000Z'
    },
    release: {
      tag_name: name,
      description: `Mock release ${name}`
    }
  };
}

function createPipeline(id: number, iid: number, projectId: number, status: string, ref: string, sha: string): GitLabPipeline {
  return {
    id,
    iid,
    project_id: projectId,
    status,
    ref,
    sha,
    source: 'push',
    web_url: `https://gitlab.example.com/pipelines/${id}`,
    created_at: status === 'running' || status === 'pending' ? '2026-05-21T11:00:00.000Z' : '2026-05-21T08:00:00.000Z',
    updated_at: '2026-05-21T11:05:00.000Z'
  };
}

function createDeployment(id: number, iid: number, ref: string, sha: string, targetEnvironment: GitLabEnvironment, finishedAt: string): GitLabDeployment {
  return {
    id,
    iid,
    ref,
    sha,
    status: 'success',
    created_at: finishedAt,
    updated_at: finishedAt,
    finished_at: finishedAt,
    environment: {
      id: id + 100,
      name: targetEnvironment
    }
  };
}
