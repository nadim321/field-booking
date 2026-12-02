import { apiRequest } from '../lib/http';
import type {
  BookingFilter,
  CollectionHistory,
  CollectionReport,
  DailySummary,
  Paged,
  StaffBooking,
  StaffLoginResult,
} from './types';

export function staffLogin(username: string, password: string) {
  return apiRequest<StaffLoginResult>('/auth/login', {
    method: 'POST',
    body: { username, password },
  });
}

export function getBookings(token: string, filters: BookingFilter = {}) {
  const search = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, String(value));
  });
  const query = search.toString();
  return apiRequest<Paged<StaffBooking>>(`/admin/bookings${query ? `?${query}` : ''}`, { token });
}

export function updateBookingStatus(token: string, id: number, status: 'pending' | 'approved') {
  return apiRequest<StaffBooking>(`/admin/bookings/${id}`, {
    method: 'PUT',
    token,
    body: { status },
  });
}

export function cancelBooking(token: string, id: number, source: 'customer' | 'venue', reason: string) {
  return apiRequest<{ refund_amount?: string; message?: string }>(`/admin/bookings/${id}/cancel`, {
    method: 'POST',
    token,
    body: { source, reason },
  });
}

export function recordCollection(
  token: string,
  id: number,
  input: { amount: string; method: 'cash' | 'bkash' | 'nagad' | 'bank_transfer'; reference?: string; note?: string; request_key?: string },
) {
  return apiRequest<{ message?: string }>(`/admin/bookings/${id}/collections`, {
    method: 'POST',
    token,
    body: input,
  });
}

export function getBookingCollections(token: string, id: number) {
  return apiRequest<CollectionHistory>(`/admin/bookings/${id}/collections`, { token });
}

export function getCollections(token: string, query: { start?: string; end?: string } = {}) {
  const search = new URLSearchParams();
  if (query.start) search.set('start', query.start);
  if (query.end) search.set('end', query.end);
  const suffix = search.toString();
  return apiRequest<CollectionReport>(`/admin/collections${suffix ? `?${suffix}` : ''}`, { token });
}

export function getDailySummary(token: string) {
  return apiRequest<DailySummary>('/admin/daily-summary', { token });
}

export function getDailyClosings(token: string) {
  return apiRequest<DailySummary[]>('/admin/daily-closings', { token });
}

export function closeDay(token: string, date: string, countedCash: string, note?: string) {
  return apiRequest<DailySummary>(`/admin/daily-closings/${date}`, {
    method: 'POST',
    token,
    body: { counted_cash: countedCash, note },
  });
}

export function getCancellationRequests(token: string) {
  return apiRequest<{ id: number; booking_id: number; status: string; [key: string]: unknown }[]>(
    '/admin/cancellation-requests',
    { token },
  );
}

export function reviewCancellationRequest(token: string, id: number, approve: boolean, reason?: string) {
  return apiRequest<{ message?: string }>(`/admin/cancellation-requests/${id}/review`, {
    method: 'POST',
    token,
    body: { approve, reason },
  });
}
