export type TransactionType = "income" | "expense"
export type TransactionSource = "manual" | "receipt"
export type WalletKind = "cash" | "bank" | "credit_card"
export type DebtKind = "installment" | "flexi" | "personal"
export type EnvelopeMainCategory =
  | "income"
  | "spending"
  | "bills"
  | "savings"
  | "debt"
  | "investments"
export type ReceiptStatus =
  | "pending"
  | "processing"
  | "done"
  | "error"
  | "approved"

export type ReceiptLineItem = {
  description: string
  quantity?: number
  amount_minor: number
  envelope_id?: string | null
}

export type Household = {
  reporting_timezone: string | null
  currency_code: string | null
  id: string
  name: string
  invite_code: string
  created_by: string
  created_at: string
  updated_at: string
}

export type HouseholdMember = {
  household_id: string
  user_id: string
  joined_at: string
}

export type HouseholdWallet = {
  household_id: string
  wallet_id: string
}

export type Profile = {
  id: string
  display_name: string | null
  default_currency: string
  currency_decimals: number
  timezone: string
  created_at: string
  updated_at: string
}

export type Envelope = {
  currency_code: string | null
  id: string
  user_id: string
  household_id: string
  name: string
  main_category: EnvelopeMainCategory
  monthly_limit_minor: number
  rollover: boolean
  color: string | null
  emoticon: string | null
  created_at: string
  archived_at: string | null
}

export type Wallet = {
  // Populated by getAllWallets for the current session only.
  ownedByViewer?: boolean
  sharedHouseholdIds?: string[]
  currency_code: string | null
  id: string
  user_id: string
  name: string
  kind: WalletKind
  color: string | null
  balance_minor: number
  credit_limit_minor: number
  statement_day: number | null
  due_day: number | null
  created_at: string
  updated_at: string
  archived_at: string | null
}

export type WalletTransfer = {
  request_id: string
  source_id: string
  destination_id: string
  currency_code: string
  amount_minor: number
  posted_at: string
  reversed_at: string | null
}

export type TransferState = {
  enabled: boolean
  net: Record<string, string>
  history: WalletTransfer[]
}

export type Transaction = {
  reporting_timezone?: string
  currency_code: string | null
  id: string
  user_id: string
  household_id: string
  envelope_id: string | null
  wallet_id: string | null
  type: TransactionType
  amount_minor: number
  merchant: string | null
  note: string | null
  occurred_at: string
  source: TransactionSource
  receipt_id: string | null
  debt_id: string | null
  created_at: string
}

export type Receipt = {
  currency_code: string | null
  id: string
  user_id: string
  household_id: string
  storage_paths: string[] | null
  status: ReceiptStatus
  merchant: string | null
  total_minor: number | null
  tax_minor: number | null
  purchased_at: string | null
  line_items: ReceiptLineItem[]
  suggested_envelope_id: string | null
  raw_ai: unknown | null
  error: string | null
  created_at: string
  updated_at: string
}

export type Asset = {
  currency_code: string | null
  id: string
  user_id: string
  household_id: string
  name: string
  kind: string
  quantity: number
  unit_weight_grams: number
  unit_value_minor: number
  note: string | null
  created_at: string
  updated_at: string
}

export type Debt = {
  payment_base_minor: number | null
  payment_base_count: number | null
  has_payments?: boolean
  currency_code: string | null
  id: string
  user_id: string
  household_id: string
  name: string
  kind: DebtKind
  creditor: string
  total_amount_minor: number
  remaining_minor: number
  interest_rate: number | null
  minimum_payment_minor: number | null
  installment_count: number | null
  installments_paid: number
  installment_amount_minor: number | null
  payment_day: number | null
  envelope_id: string | null
  wallet_id: string | null
  note: string | null
  started_at: string
  archived_at: string | null
  created_at: string
  updated_at: string
}

type Row<T> = T
type Insert<T> = Partial<T>
type Update<T> = Partial<T>

type TableDef<T> = {
  Row: Row<T>
  Insert: Insert<T>
  Update: Update<T>
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: TableDef<Profile>
      households: TableDef<Household>
      household_members: TableDef<HouseholdMember>
      household_wallets: TableDef<HouseholdWallet>
      envelopes: TableDef<Envelope>
      wallets: TableDef<Wallet>
      transactions: TableDef<Transaction>
      receipts: TableDef<Receipt>
      assets: TableDef<Asset>
      debts: TableDef<Debt>
    }
    Views: Record<string, never>
    Functions: {
      wallet_transfer_state: { Args: Record<never, never>; Returns: TransferState }
      post_wallet_transfer: {
        Args: { p_request: string; p_source: string; p_destination: string; p_currency: string; p_amount: number }
        Returns: "posted" | "reversed"
      }
      reverse_wallet_transfer: { Args: { p_request: string }; Returns: "reversed" }
      create_household_once: {
        Args: { p_request: string; p_name: string | null; p_currency: string | null; p_zone: string | null }
        Returns: string
      }
      approve_receipt: {
        Args: {
          p_household: string
          p_receipt: string
          p_currency: string
          p_total: number
          p_merchant: string | null
          p_occurred_at: string
          p_rows: Array<{ wallet_id: string | null; envelope_id: string | null; amount_minor: number }>
        }
        Returns: string[]
      }
      record_debt_payment: {
        Args: {
          p_household: string
          p_debt: string
          p_request: string
          p_amount: number
          p_currency: string
          p_wallet: string | null
          p_occurred_at: string
        }
        Returns: string
      }
      reverse_debt_payment: {
        Args: { p_debt: string; p_transaction: string }
        Returns: string
      }
    }
    Enums: {
      transaction_type: TransactionType
      transaction_source: TransactionSource
      receipt_status: ReceiptStatus
      wallet_kind: WalletKind
      envelope_main_category: EnvelopeMainCategory
      debt_kind: DebtKind
    }
    CompositeTypes: Record<string, never>
  }
}
