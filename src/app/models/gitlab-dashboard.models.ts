export type MonitorState = 'idle' | 'loading' | 'healthy' | 'deploying' | 'failed';
export type DashboardPanel = 'configuration' | 'projects' | null;
export type GitLabEnvironment = 'production' | 'homologation' | 'development';

export interface ProjectTarget {
  id: string;
  group: string;
  project: string;
  environment: GitLabEnvironment;
}

export interface ProjectForm {
  group: string;
  project: string;
  environment: GitLabEnvironment | '';
}

export interface GitLabProject {
  id: number;
  name: string;
  path: string;
  path_with_namespace: string;
  web_url: string;
  default_branch: string;
}

export interface GitLabGroup {
  id: number;
  name: string;
  path: string;
  full_path: string;
  web_url: string;
}

export interface GitLabTag {
  name: string;
  message: string | null;
  target: string;
  commit: {
    id: string;
    short_id: string;
    title: string;
    created_at: string;
  };
  release?: {
    tag_name: string;
    description: string;
  } | null;
}

export interface GitLabCommitRef {
  type: 'branch' | 'tag' | string;
  name: string;
}

export interface GitLabPipeline {
  id: number;
  iid: number;
  project_id: number;
  status: string;
  ref: string;
  sha: string;
  source: string;
  web_url: string;
  created_at: string;
  updated_at: string;
}

export interface GitLabJob {
  id: number;
  name: string;
  stage: string;
  status: string;
  ref: string;
  tag: boolean;
  web_url: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  commit: {
    id: string;
    short_id: string;
    title: string;
  };
  pipeline: {
    id: number;
  };
  environment?: {
    name: string;
  } | null;
}

export interface GitLabDeployment {
  id: number;
  iid: number;
  ref: string;
  sha: string;
  status: string;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
  environment: {
    id: number;
    name: string;
  };
}

export interface PipelineLogEntry {
  pipelineId: number;
  pipelineIid: number;
  jobId?: number;
  jobName?: string;
  jobStage?: string;
  jobStatus?: string;
  environment?: GitLabEnvironment;
  status: string;
  ref: string;
  sha: string;
  source: string;
  webUrl: string;
  jobWebUrl?: string;
  createdAt: string;
  updatedAt: string;
  detectedAt: string;
}

export interface ProjectMonitor {
  target: ProjectTarget;
  state: MonitorState;
  project?: GitLabProject;
  rollbackTag?: GitLabTag;
  activePipeline?: GitLabPipeline;
  activeDeployJob?: GitLabJob;
  latestPipeline?: GitLabPipeline;
  latestDeployJob?: GitLabJob;
  lastPipelineId?: number;
  newPipelineDetectedAt?: string;
  pipelineLog?: PipelineLogEntry[];
  lastCheckedAt?: Date;
  error?: string;
}

export interface StoredDashboardConfig {
  token: string;
  projects: ProjectTarget[];
  monitors: ProjectMonitor[];
  pollIntervalSeconds: number;
  activePanel: DashboardPanel;
  lastRefresh: string | null;
}
