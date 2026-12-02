import { apiRequest } from '../lib/http';
import type {
  AdminAccount,
  AdminStats,
  CalendarResponse,
  CollectionHistory,
  CollectionReport,
  NotificationDetail,
  NotificationPage,
  RecurringAdminBooking,
  SlotTemplate,
  VenueSettings,
} from './types';

/* ---------------- Collections ---------------- */

export function getCollectionReport(
  token: string,
  query: { start?: string; end?: string; page?: number; method?: string; staff_id?: number } = {},
) {
  const search = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, String(value));
  });
  const suffix = search.toString();
  return apiRequest<CollectionReport>(`/admin/collections${suffix ? `?${suffix}` : ''}`, { token });
}

export function getBookingCollectionHistory(token: string, bookingId: number) {
  return apiRequest<CollectionHistory>(`/admin/bookings/${bookingId}/collections`, { token });
}

export function reverseCollection(
  token: string,
  id: number,
  input: { reason: string; request_key: string },
) {
  return apiRequest<{ collection_id: number }>(`/admin/collections/${id}/reverse`, {
    method: 'POST',
    token,
    body: input,
  });
}

/* ---------------- Notifications ---------------- */

export function getNotifications(
  token: string,
  filters: { page?: number; booking_id?: number; event?: string; status?: string } = {},
) {
  const search = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, String(value));
  });
  const suffix = search.toString();
  return apiRequest<NotificationPage>(`/admin/notifications${suffix ? `?${suffix}` : ''}`, { token });
}

export function getNotification(token: string, id: number) {
  return apiRequest<NotificationDetail>(`/admin/notifications/${id}`, { token });
}

export function resendNotification(token: string, id: number, requestKey: string) {
  return apiRequest<{ message: string; job_id: number }>(`/admin/notifications/${id}/resend`, {
    method: 'POST',
    token,
    body: { request_key: requestKey },
  });
}

export function retryNotification(token: string, id: number) {
  return apiRequest<{ message: string }>(`/admin/notifications/${id}/retry`, {
    method: 'POST',
    token,
  });
}

/* ---------------- Team access (admins) ---------------- */

export function getAdmins(token: string) {
  return apiRequest<AdminAccount[]>('/admin/admins', { token });
}

export function createAdmin(
  token: string,
  input: { username: string; password: string; role: 'owner' | 'manager' | 'staff' },
) {
  return apiRequest<AdminAccount>('/admin/admins', { method: 'POST', token, body: input });
}

export function updateAdmin(
  token: string,
  id: number,
  input: { username: string; password?: string; role?: 'owner' | 'manager' | 'staff' },
) {
  return apiRequest<AdminAccount & { reauthentication_required: boolean }>(`/admin/admins/${id}`, {
    method: 'PATCH',
    token,
    body: input,
  });
}

export function deleteAdmin(token: string, id: number) {
  return apiRequest<{ deleted_id: number }>(`/admin/admins/${id}`, { method: 'DELETE', token });
}

export function changePassword(token: string, currentPassword: string, newPassword: string) {
  return apiRequest<{ message: string }>('/auth/change-password', {
    method: 'POST',
    token,
    body: { currentPassword, newPassword },
  });
}

/* ---------------- Settings / Field configuration ---------------- */

export function getAdminSettings(token: string) {
  return apiRequest<VenueSettings>('/admin/settings', { token });
}

export function updateAdminSettings(token: string, updates: Partial<VenueSettings>) {
  return apiRequest<{ message: string }>('/admin/settings', {
    method: 'PUT',
    token,
    body: updates,
  });
}

/* ---------------- Slot setup ---------------- */

export function getAdminSlots(token: string) {
  return apiRequest<SlotTemplate[]>('/admin/slots', { token });
}

export function createSlot(
  token: string,
  input: { start_time: string; end_time: string; price: string; is_active?: number; category?: string | null },
) {
  return apiRequest<{ message: string; slot_id: number }>('/admin/slots', {
    method: 'POST',
    token,
    body: input,
  });
}

export function updateSlot(
  token: string,
  id: number,
  input: { start_time?: string; end_time?: string; price?: string; is_active?: number; category?: string | null; category_clear?: boolean },
) {
  return apiRequest<{ message: string }>(`/admin/slots/${id}`, {
    method: 'PUT',
    token,
    body: input,
  });
}

export function deleteSlot(token: string, id: number) {
  return apiRequest<{ message: string }>(`/admin/slots/${id}`, { method: 'DELETE', token });
}

/* ---------------- Calendar ---------------- */

export function getAdminCalendar(token: string, startDate: string, endDate: string) {
  return apiRequest<CalendarResponse>(`/admin/calendar?start_date=${startDate}&end_date=${endDate}`, { token });
}

/* ---------------- Recurring / season bookings ---------------- */

export function getAdminRecurringBookings(token: string, status?: string) {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<RecurringAdminBooking[]>(`/admin/recurring-bookings${suffix}`, { token });
}

export function updateRecurringBooking(
  token: string,
  id: number,
  input: { status?: string; end_date?: string },
) {
  return apiRequest<{ message?: string }>(`/admin/recurring-bookings/${id}`, {
    method: 'PUT',
    token,
    body: input,
  });
}

export function deleteRecurringBooking(token: string, id: number) {
  return apiRequest<{ message?: string }>(`/admin/recurring-bookings/${id}`, { method: 'DELETE', token });
}

/* ---------------- Dashboard stats & audit ---------------- */

export function getAdminStats(token: string) {
  return apiRequest<AdminStats>('/admin/stats', { token });
}

export function getAuditLog(token: string) {
  return apiRequest<Record<string, unknown>[]>('/admin/audit-log', { token });
}

export function getSmsUsage(token: string, start: string, end: string) {
  return apiRequest<unknown>(`/admin/sms-usage?start=${start}&end=${end}`, { token });
}
