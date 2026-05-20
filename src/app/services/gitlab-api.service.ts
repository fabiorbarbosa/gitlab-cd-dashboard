import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { GitLabDeployment, GitLabPipeline, GitLabProject, GitLabTag } from '../models/gitlab-dashboard.models';

@Injectable({ providedIn: 'root' })
export class GitlabApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.gitlabBaseUrl.replace(/\/$/, '')}/api/v4`;

  getProject(group: string, project: string, token: string): Observable<GitLabProject> {
    const encodedPath = encodeURIComponent(`${group}/${project}`);
    return this.http.get<GitLabProject>(`${this.apiUrl}/projects/${encodedPath}`, {
      headers: this.createHeaders(token)
    });
  }

  getLatestProductionTag(projectId: number, token: string): Observable<GitLabTag[]> {
    const params = new HttpParams()
      .set('order_by', 'updated')
      .set('sort', 'desc')
      .set('per_page', '20');

    return this.http.get<GitLabTag[]>(`${this.apiUrl}/projects/${projectId}/repository/tags`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getLatestPipelines(projectId: number, token: string): Observable<GitLabPipeline[]> {
    const params = new HttpParams()
      .set('order_by', 'updated_at')
      .set('sort', 'desc')
      .set('per_page', '10');

    return this.http.get<GitLabPipeline[]>(`${this.apiUrl}/projects/${projectId}/pipelines`, {
      headers: this.createHeaders(token),
      params
    });
  }

  getLatestSuccessfulProductionDeployments(projectId: number, token: string): Observable<GitLabDeployment[]> {
    const params = new HttpParams()
      .set('environment', 'production')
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
}
