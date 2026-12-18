// TypeScript definitions matching the ClinicQ database schema (Phase 1 & 2)

export type TransportMode = "walk" | "bike" | "car" | "public_transit";

export type TokenStatus = "waiting" | "finished" | "cancelled" | "no_show";

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  email?: string | null;
  auth_user_id?: string | null;
  phone_verified: boolean;
  transport_mode: TransportMode;
  home_lat: number | null;
  home_lng: number | null;
  fcm_token?: string | null;
  created_at: string;
}

export type CustomerPublic = Omit<Customer, "phone_verified" | "created_at">;

export interface Clinic {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  created_at: string;
}

export interface ClinicSession {
  id: string;
  clinic_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  created_at?: string;
}

export interface ClinicWithSessions extends Clinic {
  sessions: ClinicSession[];
  has_sessions_today: boolean;
  accepting_bookings?: boolean;
  booking_closed_reason?: string | null;
  waiting_count?: number;
}

export interface ClinicDayStatus {
  id: string;
  clinic_id: string;
  status_date: string;
  current_token_no: number;
  doctor_not_arrived: boolean;
  avg_consult_minutes: number;
  updated_at: string;
}

export interface Token {
  id: string;
  clinic_id: string;
  customer_id: string;
  token_date: string;
  token_no: number;
  status: TokenStatus;
  predicted_serve_at: string | null;
  leave_by_at: string | null;
  leave_now: boolean;
  prediction_updated_at: string | null;
  travel_minutes_cached?: number | null;
  prediction_source?: "gemini" | "fallback" | null;
  last_notified_leave_by_at?: string | null;
  last_notified_leave_now?: boolean;
  last_notified_predicted_serve_at?: string | null;
  last_delay_message?: string | null;
  last_delay_notified_at?: string | null;
  sms_sent_at?: string | null;
  created_at: string;
}

export interface ActiveTokenInfo {
  id: string;
  clinic_id: string;
  customer_id: string;
  token_date: string;
  token_no: number;
  status: TokenStatus;
  predicted_serve_at: string | null;
  leave_by_at: string | null;
  leave_now: boolean;
  last_delay_message?: string | null;
  last_delay_notified_at?: string | null;
  created_at: string;
  clinic_name: string;
  current_token_no: number;
  doctor_not_arrived: boolean;
  patients_ahead: number;
}

export interface ConsultLog {
  id: string;
  clinic_id: string;
  token_date: string;
  token_no: number;
  finished_at: string;
}


type TableDef<Row, Insert, Update> = {
  Row: Row & Record<string, unknown>;
  Insert: Insert & Record<string, unknown>;
  Update: Update & Record<string, unknown>;
  Relationships: [];
};

// Database schema definition for @supabase/supabase-js typing
export interface Database {
  public: {
    Tables: {
      customers: TableDef<
        Customer,
        {
          id?: string;
          name: string;
          phone?: string | null;
          email?: string | null;
          auth_user_id?: string | null;
          phone_verified?: boolean;
          transport_mode: TransportMode;
          home_lat?: number | null;
          home_lng?: number | null;
          created_at?: string;
        },
        Partial<{
          id: string;
          name: string;
          phone: string | null;
          email: string | null;
          auth_user_id: string | null;
          phone_verified: boolean;
          transport_mode: TransportMode;
          home_lat: number | null;
          home_lng: number | null;
          created_at: string;
        }>
      >;
      clinics: TableDef<
        Clinic,
        {
          id?: string;
          name: string;
          address?: string | null;
          lat: number;
          lng: number;
          created_at?: string;
        },
        Partial<{
          id: string;
          name: string;
          address: string | null;
          lat: number;
          lng: number;
          created_at: string;
        }>
      >;
      clinic_sessions: TableDef<
        ClinicSession,
        {
          id?: string;
          clinic_id: string;
          session_date: string;
          start_time: string;
          end_time: string;
          created_at?: string;
        },
        Partial<{
          id: string;
          clinic_id: string;
          session_date: string;
          start_time: string;
          end_time: string;
          created_at: string;
        }>
      >;
      clinic_day_status: TableDef<
        ClinicDayStatus,
        {
          id?: string;
          clinic_id: string;
          status_date: string;
          current_token_no?: number;
          doctor_not_arrived?: boolean;
          avg_consult_minutes?: number;
          updated_at?: string;
        },
        Partial<{
          id: string;
          clinic_id: string;
          status_date: string;
          current_token_no: number;
          doctor_not_arrived: boolean;
          avg_consult_minutes: number;
          updated_at: string;
        }>
      >;
      tokens: TableDef<
        Token,
        {
          id?: string;
          clinic_id: string;
          customer_id: string;
          token_date: string;
          token_no: number;
          status?: TokenStatus;
          predicted_serve_at?: string | null;
          leave_by_at?: string | null;
          leave_now?: boolean;
          prediction_updated_at?: string | null;
          last_notified_predicted_serve_at?: string | null;
          last_delay_message?: string | null;
          last_delay_notified_at?: string | null;
          sms_sent_at?: string | null;
          created_at?: string;
        },
        Partial<{
          id: string;
          clinic_id: string;
          customer_id: string;
          token_date: string;
          token_no: number;
          status: TokenStatus;
          predicted_serve_at: string | null;
          leave_by_at: string | null;
          leave_now: boolean;
          prediction_updated_at: string | null;
          last_notified_predicted_serve_at: string | null;
          last_delay_message: string | null;
          last_delay_notified_at: string | null;
          sms_sent_at: string | null;
          created_at: string;
        }>
      >;
      consult_log: TableDef<
        ConsultLog,
        {
          id?: string;
          clinic_id: string;
          token_date: string;
          token_no: number;
          finished_at?: string;
        },
        Partial<{
          id: string;
          clinic_id: string;
          token_date: string;
          token_no: number;
          finished_at: string;
        }>
      >;

    };
    Views: { [_ in never]: never };
    Functions: {
      book_token: {
        Args: {
          p_clinic_id: string;
          p_customer_id: string;
          p_date: string;
        };
        Returns: Token;
      };
    };
    Enums: {
      transport_mode: TransportMode;
      token_status: TokenStatus;
    };
  };
}
