import { GitLabCommitRef, GitLabDeployment, GitLabEnvironment, GitLabGroup, GitLabJob, GitLabPipeline, GitLabProject, GitLabTag } from '../models/gitlab-dashboard.models';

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
  1003: [createTag('v3.2.1', 'sha-worker-321'), createTag('v3.1.9', 'sha-worker-319')],
  2001: [createTag('v5.4.0', 'sha-checkout-540'), createTag('v5.3.8', 'sha-checkout-538')],
  2002: [createTag('v4.0.0', 'sha-billing-400'), createTag('v3.9.6', 'sha-billing-396')],
  3001: [createTag('v1.9.7', 'sha-crm-197'), createTag('v1.9.4', 'sha-crm-194')]
};

export const mockPipelinesByProjectId: Record<number, GitLabPipeline[]> = {
  1001: [
    createPipeline(8901, 431, 1001, 'running', 'v2.8.0', 'sha-portal-280'),
    createPipeline(8801, 430, 1001, 'failed', 'v2.7.3', 'sha-portal-273')
  ],
  1002: [
    createPipeline(8902, 118, 1002, 'failed', 'v1.14.0', 'sha-gateway-114'),
    createPipeline(8802, 117, 1002, 'success', 'v1.13.2', 'sha-gateway-113')
  ],
  1003: [
    createPipeline(8903, 77, 1003, 'pending', 'v3.2.1', 'sha-worker-321'),
    createPipeline(8803, 76, 1003, 'success', 'v3.1.9', 'sha-worker-319')
  ],
  2001: [
    createPipeline(8904, 612, 2001, 'success', 'v5.4.0', 'sha-checkout-540'),
    createPipeline(8804, 611, 2001, 'success', 'v5.3.8', 'sha-checkout-538')
  ],
  2002: [
    createPipeline(8905, 309, 2002, 'failed', 'v4.0.0', 'sha-billing-400'),
    createPipeline(8805, 308, 2002, 'success', 'v3.9.6', 'sha-billing-396')
  ],
  3001: [
    createPipeline(8906, 205, 3001, 'success', 'v1.9.7', 'sha-crm-197'),
    createPipeline(8806, 204, 3001, 'success', 'v1.9.4', 'sha-crm-194')
  ]
};

export const mockJobsByPipelineId: Record<number, GitLabJob[]> = {
  8901: [
    createJob(1, 8901, 'backup:production', 'backup', 'success', 'v2.8.0', 'sha-portal-280', 'production'),
    createJob(2, 8901, 'deploy:production', 'deploy', 'running', 'v2.8.0', 'sha-portal-280', 'production'),
    createJob(3, 8901, 'quality', 'quality', 'created', 'v2.8.0', 'sha-portal-280')
  ],
  8801: [
    createJob(4, 8801, 'backup:production', 'backup', 'success', 'v2.7.3', 'sha-portal-273', 'production'),
    createJob(5, 8801, 'deploy:production', 'deploy', 'success', 'v2.7.3', 'sha-portal-273', 'production'),
    createJob(6, 8801, 'quality', 'quality', 'failed', 'v2.7.3', 'sha-portal-273')
  ],
  8902: [
    createJob(7, 8902, 'backup:production', 'backup', 'success', 'v1.14.0', 'sha-gateway-114', 'production'),
    createJob(8, 8902, 'deploy:production', 'deploy', 'success', 'v1.14.0', 'sha-gateway-114', 'production'),
    createJob(9, 8902, 'quality', 'quality', 'failed', 'v1.14.0', 'sha-gateway-114')
  ],
  8802: [
    createJob(15, 8802, 'backup:production', 'backup', 'success', 'v1.13.2', 'sha-gateway-113', 'production'),
    createJob(16, 8802, 'deploy:production', 'deploy', 'success', 'v1.13.2', 'sha-gateway-113', 'production')
  ],
  8903: [
    createJob(10, 8903, 'backup:development', 'backup', 'success', 'v3.2.1', 'sha-worker-321', 'development'),
    createJob(11, 8903, 'deploy:development', 'deploy', 'pending', 'v3.2.1', 'sha-worker-321', 'development')
  ],
  8803: [
    createJob(17, 8803, 'deploy:development', 'deploy', 'success', 'v3.1.9', 'sha-worker-319', 'development')
  ],
  8904: [
    createJob(12, 8904, 'deploy:production', 'deploy', 'success', 'v5.4.0', 'sha-checkout-540', 'production')
  ],
  8804: [
    createJob(18, 8804, 'deploy:production', 'deploy', 'success', 'v5.3.8', 'sha-checkout-538', 'production')
  ],
  8905: [
    createJob(13, 8905, 'deploy:homologation', 'deploy', 'failed', 'v4.0.0', 'sha-billing-400', 'homologation')
  ],
  8805: [
    createJob(19, 8805, 'deploy:homologation', 'deploy', 'success', 'v3.9.6', 'sha-billing-396', 'homologation')
  ],
  8906: [
    createJob(14, 8906, 'deploy:development', 'deploy', 'success', 'v1.9.7', 'sha-crm-197', 'development')
  ],
  8806: [
    createJob(20, 8806, 'deploy:development', 'deploy', 'success', 'v1.9.4', 'sha-crm-194', 'development')
  ]
};

export const mockCommitRefsBySha: Record<string, GitLabCommitRef[]> = {
  'sha-portal-280': [{ type: 'branch', name: 'feature/current-release' }],
  'sha-portal-273': [{ type: 'branch', name: 'master' }],
  'sha-gateway-114': [{ type: 'branch', name: 'master' }],
  'sha-gateway-113': [{ type: 'branch', name: 'master' }],
  'sha-worker-321': [{ type: 'branch', name: 'master' }],
  'sha-worker-319': [{ type: 'branch', name: 'master' }],
  'sha-checkout-540': [{ type: 'branch', name: 'master' }],
  'sha-checkout-538': [{ type: 'branch', name: 'master' }],
  'sha-billing-400': [{ type: 'branch', name: 'release/not-merged' }],
  'sha-billing-396': [{ type: 'branch', name: 'master' }],
  'sha-crm-197': [{ type: 'branch', name: 'master' }],
  'sha-crm-194': [{ type: 'branch', name: 'master' }]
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

function createJob(
  id: number,
  pipelineId: number,
  name: string,
  stage: string,
  status: string,
  ref: string,
  sha: string,
  targetEnvironment?: GitLabEnvironment
): GitLabJob {
  return {
    id,
    name,
    stage,
    status,
    ref,
    tag: true,
    web_url: `https://gitlab.example.com/jobs/${id}`,
    created_at: '2026-05-21T10:50:00.000Z',
    started_at: status === 'created' || status === 'pending' ? null : '2026-05-21T10:55:00.000Z',
    finished_at: status === 'success' || status === 'failed' ? '2026-05-21T11:05:00.000Z' : null,
    commit: {
      id: sha,
      short_id: sha.slice(0, 8),
      title: `Commit ${sha}`
    },
    pipeline: {
      id: pipelineId
    },
    environment: targetEnvironment ? { name: targetEnvironment } : null
  };
}
