import { AppSettings, ExpenseTransaction, LoanRule, Member } from "./types";
import {
  FISCAL_MONTHS,
  FULL_FISCAL_MONTHS,
  formatNum,
  formatThaiDate,
  getFullMonthName,
  getMeetingCutoffIso,
  getNextThaiMonth,
  getPreviousThaiMonth,
  getShortMonthName,
  parseDateParts,
  toIsoDateString,
} from "./utils";

export interface DividendSettings {
  manualNetProfit: number;
  useManualNetProfit: boolean;
  rebatePercent: number;
  operatingPercent: number;
  presidentPercent: number;
  vicePresidentPercent: number;
  secretaryPercent: number;
  treasurerPercent: number;
  inspectorPercent: number;
  financeOfficerPercent: number;
  dividendRate?: number;
  rebateRate?: number;
}

export const defaultDividendSettings: DividendSettings = {
  manualNetProfit: 0,
  useManualNetProfit: false,
  rebatePercent: 15,
  operatingPercent: 6,
  presidentPercent: 1,
  vicePresidentPercent: 1,
  secretaryPercent: 2,
  treasurerPercent: 4,
  inspectorPercent: 2,
  financeOfficerPercent: 7,
  dividendRate: 6.0,
  rebateRate: 15.0,
};

export function loadDividendSettings(): DividendSettings {
  try {
    const saved = localStorage.getItem("prasat_v3_divsettings");
    if (saved) {
      return { ...defaultDividendSettings, ...JSON.parse(saved) };
    }
  } catch {
    // ignore storage errors
  }
  return defaultDividendSettings;
}

export function saveDividendSettings(next: DividendSettings): void {
  try {
    localStorage.setItem("prasat_v3_divsettings", JSON.stringify(next));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("prasat_divsettings_updated", { detail: next }));
    }
  } catch {
    // ignore storage errors
  }
}

export const ALL_SCHOOLS = [
  "กลุ่มโรงเรียนปราสาท",
  "ศูนย์วิชาการกลุ่ม",
  "โรงเรียนนิคมสร้างตนเอง 2",
  "โรงเรียนบ้านปราสาททอง",
  "โรงเรียนบ้านละหอกตะแบง",
  "โรงเรียนนิคมพัฒนาสายตรี 2",
  "โรงเรียนนิคมสร้างตนเอง 1",
  "โรงเรียนบ้านโคกระเหย",
  "โรงเรียนบ้านสายโท 1",
  "สมาชิกสมทบ",
];

export const isOpeningTx = (tx: Pick<ExpenseTransaction, "id" | "date" | "description">) =>
  tx.id === 1 && (tx.date === "ยอดยกมา" || (tx.description && tx.description.includes("ยอดยกมา")));

export const isGroupItemName = (desc: string) => {
  if (!desc) return false;
  const targets = [
    "รับเงินจากศูนย์วิชาการกลุ่ม",
    "รับเงินจาก ศูนย์วิชาการกลุ่ม",
    "รับเงินจาก รร.นิคมสร้างตนเอง 2",
    "รับเงินจาก โรงเรียนนิคมสร้างตนเอง 2",
    "รับเงินจาก รร.บ้านปราสาททอง",
    "รับเงินจาก โรงเรียนบ้านปราสาททอง",
    "รับเงินจาก รร.บ้านละหอกตะแบง",
    "รับเงินจาก โรงเรียนบ้านละหอกตะแบง",
    "รับเงินจาก รร.นิคมพัฒนาสายตรี 2",
    "รับเงินจาก โรงเรียนบ้านนิคมพัฒนาสายตรี 2",
    "รับเงินจาก โรงเรียนนิคมพัฒนาสายตรี 2",
    "รับเงินจาก รร.นิคมสร้างตนเอง 1",
    "รับเงินจาก โรงเรียนนิคมสร้างตนเอง 1",
    "รับเงินจาก รร.บ้านโคกระเหย",
    "รับเงินจาก โรงเรียนบ้านโคกระเหย",
    "รับเงินจาก รร.บ้านสายโท 1",
    "รับเงินจาก โรงเรียนบ้านสายโท 1",
    "รับเงินจาก สมาชิกสมทบ",
  ];
  return targets.some((target) => desc.includes(target));
};

export const getSchoolShortName = (school?: string): string => {
  if (!school) return "";
  if (school === "โรงเรียนนิคมสร้างตนเอง 2") return "รร.นิคมสร้างตนเอง 2";
  if (school === "โรงเรียนบ้านปราสาททอง") return "รร.บ้านปราสาททอง";
  if (school === "โรงเรียนบ้านละหอกตะแบง") return "รร.บ้านละหอกตะแบง";
  if (school === "โรงเรียนบ้านนิคมพัฒนาสายตรี 2") return "รร.นิคมพัฒนาสายตรี 2";
  if (school === "โรงเรียนนิคมพัฒนาสายตรี 2") return "รร.นิคมพัฒนาสายตรี 2";
  if (school === "โรงเรียนนิคมสร้างตนเอง 1") return "รร.นิคมสร้างตนเอง 1";
  if (school === "โรงเรียนบ้านโคกระเหย") return "รร.บ้านโคกระเหย";
  if (school === "โรงเรียนบ้านสายโท 1") return "รร.บ้านสายโท 1";
  return school;
};

export function getThaiYearSuffixForMonth(monthName: string, fiscalYearStr: string): string {
  const fiscalYear = parseInt(fiscalYearStr, 10) || 2569;
  const isOctNovDec = ["ตุลาคม", "พฤศจิกายน", "ธันวาคม", "ต.ค.", "พ.ย.", "ธ.ค."].some((m) =>
    monthName.includes(m)
  );
  const targetYear = isOctNovDec ? fiscalYear - 1 : fiscalYear;
  return (targetYear % 100).toString().padStart(2, "0");
}

export const parseTxDateToSortValue = (dateStr: string): number => {
  if (!dateStr || dateStr === "-" || dateStr === "สมาชิกใหม่") return 0;
  const parsed = parseDateParts(dateStr);
  if (parsed) return parsed.gregorianYear * 10000 + parsed.month * 100 + parsed.day;
  return 0;
};

export const isMemberActiveInFiscalMonthAndYear = (
  member: Member,
  targetMonthStr: string,
  targetFiscalYearStr: string
): boolean => {
  if (targetMonthStr === "ทั้งหมด") return true;
  if (!member.registerDate) return true;

  const parsed = parseDateParts(member.registerDate);
  if (!parsed) return true;

  const regFiscalYear = parsed.month >= 10 ? parsed.beYear + 1 : parsed.beYear;
  const regFiscalMonthIndex = parsed.month >= 10 ? parsed.month - 10 : parsed.month + 2;

  const targetFiscalYear = parseInt(targetFiscalYearStr, 10);
  const targetFull = getFullMonthName(targetMonthStr);
  const targetFiscalMonthIndex = FULL_FISCAL_MONTHS.indexOf(targetFull);

  if (isNaN(targetFiscalYear) || targetFiscalMonthIndex === -1) return true;

  if (regFiscalYear < targetFiscalYear) return true;
  if (regFiscalYear === targetFiscalYear) {
    return regFiscalMonthIndex <= targetFiscalMonthIndex;
  }
  return false;
};

export const isRegistrationMonthAndYear = (
  registerDate: string | undefined,
  selectedMonthName: string,
  fiscalYearStr: string
): boolean => {
  if (!registerDate) return false;
  const parsed = parseDateParts(registerDate);
  if (!parsed) return false;

  const targetFiscalYear = parseInt(fiscalYearStr, 10);
  const standardMonths = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
  ];
  const targetFull = getFullMonthName(selectedMonthName);
  const targetMonthIdx = standardMonths.indexOf(targetFull);
  if (isNaN(targetFiscalYear) || targetMonthIdx === -1) return false;

  const regFiscalYear = parsed.month >= 10 ? parsed.beYear + 1 : parsed.beYear;
  return regFiscalYear === targetFiscalYear && parsed.month - 1 === targetMonthIdx;
};

export interface ResolvedExpenseTx extends ExpenseTransaction {
  month: string; // Effective ledger month (after meeting cutoff rollover)
  originalMonth: string; // Calendar month of tx.date
  effectiveBillingMonth: string; // Billing round month this transaction affects
  fiscalYear: number; // Effective ledger fiscal year (BE)
  originalFiscalYear: number; // Calendar fiscal year of tx.date (BE)
  effectiveBillingFiscalYear: number; // Fiscal year of the billing round
  isCarriedOverFromCutoff: boolean;
  cutoffDateIso?: string;
}

export interface FiscalCarryoverItem {
  id: string | number;
  date: string;
  month: string;
  description: string;
  income: number;
  expense: number;
  balance: number;
}

export interface FiscalCarryoverSummary {
  prevFiscalYear: number;
  openingBeforePrevYear: number;
  prevYearTotalIncome: number;
  prevYearTotalExpense: number;
  endingBalanceToCarryOver: number;
  hasActivity: boolean;
  prevYearItems: FiscalCarryoverItem[];
}

export function getFiscalTimelineIndex(fiscalYear: number, fiscalMonthIdx: number): number {
  return fiscalYear * 12 + fiscalMonthIdx;
}

export function getDateFiscalYearAndMonthIdx(
  dateInput?: string | null
): { fiscalYear: number; fiscalMonthIdx: number } | null {
  if (!dateInput) return null;
  const parsed = parseDateParts(dateInput);
  if (!parsed) return null;
  const fiscalYear = parsed.month >= 10 ? parsed.beYear + 1 : parsed.beYear;
  const fiscalMonthIdx = parsed.month >= 10 ? parsed.month - 10 : parsed.month + 2;
  return { fiscalYear, fiscalMonthIdx };
}

function findEarliestFiscalYear(
  members: Member[],
  expenses: ExpenseTransaction[],
  targetFy: number
): number {
  if (isNaN(targetFy) || targetFy < 2500 || targetFy > 2650) return targetFy;
  let earliest = targetFy;

  for (const m of members) {
    if (m.initialFiscalYear) {
      const initFy = parseInt(m.initialFiscalYear, 10);
      if (!isNaN(initFy) && initFy >= 2500 && initFy < earliest) {
        earliest = initFy;
      }
    }
    const info = getDateFiscalYearAndMonthIdx(m.registerDate);
    if (info && info.fiscalYear >= 2500 && info.fiscalYear < earliest) {
      earliest = info.fiscalYear;
    }
  }

  for (const tx of expenses) {
    if (isOpeningTx(tx)) continue;
    const info = getDateFiscalYearAndMonthIdx(tx.date);
    if (info && info.fiscalYear >= 2500 && info.fiscalYear < earliest) {
      earliest = info.fiscalYear;
    }
  }

  return Math.max(earliest, targetFy - 20);
}

export function resolveTransactionEffectiveMonth(
  tx: ExpenseTransaction,
  settings: AppSettings,
  fallbackMonth: string,
  fallbackFiscalYear?: number
): {
  month: string;
  originalMonth: string;
  fiscalYear: number;
  originalFiscalYear: number;
  isCarriedOverFromCutoff: boolean;
  cutoffDateIso?: string;
} {
  const standardMonths = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
  ];

  const defaultFy =
    fallbackFiscalYear ?? (parseInt(settings.fiscalYear, 10) || 2569);
  let originalMonth = fallbackMonth;
  let originalFiscalYear = defaultFy;
  const parsed = parseDateParts(tx.date);

  if (parsed) {
    originalMonth = standardMonths[parsed.month - 1] || fallbackMonth;
    originalFiscalYear = parsed.month >= 10 ? parsed.beYear + 1 : parsed.beYear;
  } else if (tx.date) {
    const foundFull = FULL_FISCAL_MONTHS.find((m) => tx.date.includes(m));
    if (foundFull) {
      originalMonth = foundFull;
    } else {
      const foundShortIdx = FISCAL_MONTHS.findIndex((m) => tx.date.includes(m));
      if (foundShortIdx !== -1) originalMonth = FULL_FISCAL_MONTHS[foundShortIdx];
    }
  }

  if (isOpeningTx(tx)) {
    return {
      month: originalMonth,
      originalMonth,
      fiscalYear: 0,
      originalFiscalYear: 0,
      isCarriedOverFromCutoff: false,
    };
  }

  const cutoffIso = getMeetingCutoffIso(
    { fiscalYear: String(originalFiscalYear), meetingDates: settings.meetingDates },
    originalMonth
  );
  const txIso = toIsoDateString(tx.date);

  if (cutoffIso && txIso && txIso > cutoffIso) {
    const isSept = originalMonth === "กันยายน";
    return {
      month: isSept ? "ตุลาคม" : getNextThaiMonth(originalMonth),
      originalMonth,
      fiscalYear: isSept ? originalFiscalYear + 1 : originalFiscalYear,
      originalFiscalYear,
      isCarriedOverFromCutoff: true,
      cutoffDateIso: cutoffIso,
    };
  }

  return {
    month: originalMonth,
    originalMonth,
    fiscalYear: originalFiscalYear,
    originalFiscalYear,
    isCarriedOverFromCutoff: false,
    cutoffDateIso: cutoffIso || undefined,
  };
}

export interface MemberFieldChange {
  field: "stockMonthly" | "loanEmergencyPay" | "loanNormalPay" | "loanInterest" | "total";
  label: string;
  before: number;
  after: number;
  delta: number;
  txDate?: string;
  txDesc?: string;
  ledgerMonth?: string;
  isCarriedOver?: boolean;
}

export interface ComputedMemberMonth extends Member {
  calculatedStockPrevious: number;
  baselineStockPrevious: number;
  baselineStockMonthly: number;
  baselineLoanEmergencyPay: number;
  baselineLoanNormalPay: number;
  baselineLoanInterest: number;
  baselineLoanBalanceOct: number;
  baselineLoanBalanceNov: number;
  baselineRowTotal: number;
  updatedRowTotal: number;
  baselineMonthsData: Record<string, number>;
  updatedMonthsData: Record<string, number>;
  baselineTotalStock: number;
  updatedTotalStock: number;
  changes: MemberFieldChange[];
  hasChanges: boolean;
}

export function doesTxMatchMember(tx: ExpenseTransaction, m: Member): boolean {
  if (tx.memberId && m.memberId && String(tx.memberId).trim() === String(m.memberId).trim()) {
    return true;
  }
  if (tx.memberName && m.name && tx.memberName.trim() === m.name.trim()) {
    return true;
  }
  if (tx.description && m.name && tx.description.includes(m.name)) {
    return true;
  }
  return false;
}

export function computeMonthlyMembers(
  members: Member[],
  expenses: ExpenseTransaction[],
  settings: AppSettings,
  targetMonth: string
): {
  resolvedExpenses: ResolvedExpenseTx[];
  baselineMembers: ComputedMemberMonth[];
  updatedMembers: ComputedMemberMonth[];
  changedMembers: ComputedMemberMonth[];
} {
  const validExpenses = expenses.filter((tx) => {
    if (isOpeningTx(tx)) return true;
    if (tx.income !== 0 || tx.expense !== 0) return true;
    if (
      tx.description &&
      (tx.description.includes("ค้างชำระ") ||
        tx.description.includes("ค้างส่ง") ||
        tx.description.includes("เพื่อชีวิต"))
    ) {
      return true;
    }
    return isGroupItemName(tx.description);
  });

  const sortedExpenses = [...validExpenses].sort((a, b) => {
    if (isOpeningTx(a)) return -1;
    if (isOpeningTx(b)) return 1;
    const valA = parseTxDateToSortValue(a.date);
    const valB = parseTxDateToSortValue(b.date);
    if (valA !== valB) return valA - valB;
    return (a.id || 0) - (b.id || 0);
  });

  const targetFy = parseInt(settings.fiscalYear, 10) || 2569;
  let lastKnownMonth = "ตุลาคม";
  let lastKnownFy = targetFy;
  const resolvedExpenses: ResolvedExpenseTx[] = sortedExpenses.map((tx) => {
    const resolved = resolveTransactionEffectiveMonth(tx, settings, lastKnownMonth, lastKnownFy);
    if (FULL_FISCAL_MONTHS.includes(resolved.originalMonth)) {
      lastKnownMonth = resolved.originalMonth;
    }
    if (resolved.originalFiscalYear > 0) {
      lastKnownFy = resolved.originalFiscalYear;
    }
    const effectiveBillingMonth = tx.billingMonth
      ? getFullMonthName(tx.billingMonth)
      : resolved.originalMonth;
    const effectiveBillingFiscalYear =
      tx.billingMonth && resolved.originalMonth === "ตุลาคม" && effectiveBillingMonth === "กันยายน"
        ? resolved.originalFiscalYear - 1
        : resolved.originalFiscalYear;
    return {
      ...tx,
      month: resolved.month,
      originalMonth: resolved.originalMonth,
      effectiveBillingMonth,
      fiscalYear: resolved.fiscalYear,
      originalFiscalYear: resolved.originalFiscalYear,
      effectiveBillingFiscalYear,
      isCarriedOverFromCutoff: resolved.isCarriedOverFromCutoff,
      cutoffDateIso: resolved.cutoffDateIso,
    };
  });

  const targetFull =
    targetMonth === "ทั้งหมด" ? getFullMonthName(settings.monthName) : getFullMonthName(targetMonth);
  const shortTarget = getShortMonthName(targetFull);
  const curIdx = Math.max(0, FISCAL_MONTHS.indexOf(shortTarget));

  const rawActive =
    targetMonth === "ทั้งหมด"
      ? members
      : members.filter((m) => isMemberActiveInFiscalMonthAndYear(m, targetFull, settings.fiscalYear));

  const isTargetFyValid = targetFy >= 2500 && targetFy <= 2650;

  const computedList: ComputedMemberMonth[] = rawActive.map((m) => {
    const stockMonthsMap = m.stockMonths || {};
    const regInfo = getDateFiscalYearAndMonthIdx(m.registerDate);
    const regFiscalYear = regInfo ? regInfo.fiscalYear : null;
    const regFiscalIdx = regInfo ? regInfo.fiscalMonthIdx : -1;

    const parsedInitFy = m.initialFiscalYear ? parseInt(m.initialFiscalYear, 10) : NaN;
    const hasInitialFy = !isNaN(parsedInitFy) && parsedInitFy >= 2500 && parsedInitFy <= 2650;
    const effectiveAnchorFy = hasInitialFy ? parsedInitFy : regFiscalYear;
    const isPriorSeptemberCarryover =
      hasInitialFy &&
      isTargetFyValid &&
      targetFy === parsedInitFy - 1 &&
      (regFiscalYear === null || regFiscalYear < parsedInitFy);

    const memberStartFy =
      isTargetFyValid && effectiveAnchorFy !== null && effectiveAnchorFy >= 2500 && effectiveAnchorFy < targetFy
        ? Math.max(effectiveAnchorFy, targetFy - 20)
        : targetFy;

    let runningStockCarry =
      m.stockPreviousYear !== undefined ? m.stockPreviousYear : m.stockPrevious || 0;
    if (!hasInitialFy && regFiscalYear === memberStartFy && regFiscalIdx > 0) {
      runningStockCarry = 0;
    } else if (isPriorSeptemberCarryover) {
      runningStockCarry = Math.max(0, runningStockCarry - (m.stockMonthly || 0));
    }

    let stockPreviousYear = runningStockCarry;
    const baselineMonthsData: Record<string, number> = {};
    const updatedMonthsData: Record<string, number> = {};

    let runningNormalBalance = 0;
    let runningEmergencyBalance = 0;
    let runningNormalPayRate = 0;
    let runningEmergencyPayRate = 0;
    let runningNormalCount = 0;
    let runningEmergencyCount = 0;
    let runningInterestAccumulated = 0;
    let prevMonthHadLifeLoan = false;
    let initialLoanSeeded = false;

    // Snapshots at target month (curIdx)
    let baselineStockPrevAtTarget = stockPreviousYear;
    let updatedStockPrevAtTarget = stockPreviousYear;
    let baselineStockMonthAtTarget = 0;
    let updatedStockMonthAtTarget = 0;

    let baseLoanOctAtTarget = 0;
    let baseLoanNovAtTarget = 0;
    let baseNormalPayAtTarget = 0;
    let baseEmergencyPayAtTarget = 0;
    let baseInterestAtTarget = 0;

    let updLoanOctAtTarget = 0;
    let updLoanNovAtTarget = 0;
    let updNormalPayAtTarget = 0;
    let updEmergencyPayAtTarget = 0;
    let updInterestAtTarget = 0;

    let normalCountAtTarget = 0;
    let emergencyCountAtTarget = 0;
    let interestAccumAtTarget = 0;

    const changesAtTarget: MemberFieldChange[] = [];

    for (let fy = memberStartFy; fy <= targetFy; fy++) {
      const isTargetYear = fy === targetFy;
      if (isTargetYear) {
        stockPreviousYear = runningStockCarry;
        baselineStockPrevAtTarget = stockPreviousYear;
        updatedStockPrevAtTarget = stockPreviousYear;
      }

      const maxMonthIdx = isTargetYear ? 11 : 11;

      for (let idx = 0; idx <= maxMonthIdx; idx++) {
        const longName = FULL_FISCAL_MONTHS[idx];
        const shortName = FISCAL_MONTHS[idx];

        const isJoinedByIdx =
          isPriorSeptemberCarryover && fy === parsedInitFy - 1
            ? idx === 11
            : hasInitialFy
              ? fy >= parsedInitFy ||
                (regFiscalYear !== null &&
                  (fy > regFiscalYear || (fy === regFiscalYear && idx >= regFiscalIdx)))
              : regFiscalYear === null
                ? true
                : fy > regFiscalYear || (fy === regFiscalYear && idx >= regFiscalIdx);

        const baseMoStock = !isJoinedByIdx
          ? 0
          : isTargetYear && stockMonthsMap[longName] !== undefined
            ? stockMonthsMap[longName]
            : isTargetYear && stockMonthsMap[shortName] !== undefined
              ? stockMonthsMap[shortName]
              : m.stockMonthly || 0;

        // Transactions targeting this member for (fy, billingMonth == longName)
        const billingTxs = resolvedExpenses.filter(
          (tx) =>
            tx.effectiveBillingFiscalYear === fy &&
            tx.effectiveBillingMonth === longName &&
            doesTxMatchMember(tx, m)
        );
        // Ledger transactions physically dated in (fy, calendar month == longName) for loans
        const calendarTxs = resolvedExpenses.filter(
          (tx) =>
            tx.originalFiscalYear === fy &&
            tx.originalMonth === longName &&
            doesTxMatchMember(tx, m)
        );

        let updMoStock = baseMoStock;
        const stockDrivers: ResolvedExpenseTx[] = [];

        billingTxs.forEach((tx) => {
          if (tx.txCategory === "actual_payment" && tx.actualStockAmount !== undefined) {
            updMoStock = Math.max(0, tx.actualStockAmount);
            stockDrivers.push(tx);
          } else if (
            tx.txCategory === "stock_adjust" ||
            (tx.description && tx.description.includes("เพิ่มหุ้นรายเดือน"))
          ) {
            const addAmt = tx.actualStockAmount !== undefined ? tx.actualStockAmount : tx.income;
            if (addAmt !== 0) {
              updMoStock = Math.max(0, updMoStock + addAmt);
              stockDrivers.push(tx);
            }
          }
        });

        const hasOutstandingTx = billingTxs.some(
          (tx) =>
            tx.description && (tx.description.includes("ค้างชำระ") || tx.description.includes("ค้างส่ง"))
        );

        if (!isTargetYear) {
          runningStockCarry += updMoStock;
        } else {
          baselineMonthsData[shortName] = idx <= curIdx ? baseMoStock : 0;
          updatedMonthsData[shortName] = idx <= curIdx ? updMoStock : 0;

          if (idx === curIdx) {
            baselineStockPrevAtTarget =
              stockPreviousYear +
              FISCAL_MONTHS.slice(0, curIdx).reduce((s, mo) => s + (baselineMonthsData[mo] || 0), 0);
            updatedStockPrevAtTarget =
              stockPreviousYear +
              FISCAL_MONTHS.slice(0, curIdx).reduce((s, mo) => s + (updatedMonthsData[mo] || 0), 0);
            baselineStockMonthAtTarget = baseMoStock;
            updatedStockMonthAtTarget = updMoStock;

            if (updMoStock !== baseMoStock) {
              const driver = stockDrivers[stockDrivers.length - 1];
              changesAtTarget.push({
                field: "stockMonthly",
                label: "ค่าหุ้นรายเดือน",
                before: baseMoStock,
                after: updMoStock,
                delta: updMoStock - baseMoStock,
                txDate: driver?.date,
                txDesc: driver?.description,
                ledgerMonth: driver?.month,
                isCarriedOver: driver?.isCarriedOverFromCutoff,
              });
            }
          }
        }

        // 2. Loan progression across prior years and up to curIdx in targetYear
        if (!isTargetYear || idx <= curIdx) {
          if (!initialLoanSeeded && isJoinedByIdx) {
            initialLoanSeeded = true;
            const calcInitialNormalRate = (amt: number) =>
              amt <= 10000
                ? 1000
                : amt <= 20000
                  ? 1500
                  : amt <= 30000
                    ? 2000
                    : amt <= 40000
                      ? 2200
                      : amt <= 50000
                        ? 2400
                        : amt <= 60000
                          ? 2600
                          : amt <= 70000
                            ? 2900
                            : amt <= 110000
                              ? 3000
                              : 3500;
            const calcInitialEmergencyRate = (amt: number) =>
              amt <= 5000 ? 1250 : amt <= 10000 ? 2500 : 5000;

            if ((m.loanBalanceOct > 0 || m.loanBalanceNov > 0) && runningNormalBalance === 0 && runningEmergencyBalance === 0) {
              if (m.loanBalanceOct > 0 && m.loanBalanceNov > 0) {
                runningNormalBalance = m.loanBalanceOct;
                runningNormalPayRate = m.loanNormalPay > 0 ? m.loanNormalPay : calcInitialNormalRate(m.loanBalanceOct);
                runningNormalCount = m.loanNormalCount || 1;
                runningEmergencyBalance = m.loanBalanceNov;
                runningEmergencyPayRate = m.loanEmergencyPay > 0 ? m.loanEmergencyPay : calcInitialEmergencyRate(m.loanBalanceNov);
                runningEmergencyCount = m.loanEmergencyCount || 1;
              } else if (m.loanBalanceOct > 0) {
                if (m.loanNormalPay > 0) {
                  runningNormalBalance = m.loanBalanceOct;
                  runningNormalPayRate = m.loanNormalPay;
                  runningNormalCount = m.loanNormalCount || 1;
                } else if (m.loanEmergencyPay > 0) {
                  runningEmergencyBalance = m.loanBalanceOct;
                  runningEmergencyPayRate = m.loanEmergencyPay;
                  runningEmergencyCount = m.loanEmergencyCount || 1;
                } else {
                  runningNormalBalance = m.loanBalanceOct;
                  runningNormalPayRate = calcInitialNormalRate(m.loanBalanceOct);
                  runningNormalCount = m.loanNormalCount || 1;
                }
              } else if (m.loanBalanceNov > 0) {
                runningEmergencyBalance = m.loanBalanceNov;
                runningEmergencyPayRate = m.loanEmergencyPay > 0 ? m.loanEmergencyPay : calcInitialEmergencyRate(m.loanBalanceNov);
                runningEmergencyCount = m.loanEmergencyCount || 1;
              }
            }
          }

          const loanTx = calendarTxs.find(
            (tx) => tx.description && (tx.description.includes("กู้") || tx.description.includes("ขอกู้"))
          );
          const repayTxs = billingTxs.filter(
            (tx) =>
              tx.txCategory === "loan_repay" ||
              tx.txCategory === "actual_payment" ||
              (tx.description && (tx.description.includes("ชำระหนี้") || tx.description.includes("ปิดหนี้")))
          );

          let hasLifeLoanThisMonth = false;

          if (loanTx) {
            const loanAmt = loanTx.loanAmount && loanTx.loanAmount > 0 ? loanTx.loanAmount : loanTx.expense;
            const isEmergency = loanTx.description.includes("ฉุกเฉิน");
            const isLifeLoan = loanTx.description.includes("เพื่อชีวิต");
            if (isLifeLoan) {
              hasLifeLoanThisMonth = true;
              runningNormalBalance += loanAmt;
            } else if (isEmergency) {
              runningEmergencyBalance = loanAmt;
              runningEmergencyPayRate = loanAmt <= 5000 ? 1250 : loanAmt <= 10000 ? 2500 : 5000;
              runningEmergencyCount = 1;
            } else {
              runningNormalBalance = loanAmt;
              runningNormalPayRate =
                loanAmt <= 10000
                  ? 1000
                  : loanAmt <= 20000
                    ? 1500
                    : loanAmt <= 30000
                      ? 2000
                      : loanAmt <= 40000
                        ? 2200
                        : loanAmt <= 50000
                          ? 2400
                          : loanAmt <= 60000
                            ? 2600
                            : loanAmt <= 70000
                              ? 2900
                              : loanAmt <= 110000
                                ? 3000
                                : 3500;
              runningNormalCount = 1;
            }
          } else {
            if (runningNormalBalance > 0) {
              if (!prevMonthHadLifeLoan) runningNormalCount += 1;
            } else {
              runningNormalCount = 0;
            }
            if (runningEmergencyBalance > 0) {
              if (!prevMonthHadLifeLoan) runningEmergencyCount += 1;
            } else {
              runningEmergencyCount = 0;
            }
          }

          const startNormal = runningNormalBalance;
          const startEmergency = runningEmergencyBalance;
          const startingTotal = startNormal + startEmergency;

          const basePayNormal = Math.min(runningNormalBalance, runningNormalPayRate);
          const basePayEmergency = Math.min(runningEmergencyBalance, runningEmergencyPayRate);
          const baseInterest = Math.round(startingTotal * 0.015 * 100) / 100;

          let updPayNormal = basePayNormal;
          let updPayEmergency = basePayEmergency;
          let updInterest = baseInterest;
          let customNormalRepay = 0;
          let customEmergencyRepay = 0;
          let repayDriver: ResolvedExpenseTx | undefined;

          repayTxs.forEach((repayTx) => {
            repayDriver = repayTx;
            if (repayTx.txCategory === "actual_payment") {
              if (repayTx.actualLoanNormalPay !== undefined) {
                updPayNormal = Math.min(runningNormalBalance, Math.max(0, repayTx.actualLoanNormalPay));
              }
              if (repayTx.actualLoanEmergencyPay !== undefined) {
                updPayEmergency = Math.min(
                  runningEmergencyBalance,
                  Math.max(0, repayTx.actualLoanEmergencyPay)
                );
              }
              if (repayTx.actualLoanInterest !== undefined) {
                updInterest = Math.max(0, repayTx.actualLoanInterest);
              }
            } else {
              const repayAmt = repayTx.income;
              if (repayTx.description.includes("ฉุกเฉิน")) {
                customEmergencyRepay += repayAmt;
              } else if (repayTx.description.includes("สามัญ")) {
                customNormalRepay += repayAmt;
              } else if (runningNormalBalance > 0) {
                customNormalRepay += repayAmt;
              } else {
                customEmergencyRepay += repayAmt;
              }
            }
          });

          if (customNormalRepay > 0) {
            updPayNormal = Math.min(runningNormalBalance, customNormalRepay);
          }
          if (customEmergencyRepay > 0) {
            updPayEmergency = Math.min(runningEmergencyBalance, customEmergencyRepay);
          }

          if (hasOutstandingTx) {
            updPayNormal = 0;
            updPayEmergency = 0;
            updInterest = 15;
            if (runningNormalBalance > 0 && !loanTx) {
              runningNormalCount = Math.max(0, runningNormalCount - 1);
            }
            if (runningEmergencyBalance > 0 && !loanTx) {
              runningEmergencyCount = Math.max(0, runningEmergencyCount - 1);
            }
          }

          if (isTargetYear && idx === curIdx) {
            baseLoanOctAtTarget = Math.max(0, startNormal - basePayNormal);
            baseLoanNovAtTarget = Math.max(0, startEmergency - basePayEmergency);
            baseNormalPayAtTarget = basePayNormal;
            baseEmergencyPayAtTarget = basePayEmergency;
            baseInterestAtTarget = baseInterest;

            updLoanOctAtTarget = Math.max(0, startNormal - updPayNormal);
            updLoanNovAtTarget = Math.max(0, startEmergency - updPayEmergency);
            updNormalPayAtTarget = updPayNormal;
            updEmergencyPayAtTarget = updPayEmergency;
            updInterestAtTarget = updInterest;

            if (updPayEmergency !== basePayEmergency) {
              changesAtTarget.push({
                field: "loanEmergencyPay",
                label: "ชำระกู้ฉุกเฉิน",
                before: basePayEmergency,
                after: updPayEmergency,
                delta: updPayEmergency - basePayEmergency,
                txDate: repayDriver?.date,
                txDesc: repayDriver?.description,
                ledgerMonth: repayDriver?.month,
                isCarriedOver: repayDriver?.isCarriedOverFromCutoff,
              });
            }
            if (updPayNormal !== basePayNormal) {
              changesAtTarget.push({
                field: "loanNormalPay",
                label: "ชำระกู้สามัญ",
                before: basePayNormal,
                after: updPayNormal,
                delta: updPayNormal - basePayNormal,
                txDate: repayDriver?.date,
                txDesc: repayDriver?.description,
                ledgerMonth: repayDriver?.month,
                isCarriedOver: repayDriver?.isCarriedOverFromCutoff,
              });
            }
            if (updInterest !== baseInterest) {
              changesAtTarget.push({
                field: "loanInterest",
                label: "ดอกเบี้ย",
                before: baseInterest,
                after: updInterest,
                delta: updInterest - baseInterest,
                txDate: repayDriver?.date,
                txDesc: repayDriver?.description,
                ledgerMonth: repayDriver?.month,
                isCarriedOver: repayDriver?.isCarriedOverFromCutoff,
              });
            }

            normalCountAtTarget = runningNormalCount;
            emergencyCountAtTarget = runningEmergencyCount;
            interestAccumAtTarget = runningInterestAccumulated + updInterest;
          }

          runningInterestAccumulated += updInterest;
          runningNormalBalance = Math.max(0, runningNormalBalance - updPayNormal);
          runningEmergencyBalance = Math.max(0, runningEmergencyBalance - updPayEmergency);
          prevMonthHadLifeLoan = hasLifeLoanThisMonth;
        }
      }
    }

    const isRegMonth = isRegistrationMonthAndYear(m.registerDate, targetFull, settings.fiscalYear);
    const feeVal = isRegMonth ? m.fee || 20 : 0;

    const baselineRowTotal =
      baselineStockMonthAtTarget +
      baseEmergencyPayAtTarget +
      baseNormalPayAtTarget +
      baseInterestAtTarget;
    const updatedRowTotal =
      updatedStockMonthAtTarget +
      updEmergencyPayAtTarget +
      updNormalPayAtTarget +
      updInterestAtTarget;

    if (updatedRowTotal !== baselineRowTotal) {
      const firstDriver = changesAtTarget[0];
      changesAtTarget.push({
        field: "total",
        label: "รวมเงินทั้งสิ้น",
        before: baselineRowTotal,
        after: updatedRowTotal,
        delta: updatedRowTotal - baselineRowTotal,
        txDate: firstDriver?.txDate,
        txDesc: firstDriver?.txDesc,
        ledgerMonth: firstDriver?.ledgerMonth,
        isCarriedOver: firstDriver?.isCarriedOver,
      });
    }

    const baselineTotalStock =
      stockPreviousYear +
      FISCAL_MONTHS.slice(0, curIdx + 1).reduce((s, mo) => s + (baselineMonthsData[mo] || 0), 0);
    const updatedTotalStock =
      stockPreviousYear +
      FISCAL_MONTHS.slice(0, curIdx + 1).reduce((s, mo) => s + (updatedMonthsData[mo] || 0), 0);

    return {
      ...m,
      fee: feeVal,
      stockPrevious: updatedStockPrevAtTarget,
      calculatedStockPrevious: updatedStockPrevAtTarget,
      baselineStockPrevious: baselineStockPrevAtTarget,
      stockMonthly: updatedStockMonthAtTarget,
      baselineStockMonthly: baselineStockMonthAtTarget,
      loanNormalPay: updNormalPayAtTarget,
      baselineLoanNormalPay: baseNormalPayAtTarget,
      loanEmergencyPay: updEmergencyPayAtTarget,
      baselineLoanEmergencyPay: baseEmergencyPayAtTarget,
      loanInterest: updInterestAtTarget,
      baselineLoanInterest: baseInterestAtTarget,
      loanBalanceOct: updLoanOctAtTarget,
      baselineLoanBalanceOct: baseLoanOctAtTarget,
      loanBalanceNov: updLoanNovAtTarget,
      baselineLoanBalanceNov: baseLoanNovAtTarget,
      interestAccumulated: interestAccumAtTarget,
      loanNormalCount: m.loanNormalCount !== undefined ? m.loanNormalCount : normalCountAtTarget,
      loanEmergencyCount: m.loanEmergencyCount !== undefined ? m.loanEmergencyCount : emergencyCountAtTarget,
      baselineRowTotal,
      updatedRowTotal,
      baselineMonthsData,
      updatedMonthsData,
      baselineTotalStock,
      updatedTotalStock,
      changes: changesAtTarget,
      hasChanges: changesAtTarget.length > 0,
    };
  });

  const baselineMembers: ComputedMemberMonth[] = computedList.map((cm) => ({
    ...cm,
    calculatedStockPrevious: cm.baselineStockPrevious,
    stockPrevious: cm.baselineStockPrevious,
    stockMonthly: cm.baselineStockMonthly,
    loanNormalPay: cm.baselineLoanNormalPay,
    loanEmergencyPay: cm.baselineLoanEmergencyPay,
    loanInterest: cm.baselineLoanInterest,
    loanBalanceOct: cm.baselineLoanBalanceOct,
    loanBalanceNov: cm.baselineLoanBalanceNov,
    updatedMonthsData: cm.baselineMonthsData,
    updatedTotalStock: cm.baselineTotalStock,
  }));

  const changedMembers = computedList.filter((cm) => cm.hasChanges);

  return {
    resolvedExpenses,
    baselineMembers,
    updatedMembers: computedList,
    changedMembers,
  };
}

function buildAutoReceiptsForFiscalRange(
  members: Member[],
  expenses: ExpenseTransaction[],
  settings: AppSettings,
  startFy: number,
  endFy: number
): ResolvedExpenseTx[] {
  const autoReceipts: ResolvedExpenseTx[] = [];
  const rawSchools = Array.from(
    new Set([
      ...ALL_SCHOOLS.filter((s) => s !== "กลุ่มโรงเรียนปราสาท"),
      ...members.map((m) => m.school).filter((s): s is string => Boolean(s) && s !== "กลุ่มโรงเรียนปราสาท"),
    ])
  );
  const seenSchoolShorts = new Set<string>();
  const schoolList = rawSchools.filter((s) => {
    const shortName = getSchoolShortName(s);
    if (seenSchoolShorts.has(shortName)) return false;
    seenSchoolShorts.add(shortName);
    return true;
  });

  for (let fy = startFy; fy <= endFy; fy++) {
    FULL_FISCAL_MONTHS.forEach((mName, mIdx) => {
      const isOct = mIdx === 0;
      const prevFy = isOct ? fy - 1 : fy;
      const prevMonth = isOct ? "กันยายน" : FULL_FISCAL_MONTHS[mIdx - 1];
      if (!prevMonth) return;

      const { resolvedExpenses, updatedMembers } = computeMonthlyMembers(
        members,
        expenses,
        { ...settings, fiscalYear: String(prevFy) },
        prevMonth
      );

      const hasManualGroupReceipts = resolvedExpenses.some(
        (tx) => tx.fiscalYear === fy && tx.month === mName && isGroupItemName(tx.description)
      );
      if (hasManualGroupReceipts) return;

      schoolList.forEach((school, sIdx) => {
        const schoolShort = getSchoolShortName(school);
        const schoolMembers = updatedMembers.filter(
          (m) => getSchoolShortName(m.school) === schoolShort
        );

        const checkoffMap = settings.schoolCheckoffs || {};

        const directPaymentTxs = resolvedExpenses.filter((tx) => {
          if (tx.effectiveBillingFiscalYear !== prevFy || tx.effectiveBillingMonth !== prevMonth) {
            return false;
          }
          if (isGroupItemName(tx.description)) return false;
          return Boolean(
            tx.txCategory === "actual_payment" ||
              tx.txCategory === "stock_adjust" ||
              tx.txCategory === "loan_repay" ||
              (tx.txCategory === "loan_borrow" && (tx.deductedBillingAmount || 0) > 0) ||
              (tx.description &&
                (tx.description.includes("เพิ่มหุ้นรายเดือน") ||
                  tx.description.includes("ชำระหนี้") ||
                  tx.description.includes("ปิดหนี้") ||
                  tx.description.includes("สมัครสมาชิกใหม่") ||
                  tx.description.includes("สมาชิกใหม่")))
          );
        });

        let netGroupReceipt = 0;

        schoolMembers.forEach((m) => {
          const memberDirectCash = directPaymentTxs
            .filter((tx) => doesTxMatchMember(tx, m))
            .reduce((sum, tx) => {
              if (tx.txCategory === "loan_borrow" && (tx.deductedBillingAmount || 0) > 0) {
                return sum + (tx.deductedBillingAmount || 0);
              }
              return sum + (tx.income || 0);
            }, 0);
          const memberNetDue = Math.max(0, m.updatedRowTotal - memberDirectCash);
          const st = checkoffMap[`${prevFy}__${prevMonth}__${m.memberId}`];
          if (st && !st.paid && !st.lifeLoan) return;
          netGroupReceipt += memberNetDue;
        });

        autoReceipts.push({
          id: `auto-receipt-${fy}-${mName}-${sIdx}` as unknown as number,
          date: formatThaiDate(`1 ${mName} ${getThaiYearSuffixForMonth(mName, String(fy))}`),
          description: `รับเงินจาก ${schoolShort}`,
          income: netGroupReceipt,
          expense: 0,
          month: mName,
          originalMonth: mName,
          effectiveBillingMonth: prevMonth,
          fiscalYear: fy,
          originalFiscalYear: fy,
          effectiveBillingFiscalYear: prevFy,
          isCarriedOverFromCutoff: false,
        });
      });
    });
  }

  return autoReceipts;
}

export function buildAutoReceiptsForAllMonths(
  members: Member[],
  expenses: ExpenseTransaction[],
  settings: AppSettings
): ResolvedExpenseTx[] {
  const targetFy = parseInt(settings.fiscalYear, 10) || 2569;
  return buildAutoReceiptsForFiscalRange(members, expenses, settings, targetFy, targetFy);
}

export function buildMonthlyLedgerSnapshot(
  expenses: ExpenseTransaction[],
  members: Member[],
  settings: AppSettings,
  selectedMonth: string,
  includeAutoReceipts: boolean = true
) {
  const targetFy = parseInt(settings.fiscalYear, 10) || 2569;
  const startFy = findEarliestFiscalYear(members, expenses, targetFy);

  const validExpenses = expenses.filter((tx) => {
    if (isOpeningTx(tx)) return true;
    if (tx.income !== 0 || tx.expense !== 0) return true;
    if (
      tx.description &&
      (tx.description.includes("ค้างชำระ") ||
        tx.description.includes("ค้างส่ง") ||
        tx.description.includes("เพื่อชีวิต"))
    ) {
      return true;
    }
    return isGroupItemName(tx.description);
  });

  const sortedExpenses = [...validExpenses].sort((a, b) => {
    if (isOpeningTx(a)) return -1;
    if (isOpeningTx(b)) return 1;
    const valA = parseTxDateToSortValue(a.date);
    const valB = parseTxDateToSortValue(b.date);
    if (valA !== valB) return valA - valB;
    return (a.id || 0) - (b.id || 0);
  });

  let lastKnownMonth = "ตุลาคม";
  let lastKnownFy = targetFy;
  const resolvedTxs: ResolvedExpenseTx[] = sortedExpenses.map((tx) => {
    const resolved = resolveTransactionEffectiveMonth(tx, settings, lastKnownMonth, lastKnownFy);
    if (FULL_FISCAL_MONTHS.includes(resolved.originalMonth)) {
      lastKnownMonth = resolved.originalMonth;
    }
    if (resolved.originalFiscalYear > 0) {
      lastKnownFy = resolved.originalFiscalYear;
    }
    const effectiveBillingMonth = tx.billingMonth
      ? getFullMonthName(tx.billingMonth)
      : resolved.originalMonth;
    const effectiveBillingFiscalYear =
      tx.billingMonth && resolved.originalMonth === "ตุลาคม" && effectiveBillingMonth === "กันยายน"
        ? resolved.originalFiscalYear - 1
        : resolved.originalFiscalYear;
    return {
      ...tx,
      month: resolved.month,
      originalMonth: resolved.originalMonth,
      effectiveBillingMonth,
      fiscalYear: resolved.fiscalYear,
      originalFiscalYear: resolved.originalFiscalYear,
      effectiveBillingFiscalYear,
      isCarriedOverFromCutoff: resolved.isCarriedOverFromCutoff,
      cutoffDateIso: resolved.cutoffDateIso,
    };
  });

  const autoReceipts = includeAutoReceipts
    ? buildAutoReceiptsForFiscalRange(members, expenses, settings, startFy, targetFy)
    : [];

  const combined = [...resolvedTxs, ...autoReceipts];

  // Merge identical descriptions within the same (fiscalYear, month) (except opening rows & individual member adjustments)
  const merged: ResolvedExpenseTx[] = [];
  combined.forEach((tx) => {
    if (isOpeningTx(tx) || tx.txCategory === "actual_payment") {
      merged.push({ ...tx });
      return;
    }
    const existing = merged.find(
      (m) =>
        m.fiscalYear === tx.fiscalYear &&
        m.month === tx.month &&
        m.description === tx.description &&
        !isOpeningTx(m) &&
        m.txCategory !== "actual_payment"
    );
    if (existing) {
      existing.income += tx.income;
      existing.expense += tx.expense;
      if ((!existing.date || existing.date === "-") && tx.date) {
        existing.date = tx.date;
      }
    } else {
      merged.push({ ...tx });
    }
  });

  // Sort chronologically across fiscal years & fiscal months so cumulative running balance flows accurately
  merged.sort((a, b) => {
    if (isOpeningTx(a)) return -1;
    if (isOpeningTx(b)) return 1;
    if (a.fiscalYear !== b.fiscalYear) return a.fiscalYear - b.fiscalYear;
    const idxA = FULL_FISCAL_MONTHS.indexOf(a.month);
    const idxB = FULL_FISCAL_MONTHS.indexOf(b.month);
    if (idxA !== idxB) return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    const valA = parseTxDateToSortValue(a.date);
    const valB = parseTxDateToSortValue(b.date);
    if (valA !== valB) return valA - valB;
    return (a.id || 0) - (b.id || 0);
  });

  let cumulative = 0;
  const processedAll = merged.map((tx, idx) => {
    if (idx === 0 && isOpeningTx(tx)) {
      cumulative = tx.income;
    } else if (idx === 0) {
      cumulative = tx.income - tx.expense;
    } else {
      cumulative = cumulative + tx.income - tx.expense;
    }
    return { ...tx, runningBalance: cumulative };
  });

  // Compute previous fiscal year carryover summary (prevFy = targetFy - 1)
  const prevFy = targetFy - 1;
  let openingBeforePrevYear = 0;
  for (let i = processedAll.length - 1; i >= 0; i--) {
    const tx = processedAll[i];
    if (isOpeningTx(tx) || (tx.fiscalYear > 0 && tx.fiscalYear < prevFy)) {
      openingBeforePrevYear = tx.runningBalance;
      break;
    }
  }
  const prevYearRows = processedAll.filter((tx) => !isOpeningTx(tx) && tx.fiscalYear === prevFy);
  const prevYearTotalIncome = prevYearRows.reduce((sum, tx) => sum + (tx.income || 0), 0);
  const prevYearTotalExpense = prevYearRows.reduce((sum, tx) => sum + (tx.expense || 0), 0);
  const endingBalanceToCarryOver =
    openingBeforePrevYear + prevYearTotalIncome - prevYearTotalExpense;
  const prevFiscalYearSummary: FiscalCarryoverSummary = {
    prevFiscalYear: prevFy,
    openingBeforePrevYear,
    prevYearTotalIncome,
    prevYearTotalExpense,
    endingBalanceToCarryOver,
    hasActivity: prevYearRows.length > 0 || openingBeforePrevYear !== 0,
    prevYearItems: prevYearRows.map((tx) => ({
      id: tx.id,
      date: tx.date || "-",
      month: tx.month,
      description: tx.description,
      income: tx.income || 0,
      expense: tx.expense || 0,
      balance: tx.runningBalance,
    })),
  };

  if (selectedMonth === "ทั้งหมด" || !includeAutoReceipts) {
    const yearRows =
      selectedMonth === "ทั้งหมด" && includeAutoReceipts
        ? processedAll.filter((tx) => isOpeningTx(tx) || tx.fiscalYear === targetFy)
        : processedAll;
    const finalYearBal = yearRows.length > 0 ? yearRows[yearRows.length - 1].runningBalance : 0;
    return {
      rows: yearRows.map((tx) => ({ ...tx, balance: tx.runningBalance })),
      openingBalance: processedAll.find((t) => isOpeningTx(t))?.income || 0,
      finalBalance: finalYearBal,
      prevFiscalYearSummary,
    };
  }

  const targetMonthFull = getFullMonthName(selectedMonth);
  const targetMonthIdx = FULL_FISCAL_MONTHS.indexOf(targetMonthFull);
  const targetTimeline = getFiscalTimelineIndex(targetFy, Math.max(0, targetMonthIdx));

  const selectedMonthTxs = processedAll.filter(
    (tx) => tx.fiscalYear === targetFy && tx.month === targetMonthFull && !isOpeningTx(tx)
  );

  let monthlyOpeningBalance = 0;
  for (let i = processedAll.length - 1; i >= 0; i--) {
    const tx = processedAll[i];
    if (isOpeningTx(tx)) {
      monthlyOpeningBalance = tx.runningBalance;
      break;
    }
    const txIdx = FULL_FISCAL_MONTHS.indexOf(tx.month);
    if (txIdx !== -1 && getFiscalTimelineIndex(tx.fiscalYear, txIdx) < targetTimeline) {
      monthlyOpeningBalance = tx.runningBalance;
      break;
    }
  }

  const prevMonthName = targetMonthIdx > 0 ? FULL_FISCAL_MONTHS[targetMonthIdx - 1] : "กันยายน";
  const openingDesc =
    targetMonthIdx === 0
      ? `ยอดยกมาจากเดือนกันยายน ปีงบประมาณ ${prevFy}`
      : `ยอดยกมาจากเดือน${prevMonthName}`;

  const virtualOpeningRow = {
    id: "monthly-opening" as unknown as number,
    date: formatThaiDate(
      `1 ${targetMonthFull} ${getThaiYearSuffixForMonth(targetMonthFull, settings.fiscalYear)}`
    ),
    description: openingDesc,
    income: monthlyOpeningBalance,
    expense: 0,
    balance: monthlyOpeningBalance,
    runningBalance: monthlyOpeningBalance,
    month: targetMonthFull,
    originalMonth: targetMonthFull,
    effectiveBillingMonth: targetMonthFull,
    fiscalYear: targetFy,
    originalFiscalYear: targetFy,
    effectiveBillingFiscalYear: targetFy,
    isCarriedOverFromCutoff: false,
  };

  let curBal = monthlyOpeningBalance;
  const processedMonth = selectedMonthTxs.map((tx) => {
    curBal = curBal + tx.income - tx.expense;
    return { ...tx, balance: curBal };
  });

  return {
    rows: [virtualOpeningRow, ...processedMonth],
    openingBalance: monthlyOpeningBalance,
    finalBalance: curBal,
    prevFiscalYearSummary,
  };
}

export function aggregateMembersBySchool(membersToAggregate: Member[]): Member[] {
  const schoolList = Array.from(
    new Set([
      ...ALL_SCHOOLS.filter((s) => s !== "กลุ่มโรงเรียนปราสาท"),
      ...membersToAggregate
        .map((m) => m.school)
        .filter((s): s is string => Boolean(s) && s !== "กลุ่มโรงเรียนปราสาท"),
    ])
  );

  return schoolList
    .map((school) => {
      const schoolMembers = membersToAggregate.filter((m) => m.school === school);
      if (schoolMembers.length === 0) return null;

      return {
        id: school as unknown as number,
        memberId: "",
        name: school,
        school,
        fee: schoolMembers.reduce((sum, m) => sum + (m.fee || 0), 0),
        stockPrevious: schoolMembers.reduce((sum, m) => sum + (m.stockPrevious || 0), 0),
        calculatedStockPrevious: schoolMembers.reduce(
          (sum, m) => sum + ((m as any).calculatedStockPrevious ?? m.stockPrevious ?? 0),
          0
        ),
        stockMonthly: schoolMembers.reduce((sum, m) => sum + (m.stockMonthly || 0), 0),
        loanEmergencyPay: schoolMembers.reduce((sum, m) => sum + (m.loanEmergencyPay || 0), 0),
        loanNormalPay: schoolMembers.reduce((sum, m) => sum + (m.loanNormalPay || 0), 0),
        loanInterest: schoolMembers.reduce((sum, m) => sum + (m.loanInterest || 0), 0),
        loanBalanceOct: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceOct || 0), 0),
        loanBalanceNov: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceNov || 0), 0),
        loanBalanceJun: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceJun || 0), 0),
        loanBalanceJul: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceJul || 0), 0),
        interestAccumulated: schoolMembers.reduce((sum, m) => sum + (m.interestAccumulated || 0), 0),
        loanNormalCount: schoolMembers.find((m) => (m.loanNormalPay || 0) > 0)?.loanNormalCount,
        loanEmergencyCount: schoolMembers.find((m) => (m.loanEmergencyPay || 0) > 0)?.loanEmergencyCount,
        stockMonths: schoolMembers.reduce((acc, m) => {
          const map = (m as any).updatedMonthsData || m.stockMonths;
          if (map) {
            Object.keys(map).forEach((k) => {
              acc[k] = (acc[k] || 0) + (map[k] || 0);
            });
          }
          return acc;
        }, {} as Record<string, number>),
        registerDate: "",
        birthDate: "",
      } as Member;
    })
    .filter(Boolean) as Member[];
}

export interface LoanEligibilityResult {
  canBorrow: boolean;
  maxLoanAmount: number;
  memberTotalStock: number;
  durationMonths: number | null;
  matchedRule: LoanRule | null;
  hasRulesConfigured: boolean;
  monthlyInstallment: number;
  reason?: string;
}

export function evaluateMemberLoanEligibility(
  member: Member,
  memberTotalStock: number,
  loanType: "normal" | "emergency",
  loanRules: LoanRule[] | undefined,
  txDateStr?: string
): LoanEligibilityResult {
  const safeStock = Math.max(0, Math.round(memberTotalStock || 0));

  let durationMonths: number | null = null;
  if (member.registerDate) {
    const reg = parseDateParts(member.registerDate);
    const ref = txDateStr ? parseDateParts(txDateStr) : null;
    const now = new Date();
    const txYear = ref ? ref.gregorianYear : now.getFullYear();
    const txMonth = ref ? ref.month : now.getMonth() + 1;
    const txDay = ref ? ref.day : now.getDate();
    if (reg) {
      const diff = (txYear - reg.gregorianYear) * 12 + (txMonth - reg.month) + (txDay >= reg.day ? 0 : -1);
      durationMonths = Math.max(0, diff);
    }
  }

  if (member.school === "ศูนย์วิชาการกลุ่ม") {
    return {
      canBorrow: false,
      maxLoanAmount: 0,
      memberTotalStock: safeStock,
      durationMonths,
      matchedRule: null,
      hasRulesConfigured: (loanRules || []).some((r) => r.type === loanType),
      monthlyInstallment: 0,
      reason: "สมาชิกสังกัดศูนย์วิชาการกลุ่ม ไม่สามารถยื่นกู้ได้",
    };
  }

  const typeRules = (loanRules || []).filter((r) => r.type === loanType);
  if (typeRules.length === 0) {
    return {
      canBorrow: safeStock > 0,
      maxLoanAmount: safeStock,
      memberTotalStock: safeStock,
      durationMonths,
      matchedRule: null,
      hasRulesConfigured: false,
      monthlyInstallment: 0,
      reason:
        safeStock > 0
          ? "ยังไม่ได้ตั้งค่าระเบียบเงินกู้ประเภทนี้ (อ้างอิงเบื้องต้นไม่เกินมูลค่าหุ้นสะสม)"
          : "ยังไม่มีหุ้นสะสมและยังไม่ได้ตั้งค่าระเบียบเงินกู้ประเภทนี้",
    };
  }

  const stockMatched = typeRules.filter(
    (r) => safeStock >= (r.minStock || 0) && (r.maxStock === null || safeStock <= r.maxStock)
  );
  const eligibleRules = stockMatched.filter(
    (r) => durationMonths === null || durationMonths >= (r.minDurationMonths || 0)
  );

  if (eligibleRules.length > 0) {
    let bestRule = eligibleRules[0];
    let bestMax = bestRule.maxLoanAmount === 0 ? safeStock : bestRule.maxLoanAmount;
    for (const r of eligibleRules) {
      const candidateMax = r.maxLoanAmount === 0 ? safeStock : r.maxLoanAmount;
      if (candidateMax > bestMax) {
        bestMax = candidateMax;
        bestRule = r;
      }
    }
    return {
      canBorrow: bestMax > 0,
      maxLoanAmount: bestMax,
      memberTotalStock: safeStock,
      durationMonths,
      matchedRule: bestRule,
      hasRulesConfigured: true,
      monthlyInstallment: bestRule.monthlyInstallment || 0,
      reason: bestMax > 0 ? undefined : "วงเงินกู้ตามเกณฑ์เท่ากับ 0 บาท",
    };
  }

  if (stockMatched.length > 0) {
    const minDuration = Math.min(...stockMatched.map((r) => r.minDurationMonths || 0));
    return {
      canBorrow: false,
      maxLoanAmount: 0,
      memberTotalStock: safeStock,
      durationMonths,
      matchedRule: null,
      hasRulesConfigured: true,
      monthlyInstallment: 0,
      reason: `อายุสมาชิกปัจจุบัน ${durationMonths ?? 0} เดือน ยังไม่ครบเกณฑ์ขั้นต่ำ ${minDuration} เดือนตามระเบียบ`,
    };
  }

  const minStockReq = Math.min(...typeRules.map((r) => r.minStock || 0));
  return {
    canBorrow: false,
    maxLoanAmount: 0,
    memberTotalStock: safeStock,
    durationMonths,
    matchedRule: null,
    hasRulesConfigured: true,
    monthlyInstallment: 0,
    reason:
      safeStock < minStockReq
        ? `หุ้นสะสม ${formatNum(safeStock, 0)} บาท ยังไม่ถึงเกณฑ์ขั้นต่ำ ${formatNum(minStockReq, 0)} บาท ตามระเบียบ`
        : `หุ้นสะสม ${formatNum(safeStock, 0)} บาท ไม่อยู่ในช่วงเกณฑ์ของระเบียบเงินกู้ที่กำหนด`,
  };
}

