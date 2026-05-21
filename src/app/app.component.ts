import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Store } from '@ngrx/store';
import { forkJoin, interval, of, Subscription } from 'rxjs';
import { catchError, finalize, map, switchMap, tap } from 'rxjs/operators';
import {
  DashboardPanel,
  GitLabDeployment,
  GitLabEnvironment,
  GitLabGroup,
  GitLabJob,
  GitLabPipeline,
  GitLabProject,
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

const ACTIVE_DEPLOY_STATUSES = new Set(['created', 'waiting_for_resource', 'preparing', 'pending', 'running']);
const FAILED_STATUSES = new Set(['failed', 'canceled']);
const SUCCESS_STATUSES = new Set(['success']);
const ROLLBACK_REQUIRED_BRANCH = 'master';

interface DeployJobSnapshot {
  pipeline: GitLabPipeline;
  job: GitLabJob;
}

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
  private projectSearchTimeout?: ReturnType<typeof setTimeout>;
  @ViewChild('groupComboboxAnchor') private groupComboboxAnchor?: ElementRef<HTMLElement>;
  @ViewChild('projectComboboxAnchor') private projectComboboxAnchor?: ElementRef<HTMLElement>;
  @ViewChild('environmentComboboxAnchor') private environmentComboboxAnchor?: ElementRef<HTMLElement>;

  readonly token = toSignal(this.store.select(selectToken), { initialValue: '' });
  readonly projects = toSignal(this.store.select(selectProjects), { initialValue: [] });
  readonly monitors = toSignal(this.store.select(selectMonitors), { initialValue: [] });
  readonly pollIntervalSeconds = toSignal(this.store.select(selectPollIntervalSeconds), { initialValue: DEFAULT_POLL_INTERVAL_SECONDS });
  readonly activePanel = toSignal(this.store.select(selectActivePanel), { initialValue: 'configuration' as DashboardPanel });
  readonly monitoring = toSignal(this.store.select(selectMonitoring), { initialValue: false });
  readonly loading = toSignal(this.store.select(selectLoading), { initialValue: false });
  readonly lastRefresh = toSignal(this.store.select(selectLastRefresh), { initialValue: null });

  readonly tokenVisible = signal(false);
  readonly form = signal<ProjectForm>({ group: '', project: '', environment: '' });
  readonly environments: GitLabEnvironment[] = ['production', 'homologation', 'development'];
  readonly availableGroups = signal<GitLabGroup[]>([]);
  readonly availableProjects = signal<GitLabProject[]>([]);
  readonly loadingGroups = signal(false);
  readonly loadingProjects = signal(false);
  readonly groupComboboxOpen = signal(false);
  readonly projectComboboxOpen = signal(false);
  readonly environmentComboboxOpen = signal(false);
  readonly groupDropdownStyle = signal<Record<string, string>>({});
  readonly projectDropdownStyle = signal<Record<string, string>>({});
  readonly environmentDropdownStyle = signal<Record<string, string>>({});
  readonly notificationPermission = signal<NotificationPermission>(this.notifications.permission);

  readonly connectedCount = computed(() => this.monitors().filter((monitor) => monitor.project).length);
  readonly deployingCount = computed(() => this.monitors().filter((monitor) => monitor.state === 'deploying').length);
  readonly failedCount = computed(() => this.monitors().filter((monitor) => monitor.state === 'failed').length);
  readonly rollbackCount = computed(() => this.monitors().filter((monitor) => monitor.rollbackTag).length);
  readonly canExportLog = computed(() => !this.monitoring() || this.deployingCount() === 0);
  readonly filteredGroups = computed(() => {
    const query = this.form().group.toLowerCase();
    return this.availableGroups()
      .filter((group) => !query || group.full_path.toLowerCase().includes(query) || group.name.toLowerCase().includes(query))
      .slice(0, 40);
  });
  readonly filteredProjects = computed(() => {
    const query = this.form().project.toLowerCase();
    return this.availableProjects()
      .filter((project) => {
        const value = this.projectPathValue(project).toLowerCase();
        return !query || value.includes(query) || project.name.toLowerCase().includes(query) || project.path_with_namespace.toLowerCase().includes(query);
      })
      .slice(0, 40);
  });
  readonly filteredEnvironments = computed(() => {
    const query = this.form().environment.toLowerCase();
    return this.environments.filter((environment) => !query || environment.includes(query));
  });

  ngOnDestroy(): void {
    if (this.projectSearchTimeout) {
      clearTimeout(this.projectSearchTimeout);
    }

    this.stopMonitoring();
  }

  updateToken(value: string): void {
    this.store.dispatch(DashboardActions.updateToken({ token: value.trim() }));
    this.availableGroups.set([]);
    this.availableProjects.set([]);
  }

  updateForm(field: keyof ProjectForm, value: string): void {
    const nextValue = value.trim();
    this.form.update((current) => ({
      ...current,
      [field]: nextValue,
      ...(field === 'group' ? { project: '' } : {})
    }));

    if (field === 'group') {
      this.groupComboboxOpen.set(true);
      this.updateComboboxPosition('group');
      this.loadProjectsForSelectedGroup(nextValue);
    }

    if (field === 'project') {
      this.projectComboboxOpen.set(true);
      this.updateComboboxPosition('project');
      this.searchRemoteProjectsWhenNeeded(nextValue);
    }

    if (field === 'environment') {
      this.environmentComboboxOpen.set(true);
      this.updateComboboxPosition('environment');
    }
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
    if (!form.group || !form.project || !form.environment) {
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
        project: form.project,
        environment: form.environment
      }
    }));
    this.form.set({ group: '', project: '', environment: '' });
    this.groupComboboxOpen.set(false);
    this.projectComboboxOpen.set(false);
    this.environmentComboboxOpen.set(false);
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
    if (this.monitoring()) {
      return;
    }

    this.store.dispatch(DashboardActions.openPanel({ panel }));
    if (panel === 'projects') {
      this.loadGroups();
      this.loadProjectsForSelectedGroup(this.form().group);
    }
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
              latestDeployJob: previousById.get(target.id)?.latestDeployJob,
              activeDeployJob: previousById.get(target.id)?.activeDeployJob,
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
    const deployClass = monitor.state === 'deploying' ? 'project-card-deploying ring-2 ring-amber-300' : '';
    const pipelineClass = monitor.state !== 'deploying' && monitor.newPipelineDetectedAt ? 'project-card-new-pipeline' : '';

    return `${this.projectPaletteClass(index)} ${deployClass} ${pipelineClass}`;
  }

  projectPaletteClass(index: number): string {
    const palette = [
      'border-teal-200 bg-teal-50/80 hover:border-teal-300',
      'border-sky-200 bg-sky-50/80 hover:border-sky-300',
      'border-amber-200 bg-amber-50/80 hover:border-amber-300',
      'border-rose-200 bg-rose-50/80 hover:border-rose-300',
      'border-indigo-200 bg-indigo-50/80 hover:border-indigo-300'
    ];

    return palette[index % palette.length];
  }

  displayPipeline(monitor: ProjectMonitor): GitLabPipeline | undefined {
    return monitor.activePipeline ?? monitor.latestPipeline;
  }

  toggleGroupCombobox(): void {
    this.groupComboboxOpen.update((open) => !open);
    this.updateComboboxPosition('group');
    this.loadGroups();
  }

  toggleProjectCombobox(): void {
    if (!this.form().group) {
      return;
    }

    this.projectComboboxOpen.update((open) => !open);
    this.updateComboboxPosition('project');
    this.loadProjectsForSelectedGroup(this.form().group);
  }

  toggleEnvironmentCombobox(): void {
    this.environmentComboboxOpen.update((open) => !open);
    this.updateComboboxPosition('environment');
  }

  openGroupCombobox(): void {
    this.groupComboboxOpen.set(true);
    this.updateComboboxPosition('group');
    this.loadGroups();
  }

  openProjectCombobox(): void {
    this.projectComboboxOpen.set(true);
    this.updateComboboxPosition('project');
    this.loadProjectsForSelectedGroup(this.form().group);
  }

  openEnvironmentCombobox(): void {
    this.environmentComboboxOpen.set(true);
    this.updateComboboxPosition('environment');
  }

  selectGroup(group: GitLabGroup): void {
    this.form.update((current) => ({ ...current, group: group.full_path, project: '' }));
    this.groupComboboxOpen.set(false);
    this.projectComboboxOpen.set(true);
    this.loadProjectsForSelectedGroup(group.full_path);
    setTimeout(() => this.updateComboboxPosition('project'));
  }

  selectProject(project: GitLabProject): void {
    this.form.update((current) => ({ ...current, project: this.projectPathValue(project) }));
    this.projectComboboxOpen.set(false);
  }

  selectEnvironment(environment: GitLabEnvironment): void {
    this.form.update((current) => ({ ...current, environment }));
    this.environmentComboboxOpen.set(false);
  }

  private updateComboboxPosition(kind: 'group' | 'project' | 'environment'): void {
    const anchor = kind === 'group'
      ? this.groupComboboxAnchor?.nativeElement
      : kind === 'project'
        ? this.projectComboboxAnchor?.nativeElement
        : this.environmentComboboxAnchor?.nativeElement;
    if (!anchor) {
      return;
    }

    const rect = anchor.getBoundingClientRect();
    const gap = 4;
    const maxHeight = Math.max(160, window.innerHeight - rect.bottom - 16);
    const style = {
      left: `${rect.left}px`,
      top: `${rect.bottom + gap}px`,
      width: `${rect.width}px`,
      maxHeight: `${maxHeight}px`
    };

    if (kind === 'group') {
      this.groupDropdownStyle.set(style);
    } else if (kind === 'project') {
      this.projectDropdownStyle.set(style);
    } else {
      this.environmentDropdownStyle.set(style);
    }
  }

  projectPathValue(project: GitLabProject): string {
    const groupPath = this.form().group;
    const prefix = `${groupPath}/`;
    return project.path_with_namespace.startsWith(prefix)
      ? project.path_with_namespace.slice(prefix.length)
      : project.path;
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
      lines.push(`- Ambiente: ${monitor.target.environment}`);
      lines.push(`- Estado atual: ${this.statusLabel(monitor)}`);
      lines.push(`- Última verificação: ${monitor.lastCheckedAt ? new Date(monitor.lastCheckedAt).toISOString() : 'não executada'}`);
      lines.push(`- Tag para rollback: ${monitor.rollbackTag?.name ?? 'não identificada'}`);
      lines.push('');
      lines.push('| Pipeline | Job deploy | Ambiente | Status deploy | Ref | SHA | Criado em | Detectado em | URL |');
      lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');

      const log = monitor.pipelineLog ?? [];
      if (log.length === 0) {
        lines.push('| - | - | - | - | - | - | - | - | - |');
      } else {
        for (const entry of log) {
          lines.push(`| #${entry.pipelineIid} | ${entry.jobName ?? '-'} | ${entry.environment ?? '-'} | ${entry.jobStatus ?? entry.status} | ${entry.ref} | ${entry.sha.slice(0, 8)} | ${entry.createdAt} | ${entry.detectedAt} | ${entry.jobWebUrl ?? entry.webUrl} |`);
        }
      }

      lines.push('');
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `gitlab-cd-pipeline-log-${new Date().toISOString().slice(0, 10)}.log`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  panelButtonClass(panel: Exclude<DashboardPanel, null>): string {
    if (this.monitoring()) {
      return 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 shadow-none';
    }

    return this.activePanel() === panel
      ? 'border-teal-500 bg-teal-600 text-white shadow-lg shadow-teal-900/10'
      : 'border-slate-200 bg-white/90 text-slate-700 shadow-sm hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800';
  }

  trackByTarget(_: number, monitor: ProjectMonitor): string {
    return monitor.target.id;
  }

  loadGroups(): void {
    const token = this.token();
    if (!token || this.loadingGroups() || this.availableGroups().length > 0) {
      return;
    }

    this.loadingGroups.set(true);
    this.gitlabApi.getAccessibleGroups(token)
      .pipe(finalize(() => this.loadingGroups.set(false)))
      .subscribe({
        next: (groups) => this.availableGroups.set(groups),
        error: () => this.availableGroups.set([])
      });
  }

  loadProjectsForSelectedGroup(groupPath: string): void {
    const token = this.token();
    if (!token || !groupPath) {
      this.availableProjects.set([]);
      return;
    }

    const selectedGroup = this.availableGroups().find((group) => group.full_path === groupPath);
    if (!selectedGroup) {
      this.availableProjects.set([]);
      return;
    }

    this.loadingProjects.set(true);
    this.gitlabApi.getGroupProjects(selectedGroup.id, token)
      .pipe(finalize(() => this.loadingProjects.set(false)))
      .subscribe({
        next: (projects) => this.availableProjects.set(projects),
        error: () => this.availableProjects.set([])
      });
  }

  private searchRemoteProjectsWhenNeeded(searchTerm: string): void {
    if (this.projectSearchTimeout) {
      clearTimeout(this.projectSearchTimeout);
    }

    if (!searchTerm || this.filteredProjects().length > 0) {
      return;
    }

    this.projectSearchTimeout = setTimeout(() => {
      const token = this.token();
      const selectedGroup = this.availableGroups().find((group) => group.full_path === this.form().group);
      if (!token || !selectedGroup || this.filteredProjects().length > 0) {
        return;
      }

      this.loadingProjects.set(true);
      this.gitlabApi.getGroupProjects(selectedGroup.id, token, searchTerm)
        .pipe(finalize(() => this.loadingProjects.set(false)))
        .subscribe({
          next: (projects) => this.availableProjects.set(projects),
          error: () => this.availableProjects.set([])
        });
    }, 350);
  }

  private loadProjectMonitor(target: ProjectTarget, token: string, previous?: ProjectMonitor) {
    return this.gitlabApi.getProject(target.group, target.project, token).pipe(
      switchMap((project) =>
        forkJoin({
          tags: this.gitlabApi.getLatestProductionTag(project.id, token),
          pipelines: this.gitlabApi.getLatestPipelines(project.id, token)
        }).pipe(
          switchMap(({ tags, pipelines }) =>
            this.resolveDeployJobSnapshots(project.id, token, pipelines, target.environment).pipe(
              switchMap((snapshots) => {
                const deploySnapshot = this.resolveCurrentDeploySnapshot(snapshots);
                const activeDeploySnapshot = deploySnapshot && ACTIVE_DEPLOY_STATUSES.has(deploySnapshot.job.status) ? deploySnapshot : undefined;
                return this.resolveRollbackTagForMonitor(project.id, token, tags, target.environment, deploySnapshot, activeDeploySnapshot, previous).pipe(
                  map((rollbackTag) => {
                    const latestPipeline = deploySnapshot?.pipeline ?? pipelines[0];
                    const latestDeployJob = deploySnapshot?.job;
                    const activePipeline = activeDeploySnapshot?.pipeline;
                    const activeDeployJob = activeDeploySnapshot?.job;
                    const pipelineChanged = Boolean(latestPipeline && latestPipeline.id !== previous?.lastPipelineId);
                    const monitor: ProjectMonitor = {
                      target,
                      project,
                      rollbackTag,
                      activePipeline,
                      activeDeployJob,
                      latestPipeline,
                      latestDeployJob,
                      lastPipelineId: latestPipeline?.id ?? previous?.lastPipelineId,
                      newPipelineDetectedAt: pipelineChanged ? new Date().toISOString() : undefined,
                      pipelineLog: this.resolvePipelineLog(previous?.pipelineLog, latestPipeline, latestDeployJob, target.environment, pipelineChanged),
                      state: this.resolveDeployState(latestDeployJob),
                      lastCheckedAt: new Date()
                    };

                    return monitor;
                  })
                );
              })
            )
          )
        )
      )
    );
  }

  private resolveRollbackTagForMonitor(
    projectId: number,
    token: string,
    tags: GitLabTag[],
    targetEnvironment: GitLabEnvironment,
    currentDeploySnapshot?: DeployJobSnapshot,
    activeDeploySnapshot?: DeployJobSnapshot,
    previous?: ProjectMonitor
  ) {
    if (activeDeploySnapshot && previous?.state === 'deploying' && previous.rollbackTag) {
      return of(previous.rollbackTag);
    }

    return this.resolveRollbackTagFromDeployJobs(
      projectId,
      token,
      tags,
      targetEnvironment,
      activeDeploySnapshot?.job,
      currentDeploySnapshot
    );
  }

  private resolvePipelineLog(
    previousLog: PipelineLogEntry[] | undefined,
    latestPipeline: GitLabPipeline | undefined,
    latestDeployJob: GitLabJob | undefined,
    targetEnvironment: GitLabEnvironment,
    pipelineChanged: boolean
  ): PipelineLogEntry[] {
    const log = previousLog ?? [];
    if (!latestPipeline) {
      return log;
    }

    const existingIndex = log.findIndex((entry) => entry.pipelineId === latestPipeline.id);
    if (existingIndex >= 0) {
      return log.map((entry, index) => index === existingIndex ? this.updatePipelineLogEntry(entry, latestPipeline, latestDeployJob, targetEnvironment) : entry);
    }

    if (!pipelineChanged) {
      return log;
    }

    return [this.createPipelineLogEntry(latestPipeline, latestDeployJob, targetEnvironment), ...log].slice(0, 200);
  }

  private createPipelineLogEntry(pipeline: GitLabPipeline, deployJob: GitLabJob | undefined, targetEnvironment: GitLabEnvironment): PipelineLogEntry {
    return {
      pipelineId: pipeline.id,
      pipelineIid: pipeline.iid,
      jobId: deployJob?.id,
      jobName: deployJob?.name,
      jobStage: deployJob?.stage,
      jobStatus: deployJob?.status,
      environment: targetEnvironment,
      status: deployJob?.status ?? pipeline.status,
      ref: pipeline.ref,
      sha: pipeline.sha,
      source: pipeline.source,
      webUrl: pipeline.web_url,
      jobWebUrl: deployJob?.web_url,
      createdAt: pipeline.created_at,
      updatedAt: pipeline.updated_at,
      detectedAt: new Date().toISOString()
    };
  }

  private updatePipelineLogEntry(entry: PipelineLogEntry, pipeline: GitLabPipeline, deployJob: GitLabJob | undefined, targetEnvironment: GitLabEnvironment): PipelineLogEntry {
    return {
      ...entry,
      jobId: deployJob?.id ?? entry.jobId,
      jobName: deployJob?.name ?? entry.jobName,
      jobStage: deployJob?.stage ?? entry.jobStage,
      jobStatus: deployJob?.status ?? entry.jobStatus,
      environment: targetEnvironment,
      status: deployJob?.status ?? pipeline.status,
      ref: pipeline.ref,
      sha: pipeline.sha,
      source: pipeline.source,
      webUrl: pipeline.web_url,
      jobWebUrl: deployJob?.web_url ?? entry.jobWebUrl,
      createdAt: pipeline.created_at,
      updatedAt: pipeline.updated_at
    };
  }

  private resolveDeployJobSnapshots(
    projectId: number,
    token: string,
    pipelines: GitLabPipeline[],
    targetEnvironment: GitLabEnvironment
  ) {
    if (pipelines.length === 0) {
      return of<DeployJobSnapshot[]>([]);
    }

    return forkJoin(
      pipelines.map((pipeline) =>
        this.gitlabApi.getPipelineJobs(projectId, pipeline.id, token).pipe(
          catchError(() => of<GitLabJob[]>([])),
          map((jobs) => ({
            pipeline,
            job: this.resolveDeployJobForEnvironment(jobs, targetEnvironment)
          }))
        )
      )
    ).pipe(
      map((snapshots) =>
        snapshots.filter((snapshot): snapshot is DeployJobSnapshot => Boolean(snapshot.job))
      )
    );
  }

  private resolveCurrentDeploySnapshot(snapshots: DeployJobSnapshot[]): DeployJobSnapshot | undefined {
    return snapshots.find((snapshot) => ACTIVE_DEPLOY_STATUSES.has(snapshot.job.status)) ?? snapshots[0];
  }

  private resolveRollbackTagFromDeployJobs(
    projectId: number,
    token: string,
    tags: GitLabTag[],
    targetEnvironment: GitLabEnvironment,
    activeDeployJob?: GitLabJob,
    currentDeploySnapshot?: DeployJobSnapshot
  ) {
    const candidateTags = tags
      .filter((tag) => !this.isCurrentDeployTag(tag, currentDeploySnapshot))
      .slice(0, 30);
    if (candidateTags.length === 0) {
      return of(undefined);
    }

    return forkJoin(
      candidateTags.map((tag) =>
        forkJoin({
          snapshots: this.gitlabApi.getPipelinesByRef(projectId, token, tag.name).pipe(
            catchError(() => of<GitLabPipeline[]>([])),
            switchMap((pipelines) => this.resolveDeployJobSnapshots(projectId, token, pipelines, targetEnvironment))
          ),
          commitRefs: this.gitlabApi.getCommitRefs(projectId, tag.commit.id, token).pipe(
            catchError(() => of([]))
          )
        }).pipe(
          map(({ snapshots, commitRefs }) => {
            const hasSuccessfulDeploy = snapshots.some((snapshot) =>
              SUCCESS_STATUSES.has(snapshot.job.status) && this.isBeforeActiveDeploy(snapshot.job, activeDeployJob)
            );
            const isMergedToMaster = commitRefs.some((ref) => ref.type === 'branch' && ref.name === ROLLBACK_REQUIRED_BRANCH);

            return {
              tag,
              hasSuccessfulDeploy: hasSuccessfulDeploy && isMergedToMaster
            };
          })
        )
      )
    ).pipe(
      map((results) => results.find((result) => result.hasSuccessfulDeploy)?.tag)
    );
  }

  private isCurrentDeployTag(tag: GitLabTag, currentDeploySnapshot?: DeployJobSnapshot): boolean {
    if (!currentDeploySnapshot) {
      return false;
    }

    return tag.name === currentDeploySnapshot.pipeline.ref
      || tag.name === currentDeploySnapshot.job.ref
      || tag.target === currentDeploySnapshot.pipeline.sha
      || tag.commit.id === currentDeploySnapshot.pipeline.sha
      || tag.commit.id === currentDeploySnapshot.job.commit.id;
  }

  private resolveDeployJobForEnvironment(jobs: GitLabJob[], targetEnvironment: GitLabEnvironment): GitLabJob | undefined {
    return jobs.find((job) =>
      job.stage === 'deploy' && this.isJobForEnvironment(job, targetEnvironment)
    );
  }

  private isJobForEnvironment(job: GitLabJob, targetEnvironment: GitLabEnvironment): boolean {
    if (job.environment?.name) {
      return job.environment.name === targetEnvironment;
    }

    return job.name.toLowerCase().includes(targetEnvironment.toLowerCase());
  }

  private isBeforeActiveDeploy(job: GitLabJob, activeDeployJob?: GitLabJob): boolean {
    if (!activeDeployJob) {
      return true;
    }

    const activeStartedAt = Date.parse(activeDeployJob.started_at ?? activeDeployJob.created_at);
    const finishedAt = job.finished_at ? Date.parse(job.finished_at) : Number.NaN;
    return Number.isFinite(finishedAt) && finishedAt < activeStartedAt;
  }

  private resolveDeployState(job?: GitLabJob): ProjectMonitor['state'] {
    if (!job) {
      return 'idle';
    }

    if (ACTIVE_DEPLOY_STATUSES.has(job.status)) {
      return 'deploying';
    }

    if (FAILED_STATUSES.has(job.status)) {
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
