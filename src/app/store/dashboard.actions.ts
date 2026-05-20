import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { DashboardPanel, ProjectMonitor, ProjectTarget } from '../models/gitlab-dashboard.models';

export const DashboardActions = createActionGroup({
  source: 'Dashboard',
  events: {
    'Update Token': props<{ token: string }>(),
    'Update Poll Interval': props<{ pollIntervalSeconds: number }>(),
    'Add Project': props<{ project: ProjectTarget }>(),
    'Remove Project': props<{ id: string }>(),
    'Set Monitors': props<{ monitors: ProjectMonitor[]; lastRefresh: string }>(),
    'Set Loading': props<{ loading: boolean }>(),
    'Set Monitoring': props<{ monitoring: boolean }>(),
    'Open Panel': props<{ panel: Exclude<DashboardPanel, null> }>(),
    'Close Panel': emptyProps()
  }
});
