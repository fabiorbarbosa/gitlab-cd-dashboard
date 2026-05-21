import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, delay, of, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { GitLabCommitRef, GitLabDeployment, GitLabEnvironment, GitLabGroup, GitLabJob, GitLabPipeline, GitLabProject, GitLabTag } from '../models/gitlab-dashboard.models';
import { mockCommitRefsBySha, mockDeploymentsByProjectId, mockGroups, mockJobsByPipelineId, mockPipelinesByProjectId, mockProjects, mockTagsByProjectId } from './gitlab-api.mock';

@Injectable({ providedIn: 'root' })
export class GitlabApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.gitlabBaseUrl.replace(/\/$/, '')}/api/v4`;

  getProject(group: string, project: string, token: string): Observable<GitLabProject> {
    if (environment.useGitLabMock) {
      const fullPath = `${group}/${project}`;
      const mockProject = mockProjects.find((item) => item.path_with_namespace === fullPath);
      return mockProject ? this.mockResponse(mockProject) : throwError(() => ({ status: 404 }));
    }

    const encodedPath = encodeURIComponent(`${group}/${project}`);
    return this.http.get<GitLabProject>(`${this.apiUrl}/projects/${encodedPath}`, {
      headers: this.createHeaders(token)
    });
  }

  getAccessibleGroups(token: string): Observable<GitLabGroup[]> {
    if (environment.useGitLabMock) {
      return this.mockResponse(mockGroups);
    }

    const params = new HttpParams()
      .set('order_by', 'name')
      .set('sort', 'asc')
      .set('per_page', '100');

    return this.http.get<GitLabGroup[]>(`${this.apiUrl}/groups`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getGroupProjects(groupId: number, token: string, searchTerm = ''): Observable<GitLabProject[]> {
    if (environment.useGitLabMock) {
      const selectedGroup = mockGroups.find((group) => group.id === groupId);
      const projects = selectedGroup
        ? mockProjects.filter((project) => project.path_with_namespace.startsWith(`${selectedGroup.full_path}/`))
        : [];
      const query = searchTerm.toLowerCase();
      const filteredProjects = query
        ? projects.filter((project) => project.name.toLowerCase().includes(query) || project.path.toLowerCase().includes(query) || project.path_with_namespace.toLowerCase().includes(query))
        : projects;

      return this.mockResponse(filteredProjects.slice(0, 20));
    }

    let params = new HttpParams()
      .set('include_subgroups', 'true')
      .set('order_by', 'last_activity_at')
      .set('sort', 'desc')
      .set('per_page', '20');

    if (searchTerm) {
      params = params.set('search', searchTerm);
    }

    return this.http.get<GitLabProject[]>(`${this.apiUrl}/groups/${groupId}/projects`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getLatestProductionTag(projectId: number, token: string): Observable<GitLabTag[]> {
    if (environment.useGitLabMock) {
      return this.mockResponse(mockTagsByProjectId[projectId] ?? []);
    }

    const params = new HttpParams()
      .set('order_by', 'updated')
      .set('sort', 'desc')
      .set('per_page', '100');

    return this.http.get<GitLabTag[]>(`${this.apiUrl}/projects/${projectId}/repository/tags`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getLatestPipelines(projectId: number, token: string): Observable<GitLabPipeline[]> {
    if (environment.useGitLabMock) {
      return this.mockResponse(mockPipelinesByProjectId[projectId] ?? []);
    }

    const params = new HttpParams()
      .set('order_by', 'updated_at')
      .set('sort', 'desc')
      .set('per_page', '10');

    return this.http.get<GitLabPipeline[]>(`${this.apiUrl}/projects/${projectId}/pipelines`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getPipelinesByRef(projectId: number, token: string, ref: string): Observable<GitLabPipeline[]> {
    if (environment.useGitLabMock) {
      return this.mockResponse((mockPipelinesByProjectId[projectId] ?? []).filter((pipeline) => pipeline.ref === ref));
    }

    const params = new HttpParams()
      .set('ref', ref)
      .set('order_by', 'updated_at')
      .set('sort', 'desc')
      .set('per_page', '10');

    return this.http.get<GitLabPipeline[]>(`${this.apiUrl}/projects/${projectId}/pipelines`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getPipelineJobs(projectId: number, pipelineId: number, token: string): Observable<GitLabJob[]> {
    if (environment.useGitLabMock) {
      return this.mockResponse(mockJobsByPipelineId[pipelineId] ?? []);
    }

    const params = new HttpParams()
      .set('include_retried', 'true')
      .set('per_page', '100');

    return this.http.get<GitLabJob[]>(`${this.apiUrl}/projects/${projectId}/pipelines/${pipelineId}/jobs`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getCommitRefs(projectId: number, sha: string, token: string): Observable<GitLabCommitRef[]> {
    if (environment.useGitLabMock) {
      return this.mockResponse(mockCommitRefsBySha[sha] ?? []);
    }

    const params = new HttpParams()
      .set('type', 'branch');

    return this.http.get<GitLabCommitRef[]>(`${this.apiUrl}/projects/${projectId}/repository/commits/${sha}/refs`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getLatestSuccessfulDeployments(projectId: number, token: string, targetEnvironment: GitLabEnvironment): Observable<GitLabDeployment[]> {
    if (environment.useGitLabMock) {
      const deployments = (mockDeploymentsByProjectId[projectId] ?? [])
        .filter((deployment) => deployment.environment.name === targetEnvironment && deployment.status === 'success')
        .sort((left, right) => Date.parse(right.finished_at ?? '') - Date.parse(left.finished_at ?? ''));

      return this.mockResponse(deployments);
    }

    const params = new HttpParams()
      .set('environment', targetEnvironment)
      .set('status', 'success')
      .set('order_by', 'finished_at')
      .set('sort', 'desc')
      .set('per_page', '20');

    return this.http.get<GitLabDeployment[]>(`${this.apiUrl}/projects/${projectId}/deployments`, {
      headers: this.createHeaders(token),
      params
    });
  }

  private createHeaders(token: string): HttpHeaders {
    return new HttpHeaders({
      'PRIVATE-TOKEN': token
    });
  }

  private mockResponse<T>(value: T): Observable<T> {
    return of(value).pipe(delay(250));
  }
}
