import { Badge } from './ui';
import { useT } from '../i18n';
import type { DonationStatus, TaskStatus, TransferStatus, Verification } from '../domain/types';

type Tone = 'neutral' | 'green' | 'amber' | 'blue' | 'red' | 'sage';
const DON: Record<DonationStatus, Tone> = { published: 'neutral', volunteer_notified: 'blue', volunteer_assigned: 'blue', picked_up: 'amber', delivered_to_point: 'sage', matched: 'sage', received: 'green' };
const TASK: Record<TaskStatus, Tone> = { available: 'blue', accepted: 'amber', picked_up: 'amber', delivered: 'sage', completed: 'green' };
const TRF: Record<TransferStatus, Tone> = { matched: 'blue', awaiting_collection: 'amber', ready_for_pickup: 'sage', received: 'green', confirmed: 'green' };
const VER: Record<Verification, Tone> = { verified: 'green', pending: 'amber', rejected: 'red' };

export function DonationBadge({ s }: { s: DonationStatus }) { const { t } = useT(); return <Badge tone={DON[s]} dot>{t('status.donation.' + s)}</Badge>; }
export function TaskBadge({ s }: { s: TaskStatus }) { const { t } = useT(); return <Badge tone={TASK[s]} dot>{t('status.task.' + s)}</Badge>; }
export function TransferBadge({ s }: { s: TransferStatus }) { const { t } = useT(); return <Badge tone={TRF[s]} dot>{t('status.transfer.' + s)}</Badge>; }
export function VerifBadge({ s }: { s: Verification }) { const { t } = useT(); return <Badge tone={VER[s]} dot>{t('status.verif.' + s)}</Badge>; }

export const DONATION_STEPS: DonationStatus[] = ['published', 'volunteer_notified', 'volunteer_assigned', 'picked_up', 'delivered_to_point', 'matched', 'received'];
export const TRANSFER_STEPS: TransferStatus[] = ['matched', 'awaiting_collection', 'ready_for_pickup', 'received', 'confirmed'];
export const TASK_STEPS: TaskStatus[] = ['available', 'accepted', 'picked_up', 'delivered', 'completed'];
