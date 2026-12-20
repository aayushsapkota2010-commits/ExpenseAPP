export type Json = string | number | boolean | null | { [key: string]: Json } | Json[]

export interface Database {
  public: {
    Tables: {
      households: {
        Row: {
          id: string
          name: string
          currency_code: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          currency_code?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          currency_code?: string
          created_at?: string
          updated_at?: string
        }
      }
      household_members: {
        Row: {
          id: string
          household_id: string
          user_id: string
          role: string
          joined_at: string
        }
        Insert: {
          id?: string
          household_id: string
          user_id: string
          role?: string
          joined_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          user_id?: string
          role?: string
          joined_at?: string
        }
      }
      household_invitations: {
        Row: {
          id: string
          household_id: string
          email: string
          role: string
          invited_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          household_id: string
          email: string
          role?: string
          invited_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          email?: string
          role?: string
          invited_by?: string | null
          created_at?: string
        }
      }
      categories: {
        Row: {
          id: string
          household_id: string
          name: string
          icon: string | null
          color: string | null
          is_default: boolean
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          household_id: string
          name: string
          icon?: string | null
          color?: string | null
          is_default?: boolean
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          name?: string
          icon?: string | null
          color?: string | null
          is_default?: boolean
          sort_order?: number
          created_at?: string
        }
      }
      tags: {
        Row: {
          id: string
          household_id: string
          name: string
          color: string | null
          created_at: string
        }
        Insert: {
          id?: string
          household_id: string
          name: string
          color?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          name?: string
          color?: string | null
          created_at?: string
        }
      }
      expenses: {
        Row: {
          id: string
          household_id: string
          user_id: string | null
          category_id: string | null
          amount: number
          currency_code: string
          amount_base: number
          exchange_rate: number
          description: string | null
          expense_date: string
          receipt_url: string | null
          is_recurring: boolean
          recurring_rule_id: string | null
          source: string
          bank_transaction_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          household_id: string
          user_id?: string | null
          category_id?: string | null
          amount: number
          currency_code: string
          amount_base: number
          exchange_rate?: number
          description?: string | null
          expense_date: string
          receipt_url?: string | null
          is_recurring?: boolean
          recurring_rule_id?: string | null
          source?: string
          bank_transaction_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          user_id?: string | null
          category_id?: string | null
          amount?: number
          currency_code?: string
          amount_base?: number
          exchange_rate?: number
          description?: string | null
          expense_date?: string
          receipt_url?: string | null
          is_recurring?: boolean
          recurring_rule_id?: string | null
          source?: string
          bank_transaction_id?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      expense_tags: {
        Row: {
          expense_id: string
          tag_id: string
        }
        Insert: {
          expense_id: string
          tag_id: string
        }
        Update: {
          expense_id?: string
          tag_id?: string
        }
      }
      budgets: {
        Row: {
          id: string
          household_id: string
          category_id: string
          amount: number
          period_start: string
          period_end: string
          alert_threshold: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          household_id: string
          category_id: string
          amount: number
          period_start: string
          period_end: string
          alert_threshold?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          category_id?: string
          amount?: number
          period_start?: string
          period_end?: string
          alert_threshold?: number
          created_at?: string
          updated_at?: string
        }
      }
      notification_preferences: {
        Row: {
          user_id: string
          budget_email_alerts: boolean
          ai_anomaly_email_alerts: boolean
          weekly_summary_email_alerts: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          budget_email_alerts?: boolean
          ai_anomaly_email_alerts?: boolean
          weekly_summary_email_alerts?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          budget_email_alerts?: boolean
          ai_anomaly_email_alerts?: boolean
          weekly_summary_email_alerts?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      budget_notification_log: {
        Row: {
          id: string
          household_id: string
          budget_id: string
          user_id: string
          period_start: string
          notification_type: 'warning' | 'exceeded'
          status: 'pending' | 'sent' | 'failed'
          spent_amount: number
          budget_amount: number
          sent_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          household_id: string
          budget_id: string
          user_id: string
          period_start: string
          notification_type: 'warning' | 'exceeded'
          status?: 'pending' | 'sent' | 'failed'
          spent_amount?: number
          budget_amount?: number
          sent_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          budget_id?: string
          user_id?: string
          period_start?: string
          notification_type?: 'warning' | 'exceeded'
          status?: 'pending' | 'sent' | 'failed'
          spent_amount?: number
          budget_amount?: number
          sent_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      recurring_rules: {
        Row: {
          id: string
          household_id: string
          user_id: string | null
          category_id: string | null
          name: string
          amount: number
          currency_code: string
          description: string | null
          frequency: string
          custom_cron: string | null
          start_date: string
          end_date: string | null
          next_run_date: string
          is_active: boolean
          tags: string[] | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          household_id: string
          user_id?: string | null
          category_id?: string | null
          name: string
          amount: number
          currency_code: string
          description?: string | null
          frequency: string
          custom_cron?: string | null
          start_date: string
          end_date?: string | null
          next_run_date: string
          is_active?: boolean
          tags?: string[] | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          household_id?: string
          user_id?: string | null
          category_id?: string | null
          name?: string
          amount?: number
          currency_code?: string
          description?: string | null
          frequency?: string
          custom_cron?: string | null
          start_date?: string
          end_date?: string | null
          next_run_date?: string
          is_active?: boolean
          tags?: string[] | null
          created_at?: string
          updated_at?: string
        }
      }
      exchange_rates: {
        Row: {
          id: string
          base_currency: string
          target_currency: string
          rate: number
          fetched_at: string
        }
        Insert: {
          id?: string
          base_currency: string
          target_currency: string
          rate: number
          fetched_at?: string
        }
        Update: {
          id?: string
          base_currency?: string
          target_currency?: string
          rate?: number
          fetched_at?: string
        }
      }
      audit_logs: {
        Row: { id: string; household_id: string; user_id: string | null; action: string; entity_type: string; entity_id: string | null; old_data: Json | null; new_data: Json | null; created_at: string }
        Insert: { id?: string; household_id: string; user_id?: string | null; action: string; entity_type: string; entity_id?: string | null; old_data?: Json | null; new_data?: Json | null; created_at?: string }
        Update: { id?: string; household_id?: string; user_id?: string | null; action?: string; entity_type?: string; entity_id?: string | null; old_data?: Json | null; new_data?: Json | null; created_at?: string }
      }
      bank_accounts: {
        Row: { id: string; user_id: string; household_id: string | null; provider_name: string; bank_name: string; account_type: 'savings'|'current'; display_name: string; account_number_masked: string; currency_code: string; opening_balance: number; current_balance: number; status: 'connected_demo'|'disconnected'; is_demo: boolean; last_synced_at: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; household_id?: string | null; provider_name?: string; bank_name: string; account_type: 'savings'|'current'; display_name: string; account_number_masked: string; currency_code?: string; opening_balance?: number; current_balance?: number; status?: 'connected_demo'|'disconnected'; is_demo?: boolean; last_synced_at?: string | null; created_at?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['bank_accounts']['Insert']>
      }
      bank_transactions: {
        Row: { id: string; user_id: string; bank_account_id: string; external_txn_id: string; description: string; merchant_name: string | null; amount: number; txn_type: 'CREDIT'|'DEBIT'; category_name: string | null; txn_date: string; status: 'posted'|'pending'|'failed'; source: string; raw_payload: Json | null; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; bank_account_id: string; external_txn_id: string; description: string; merchant_name?: string | null; amount: number; txn_type: 'CREDIT'|'DEBIT'; category_name?: string | null; txn_date: string; status?: 'posted'|'pending'|'failed'; source?: string; raw_payload?: Json | null; created_at?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['bank_transactions']['Insert']>
      }
      bank_transaction_imports: {
        Row: { id: string; user_id: string; bank_transaction_id: string; expense_id: string | null; import_status: 'imported'|'pending_review'|'excluded'|'failed'; error_message: string | null; imported_at: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; bank_transaction_id: string; expense_id?: string | null; import_status?: 'imported'|'pending_review'|'excluded'|'failed'; error_message?: string | null; imported_at?: string | null; created_at?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['bank_transaction_imports']['Insert']>
      }
      transaction_category_mappings: {
        Row: { id: string; user_id: string; merchant_pattern: string; category_name: string; match_type: 'contains'|'exact'; created_at: string }
        Insert: { id?: string; user_id: string; merchant_pattern: string; category_name: string; match_type?: 'contains'|'exact'; created_at?: string }
        Update: Partial<Database['public']['Tables']['transaction_category_mappings']['Insert']>
      }
      financial_insights: {
        Row: { id: string; user_id: string; household_id: string | null; month_key: string; insights_json: Json; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; household_id?: string | null; month_key: string; insights_json: Json; created_at?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['financial_insights']['Insert']>
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      create_household_with_owner: { Args: { p_name: string; p_currency_code?: string }; Returns: Database['public']['Tables']['households']['Row'] }
      update_household_details: { Args: { p_household_id: string; p_name: string; p_currency_code?: string }; Returns: Database['public']['Tables']['households']['Row'] }
      list_household_members: { Args: { p_household_id: string }; Returns: Array<{ id: string; user_id: string; role: string; joined_at: string; email: string; display_name: string; is_current_user: boolean }> }
      list_household_invitations: { Args: { p_household_id: string }; Returns: Array<{ id: string; email: string; role: string; created_at: string; invited_by_email: string }> }
      invite_household_member: { Args: { p_household_id: string; p_email: string; p_role?: string }; Returns: string }
      accept_household_invitations: { Args: Record<string, never>; Returns: number }
      update_household_member_role: { Args: { p_household_id: string; p_user_id: string; p_role: string }; Returns: undefined }
      transfer_household_ownership: { Args: { p_household_id: string; p_new_owner_user_id: string }; Returns: undefined }
      remove_household_member: { Args: { p_household_id: string; p_user_id: string }; Returns: undefined }
      leave_household: { Args: { p_household_id: string }; Returns: undefined }
      cancel_household_invitation: { Args: { p_invitation_id: string }; Returns: undefined }
      apply_demo_bank_transaction: { Args: { p_user_id: string; p_bank_account_id: string; p_external_txn_id: string; p_description: string; p_amount: number; p_txn_type: 'CREDIT'|'DEBIT'; p_category_name: string; p_txn_date: string; p_merchant_name?: string | null }; Returns: Database['public']['Tables']['bank_transactions']['Row'] }
      update_demo_bank_transaction: { Args: { p_user_id: string; p_transaction_id: string; p_description: string; p_amount: number; p_txn_type: 'CREDIT'|'DEBIT'; p_category_name: string; p_txn_date: string; p_merchant_name?: string | null }; Returns: Database['public']['Tables']['bank_transactions']['Row'] }
      delete_demo_bank_transaction: { Args: { p_user_id: string; p_transaction_id: string }; Returns: undefined }
      reset_demo_bank_account: { Args: { p_user_id: string; p_bank_account_id: string }; Returns: undefined }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}