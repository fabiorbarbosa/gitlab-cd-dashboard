import { ActionReducer, INIT, MetaReducer, UPDATE, createReducer, on } from '@ngrx/store';
import { DashboardPanel, ProjectMonitor, ProjectTarget, StoredDashboardConfig } from '../models/gitlab-dashboard.models';
import { DashboardActions } from './dashboard.actions';

const STORAGE_KEY = 'gitlab-cd-dashboard-state';
export const dashboardFeatureKey = 'dashboard';
export const DEFAULT_POLL_INTERVAL_SECONDS = 30;

export interface DashboardState {
  token: string;
  projects: ProjectTarget[];
  monitors: ProjectMonitor[];
  pollIntervalSeconds: number;
  activePanel: DashboardPanel;
  loading: boolean;
  monitoring: boolean;
  lastRefresh: string | null;
}

export const initialDashboardState: DashboardState = {
  token: '',
  projects: [],
  monitors: [],
  pollIntervalSeconds: DEFAULT_POLL_INTERVAL_SECONDS,
  activePanel: 'configuration',
  loading: false,
  monitoring: false,
  lastRefresh: null
};

export const dashboardReducer = createReducer(
  initialDashboardState,
  on(DashboardActions.updateToken, (state, { token }) => ({
    ...state,
    token,
    activePanel: token ? state.activePanel : 'configuration'
  })),
  on(DashboardActions.updatePollInterval, (state, { pollIntervalSeconds }) => ({ ...state, pollIntervalSeconds })),
  on(DashboardActions.addProject, (state, { project }) => ({
    ...state,
    projects: [...state.projects, project],
    monitors: [...state.monitors, { target: project, state: 'idle' } satisfies ProjectMonitor]
  })),
  on(DashboardActions.removeProject, (state, { id }) => ({
    ...state,
    projects: state.projects.filter((project) => project.id !== id),
    monitors: state.monitors.filter((monitor) => monitor.target.id !== id)
  })),
  on(DashboardActions.setMonitors, (state, { monitors, lastRefresh }) => ({ ...state, monitors, lastRefresh })),
  on(DashboardActions.setLoading, (state, { loading }) => ({ ...state, loading })),
  on(DashboardActions.setMonitoring, (state, { monitoring }) => ({ ...state, monitoring })),
  on(DashboardActions.openPanel, (state, { panel }) => ({
    ...state,
    activePanel: state.token ? panel : 'configuration'
  })),
  on(DashboardActions.closePanel, (state) => ({
    ...state,
    activePanel: (state.token ? null : 'configuration') as DashboardPanel
  }))
);

export function sessionStorageMetaReducer(reducer: ActionReducer<unknown>): ActionReducer<unknown> {
  return (state, action) => {
    const nextState = reducer(hydrateState(state, action.type), action) as { [dashboardFeatureKey]?: DashboardState };
    persistState(nextState[dashboardFeatureKey]);
    return nextState;
  };
}

export const metaReducers: MetaReducer[] = [sessionStorageMetaReducer];

function hydrateState(state: unknown, actionType: string): unknown {
  if (actionType !== INIT && actionType !== UPDATE) {
    return state;
  }

  const persistedState = readPersistedState();
  if (!persistedState) {
    return state;
  }

  return {
    ...(state as object | undefined),
    [dashboardFeatureKey]: {
      ...initialDashboardState,
      ...persistedState,
      projects: normalizeProjects(persistedState.projects ?? []),
      monitors: normalizeMonitors(persistedState.monitors ?? []),
      activePanel: persistedState.token ? persistedState.activePanel ?? null : 'configuration',
      loading: false,
      monitoring: false
    }
  };
}

function readPersistedState(): Partial<DashboardState> | null {
  const rawState = sessionStorage.getItem(STORAGE_KEY);
  if (!rawState) {
    return null;
  }

  try {
    return JSON.parse(rawState) as Partial<DashboardState>;
  } catch {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

function persistState(state?: DashboardState): void {
  if (!state) {
    return;
  }

  const persistedState: StoredDashboardConfig = {
    token: state.token,
    projects: state.projects,
    monitors: state.monitors,
    pollIntervalSeconds: state.pollIntervalSeconds,
    activePanel: state.activePanel,
    lastRefresh: state.lastRefresh
  };

  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));
}

function normalizeProjects(projects: ProjectTarget[]): ProjectTarget[] {
  return projects.map((project) => ({
    ...project,
    environment: project.environment ?? 'production'
  }));
}

function normalizeMonitors(monitors: ProjectMonitor[]): ProjectMonitor[] {
  return monitors.map((monitor) => ({
    ...monitor,
    target: {
      ...monitor.target,
      environment: monitor.target.environment ?? 'production'
    }
  }));
}
