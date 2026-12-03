import {
  Member,
  ExpenseTransaction,
  OperatingTransaction,
  AppSettings,
} from "./types";
import { getCurrentThaiFiscalYear, getCurrentThaiMonthFull } from "./utils";

// Clean empty initial datasets — no pre-seeded mock data
export const initialMembers: Member[] = [];
export const initialIncomeExpenseTransactions: ExpenseTransaction[] = [];
export const initialOperatingTransactions2567: OperatingTransaction[] = [];
export const initialOperatingTransactions2567Page2: OperatingTransaction[] = [];
export const initialOperatingTransactions2565: OperatingTransaction[] = [];

export const defaultSettings: AppSettings = {
  fiscalYear: getCurrentThaiFiscalYear(),
  monthName: getCurrentThaiMonthFull(),
  presidentName: "",
  presidentLabel: "ประธาน",
  treasurerName: "",
  treasurerLabel: "เหรัญญิก",
  secretaryName: "",
  secretaryLabel: "เลขานุการ",
  auditor1Name: "",
  auditor1Label: "ผู้ตรวจ",
  auditor2Name: "",
  auditor2Label: "ผู้ตรวจ",
  civilServantRetirementAge: 60,
  loanRules: [],
  meetingDates: {},
};
