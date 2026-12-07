// Registration / onboarding form model: validation and the payload sent to Supabase.
import { DISTRICTS } from './geo';
import type { Category, Role, Slot, Storage } from './types';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RegisterInput {
  role: Exclude<Role, 'admin'>; email: string; password: string; contact: string; districtId: string;
  businessName?: string; businessType?: string; address?: string;               // donor
  name?: string; days?: number[]; slots?: Slot[];                                // volunteer
  organizationName?: string; organizationType?: string; needCategories?: Category[]; storage?: Storage[]; // receiver
}
export type FieldErrors = Record<string, string>;

/** `withAccount: false` is used after Google/Apple sign-in, where e-mail and password already exist. */
export function validateRegistration(i: RegisterInput, withAccount = true): FieldErrors {
  const e: FieldErrors = {};
  if (withAccount) {
    if (!EMAIL.test(i.email.trim())) e.email = 'val.email';
    if (i.password.length < 8) e.password = 'val.password';
  }
  if (i.contact.trim().replace(/[^\d]/g, '').length < 7) e.contact = 'val.phone';
  if (!i.districtId) e.districtId = 'val.required';
  if (i.role === 'donor') {
    if (!i.businessName?.trim()) e.businessName = 'val.required';
    if (!i.businessType) e.businessType = 'val.required';
    if (!i.address?.trim()) e.address = 'val.required';
  } else if (i.role === 'volunteer') {
    if (!i.name?.trim()) e.name = 'val.required';
    if (!i.days?.length) e.days = 'val.pickDay';
    if (!i.slots?.length) e.slots = 'val.pickSlot';
  } else {
    if (!i.organizationName?.trim()) e.organizationName = 'val.required';
    if (!i.organizationType) e.organizationType = 'val.required';
    if (!i.address?.trim()) e.address = 'val.required';
    if (!i.storage?.length) e.storage = 'val.pickStorage';
  }
  return e;
}

/** Payload for supabase.auth.signUp({ options.data }) and rpc('complete_onboarding'). Keys match the SQL function. */
export function toProfileMeta(i: RegisterInput): Record<string, unknown> {
  const district = DISTRICTS.find((d) => d.id === i.districtId)!;
  // jitter so that new accounts do not stack exactly on the district anchor (schematic map only)
  const loc_x = Math.round((district.at.x + (Math.random() * 6 - 3)) * 100) / 100;
  const loc_y = Math.round((district.at.y + (Math.random() * 6 - 3)) * 100) / 100;
  const base = { contact: i.contact.trim(), district: district.id, loc_x, loc_y };
  if (i.role === 'donor') return { ...base, business_name: i.businessName!.trim(), business_type: i.businessType || 'other', address: i.address!.trim() };
  if (i.role === 'volunteer') return { ...base, name: i.name!.trim(), days: i.days, slots: i.slots };
  return {
    ...base, organization_name: i.organizationName!.trim(), organization_type: i.organizationType || 'other',
    address: i.address!.trim(), storage: i.storage, need_categories: i.needCategories ?? [],
  };
}
