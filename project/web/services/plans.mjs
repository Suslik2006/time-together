import { createPlansClient } from '../../shared/storage.mjs';
import { apiFetch, requiresRemote } from './api.mjs';
export const plansClient = createPlansClient({ fetcher: apiFetch, requireServer: requiresRemote });
export const request = (method='GET',body) => plansClient.request(method,body);
