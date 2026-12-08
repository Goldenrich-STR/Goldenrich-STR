import api from './api';

const PUBLIC_CACHE_MS = 30000;
let publicSnapshot = null;
let publicLoadedAt = 0;
let pendingPublicRequest = null;
let publicGeneration = 0;

function peekPublicList() {
  const age = Date.now() - publicLoadedAt;
  return publicSnapshot && age >= 0 && age < PUBLIC_CACHE_MS ? publicSnapshot : null;
}
function invalidatePublicList() {
  publicGeneration += 1;
  publicSnapshot = null;
  publicLoadedAt = 0;
  pendingPublicRequest = null;
}
function publicList({ force = false } = {}) {
  if (pendingPublicRequest) return pendingPublicRequest;
  const snapshot = peekPublicList();
  if (!force && snapshot) return Promise.resolve(snapshot);
  const generation = publicGeneration;
  const request = api.get('/v1/price-engine/public-campaigns').then(response => {
    const items = Array.isArray(response.data) ? response.data : [];
    if (generation === publicGeneration) {
      publicSnapshot = items;
      publicLoadedAt = Date.now();
    }
    return items;
  }).finally(() => { if (pendingPublicRequest === request) pendingPublicRequest = null; });
  pendingPublicRequest = request;
  return request;
}

export const campaignAPI = {
  list: () => api.get('/v1/price-engine/campaigns').then(r => r.data),
  publicList,
  peekPublicList,
  save: async (id, data) => {
    const response = id ? await api.put(`/v1/price-engine/campaigns/${id}`, data) : await api.post('/v1/price-engine/campaigns', data);
    invalidatePublicList();
    return response;
  },
};
