export interface Member {
  id: number;
  memberId: string;
  name: string;
  school?: string;
  birthDate?: string;
  employmentType?: string;
  contractEndDate?: string;
  fee: number;
  stockPrevious: number;
  stockMonthly: number;
  loanEmergencyPay: number;
  loanEmergencyCount?: number; // งวดฉุกเฉิน
  loanNormalPay: number;
  loanNormalCount?: number; // งวดสามัญ
  loanInterest: number;
  loanBalanceOct: number;
  loanBalanceNov: number;
  loanBalanceJun?: number;
  loanBalanceJul?: number;
  interestAccumulated: number;
  stockPreviousYear?: number;
  stockMonths?: Record<string, number>;
  registerDate?: string;
  initialFiscalYear?: string;
}

export type ExpenseTxCategory =
  | "actual_payment"
  | "stock_adjust"
  | "loan_repay"
  | "loan_borrow"
  | "new_member"
  | "resign"
  | "general";

export interface ExpenseTransaction {
  id: number;
  date: string;
  description: string;
  income: number;
  expense: number;
  memberId?: string;
  memberName?: string;
  billingMonth?: string; // Full Thai month name (e.g. "ตุลาคม") that this payment applies to
  txCategory?: ExpenseTxCategory;
  actualStockAmount?: number;
  actualLoanNormalPay?: number;
  actualLoanEmergencyPay?: number;
  actualLoanInterest?: number;
  loanAmount?: number;
  deductedOldDebt?: number;
  deductedBillingAmount?: number;
}

export interface OperatingTransaction {
  id: number;
  date: string;
  description: string;
  income: number;
  expense: number;
  refDate?: string; // วันที่อ้างอิงของแต่ละรายการ (ถ้ามี)
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  details: string;
}

export interface LoanRule {
  id: string;
  type: "normal" | "emergency";
  minStock: number;
  maxStock: number | null; // null means "and above"
  minDurationMonths: number;
  maxLoanAmount: number;
  monthlyInstallment: number;
  condition?: string;
}

export interface AppSettings {
  presidentName: string;
  presidentLabel: string;
  treasurerName: string;
  treasurerLabel: string;
  secretaryName: string;
  secretaryLabel: string;
  auditor1Name: string;
  auditor1Label: string;
  auditor2Name: string;
  auditor2Label: string;
  fiscalYear: string;
  monthName: string;
  civilServantRetirementAge: number;
  loanRules: LoanRule[];
  /** Meeting cutoff date per month, keyed by `${fiscalYear}-${shortMonth}` (e.g. "2570-ต.ค."), value ISO "YYYY-MM-DD" */
  meetingDates?: Record<string, string>;
  /** School monthly payment checkoff status keyed by `${fiscalYear}__${billingMonth}__${memberId}` */
  schoolCheckoffs?: Record<string, { paid: boolean; lifeLoan: boolean }>;
}

export interface InitialImportRecord {
  school: string;
  memberId: string;
  name: string;
  totalStock: number;
  monthlyStock: number;
  emergencyLoan: number;
  normalLoan: number;
  totalDebt?: number;
  birthDate: string;
  status?: "added" | "updated";
}

export interface InitialImportBatch {
  id: string;
  importedAt: string;
  fileName: string;
  fiscalYear?: string;
  totalRows: number;
  records: InitialImportRecord[];
}
