import { apiRequest } from '../lib/http';
import { getApiBaseUrl } from '../lib/config';
import type {
  AvailableResponse,
  BookingResult,
  CancellationRequest,
  ConfirmInput,
  CustomerBookingsResponse,
  HoldResult,
  OtpRequestResult,
  OtpVerifyResult,
  PaymentInitiateResult,
} from './types';

export function requestOtp(phone: string) {
  return apiRequest<OtpRequestResult>('/customer/auth/request-otp', {
    method: 'POST',
    body: { phone },
  });
}

export function verifyOtp(phone: string, code: string) {
  return apiRequest<OtpVerifyResult>('/customer/auth/verify-otp', {
    method: 'POST',
    body: { phone, code },
  });
}

export function getAvailableSlots(date: string) {
  return apiRequest<AvailableResponse>(`/slots/available?date=${encodeURIComponent(date)}`);
}

export function holdSlot(slotId: number, bookingDate: string) {
  return apiRequest<HoldResult>('/slots/hold', {
    method: 'POST',
    body: { slot_id: slotId, booking_date: bookingDate },
  });
}

export function releaseHold(sessionToken: string, slotId?: number, bookingDate?: string) {
  return apiRequest<{ message: string; deleted: boolean }>('/slots/hold', {
    method: 'DELETE',
    token: null,
    headers: { 'Content-Type': 'application/json' },
    body: { session_token: sessionToken, slot_id: slotId, booking_date: bookingDate },
  });
}

export function confirmBooking(input: ConfirmInput, token?: string | null) {
  return apiRequest<BookingResult>('/slots/confirm', {
    method: 'POST',
    token,
    body: input,
  });
}

export function getBookingResult(id: number | string) {
  return apiRequest<BookingResult>(`/bookings/${id}/result`);
}

export async function bookingPdfUrl(id: number | string) {
  return `${await getApiBaseUrl()}/bookings/${id}/pdf`;
}

export function getMyBookings(token: string) {
  return apiRequest<CustomerBookingsResponse>('/customer/bookings', { token });
}

export function requestCancellation(token: string, id: number, reason: string) {
  return apiRequest<CancellationRequest>(`/customer/bookings/${id}/cancellation-request`, {
    method: 'POST',
    token,
    body: { reason },
  });
}

export function getCancellationRequests(token: string) {
  return apiRequest<CancellationRequest[]>('/customer/cancellation-requests', { token });
}

export function initiatePayment(bookingId: number, idempotencyKey?: string) {
  return apiRequest<PaymentInitiateResult>('/payments/initiate', {
    method: 'POST',
    body: { booking_id: bookingId },
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
  });
}

export function createSeasonBooking(
  token: string,
  data: {
    slot_id: number;
    start_date: string;
    end_date: string;
    customer_name: string;
    customer_phone: string;
    customer_email?: string;
    team_name?: string;
  },
) {
  return apiRequest<{ id: number; status: string }>('/recurring-bookings', {
    method: 'POST',
    token,
    body: data,
  });
}
