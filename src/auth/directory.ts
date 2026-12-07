// Shared, read-only data from Supabase: collection points (everyone) and verified organisations (verified users).
import { supabase } from '../lib/supabase';
import { fromLatLng } from '../domain/geo';
import type { CollectionPoint, DirectoryOrg, Storage } from '../domain/types';

export async function loadDirectory(): Promise<{ points: CollectionPoint[]; orgs: DirectoryOrg[] } | null> {
  if (!supabase) return null;
  const [pts, orgs] = await Promise.all([
    supabase.from('collection_points').select('*'),
    supabase.from('receivers_directory').select('*'),
  ]);
  if (pts.error || orgs.error) return null;
  return {
    points: (pts.data ?? []).map((r: any): CollectionPoint => ({
      id: r.id, name: r.name, district: r.district ?? '', address: r.address ?? '', capacityKg: Number(r.capacity_kg), currentInventoryKg: 0,
      storageConditions: r.storage as Storage[], open: !!r.open, location: fromLatLng({ lat: r.lat, lng: r.lng }),
    })),
    orgs: (orgs.data ?? []).map((r: any): DirectoryOrg => ({
      id: r.id, name: r.organization_name, type: r.organization_type, address: r.address,
      location: { x: Number(r.loc_x), y: Number(r.loc_y) }, needCategories: r.need_categories ?? [],
    })),
  };
}
