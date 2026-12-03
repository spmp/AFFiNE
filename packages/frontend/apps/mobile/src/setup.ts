import '@affine/core/bootstrap/browser';
import '@affine/core/bootstrap/cleanup';
import '@affine/component/theme';
import '@affine/core/mobile/styles/mobile.css';

import { setupPwaLastLocation } from '@affine/core/bootstrap/pwa-last-location';

import { registerServiceWorkerWithUpdateNotice } from './service-worker-update-notice';

registerServiceWorkerWithUpdateNotice();

// Before ./app creates the router: a PWA relaunch goes back to the last
// page and position (F-12).
setupPwaLastLocation(environment.isPwa);
