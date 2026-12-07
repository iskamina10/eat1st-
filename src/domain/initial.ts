// Empty starting state for the operational data (donations, tasks, transfers, notifications).
// There are NO fake users, donations or statistics. Only the collection points exist, and they are
// clearly marked as test locations: real addresses and capacities must be entered by an administrator.
import type { CollectionPoint, State } from './types';

export const SCHEMA = 5;

const points: CollectionPoint[] = [
  { id: 'cp1', name: 'Тестовая точка «Центр»', district: 'Центр', address: 'Тестовая локация (адрес не задан)', capacityKg: 400, currentInventoryKg: 0, storageConditions: ['ambient', 'cold'], open: true, location: { x: 48, y: 36 } },
  { id: 'cp2', name: 'Тестовая точка «Майкудук»', district: 'Майкудук', address: 'Тестовая локация (адрес не задан)', capacityKg: 300, currentInventoryKg: 0, storageConditions: ['ambient', 'cold', 'frozen'], open: true, location: { x: 24, y: 26 } },
  { id: 'cp3', name: 'Тестовая точка «Юго-Восток»', district: 'Юго-Восток', address: 'Тестовая локация (адрес не задан)', capacityKg: 250, currentInventoryKg: 0, storageConditions: ['ambient'], open: true, location: { x: 70, y: 52 } },
  { id: 'cp4', name: 'Тестовая точка «Пришахтинск»', district: 'Пришахтинск', address: 'Тестовая локация (адрес не задан)', capacityKg: 350, currentInventoryKg: 0, storageConditions: ['ambient', 'cold'], open: true, location: { x: 80, y: 22 } },
];

export function buildInitialState(): State {
  return {
    schema: SCHEMA, seededAt: new Date().toISOString(),
    users: [], donors: [], volunteers: [], receivers: [],
    donations: [], tasks: [], transfers: [], notifications: [], orgDirectory: [],
    points: structuredClone(points),
  };
}
