
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accounting_periods": {
                  Row: {
                    "created_at": string,"finalized_at": string | null,"finalized_by": string | null,"household_id": string,"id": string,"month": string,"reopen_count": number,"revision": number,"status": Database["public"]['Enums']["period_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"finalized_at"?: string | null,"finalized_by"?: string | null,"household_id": string,"id"?: string,"month": string,"reopen_count"?: number,"revision"?: number,"status"?: Database["public"]['Enums']["period_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"finalized_at"?: string | null,"finalized_by"?: string | null,"household_id"?: string,"id"?: string,"month"?: string,"reopen_count"?: number,"revision"?: number,"status"?: Database["public"]['Enums']["period_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounting_periods_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"activity_logs": {
                  Row: {
                    "action": string,"actor_member_id": string | null,"actor_user_id": string | null,"after": Json | null,"before": Json | null,"created_at": string,"entity_id": string | null,"entity_type": string,"household_id": string,"id": number,"period_id": string | null,"summary": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_member_id"?: string | null,"actor_user_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"household_id": string,"id"?: never,"period_id"?: string | null,"summary"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_member_id"?: string | null,"actor_user_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"household_id"?: string,"id"?: never,"period_id"?: string | null,"summary"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_logs_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"app_creators": {
                  Row: {
                    "created_at": string,"email": string,"note": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"note"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"note"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"balance_origins": {
                  Row: {
                    "amount": number,"household_id": string,"member_id": string,"origin_month": string,"period_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"household_id": string,"member_id": string,"origin_month": string,"period_id": string
                  }
                  Update: {
                    "amount"?: number,"household_id"?: string,"member_id"?: string,"origin_month"?: string,"period_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "balance_origins_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "balance_origins_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "period_statements"
      referencedColumns: ["period_id"]
    }
                  ]
                },"deposit_targets": {
                  Row: {
                    "amount": number,"created_at": string,"due_date": string,"household_id": string,"member_id": string,"period_id": string,"set_by": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"due_date": string,"household_id": string,"member_id": string,"period_id": string,"set_by"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"due_date"?: string,"household_id"?: string,"member_id"?: string,"period_id"?: string,"set_by"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deposit_targets_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "deposit_targets_household_id_period_id_fkey"
      columns: ["household_id","period_id"]
isOneToOne: false
      referencedRelation: "accounting_periods"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"expense_allocations": {
                  Row: {
                    "amount": number,"expense_id": string,"household_id": string,"member_id": string,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"expense_id": string,"household_id": string,"member_id": string,"weight": number
                  }
                  Update: {
                    "amount"?: number,"expense_id"?: string,"household_id"?: string,"member_id"?: string,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_allocations_household_id_expense_id_fkey"
      columns: ["household_id","expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "expense_allocations_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"expense_categories": {
                  Row: {
                    "active": boolean,"created_at": string,"household_id": string,"id": string,"in_meal_pool": boolean,"kind": Database["public"]['Enums']["category_kind"],"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"household_id": string,"id"?: string,"in_meal_pool"?: boolean,"kind": Database["public"]['Enums']["category_kind"],"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"household_id"?: string,"id"?: string,"in_meal_pool"?: boolean,"kind"?: Database["public"]['Enums']["category_kind"],"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_categories_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "allocation_method": Database["public"]['Enums']["allocation_method"],"amount": number,"category_id": string,"created_at": string,"created_by": string,"description": string,"due_date": string | null,"expense_date": string,"for_month": string | null,"household_id": string,"id": string,"needs_allocation": boolean,"notes": string | null,"paid_by_member_id": string | null,"paid_on": string | null,"payer_type": Database["public"]['Enums']["payer_type"],"period_id": string,"recurring_expense_id": string | null,"reference": string | null,"updated_at": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allocation_method": Database["public"]['Enums']["allocation_method"],"amount": number,"category_id": string,"created_at"?: string,"created_by"?: string,"description"?: string,"due_date"?: string | null,"expense_date": string,"for_month"?: string | null,"household_id": string,"id"?: string,"needs_allocation"?: boolean,"notes"?: string | null,"paid_by_member_id"?: string | null,"paid_on"?: string | null,"payer_type": Database["public"]['Enums']["payer_type"],"period_id": string,"recurring_expense_id"?: string | null,"reference"?: string | null,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "allocation_method"?: Database["public"]['Enums']["allocation_method"],"amount"?: number,"category_id"?: string,"created_at"?: string,"created_by"?: string,"description"?: string,"due_date"?: string | null,"expense_date"?: string,"for_month"?: string | null,"household_id"?: string,"id"?: string,"needs_allocation"?: boolean,"notes"?: string | null,"paid_by_member_id"?: string | null,"paid_on"?: string | null,"payer_type"?: Database["public"]['Enums']["payer_type"],"period_id"?: string,"recurring_expense_id"?: string | null,"reference"?: string | null,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "expenses_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "expenses_household_id_paid_by_member_id_fkey"
      columns: ["household_id","paid_by_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "expenses_household_id_period_id_fkey"
      columns: ["household_id","period_id"]
isOneToOne: false
      referencedRelation: "accounting_periods"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "expenses_household_id_recurring_expense_id_fkey"
      columns: ["household_id","recurring_expense_id"]
isOneToOne: false
      referencedRelation: "recurring_expenses"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"household_members": {
                  Row: {
                    "created_at": string,"display_name": string,"household_id": string,"id": string,"joined_on": string | null,"left_on": string | null,"role": Database["public"]['Enums']["member_role"],"sort_order": number,"status": Database["public"]['Enums']["member_status"],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"household_id": string,"id"?: string,"joined_on"?: string | null,"left_on"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"sort_order": number,"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"household_id"?: string,"id"?: string,"joined_on"?: string | null,"left_on"?: string | null,"role"?: Database["public"]['Enums']["member_role"],"sort_order"?: number,"status"?: Database["public"]['Enums']["member_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_members_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "created_at": string,"created_by": string,"currency": string,"deposit_due_day": number,"fund_keeper_member_id": string | null,"id": string,"name": string,"timezone": string,"updated_at": string,"uses_fund": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"currency"?: string,"deposit_due_day"?: number,"fund_keeper_member_id"?: string | null,"id"?: string,"name": string,"timezone"?: string,"updated_at"?: string,"uses_fund"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"currency"?: string,"deposit_due_day"?: number,"fund_keeper_member_id"?: string | null,"id"?: string,"name"?: string,"timezone"?: string,"updated_at"?: string,"uses_fund"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "households_fund_keeper_fk"
      columns: ["id","fund_keeper_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"created_by": string,"email": string,"expires_at": string,"household_id": string,"id": string,"member_id": string,"revoked_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string,"email": string,"expires_at"?: string,"household_id": string,"id"?: string,"member_id": string,"revoked_at"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string,"email"?: string,"expires_at"?: string,"household_id"?: string,"id"?: string,"member_id"?: string,"revoked_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"meal_entries": {
                  Row: {
                    "created_at": string,"guests": number,"household_id": string,"id": string,"meal_date": string,"member_id": string,"period_id": string,"personal": number,"updated_at": string,"updated_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"guests"?: number,"household_id": string,"id"?: string,"meal_date": string,"member_id": string,"period_id": string,"personal"?: number,"updated_at"?: string,"updated_by"?: string
                  }
                  Update: {
                    "created_at"?: string,"guests"?: number,"household_id"?: string,"id"?: string,"meal_date"?: string,"member_id"?: string,"period_id"?: string,"personal"?: number,"updated_at"?: string,"updated_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_entries_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_entries_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "meal_entries_household_id_period_id_fkey"
      columns: ["household_id","period_id"]
isOneToOne: false
      referencedRelation: "accounting_periods"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "frequency": string,"household_id": string,"in_app": boolean,"member_id": string,"push": boolean,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "frequency"?: string,"household_id": string,"in_app"?: boolean,"member_id": string,"push"?: boolean,"type": string
                  }
                  Update: {
                    "frequency"?: string,"household_id"?: string,"in_app"?: boolean,"member_id"?: string,"push"?: boolean,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"data": NonNullable<Json>,"household_id": string,"id": string,"member_id": string,"push_status": Database["public"]['Enums']["push_status"],"read_at": string | null,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"household_id": string,"id"?: string,"member_id": string,"push_status"?: Database["public"]['Enums']["push_status"],"read_at"?: string | null,"title": string,"type": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"household_id"?: string,"id"?: string,"member_id"?: string,"push_status"?: Database["public"]['Enums']["push_status"],"read_at"?: string | null,"title"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string,"decided_at": string | null,"decided_by": string | null,"description": string | null,"from_member_id": string | null,"household_id": string,"id": string,"kind": Database["public"]['Enums']["payment_kind"],"method": Database["public"]['Enums']["payment_method"],"paid_on": string,"period_id": string,"reference": string | null,"rejection_reason": string | null,"reversal_of_id": string | null,"status": Database["public"]['Enums']["payment_status"],"to_member_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string | null,"from_member_id"?: string | null,"household_id": string,"id"?: string,"kind": Database["public"]['Enums']["payment_kind"],"method": Database["public"]['Enums']["payment_method"],"paid_on": string,"period_id": string,"reference"?: string | null,"rejection_reason"?: string | null,"reversal_of_id"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"to_member_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string | null,"from_member_id"?: string | null,"household_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["payment_kind"],"method"?: Database["public"]['Enums']["payment_method"],"paid_on"?: string,"period_id"?: string,"reference"?: string | null,"rejection_reason"?: string | null,"reversal_of_id"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"to_member_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_household_id_from_member_id_fkey"
      columns: ["household_id","from_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payments_household_id_period_id_fkey"
      columns: ["household_id","period_id"]
isOneToOne: false
      referencedRelation: "accounting_periods"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payments_household_id_to_member_id_fkey"
      columns: ["household_id","to_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "payments_reversal_of_id_fkey"
      columns: ["reversal_of_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"period_members": {
                  Row: {
                    "household_id": string,"member_id": string,"period_id": string,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "household_id": string,"member_id": string,"period_id": string,"weight"?: number
                  }
                  Update: {
                    "household_id"?: string,"member_id"?: string,"period_id"?: string,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "period_members_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "period_members_household_id_period_id_fkey"
      columns: ["household_id","period_id"]
isOneToOne: false
      referencedRelation: "accounting_periods"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"period_statement_lines": {
                  Row: {
                    "closing": number,"contributions": number,"electricity_share": number,"fixed_share": number,"household_id": string,"meal_share": number,"meal_units": number,"member_id": string,"opening": number,"other_share": number,"paid_expenses": number,"payouts_received": number,"period_id": string,"settlements_received": number,"settlements_sent": number
                  }
                  ComputedFields: never
                  Insert: {
                    "closing": number,"contributions": number,"electricity_share": number,"fixed_share": number,"household_id": string,"meal_share": number,"meal_units": number,"member_id": string,"opening": number,"other_share": number,"paid_expenses": number,"payouts_received": number,"period_id": string,"settlements_received": number,"settlements_sent": number
                  }
                  Update: {
                    "closing"?: number,"contributions"?: number,"electricity_share"?: number,"fixed_share"?: number,"household_id"?: string,"meal_share"?: number,"meal_units"?: number,"member_id"?: string,"opening"?: number,"other_share"?: number,"paid_expenses"?: number,"payouts_received"?: number,"period_id"?: string,"settlements_received"?: number,"settlements_sent"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "period_statement_lines_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "period_statement_lines_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "period_statements"
      referencedColumns: ["period_id"]
    }
                  ]
                },"period_statements": {
                  Row: {
                    "computed_at": string,"computed_revision": number,"electricity_total": number,"engine_version": string,"fund_cash_closing": number,"fund_cash_opening": number,"household_id": string,"inputs_digest": string,"meal_pool": number,"meal_units": number,"period_id": string,"total_expenses": number,"unpaid_bills": number
                  }
                  ComputedFields: never
                  Insert: {
                    "computed_at"?: string,"computed_revision": number,"electricity_total": number,"engine_version": string,"fund_cash_closing": number,"fund_cash_opening": number,"household_id": string,"inputs_digest": string,"meal_pool": number,"meal_units": number,"period_id": string,"total_expenses": number,"unpaid_bills": number
                  }
                  Update: {
                    "computed_at"?: string,"computed_revision"?: number,"electricity_total"?: number,"engine_version"?: string,"fund_cash_closing"?: number,"fund_cash_opening"?: number,"household_id"?: string,"inputs_digest"?: string,"meal_pool"?: number,"meal_units"?: number,"period_id"?: string,"total_expenses"?: number,"unpaid_bills"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "period_statements_household_id_period_id_fkey"
      columns: ["household_id","period_id"]
isOneToOne: false
      referencedRelation: "accounting_periods"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"disabled_at": string | null,"endpoint": string,"failure_count": number,"id": string,"last_success_at": string | null,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"disabled_at"?: string | null,"endpoint": string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh": string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"disabled_at"?: string | null,"endpoint"?: string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recurring_expense_rule_shares": {
                  Row: {
                    "amount": number | null,"basis_points": number | null,"household_id": string,"member_id": string,"rule_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"basis_points"?: number | null,"household_id": string,"member_id": string,"rule_id": string
                  }
                  Update: {
                    "amount"?: number | null,"basis_points"?: number | null,"household_id"?: string,"member_id"?: string,"rule_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_expense_rule_shares_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "recurring_expense_rule_shares_household_id_rule_id_fkey"
      columns: ["household_id","rule_id"]
isOneToOne: false
      referencedRelation: "recurring_expense_rules"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"recurring_expense_rules": {
                  Row: {
                    "created_at": string,"created_by": string,"effective_from": string,"household_id": string,"id": string,"method": Database["public"]['Enums']["allocation_method"],"recurring_expense_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string,"effective_from": string,"household_id": string,"id"?: string,"method": Database["public"]['Enums']["allocation_method"],"recurring_expense_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"effective_from"?: string,"household_id"?: string,"id"?: string,"method"?: Database["public"]['Enums']["allocation_method"],"recurring_expense_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_expense_rules_household_id_recurring_expense_id_fkey"
      columns: ["household_id","recurring_expense_id"]
isOneToOne: false
      referencedRelation: "recurring_expenses"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"recurring_expenses": {
                  Row: {
                    "active": boolean,"category_id": string,"created_at": string,"created_by": string,"due_day": number,"expected_amount": number,"household_id": string,"id": string,"interval_months": number,"name": string,"notes": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category_id": string,"created_at"?: string,"created_by"?: string,"due_day": number,"expected_amount": number,"household_id": string,"id"?: string,"interval_months"?: number,"name": string,"notes"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"category_id"?: string,"created_at"?: string,"created_by"?: string,"due_day"?: number,"expected_amount"?: number,"household_id"?: string,"id"?: string,"interval_months"?: number,"name"?: string,"notes"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_expenses_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "recurring_expenses_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"settlement_suggestions": {
                  Row: {
                    "amount": number,"from_member_id": string | null,"household_id": string,"period_id": string,"seq": number,"to_member_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"from_member_id"?: string | null,"household_id": string,"period_id": string,"seq": number,"to_member_id"?: string | null
                  }
                  Update: {
                    "amount"?: number,"from_member_id"?: string | null,"household_id"?: string,"period_id"?: string,"seq"?: number,"to_member_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "settlement_suggestions_household_id_from_member_id_fkey"
      columns: ["household_id","from_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "settlement_suggestions_household_id_to_member_id_fkey"
      columns: ["household_id","to_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "settlement_suggestions_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "period_statements"
      referencedColumns: ["period_id"]
    }
                  ]
                },"shopping_items": {
                  Row: {
                    "added_by": string,"assigned_to_member_id": string | null,"bought_at": string | null,"bought_by_member_id": string | null,"category_id": string | null,"created_at": string,"expense_id": string | null,"household_id": string,"id": string,"name": string,"note": string | null,"quantity": string | null,"status": Database["public"]['Enums']["shopping_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string,"assigned_to_member_id"?: string | null,"bought_at"?: string | null,"bought_by_member_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"expense_id"?: string | null,"household_id": string,"id"?: string,"name": string,"note"?: string | null,"quantity"?: string | null,"status"?: Database["public"]['Enums']["shopping_status"],"updated_at"?: string
                  }
                  Update: {
                    "added_by"?: string,"assigned_to_member_id"?: string | null,"bought_at"?: string | null,"bought_by_member_id"?: string | null,"category_id"?: string | null,"created_at"?: string,"expense_id"?: string | null,"household_id"?: string,"id"?: string,"name"?: string,"note"?: string | null,"quantity"?: string | null,"status"?: Database["public"]['Enums']["shopping_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_items_household_id_assigned_to_member_id_fkey"
      columns: ["household_id","assigned_to_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "shopping_items_household_id_bought_by_member_id_fkey"
      columns: ["household_id","bought_by_member_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "shopping_items_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "shopping_items_household_id_expense_id_fkey"
      columns: ["household_id","expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "shopping_items_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"starting_balances": {
                  Row: {
                    "amount": number,"created_at": string,"household_id": string,"member_id": string,"note": string | null,"set_by": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"household_id": string,"member_id": string,"note"?: string | null,"set_by"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"household_id"?: string,"member_id"?: string,"note"?: string | null,"set_by"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "starting_balances_household_id_member_id_fkey"
      columns: ["household_id","member_id"]
isOneToOne: true
      referencedRelation: "household_members"
      referencedColumns: ["household_id","id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_invitation_id": string }; Returns: string
                           },
"add_shopping_item":
{ Args: { "p_assigned_to"?: string,"p_household_id": string,"p_name": string,"p_note"?: string,"p_quantity"?: string }; Returns: string
                           },
"assign_shopping_item":
{ Args: { "p_assigned_to": string,"p_item_id": string }; Returns: undefined
                           },
"can_create_household":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"clear_meal_entry":
{ Args: { "p_date": string,"p_member_id": string }; Returns: undefined
                           },
"correct_payment":
{ Args: { "p_amount": number,"p_description"?: string,"p_method": Database["public"]['Enums']["payment_method"],"p_paid_on": string,"p_payment_id": string,"p_reference"?: string }; Returns: string
                           },
"create_expense":
{ Args: { "p_amount": number,"p_category_id": string,"p_description": string,"p_expense_date": string,"p_household_id": string,"p_method": Database["public"]['Enums']["allocation_method"],"p_notes"?: string,"p_paid_by"?: string,"p_payer_type": Database["public"]['Enums']["payer_type"],"p_reference"?: string,"p_shares": Json }; Returns: string
                           },
"create_household":
{ Args: { "p_my_name": string,"p_name": string }; Returns: string
                           },
"decide_payment":
{ Args: { "p_confirm": boolean,"p_payment_id": string,"p_reason"?: string }; Returns: undefined
                           },
"edit_payment":
{ Args: { "p_amount": number,"p_description"?: string,"p_method": Database["public"]['Enums']["payment_method"],"p_paid_on": string,"p_payment_id": string,"p_reference"?: string }; Returns: undefined
                           },
"fill_missing_meals":
{ Args: { "p_from": string,"p_household_id": string,"p_member_id": string,"p_to": string }; Returns: number
                           },
"finalize_period":
{ Args: { "p_household_id": string,"p_month": string,"p_revision": number,"p_statement": Json }; Returns: undefined
                           },
"invite_member":
{ Args: { "p_display_name": string,"p_email": string,"p_household_id": string,"p_role"?: Database["public"]['Enums']["member_role"] }; Returns: string
                           },
"mark_shopping_bought":
{ Args: { "p_expense_id"?: string,"p_household_id": string,"p_item_ids": (string)[] }; Returns: undefined
                           },
"my_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "expires_at": string,"household_name": string,"id": string,"invited_as": string,"invited_by": string
            }[]
                           },
"record_bill":
{ Args: { "p_amount": number,"p_bill_id": string,"p_for_month"?: string,"p_method": Database["public"]['Enums']["allocation_method"],"p_needs_allocation": boolean,"p_paid_by"?: string,"p_paid_on": string,"p_payer_type": Database["public"]['Enums']["payer_type"],"p_reference"?: string,"p_shares": Json }; Returns: string
                           },
"record_payment":
{ Args: { "p_amount": number,"p_description"?: string,"p_from"?: string,"p_household_id": string,"p_kind": Database["public"]['Enums']["payment_kind"],"p_method": Database["public"]['Enums']["payment_method"],"p_paid_on": string,"p_reference"?: string,"p_to"?: string }; Returns: string
                           },
"remove_shopping_item":
{ Args: { "p_item_id": string }; Returns: undefined
                           },
"reopen_period":
{ Args: { "p_household_id": string,"p_month": string,"p_reason": string }; Returns: undefined
                           },
"resplit_bill":
{ Args: { "p_expense_id": string,"p_shares": Json }; Returns: undefined
                           },
"reverse_payment":
{ Args: { "p_payment_id": string,"p_reason": string }; Returns: string
                           },
"revoke_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"run_daily_reminders":
{ Args: { "p_today"?: string }; Returns: number
                           },
"save_bill":
{ Args: { "p_active": boolean,"p_bill_id": string,"p_category_id": string,"p_due_day": number,"p_effective_from": string,"p_expected": number,"p_household_id": string,"p_method": Database["public"]['Enums']["allocation_method"],"p_name": string,"p_notes"?: string,"p_shares": Json }; Returns: string
                           },
"set_deposit_targets":
{ Args: { "p_household_id": string,"p_month": string,"p_targets": Json }; Returns: undefined
                           },
"set_meal_entry":
{ Args: { "p_date": string,"p_guests": number,"p_household_id": string,"p_member_id": string,"p_personal": number }; Returns: undefined
                           },
"set_period_review":
{ Args: { "p_household_id": string,"p_month": string,"p_review": boolean }; Returns: undefined
                           },
"update_expense":
{ Args: { "p_amount": number,"p_category_id": string,"p_description": string,"p_expense_date": string,"p_expense_id": string,"p_method": Database["public"]['Enums']["allocation_method"],"p_notes"?: string,"p_paid_by"?: string,"p_payer_type": Database["public"]['Enums']["payer_type"],"p_reference"?: string,"p_shares": Json }; Returns: undefined
                           },
"void_expense":
{ Args: { "p_expense_id": string,"p_reason": string }; Returns: undefined
                           }
          }
          Enums: {
            "allocation_method": "equal"|"fixed_amount"|"percentage"|"meal_pool"|"period_equal","category_kind": "fixed"|"electricity"|"grocery"|"other","member_role": "admin"|"member","member_status": "invited"|"active"|"left","payer_type": "member"|"fund"|"unpaid","payment_kind": "contribution"|"settlement"|"fund_payout","payment_method": "cash"|"bkash"|"nagad"|"bank"|"other","payment_status": "pending"|"confirmed"|"rejected","period_status": "open"|"review"|"finalized","push_status": "none"|"queued"|"accepted"|"failed","shopping_status": "open"|"bought"|"cancelled"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "allocation_method": ["equal", "fixed_amount", "percentage", "meal_pool", "period_equal"],"category_kind": ["fixed", "electricity", "grocery", "other"],"member_role": ["admin", "member"],"member_status": ["invited", "active", "left"],"payer_type": ["member", "fund", "unpaid"],"payment_kind": ["contribution", "settlement", "fund_payout"],"payment_method": ["cash", "bkash", "nagad", "bank", "other"],"payment_status": ["pending", "confirmed", "rejected"],"period_status": ["open", "review", "finalized"],"push_status": ["none", "queued", "accepted", "failed"],"shopping_status": ["open", "bought", "cancelled"]
          }
        }
} as const
