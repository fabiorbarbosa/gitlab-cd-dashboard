import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideStore } from '@ngrx/store';
import { AppComponent } from './app/app.component';
import { dashboardFeatureKey, dashboardReducer, metaReducers } from './app/store/dashboard.reducer';

bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(),
    provideAnimations(),
    provideStore({ [dashboardFeatureKey]: dashboardReducer }, { metaReducers })
  ]
}).catch((error) => console.error(error));
