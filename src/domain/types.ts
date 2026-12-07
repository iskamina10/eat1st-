export type Lang = 'ru' | 'kz';
export type Role = 'donor' | 'volunteer' | 'receiver' | 'admin';
export type Verification = 'verified' | 'pending' | 'rejected';
export type Category = 'bakery' | 'dairy' | 'meals' | 'groceries' | 'produce' | 'other';
export type Unit = 'packages' | 'kg' | 'pieces';
export type Storage = 'ambient' | 'cold' | 'frozen';
export type Slot = 'morning' | 'afternoon' | 'evening';
export type Priority = 'high' | 'medium' | 'low';
export type Frequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'oneoff';

export interface Coord { x: number; y: number }
export interface Bilingual { ru: string; kz: string }

export interface User {
  id: string; name: string; email: string; role: Role;
  verified: Verification; createdAt: string;
}
export interface DonorProfile {
  userId: string; businessName: string;
  businessType: 'restaurant' | 'bakery' | 'supermarket' | 'cafe' | 'other';
  address: string; contact: string; location: Coord;
}
export interface VolunteerProfile {
  userId: string; contact: string;
  availability: { days: number[]; slots: Slot[] }; // days: 0=Sun..6=Sat
  location: Coord; district: string; completedTasks: number; kgDelivered: number;
}
export interface Need {
  id: string; category: Category; keyword?: string; quantity: number; unit: Unit;
  priority: Priority; frequency: Frequency; storageNote: string;
}
export interface ReceiverProfile {
  userId: string; organizationName: string;
  organizationType: 'orphanage' | 'community' | 'foundation' | 'shelter' | 'other';
  address: string; contact: string; location: Coord;
  storage: Storage[]; storageCapacityKg: number; needs: Need[];
}

export type DonationStatus =
  | 'published' | 'volunteer_notified' | 'volunteer_assigned' | 'picked_up'
  | 'delivered_to_point' | 'matched' | 'received';

export interface Donation {
  id: string; donorId: string; productName: string; category: Category; description: string;
  quantity: number; unit: Unit; unitWeightKg: number; image?: string;
  expirationDate: string; // YYYY-MM-DD
  pickupFrom: string; pickupTo: string; // ISO
  pickupAddress: string; location: Coord;
  storage: Storage; storageNote: string;
  safetyConfirmed: boolean; status: DonationStatus;
  collectionPointId: string; createdAt: string;
}

export type TaskStatus = 'available' | 'accepted' | 'picked_up' | 'delivered' | 'completed';
export interface Task {
  id: string; donationId: string; volunteerId: string | null; collectionPointId: string;
  status: TaskStatus; notifiedVolunteerIds: string[]; declinedBy: string[];
  createdAt: string; acceptedAt?: string; pickedUpAt?: string; deliveredAt?: string; completedAt?: string;
}

export interface CollectionPoint {
  id: string; name: string; district: string; address: string; capacityKg: number;
  currentInventoryKg: number; storageConditions: Storage[]; open: boolean; location: Coord;
}

export type TransferStatus = 'matched' | 'awaiting_collection' | 'ready_for_pickup' | 'received' | 'confirmed';
export interface Transfer {
  id: string; donationId: string; receiverId: string; needId?: string; quantity: number; unit: Unit;
  status: TransferStatus; matchedAt: string; receivedAt?: string; confirmedAt?: string;
}

export type NotificationType =
  | 'new_donation' | 'new_task' | 'task_accepted' | 'food_picked_up' | 'food_delivered'
  | 'donation_matched' | 'incoming_food' | 'food_received' | 'verification' | 'donation_completed' | 'task_taken' | 'near_org';
export interface Notification {
  id: string; userId: string; type: NotificationType; title: Bilingual; message: Bilingual;
  createdAt: string; read: boolean; link?: string; taskId?: string;
}

/** Verified organisation as shown on maps and in proximity alerts (no contact data). */
export interface DirectoryOrg { id: string; name: string; type: string; address: string; location: Coord; needCategories: string[] }

export interface State {
  users: User[]; donors: DonorProfile[]; volunteers: VolunteerProfile[]; receivers: ReceiverProfile[];
  donations: Donation[]; tasks: Task[]; points: CollectionPoint[]; transfers: Transfer[];
  notifications: Notification[]; orgDirectory: DirectoryOrg[]; seededAt: string; schema: number;
}

export type Result<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; params?: Record<string, string | number> };
