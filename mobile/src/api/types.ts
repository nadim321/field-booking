export type Role = 'customer' | 'staff';
export type StaffRole = 'admin' | 'owner' | 'manager' | 'staff' | 'demo_admin';

export type Session =
  | { role: 'customer'; token: string; tenantHost?: string; customer: { id: number; phone: string } }
  | { role: 'staff'; token: string; tenantHost?: string; staff: { id: number; username: string; role: StaffRole } };

export type SlotStatus = 'available' | 'held' | 'booked' | 'blocked' | 'season_reserved' | 'pending' | 'approved';

export type Slot = {
  id: number;
  start_time: string;
  end_time: string;
  price: number | string;
  is_active: number | boolean;
  category: string | null;
  category_label: string | null;
  status: SlotStatus;
  block_reason: string | null;
  booking_details: { booking_id: number; team_name: string | null; payment_status: string } | null;
};

export type AvailableResponse = {
  date: string;
  slots: Slot[];
  server_time: string;
  is_today: boolean;
};

export type OtpRequestResult = { message: string; expires_in: number; debug_code?: string };
export type OtpVerifyResult = { message: string; token: string; customer: { id: number; phone: string } };
export type StaffLoginResult = { message: string; token: string; admin: { id: number; username: string } };

export type HoldResult = { session_token: string; expires_at: string };

export type BookingResult = {
  booking_id: number;
  booking_date: string;
  start_time: string;
  end_time: string;
  price: number | string;
  price_source?: string;
  amount_paid: number | string;
  balance_due: number | string;
  refund_amount?: number | string | null;
  refunded_amount?: number | string | null;
  status: string;
  payment_status: string;
  payment_attempt?: {
    verified_payment: boolean;
    state: string;
    verification_needed: boolean;
  };
};

export type ConfirmInput = {
  slot_id: number;
  booking_date: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  team_name?: string;
  session_token: string;
  policy_accepted: true;
  policy_version: string;
};

export type PaymentInitiateResult = {
  tran_id: string;
  amount: number | string;
  required_advance: number | string;
  gateway_page_url: string;
};

export type CustomerBooking = {
  booking_id: number;
  id?: number;
  booking_date: string;
  status: string;
  payment_status: string;
  amount_paid: number | string;
  booking_price?: number | string;
  team_name?: string | null;
  start_time?: string;
  end_time?: string;
  [key: string]: unknown;
};

export type RecurringBooking = {
  id: number;
  start_date: string;
  end_date: string;
  day_of_week: number | string;
  status: string;
  team_name?: string | null;
  start_time?: string;
  end_time?: string;
  price?: number | string;
};

export type CustomerBookingsResponse = {
  bookings: CustomerBooking[];
  recurring_bookings: RecurringBooking[];
};

export type CancellationRequest = {
  id: number;
  booking_id: number;
  status: string;
  [key: string]: unknown;
};

export type StaffBooking = {
  id: number;
  booking_date: string;
  status: string;
  payment_status: string;
  amount_paid: number | string;
  customer_name?: string;
  customer_phone?: string;
  team_name?: string | null;
  start_time?: string;
  end_time?: string;
  [key: string]: unknown;
};

export type Paged<T> = { items: T[]; page: number; page_size: number; total: number };

export type MobileConfig = {
  app_name?: string;
  version?: string;
  /** Minimum supported app version. Set via MOBILE_MIN_APP_VERSION on the backend. */
  min_app_version?: string;
  /** Optional update link (Play Store / APK) shown in the update prompt. */
  update_url?: string;
  push_enabled?: boolean;
  timezone?: string;
};

export type BookingFilter = {
  q?: string;
  date_from?: string;
  date_to?: string;
  status?: string;
  payment_status?: string;
  page?: number;
  page_size?: number;
};

export type CancellationPolicy = {
  version: string;
  timezone: string;
  tiers: { minimum_hours: number; refund_percent: number }[];
  en: string[];
  bn: string[];
  [key: string]: unknown;
};

export type PublicSettings = {
  turf_name?: string;
  turf_address?: string;
  turf_phone?: string;
  turf_email?: string;
  turf_whatsapp?: string;
  turf_description?: string;
  turf_logo?: unknown;
  turf_photos?: unknown[];
  cancellation_policy?: CancellationPolicy;
  booking_phone_otp_required?: boolean;
  [key: string]: unknown;
};

export type CollectionKind = 'opening' | 'collection' | 'reversal';
export type CollectionEntry = {
  id: number;
  booking_id: number;
  kind: CollectionKind;
  amount: string;
  method: string;
  reference: string | null;
  note: string;
  actor_id: number | null;
  actor_name: string | null;
  created_at: string | null;
  reversal_of: number | null;
  can_reverse?: boolean;
};

export type CollectionHistory = {
  booking_id: number;
  status: string;
  price: string;
  received: string;
  outstanding: string;
  excess: string;
  required_advance: string;
  review_required: boolean;
  advance_review: boolean;
  entries: CollectionEntry[];
  gateway_history: { id: number; tran_id: string; amount: string; status: string; bank_tran_id: string | null }[];
};

export type CollectionTotals = { gross: string; corrections: string; net: string };

export type CollectionReport = {
  start: string;
  end: string;
  page: number;
  page_size: number;
  total: number;
  items: CollectionEntry[];
  summary: CollectionTotals;
  by_method: (CollectionTotals & { method: string })[];
  by_staff: (CollectionTotals & { actor_id: number | null; actor_name: string | null })[];
  staff: { id: number; name: string }[];
  refunded_amount: string;
  refund_scope: string;
};

export type NotificationStatus = 'queued' | 'processing' | 'retrying' | 'simulated' | 'sent' | 'failed' | 'skipped';
export type NotificationEvent = 'booking_created' | 'booking_confirmed' | 'booking_cancelled' | 'reminder';

export type NotificationJob = {
  id: number;
  booking_id: number;
  event: NotificationEvent;
  status: NotificationStatus;
  recipient: string;
  delivery_status: 'delivered' | 'failed' | null;
  delivery_updated_at: string | null;
  scheduled_at: string;
  next_attempt_at: string;
  updated_at: string;
  attempts: number;
  last_error: string | null;
  can_retry: boolean;
  can_resend: boolean;
  resend_unavailable_reason: string | null;
  source_job_id: number | null;
  requested_by: number | null;
};

export type NotificationPage = {
  mode: 'mock' | 'relay';
  delivery_receipts_enabled?: boolean;
  items: NotificationJob[];
  page: number;
  page_size: number;
  total: number;
};

export type NotificationDetail = NotificationJob & {
  message: string;
  history: {
    id: number;
    attempt_number: number;
    outcome: string;
    started_at: string;
    finished_at: string | null;
    error_code: string | null;
    message: string | null;
    actor_id: number | null;
  }[];
};

export type AdminAccount = { id: number; username: string; role: string };

export type SlotTemplate = {
  id: number;
  start_time: string;
  end_time: string;
  price: number | string;
  is_active: number | boolean;
  category: string | null;
};

export type CalendarStatus =
  | 'available' | 'booked' | 'pending' | 'held' | 'season_reserved' | 'blocked' | 'inactive' | 'past';

export type CalendarSlot = { id: number; start_time: string; end_time: string; price: number; is_active: boolean };

export type CalendarCell = {
  slot_id: number;
  date: string;
  status: CalendarStatus;
  is_past: boolean;
  conflict: boolean;
  booking: {
    id: number;
    customer_name: string;
    customer_phone: string;
    team_name: string | null;
    status: string;
    payment_status: string;
    price: number;
    amount_paid: number;
    balance_due: number;
  } | null;
  block_reason: string | null;
  hold_expires_at: string | null;
  seasons: { id: number; customer_name: string; customer_phone: string; team_name: string | null; start_date: string; end_date: string }[];
};

export type CalendarResponse = {
  start_date: string;
  end_date: string;
  timezone: string;
  server_time: string;
  dates: string[];
  slots: CalendarSlot[];
  cells: CalendarCell[];
  counts: Record<string, number>;
};

export type VenueSettings = {
  advance_payment_percentage: number;
  turf_name: string;
  turf_address: string;
  turf_phone: string;
  turf_email: string;
  turf_whatsapp: string;
  turf_maps_url: string;
  turf_description: string;
  turf_facilities: string[];
  turf_logo_id: string | null;
  turf_share_image_id: string | null;
  cancellation_policy?: unknown;
  booking_phone_otp_required?: boolean;
  my_bookings_demo_code_enabled?: boolean;
  [key: string]: unknown;
};

export type RecurringAdminBooking = {
  id: number;
  status: string;
  start_date: string;
  end_date: string;
  day_of_week: number | string;
  customer_name?: string;
  customer_phone?: string;
  team_name?: string | null;
  start_time?: string;
  end_time?: string;
  price?: number | string;
  [key: string]: unknown;
};

export type AdminStats = {
  bookings: { total: number; pending: number; approved: number; cancelled: number };
  revenue: {
    approved_booking_value: number;
    received_amount: number;
    approved_outstanding: number;
    pending_outstanding: number;
    refunded_amount: number;
    refund_outstanding: number;
    net_received: number;
  };
  popular_slots: { start_time: string; end_time: string; booking_count: number }[];
  recent_occupancy: { booking_date: string; count: number }[];
};

export type DailySummary = {
  date?: string;
  [key: string]: unknown;
};
