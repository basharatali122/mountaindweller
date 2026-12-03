export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      contact_messages: {
        Row: {
          city: string
          created_at: string
          email: string
          id: string
          interest: string
          is_read: boolean
          message: string | null
          name: string
          phone: string
        }
        Insert: {
          city: string
          created_at?: string
          email: string
          id?: string
          interest: string
          is_read?: boolean
          message?: string | null
          name: string
          phone: string
        }
        Update: {
          city?: string
          created_at?: string
          email?: string
          id?: string
          interest?: string
          is_read?: boolean
          message?: string | null
          name?: string
          phone?: string
        }
        Relationships: []
      }
      deposit_requests: {
        Row: {
          admin_notes: string | null
          amount: number
          bank_reference: string | null
          created_at: string
          id: string
          payment_proof_url: string | null
          processed_at: string | null
          status: string
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          amount: number
          bank_reference?: string | null
          created_at?: string
          id?: string
          payment_proof_url?: string | null
          processed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          bank_reference?: string | null
          created_at?: string
          id?: string
          payment_proof_url?: string | null
          processed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      investments: {
        Row: {
          amount: number
          bonus_amount: number
          bonus_percentage: number
          created_at: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          bonus_amount: number
          bonus_percentage?: number
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          bonus_amount?: number
          bonus_percentage?: number
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          total_price: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          product_id: string
          product_name: string
          quantity: number
          total_price: number
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string
          product_name?: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          bonus_credited: boolean
          created_at: string
          delivery_address: string | null
          delivery_city: string | null
          delivery_notes: string | null
          delivery_phone: string | null
          id: string
          paid_at: string | null
          payment_method: string | null
          payment_status: string
          safepay_tracker: string | null
          status: string
          total_amount: number
          user_id: string
        }
        Insert: {
          bonus_credited?: boolean
          created_at?: string
          delivery_address?: string | null
          delivery_city?: string | null
          delivery_notes?: string | null
          delivery_phone?: string | null
          id?: string
          paid_at?: string | null
          payment_method?: string | null
          payment_status?: string
          safepay_tracker?: string | null
          status?: string
          total_amount: number
          user_id: string
        }
        Update: {
          bonus_credited?: boolean
          created_at?: string
          delivery_address?: string | null
          delivery_city?: string | null
          delivery_notes?: string | null
          delivery_phone?: string | null
          id?: string
          paid_at?: string | null
          payment_method?: string | null
          payment_status?: string
          safepay_tracker?: string | null
          status?: string
          total_amount?: number
          user_id?: string
        }
        Relationships: []
      }
      packages: {
        Row: {
          bonus_amount: number
          created_at: string
          features: Json | null
          id: string
          investment_amount: number
          is_active: boolean | null
          level1_bonus: number
          level2_bonus: number
          level3_bonus: number
          name: string
          products_included: Json | null
        }
        Insert: {
          bonus_amount: number
          created_at?: string
          features?: Json | null
          id?: string
          investment_amount: number
          is_active?: boolean | null
          level1_bonus?: number
          level2_bonus?: number
          level3_bonus?: number
          name: string
          products_included?: Json | null
        }
        Update: {
          bonus_amount?: number
          created_at?: string
          features?: Json | null
          id?: string
          investment_amount?: number
          is_active?: boolean | null
          level1_bonus?: number
          level2_bonus?: number
          level3_bonus?: number
          name?: string
          products_included?: Json | null
        }
        Relationships: []
      }
      products: {
        Row: {
          created_at: string
          description: string | null
          features: string[] | null
          id: string
          image_url: string | null
          is_active: boolean | null
          name: string
          price: number | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          features?: string[] | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name: string
          price?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          features?: string[] | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name?: string
          price?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          city: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          package_id: string | null
          phone: string | null
          rank: string | null
          referral_code: string
          referred_by: string | null
          team_count: number | null
          updated_at: string
        }
        Insert: {
          city?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          package_id?: string | null
          phone?: string | null
          rank?: string | null
          referral_code?: string
          referred_by?: string | null
          team_count?: number | null
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          package_id?: string | null
          phone?: string | null
          rank?: string | null
          referral_code?: string
          referred_by?: string | null
          team_count?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_profiles_package"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_bonuses: {
        Row: {
          bonus_amount: number
          created_at: string
          id: string
          level: number
          referrer_id: string
          source_amount: number
          source_id: string | null
          source_type: string
          user_id: string
        }
        Insert: {
          bonus_amount?: number
          created_at?: string
          id?: string
          level: number
          referrer_id: string
          source_amount: number
          source_id?: string | null
          source_type: string
          user_id: string
        }
        Update: {
          bonus_amount?: number
          created_at?: string
          id?: string
          level?: number
          referrer_id?: string
          source_amount?: number
          source_id?: string | null
          source_type?: string
          user_id?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          bonus_amount: number | null
          created_at: string
          id: string
          is_paid: boolean | null
          referred_id: string
          referrer_id: string
        }
        Insert: {
          bonus_amount?: number | null
          created_at?: string
          id?: string
          is_paid?: boolean | null
          referred_id: string
          referrer_id: string
        }
        Update: {
          bonus_amount?: number | null
          created_at?: string
          id?: string
          is_paid?: boolean | null
          referred_id?: string
          referrer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      safepay_transactions: {
        Row: {
          amount: number
          created_at: string
          credited: boolean
          id: string
          order_id: string
          order_uuid: string | null
          purpose: string
          raw: Json | null
          reversed: boolean
          status: string
          tracker: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          credited?: boolean
          id?: string
          order_id: string
          order_uuid?: string | null
          purpose?: string
          raw?: Json | null
          reversed?: boolean
          status?: string
          tracker: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          credited?: boolean
          id?: string
          order_id?: string
          order_uuid?: string | null
          purpose?: string
          raw?: Json | null
          reversed?: boolean
          status?: string
          tracker?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "safepay_transactions_order_uuid_fkey"
            columns: ["order_uuid"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      safepay_webhook_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string | null
          id: string
          payload: Json | null
          processed_at: string | null
          tracker: string | null
        }
        Insert: {
          created_at?: string
          event_id: string
          event_type?: string | null
          id?: string
          payload?: Json | null
          processed_at?: string | null
          tracker?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string | null
          id?: string
          payload?: Json | null
          processed_at?: string | null
          tracker?: string | null
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          reference_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          created_at: string
          id: string
          total_earned: number
          total_withdrawn: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      withdrawals: {
        Row: {
          account_number: string | null
          account_title: string | null
          admin_notes: string | null
          amount: number
          bank_name: string | null
          created_at: string
          id: string
          processed_at: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
          user_id: string
        }
        Insert: {
          account_number?: string | null
          account_title?: string | null
          admin_notes?: string | null
          amount: number
          bank_name?: string | null
          created_at?: string
          id?: string
          processed_at?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          user_id: string
        }
        Update: {
          account_number?: string | null
          account_title?: string | null
          admin_notes?: string | null
          amount?: number
          bank_name?: string | null
          created_at?: string
          id?: string
          processed_at?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_direct_deposit: {
        Args: { p_amount: number; p_description?: string; p_user_id: string }
        Returns: Json
      }
      create_pending_product_order: {
        Args: {
          p_delivery_address: string
          p_delivery_city: string
          p_delivery_notes?: string
          p_delivery_phone: string
          p_items: Json
        }
        Returns: Json
      }
      credit_safepay_payment: {
        Args: { p_raw?: Json; p_status: string; p_tracker: string }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      make_direct_investment: {
        Args: { p_amount: number; p_user_id: string }
        Returns: Json
      }
      process_deposit_request: {
        Args: {
          p_admin_notes?: string
          p_approved: boolean
          p_deposit_id: string
        }
        Returns: Json
      }
      process_withdrawal_request: {
        Args: {
          p_admin_notes?: string
          p_status: Database["public"]["Enums"]["withdrawal_status"]
          p_withdrawal_id: string
        }
        Returns: Json
      }
      purchase_package: {
        Args: { p_package_id: string; p_user_id: string }
        Returns: Json
      }
      mark_safepay_order_paid: {
        Args: { p_raw?: Json; p_status: string; p_tracker: string }
        Returns: Json
      }
      purchase_products: {
        Args: {
          p_delivery_address?: string
          p_delivery_city?: string
          p_delivery_notes?: string
          p_delivery_phone?: string
          p_items: Json
          p_user_id: string
        }
        Returns: Json
      }
      reverse_safepay_payment: {
        Args: { p_raw?: Json; p_status: string; p_tracker: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user"
      transaction_type:
        | "deposit"
        | "bonus"
        | "referral_bonus"
        | "withdrawal"
        | "purchase"
        | "refund"
      withdrawal_status: "pending" | "approved" | "rejected"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      transaction_type: [
        "deposit",
        "bonus",
        "referral_bonus",
        "withdrawal",
        "purchase",
      ],
      withdrawal_status: ["pending", "approved", "rejected"],
    },
  },
} as const
