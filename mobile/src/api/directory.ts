import { getDirectoryApiBaseUrl } from '../lib/config';
import { apiRequest } from '../lib/http';

export type Turf = {
  id: string;
  name: string;
  host: string;
};

/** Public list of active turfs — works before any tenant is selected. */
export function listTurfs(): Promise<Turf[]> {
  return apiRequest<Turf[]>('/directory/turfs', { baseUrl: getDirectoryApiBaseUrl() });
}

export function findTurf(turfs: Turf[], id: string | null | undefined): Turf | null {
  if (!id) return null;
  return turfs.find(t => t.id === id || t.name.toLowerCase() === id.toLowerCase()) ?? null;
}
