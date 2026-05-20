import { CommonModule } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { forkJoin, interval, of, Subscription } from 'rxjs';
import { catchError, finalize, switchMap, tap } from 'rxjs/operators';
import {
  DashboardPanel,
  GitLabDeployment,
  GitLabPipeline,
  GitLabTag,
  PipelineLogEntry,
  ProjectForm,
  ProjectMonitor,
  ProjectTarget
} from './models/gitlab-dashboard.models';
import { GitlabApiService } from './services/gitlab-api.service';
import { NotificationService } from './services/notification.service';
import { DashboardActions } from './store/dashboard.actions';
import { DEFAULT_POLL_INTERVAL_SECONDS } from './store/dashboard.reducer';
import {
  selectActivePanel,
  selectLastRefresh,
  selectLoading,
  selectMonitoring,
  selectMonitors,
  selectPollIntervalSeconds,
  selectProjects,
  selectToken
} from './store/dashboard.selectors';

const PRODUCTIVE_TAG_PATTERN = /(^v?\d+\.\d+\.\d+)|prod|production|release/i;
const ACTIVE_DEPLOY_STATUSES = new Set(['created', 'waiting_for_resource', 'preparing', 'pending', 'running']);
const FAILED_STATUSES = new Set(['failed', 'canceled', 'skipped']);

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnDestroy {
  private readonly gitlabApi = inject(GitlabApiService);
  private readonly store = inject(Store);
  readonly notifications = inject(NotificationService);
  private pollingSubscription?: Subscription;

  readonly token = toSignal(this.store.select(selectToken), { initialValue: '' });
  readonly projects = toSignal(this.store.select(selectProjects), { initialValue: [] });
  readonly monitors = toSignal(this.store.select(selectMonitors), { initialValue: [] });
  readonly pollIntervalSeconds = toSignal(this.store.select(selectPollIntervalSeconds), { initialValue: DEFAULT_POLL_INTERVAL_SECONDS });
  readonly activePanel = toSignal(this.store.select(selectActivePanel), { initialValue: 'configuration' as DashboardPanel });
  readonly monitoring = toSignal(this.store.select(selectMonitoring), { initialValue: false });
  readonly loading = toSignal(this.store.select(selectLoading), { initialValue: false });
  readonly lastRefresh = toSignal(this.store.select(selectLastRefresh), { initialValue: null });

  readonly tokenVisible = signal(false);
  readonly form = signal<ProjectForm>({ group: '', project: '' });
  readonly notificationPermission = signal<NotificationPermission>(this.notifications.permission);

  readonly connectedCount = computed(() => this.monitors().filter((monitor) => monitor.project).length);
  readonly deployingCount = computed(() => this.monitors().filter((monitor) => monitor.state === 'deploying').length);
  readonly failedCount = computed(() => this.monitors().filter((monitor) => monitor.state === 'failed').length);
  readonly rollbackCount = computed(() => this.monitors().filter((monitor) => monitor.rollbackTag).length);

  ngOnDestroy(): void {
    this.stopMonitoring();
  }

  updateToken(value: string): void {
    this.store.dispatch(DashboardActions.updateToken({ token: value.trim() }));
  }

  updateForm(field: keyof ProjectForm, value: string): void {
    this.form.update((current) => ({ ...current, [field]: value.trim() }));
  }

  updatePollInterval(value: string): void {
    const intervalSeconds = Number(value);
    this.store.dispatch(DashboardActions.updatePollInterval({
      pollIntervalSeconds: Number.isFinite(intervalSeconds) ? Math.max(10, intervalSeconds) : DEFAULT_POLL_INTERVAL_SECONDS
    }));

    if (this.monitoring()) {
      this.startMonitoring();
    }
  }

  addProject(): void {
    const form = this.form();
    if (!form.group || !form.project) {
      return;
    }

    const exists = this.projects().some((target) => target.group === form.group && target.project === form.project);
    if (exists) {
      return;
    }

    this.store.dispatch(DashboardActions.addProject({
      project: {
        id: crypto.randomUUID(),
        group: form.group,
        project: form.project
      }
    }));
    this.form.set({ group: '', project: '' });
  }

  removeProject(id: string): void {
    this.store.dispatch(DashboardActions.removeProject({ id }));
  }

  async enableNotifications(): Promise<void> {
    const permission = await this.notifications.requestPermission();
    this.notificationPermission.set(permission);
  }

  toggleTokenVisibility(): void {
    this.tokenVisible.update((visible) => !visible);
  }

  openPanel(panel: Exclude<DashboardPanel, null>): void {
    this.store.dispatch(DashboardActions.openPanel({ panel }));
  }

  closePanel(): void {
    this.store.dispatch(DashboardActions.closePanel());
  }

  startMonitoring(): void {
    this.stopMonitoring();
    if (!this.token() || this.projects().length === 0) {
      return;
    }

    this.store.dispatch(DashboardActions.setMonitoring({ monitoring: true }));
    this.refresh();

    this.pollingSubscription = interval(this.pollIntervalSeconds() * 1000).subscribe(() => {
      this.refresh();
    });
  }

  stopMonitoring(): void {
    this.pollingSubscription?.unsubscribe();
    this.pollingSubscription = undefined;
    this.store.dispatch(DashboardActions.setMonitoring({ monitoring: false }));
  }

  refresh(): void {
    const token = this.token();
    if (!token || this.projects().length === 0 || this.loading()) {
      return;
    }

    this.store.dispatch(DashboardActions.setLoading({ loading: true }));
    const previousById = new Map(this.monitors().map((monitor) => [monitor.target.id, monitor]));

    forkJoin(
      this.projects().map((target) =>
        this.loadProjectMonitor(target, token, previousById.get(target.id)).pipe(
          catchError((error: unknown) =>
            of<ProjectMonitor>({
              target,
              state: 'failed',
              error: this.normalizeError(error),
              rollbackTag: previousById.get(target.id)?.rollbackTag,
              latestPipeline: previousById.get(target.id)?.latestPipeline,
              activePipeline: previousById.get(target.id)?.activePipeline,
              lastCheckedAt: new Date(),
              lastPipelineId: previousById.get(target.id)?.lastPipelineId,
              newPipelineDetectedAt: previousById.get(target.id)?.newPipelineDetectedAt,
              pipelineLog: previousById.get(target.id)?.pipelineLog
            })
          )
        )
      )
    )
      .pipe(
        tap((monitors) => this.emitDeployNotifications(monitors, previousById)),
        finalize(() => this.store.dispatch(DashboardActions.setLoading({ loading: false })))
      )
      .subscribe((monitors) => {
        this.store.dispatch(DashboardActions.setMonitors({
          monitors,
          lastRefresh: new Date().toISOString()
        }));
      });
  }

  statusLabel(monitor: ProjectMonitor): string {
    if (monitor.state === 'deploying') {
      return 'Deploy em andamento';
    }

    if (monitor.state === 'healthy') {
      return 'Estável';
    }

    if (monitor.state === 'loading') {
      return 'Sincronizando';
    }

    if (monitor.state === 'failed') {
      return 'Atenção';
    }

    return 'Aguardando';
  }

  statusClass(monitor: ProjectMonitor): string {
    const classes: Record<ProjectMonitor['state'], string> = {
      idle: 'bg-slate-100 text-slate-600 ring-slate-200',
      loading: 'bg-sky-50 text-sky-700 ring-sky-200',
      healthy: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
      deploying: 'bg-amber-50 text-amber-700 ring-amber-200',
      failed: 'bg-rose-50 text-rose-700 ring-rose-200'
    };

    return classes[monitor.state];
  }

  projectCardClass(index: number, monitor: ProjectMonitor): string {
    const palette = [
      'border-teal-200 bg-teal-50/80 hover:border-teal-300',
      'border-sky-200 bg-sky-50/80 hover:border-sky-300',
      'border-amber-200 bg-amber-50/80 hover:border-amber-300',
      'border-rose-200 bg-rose-50/80 hover:border-rose-300',
      'border-indigo-200 bg-indigo-50/80 hover:border-indigo-300'
    ];
    const deployClass = monitor.state === 'deploying' ? 'project-card-deploying ring-2 ring-amber-300' : '';
    const pipelineClass = monitor.state !== 'deploying' && monitor.newPipelineDetectedAt ? 'project-card-new-pipeline' : '';

    return `${palette[index % palette.length]} ${deployClass} ${pipelineClass}`;
  }

  displayPipeline(monitor: ProjectMonitor): GitLabPipeline | undefined {
    return monitor.activePipeline ?? monitor.latestPipeline;
  }

  exportMarkdownLogs(): void {
    const generatedAt = new Date().toISOString();
    const lines = [
      '# GitLab CD Dashboard - Log de pipelines',
      '',
      `Gerado em: ${generatedAt}`,
      '',
      `Projetos monitorados: ${this.monitors().length}`,
      ''
    ];

    for (const monitor of this.monitors()) {
      lines.push(`## ${monitor.target.group}/${monitor.target.project}`);
      lines.push('');
      lines.push(`- Estado atual: ${this.statusLabel(monitor)}`);
      lines.push(`- Última verificação: ${monitor.lastCheckedAt ? new Date(monitor.lastCheckedAt).toISOString() : 'não executada'}`);
      lines.push(`- Tag para rollback: ${monitor.rollbackTag?.name ?? 'não identificada'}`);
      lines.push('');
      lines.push('| Pipeline | Status | Ref | SHA | Origem | Criado em | Detectado em | URL |');
      lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');

      const log = monitor.pipelineLog ?? [];
      if (log.length === 0) {
        lines.push('| - | - | - | - | - | - | - | - |');
      } else {
        for (const entry of log) {
          lines.push(`| #${entry.pipelineIid} | ${entry.status} | ${entry.ref} | ${entry.sha.slice(0, 8)} | ${entry.source} | ${entry.createdAt} | ${entry.detectedAt} | ${entry.webUrl} |`);
        }
      }

      lines.push('');
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `gitlab-cd-pipeline-log-${new Date().toISOString().slice(0, 10)}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  panelButtonClass(panel: Exclude<DashboardPanel, null>): string {
    return this.activePanel() === panel
      ? 'border-teal-500 bg-teal-600 text-white shadow-lg shadow-teal-900/10'
      : 'border-slate-200 bg-white/90 text-slate-700 shadow-sm hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800';
  }

  trackByTarget(_: number, monitor: ProjectMonitor): string {
    return monitor.target.id;
  }

  private loadProjectMonitor(target: ProjectTarget, token: string, previous?: ProjectMonitor) {
    return this.gitlabApi.getProject(target.group, target.project, token).pipe(
      switchMap((project) =>
        forkJoin({
          tags: this.gitlabApi.getLatestProductionTag(project.id, token),
          pipelines: this.gitlabApi.getLatestPipelines(project.id, token),
          deployments: this.gitlabApi.getLatestSuccessfulProductionDeployments(project.id, token).pipe(
            catchError(() => of<GitLabDeployment[]>([]))
          )
        }).pipe(
          switchMap(({ tags, pipelines, deployments }) => {
            const activePipeline = this.resolveActivePipeline(pipelines);
            const latestPipeline = pipelines[0];
            const pipelineChanged = Boolean(latestPipeline && latestPipeline.id !== previous?.lastPipelineId);
            const monitor: ProjectMonitor = {
              target,
              project,
              rollbackTag: this.resolveRollbackTagForMonitor(tags, deployments, activePipeline, previous),
              activePipeline,
              latestPipeline,
              lastPipelineId: latestPipeline?.id ?? previous?.lastPipelineId,
              newPipelineDetectedAt: pipelineChanged ? new Date().toISOString() : undefined,
              pipelineLog: this.resolvePipelineLog(previous?.pipelineLog, latestPipeline, pipelineChanged),
              state: activePipeline ? 'deploying' : this.resolvePipelineState(latestPipeline),
              lastCheckedAt: new Date()
            };

            return of(monitor);
          })
        )
      )
    );
  }

  private resolveRollbackTagForMonitor(
    tags: GitLabTag[],
    deployments: GitLabDeployment[],
    activePipeline?: GitLabPipeline,
    previous?: ProjectMonitor
  ): GitLabTag | undefined {
    if (activePipeline && previous?.state === 'deploying' && previous.rollbackTag) {
      return previous.rollbackTag;
    }

    if (activePipeline) {
      return this.resolveRollbackTagBeforePipeline(tags, deployments, activePipeline);
    }

    return this.resolveRollbackTagFromDeployments(tags, deployments) ?? this.resolveRollbackTag(tags);
  }

  private resolvePipelineLog(
    previousLog: PipelineLogEntry[] | undefined,
    latestPipeline: GitLabPipeline | undefined,
    pipelineChanged: boolean
  ): PipelineLogEntry[] {
    const log = previousLog ?? [];
    if (!latestPipeline) {
      return log;
    }

    const existingIndex = log.findIndex((entry) => entry.pipelineId === latestPipeline.id);
    if (existingIndex >= 0) {
      return log.map((entry, index) => index === existingIndex ? this.updatePipelineLogEntry(entry, latestPipeline) : entry);
    }

    if (!pipelineChanged) {
      return log;
    }

    return [this.createPipelineLogEntry(latestPipeline), ...log].slice(0, 200);
  }

  private createPipelineLogEntry(pipeline: GitLabPipeline): PipelineLogEntry {
    return {
      pipelineId: pipeline.id,
      pipelineIid: pipeline.iid,
      status: pipeline.status,
      ref: pipeline.ref,
      sha: pipeline.sha,
      source: pipeline.source,
      webUrl: pipeline.web_url,
      createdAt: pipeline.created_at,
      updatedAt: pipeline.updated_at,
      detectedAt: new Date().toISOString()
    };
  }

  private updatePipelineLogEntry(entry: PipelineLogEntry, pipeline: GitLabPipeline): PipelineLogEntry {
    return {
      ...entry,
      status: pipeline.status,
      ref: pipeline.ref,
      sha: pipeline.sha,
      source: pipeline.source,
      webUrl: pipeline.web_url,
      createdAt: pipeline.created_at,
      updatedAt: pipeline.updated_at
    };
  }

  private resolveRollbackTagBeforePipeline(
    tags: GitLabTag[],
    deployments: GitLabDeployment[],
    activePipeline: GitLabPipeline
  ): GitLabTag | undefined {
    const pipelineStartedAt = Date.parse(activePipeline.created_at);
    const deploymentBeforePipeline = deployments.find((deployment) => {
      if (!deployment.finished_at) {
        return false;
      }

      return Date.parse(deployment.finished_at) < pipelineStartedAt;
    });

    return this.resolveRollbackTagFromDeployment(tags, deploymentBeforePipeline)
      ?? this.resolveRollbackTag(tags, activePipeline);
  }

  private resolveRollbackTagFromDeployment(
    tags: GitLabTag[],
    deployment?: GitLabDeployment
  ): GitLabTag | undefined {
    if (!deployment) {
      return undefined;
    }

    return tags.find((tag) => tag.name === deployment.ref)
      ?? tags.find((tag) => tag.target === deployment.sha || tag.commit.id === deployment.sha);
  }

  private resolveRollbackTagFromDeployments(
    tags: GitLabTag[],
    deployments: GitLabDeployment[]
  ): GitLabTag | undefined {
    for (const deployment of deployments) {
      const tag = this.resolveRollbackTagFromDeployment(tags, deployment);
      if (tag) {
        return tag;
      }
    }

    return undefined;
  }

  private resolveRollbackTag(tags: GitLabTag[], activePipeline?: GitLabPipeline): GitLabTag | undefined {
    const eligibleTags = activePipeline
      ? tags.filter((tag) => !this.isTagFromPipeline(tag, activePipeline))
      : tags;

    return eligibleTags.find((tag) => PRODUCTIVE_TAG_PATTERN.test(tag.name)) ?? eligibleTags[0];
  }

  private isTagFromPipeline(tag: GitLabTag, pipeline: GitLabPipeline): boolean {
    return tag.name === pipeline.ref || tag.target === pipeline.sha || tag.commit.id === pipeline.sha;
  }

  private resolveActivePipeline(pipelines: GitLabPipeline[]): GitLabPipeline | undefined {
    return pipelines.find((pipeline) => ACTIVE_DEPLOY_STATUSES.has(pipeline.status));
  }

  private resolvePipelineState(pipeline?: GitLabPipeline): ProjectMonitor['state'] {
    if (!pipeline) {
      return 'idle';
    }

    if (FAILED_STATUSES.has(pipeline.status)) {
      return 'failed';
    }

    return 'healthy';
  }

  private emitDeployNotifications(monitors: ProjectMonitor[], previousById: Map<string, ProjectMonitor>): void {
    for (const monitor of monitors) {
      const previous = previousById.get(monitor.target.id);
      const activePipeline = monitor.activePipeline;
      const isNewDeploy = activePipeline && activePipeline.id !== previous?.activePipeline?.id;

      if (!isNewDeploy || document.visibilityState === 'visible') {
        continue;
      }

      this.notifications.notify(
        `Deploy iniciado: ${monitor.target.project}`,
        `${monitor.target.group}/${monitor.target.project} iniciou pipeline #${activePipeline.iid} em ${activePipeline.ref}.`,
        activePipeline.web_url
      );
    }
  }

  private normalizeError(error: unknown): string {
    if (typeof error === 'object' && error && 'status' in error) {
      const status = Number((error as { status: unknown }).status);
      if (status === 401 || status === 403) {
        return 'Token sem permissão ou inválido.';
      }

      if (status === 404) {
        return 'Projeto não encontrado para o grupo/projeto informado.';
      }
    }

    return 'Falha ao consultar a API do GitLab.';
  }
}
