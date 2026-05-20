import { createFeatureSelector, createSelector } from '@ngrx/store';
import { dashboardFeatureKey, DashboardState } from './dashboard.reducer';

export const selectDashboardState = createFeatureSelector<DashboardState>(dashboardFeatureKey);

export const selectToken = createSelector(selectDashboardState, (state) => state.token);
export const selectProjects = createSelector(selectDashboardState, (state) => state.projects);
export const selectMonitors = createSelector(selectDashboardState, (state) => state.monitors);
export const selectPollIntervalSeconds = createSelector(selectDashboardState, (state) => state.pollIntervalSeconds);
export const selectActivePanel = createSelector(selectDashboardState, (state) => state.activePanel);
export const selectLoading = createSelector(selectDashboardState, (state) => state.loading);
export const selectMonitoring = createSelector(selectDashboardState, (state) => state.monitoring);
export const selectLastRefresh = createSelector(selectDashboardState, (state) => state.lastRefresh);
