export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// Hand-maintained to match the v2 schema
// (supabase/migrations/20261205210000_v2_core_schema.sql).
// Regenerate with `supabase gen types` once the new project exists.
export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Relationships: []
      }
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
          payment_proof_path: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          amount: number
          bank_reference?: string | null
          created_at?: string
          id?: string
          payment_proof_path?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          bank_reference?: string | null
          created_at?: string
          id?: string
          payment_proof_path?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lc_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          member_id: string
          order_id: string | null
          source: Database["public"]["Enums"]["lc_source"]
          source_user_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          member_id: string
          order_id?: string | null
          source: Database["public"]["Enums"]["lc_source"]
          source_user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          member_id?: string
          order_id?: string | null
          source?: Database["public"]["Enums"]["lc_source"]
          source_user_id?: string | null
        }
        Relationships: []
      }
      member_payout_details: {
        Row: {
          account_number: string | null
          account_title: string | null
          bank_name: string | null
          cnic: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_number?: string | null
          account_title?: string | null
          bank_name?: string | null
          cnic?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_number?: string | null
          account_title?: string | null
          bank_name?: string | null
          cnic?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_rank_history: {
        Row: {
          created_at: string
          id: string
          new_rank_id: string | null
          old_rank_id: string | null
          reason: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          new_rank_id?: string | null
          old_rank_id?: string | null
          reason: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          new_rank_id?: string | null
          old_rank_id?: string | null
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          line_total: number
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          line_total?: never
          order_id: string
          product_id?: string | null
          product_name: string
          quantity: number
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          line_total?: never
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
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
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string
          delivery_address: string | null
          delivery_city: string | null
          delivery_notes: string | null
          delivery_phone: string | null
          id: string
          joining_benefits_credited_at: string | null
          package_id: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          product_benefits_credited_at: string | null
          refunded_amount: number
          safepay_tracker: string | null
          status: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          delivery_address?: string | null
          delivery_city?: string | null
          delivery_notes?: string | null
          delivery_phone?: string | null
          id?: string
          joining_benefits_credited_at?: string | null
          package_id?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          product_benefits_credited_at?: string | null
          refunded_amount?: number
          safepay_tracker?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_amount: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          delivery_address?: string | null
          delivery_city?: string | null
          delivery_notes?: string | null
          delivery_phone?: string | null
          id?: string
          joining_benefits_credited_at?: string | null
          package_id?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          product_benefits_credited_at?: string | null
          refunded_amount?: number
          safepay_tracker?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          total_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      package_products: {
        Row: {
          package_id: string
          product_id: string
          quantity: number
        }
        Insert: {
          package_id: string
          product_id: string
          quantity?: number
        }
        Update: {
          package_id?: string
          product_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "package_products_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          lc_value: number
          level1_bonus: number
          level2_bonus: number
          name: string
          price_pkr: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          lc_value?: number
          level1_bonus?: number
          level2_bonus?: number
          name: string
          price_pkr: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          lc_value?: number
          level1_bonus?: number
          level2_bonus?: number
          name?: string
          price_pkr?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      passive_accruals: {
        Row: {
          amount: number
          created_at: string
          id: string
          member_id: string
          pct: number
          period_end: string
          period_start: string
          status: string
          volume_pkr: number
        }
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          member_id: string
          pct: number
          period_end: string
          period_start: string
          status?: string
          volume_pkr?: number
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          member_id?: string
          pct?: number
          period_end?: string
          period_start?: string
          status?: string
          volume_pkr?: number
        }
        Relationships: []
      }
      products: {
        Row: {
          created_at: string
          description: string | null
          features: string[]
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          price: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          features?: string[]
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          price: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          features?: string[]
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          price?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          city: string | null
          created_at: string
          current_package_id: string | null
          email: string
          full_name: string | null
          id: string
          joined_at: string
          lc_balance: number
          phone: string | null
          rank_id: string | null
          referral_code: string
          sponsor_id: string | null
          status: Database["public"]["Enums"]["profile_status"]
          team_count: number
          updated_at: string
        }
        Insert: {
          city?: string | null
          created_at?: string
          current_package_id?: string | null
          email: string
          full_name?: string | null
          id: string
          joined_at?: string
          lc_balance?: number
          phone?: string | null
          rank_id?: string | null
          referral_code: string
          sponsor_id?: string | null
          status?: Database["public"]["Enums"]["profile_status"]
          team_count?: number
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          current_package_id?: string | null
          email?: string
          full_name?: string | null
          id?: string
          joined_at?: string
          lc_balance?: number
          phone?: string | null
          rank_id?: string | null
          referral_code?: string
          sponsor_id?: string | null
          status?: Database["public"]["Enums"]["profile_status"]
          team_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_current_package_id_fkey"
            columns: ["current_package_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_rank_id_fkey"
            columns: ["rank_id"]
            isOneToOne: false
            referencedRelation: "ranks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_sponsor_id_fkey"
            columns: ["sponsor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rank_requirements: {
        Row: {
          id: string
          min_count: number
          rank_id: string
          required_rank_id: string
        }
        Insert: {
          id?: string
          min_count: number
          rank_id: string
          required_rank_id: string
        }
        Update: {
          id?: string
          min_count?: number
          rank_id?: string
          required_rank_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rank_requirements_rank_id_fkey"
            columns: ["rank_id"]
            isOneToOne: false
            referencedRelation: "ranks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rank_requirements_required_rank_id_fkey"
            columns: ["required_rank_id"]
            isOneToOne: false
            referencedRelation: "ranks"
            referencedColumns: ["id"]
          },
        ]
      }
      ranks: {
        Row: {
          created_at: string
          direct_bonus_pct: number
          id: string
          is_active: boolean
          lc_required: number
          name: string
          passive_pct: number
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          direct_bonus_pct?: number
          id?: string
          is_active?: boolean
          lc_required?: number
          name: string
          passive_pct?: number
          sort_order: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          direct_bonus_pct?: number
          id?: string
          is_active?: boolean
          lc_required?: number
          name?: string
          passive_pct?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      referral_bonuses: {
        Row: {
          beneficiary_id: string
          bonus_amount: number
          created_at: string
          id: string
          level: number
          order_id: string | null
          source_type: Database["public"]["Enums"]["bonus_source"]
          source_user_id: string
          status: string
        }
        Insert: {
          beneficiary_id: string
          bonus_amount: number
          created_at?: string
          id?: string
          level: number
          order_id?: string | null
          source_type: Database["public"]["Enums"]["bonus_source"]
          source_user_id: string
          status?: string
        }
        Update: {
          beneficiary_id?: string
          bonus_amount?: number
          created_at?: string
          id?: string
          level?: number
          order_id?: string | null
          source_type?: Database["public"]["Enums"]["bonus_source"]
          source_user_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_bonuses_beneficiary_id_fkey"
            columns: ["beneficiary_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_bonuses_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_bonuses_source_user_id_fkey"
            columns: ["source_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          level: number
          referred_id: string
          referrer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          level?: number
          referred_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          level?: number
          referred_id?: string
          referrer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: false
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
          amount_pkr: number
          created_at: string
          credited_at: string | null
          currency: string
          id: string
          merchant_order_id: string | null
          order_id: string | null
          purpose: string
          raw: Json | null
          reversed_at: string | null
          state: string | null
          tracker: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_pkr: number
          created_at?: string
          credited_at?: string | null
          currency?: string
          id?: string
          merchant_order_id?: string | null
          order_id?: string | null
          purpose: string
          raw?: Json | null
          reversed_at?: string | null
          state?: string | null
          tracker: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_pkr?: number
          created_at?: string
          credited_at?: string | null
          currency?: string
          id?: string
          merchant_order_id?: string | null
          order_id?: string | null
          purpose?: string
          raw?: Json | null
          reversed_at?: string | null
          state?: string | null
          tracker?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      safepay_webhook_events: {
        Row: {
          created_at: string
          event_id: string | null
          event_type: string | null
          id: string
          payload: Json | null
          processed_at: string | null
          tracker: string | null
        }
        Insert: {
          created_at?: string
          event_id?: string | null
          event_type?: string | null
          id?: string
          payload?: Json | null
          processed_at?: string | null
          tracker?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string | null
          event_type?: string | null
          id?: string
          payload?: Json | null
          processed_at?: string | null
          tracker?: string | null
        }
        Relationships: []
      }
      settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      terms_acceptances: {
        Row: {
          accepted_at: string
          context: string
          id: string
          terms_version: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          accepted_at?: string
          context: string
          id?: string
          terms_version: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          accepted_at?: string
          context?: string
          id?: string
          terms_version?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      terms_documents: {
        Row: {
          body_md: string
          created_at: string
          effective_at: string
          id: string
          is_current: boolean
          title: string
          version: string
        }
        Insert: {
          body_md: string
          created_at?: string
          effective_at?: string
          id?: string
          is_current?: boolean
          title: string
          version: string
        }
        Update: {
          body_md?: string
          created_at?: string
          effective_at?: string
          id?: string
          is_current?: boolean
          title?: string
          version?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          description: string | null
          id: string
          reference_id: string | null
          reference_type: string | null
          type: Database["public"]["Enums"]["txn_type"]
          user_id: string
        }
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          type: Database["public"]["Enums"]["txn_type"]
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          reference_type?: string | null
          type?: Database["public"]["Enums"]["txn_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          held_amount: number
          total_earned: number
          total_withdrawn: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          held_amount?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          held_amount?: number
          total_earned?: number
          total_withdrawn?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawals: {
        Row: {
          account_number: string
          account_title: string
          admin_notes: string | null
          amount: number
          bank_name: string
          created_at: string
          id: string
          paid_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          account_number: string
          account_title: string
          admin_notes?: string | null
          amount: number
          bank_name: string
          created_at?: string
          id?: string
          paid_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          account_number?: string
          account_title?: string
          admin_notes?: string | null
          amount?: number
          bank_name?: string
          created_at?: string
          id?: string
          paid_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      packages_public: {
        Row: {
          description: string | null
          id: string
          is_active: boolean
          name: string
          price_pkr: number
          sort_order: number
        }
        Insert: {
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          price_pkr?: number
          sort_order?: number
        }
        Update: {
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          price_pkr?: number
          sort_order?: number
        }
        Relationships: []
      }
    }
    Functions: {
      accept_terms: {
        Args: { p_context: string; p_user_agent?: string; p_version: string }
        Returns: Json
      }
      accrue_passive_income: {
        Args: { p_period_end: string; p_period_start: string }
        Returns: Json
      }
      admin_direct_deposit: {
        Args: { p_amount: number; p_description?: string; p_user_id: string }
        Returns: Json
      }
      admin_adjust_lc: {
        Args: { p_amount: number; p_reason: string; p_user: string }
        Returns: Json
      }
      admin_set_rank: {
        Args: { p_rank_id: string; p_reason: string; p_user: string }
        Returns: Json
      }
      admin_update_member_status: {
        Args: { p_reason?: string; p_status: string; p_user: string }
        Returns: Json
      }
      approve_bank_order: {
        Args: { p_order_id: string }
        Returns: Json
      }
      create_pending_package_order: {
        Args: {
          p_delivery_address?: string
          p_delivery_city?: string
          p_delivery_notes?: string
          p_delivery_phone?: string
          p_package_id: string
          p_payment_method?: string
          p_terms_version: string
        }
        Returns: Json
      }
      create_pending_product_order: {
        Args: {
          p_delivery_address?: string
          p_delivery_city?: string
          p_delivery_notes?: string
          p_delivery_phone?: string
          p_items: Json
        }
        Returns: Json
      }
      create_withdrawal: {
        Args: {
          p_account_number: string
          p_account_title: string
          p_amount: number
          p_bank_name: string
          p_cnic?: string
        }
        Returns: Json
      }
      get_current_terms: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_rank_progress: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_withdrawal_availability: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_team: {
        Args: { p_max_depth?: number }
        Returns: {
          depth: number
          full_name: string
          joined_at: string
          member_id: string
          package_name: string
          rank_name: string
          team_count: number
        }[]
      }
      has_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"]; _user_id: string }
        Returns: boolean
      }
      monthly_rank_review: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      process_deposit_request: {
        Args: { p_admin_notes?: string; p_approved: boolean; p_deposit_id: string }
        Returns: Json
      }
      process_withdrawal_request: {
        Args: { p_admin_notes?: string; p_status: string; p_withdrawal_id: string }
        Returns: Json
      }
      purchase_package: {
        Args: {
          p_delivery_address?: string
          p_delivery_city?: string
          p_delivery_notes?: string
          p_delivery_phone?: string
          p_package_id: string
          p_terms_version: string
        }
        Returns: Json
      }
      purchase_products: {
        Args: {
          p_delivery_address?: string
          p_delivery_city?: string
          p_delivery_notes?: string
          p_delivery_phone?: string
          p_items: Json
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "member"
      bonus_source: "joining" | "product" | "passive"
      lc_source:
        | "joining_self"
        | "joining_sponsor"
        | "product_self"
        | "product_sponsor"
        | "adjustment"
        | "reversal"
      order_status:
        | "pending"
        | "paid"
        | "processing"
        | "shipped"
        | "delivered"
        | "cancelled"
        | "refunded"
      payment_method: "wallet" | "safepay" | "bank_transfer"
      payment_status:
        | "pending"
        | "paid"
        | "failed"
        | "refunded"
        | "partially_refunded"
      profile_status: "active" | "suspended"
      request_status: "pending" | "approved" | "rejected"
      txn_type:
        | "deposit"
        | "withdrawal"
        | "withdrawal_hold"
        | "withdrawal_release"
        | "package_purchase"
        | "product_purchase"
        | "referral_bonus"
        | "passive_bonus"
        | "safepay_credit"
        | "refund"
        | "adjustment"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never
