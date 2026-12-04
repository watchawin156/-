import React, { useState, useEffect, useRef, useMemo } from "react";
import { Member, ExpenseTransaction, AppSettings, OperatingTransaction } from "../types";
import {
  formatNum,
  thaiBahtText,
  getMemberStockBreakdown,
  FISCAL_MONTHS,
  getShortMonthName,
  getFullMonthName,
  formatThaiDate,
  parseDateParts,
  toIsoDateString,
  getMeetingCutoffIso,
  getUniformSchoolRowCount,
} from "../utils";
import {
  computeMonthlyMembers,
  buildMonthlyLedgerSnapshot,
  aggregateMembersBySchool,
  ComputedMemberMonth,
  evaluateMemberLoanEligibility,
  getSchoolShortName,
  doesTxMatchMember,
} from "../accountingEngine";
import { PDFDocument1 } from "./PDF";
import { ManualDateInput, getTodayManualThaiDate } from "./ManualDateInput";
import { CustomSelect } from "./CustomSelect";
import type { HeaderPrintConfig, HeaderSearchConfig } from "../App";
import {
  Plus,
  X,
  Search,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  FileText,
  Coins,
  Landmark,
  History,
  CheckCircle2,
  Building2,
  Zap,
  ShieldCheck,
  Briefcase,
  User,
  Paperclip,
  Trash2,
  Clock,
} from "lucide-react";

export const isOpeningTx = (tx: any) => tx.id === 1 && (tx.date === "ยอดยกมา" || (tx.description && tx.description.includes("ยอดยกมา")));

const parseTxDateToSortValue = (dateStr: string): number => {
  if (!dateStr || dateStr === "-" || dateStr === "สมาชิกใหม่") {
    return 0;
  }
  const parsed = parseDateParts(dateStr);
  if (parsed) {
    return parsed.gregorianYear * 10000 + parsed.month * 100 + parsed.day;
  }
  return 0;
};

const getDayNum = (dateStr: string): number => {
  if (!dateStr || dateStr === "-" || dateStr === "สมาชิกใหม่") return 0;
  const parsed = parseDateParts(dateStr);
  return parsed ? parsed.day : 0;
};

const resolveTxsWithPriority = (txs: any[]) => {
  const baseSorted = [...txs].sort((a, b) => {
    const valA = parseTxDateToSortValue(a.date);
    const valB = parseTxDateToSortValue(b.date);
    if (valA !== valB) return valA - valB;
    return (a.id || 0) - (b.id || 0);
  });

  let currentCategoryPriority = 10;
  
  return baseSorted.map((tx) => {
    const desc = tx.description || "";
    let priority = 10;
    
    const isOpening = tx.id === 1 || desc.includes("ยอดยกมา") || desc.includes("ยอดยกมาจากเดือนก่อน");
    
    if (isOpening) {
      priority = 1;
    } else if (desc.startsWith("รับเงินจาก") || desc.includes("รับเงินจาก") ||
               desc.includes("สมัครสมาชิก") || desc.includes("สมัครใหม่") || desc.includes("สมาชิกใหม่") || desc.includes("จำนวนหุ้น")) {
      priority = 2;
    } else if (desc.startsWith("กู้เพื่อชีวิต") || desc.startsWith("เพื่อชีวิต") || (desc.includes("เพื่อชีวิต") && !desc.includes("ค้าง"))) {
      priority = 3;
      currentCategoryPriority = 3;
    } else if (desc.startsWith("กู้สามัญ") || desc.startsWith("ยื่นกู้สามัญ") || (desc.includes("กู้สามัญ") && !desc.includes("ค้าง"))) {
      priority = 4;
      currentCategoryPriority = 4;
    } else if (desc.startsWith("กู้ฉุกเฉิน") || desc.startsWith("ยื่นกู้ฉุกเฉิน") || (desc.includes("กู้ฉุกเฉิน") && !desc.includes("ค้าง"))) {
      priority = 5;
      currentCategoryPriority = 5;
    } else if (desc.includes("ชำระหนี้")) {
      priority = 6;
      currentCategoryPriority = 6;
    } else if (desc.includes("ลาออก")) {
      priority = 7;
      currentCategoryPriority = 7;
    } else if (desc.includes("จ่ายค่าธรรมเนียม") || desc.includes("ทุนดำเนินการ")) {
      priority = 99;
    } else if (desc.includes("ปัดขึ้น") || desc.includes("เศษสตางค์")) {
      priority = 9;
    } else if (/^\d+\./.test(desc.trim())) {
      if (currentCategoryPriority === 3 || currentCategoryPriority === 4 || currentCategoryPriority === 5) {
        priority = currentCategoryPriority;
      } else {
        priority = 10;
      }
    } else {
      priority = 10;
    }
    
    return { ...tx, resolvedPriority: priority };
  });
};

const areDatesSame = (dateStrA: string, dateStrB: string): boolean => {
  if (!dateStrA || !dateStrB) return false;
  if (dateStrA === dateStrB) return true;
  const valA = parseTxDateToSortValue(dateStrA);
  const valB = parseTxDateToSortValue(dateStrB);
  return valA !== 0 && valB !== 0 && valA === valB;
};

const isMemberActiveInFiscalMonthAndYear = (member: Member, targetMonthStr: string, targetFiscalYearStr: string): boolean => {
  if (targetMonthStr === "ทั้งหมด") return true;
  if (!member.registerDate) return true;

  let regYearGregorian = 0;
  let regMonth = 0;

  if (member.registerDate.includes("-")) {
    const parts = member.registerDate.split("-");
    if (parts.length === 3) {
      regYearGregorian = parseInt(parts[0], 10);
      regMonth = parseInt(parts[1], 10);
    }
  } else if (member.registerDate.includes("/")) {
    const parts = member.registerDate.split("/");
    if (parts.length === 3) {
      regYearGregorian = parseInt(parts[2], 10);
      if (regYearGregorian > 2500) regYearGregorian -= 543;
      regMonth = parseInt(parts[1], 10);
    }
  }

  if (!regYearGregorian || !regMonth || isNaN(regYearGregorian) || isNaN(regMonth)) return true;

  const thYear = regYearGregorian + 543;
  let regFiscalYear = thYear;
  let regFiscalMonthIndex = 0;

  if (regMonth >= 10) {
    regFiscalYear = thYear + 1;
    regFiscalMonthIndex = regMonth - 10;
  } else {
    regFiscalYear = thYear;
    regFiscalMonthIndex = regMonth + 2;
  }

  const targetFiscalYear = parseInt(targetFiscalYearStr, 10);
  const fiscalMonthsList = [
    "ตุลาคม", "พฤศจิกายน", "ธันวาคม", "มกราคม", "กุมภาพันธ์", "มีนาคม",
    "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน"
  ];
  const targetFiscalMonthIndex = fiscalMonthsList.indexOf(targetMonthStr);

  if (isNaN(targetFiscalYear) || targetFiscalMonthIndex === -1) return true;

  if (regFiscalYear < targetFiscalYear) return true;
  if (regFiscalYear === targetFiscalYear) {
    return regFiscalMonthIndex <= targetFiscalMonthIndex;
  }
  return false;
};

const isRegistrationMonthAndYear = (registerDate: string | undefined, selectedMonthName: string, fiscalYearStr: string): boolean => {
  if (!registerDate) return false;
  const parsed = parseDateParts(registerDate);
  if (!parsed) return false;

  const targetFiscalYear = parseInt(fiscalYearStr, 10);
  const thMonthsFull = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
  ];
  const targetMonthIdx = thMonthsFull.indexOf(selectedMonthName);
  if (isNaN(targetFiscalYear) || targetMonthIdx === -1) return false;

  const regFiscalYear = parsed.month >= 10 ? parsed.beYear + 1 : parsed.beYear;
  return regFiscalYear === targetFiscalYear && (parsed.month - 1) === targetMonthIdx;
};

interface IncomeExpenseProps {
  expenses: ExpenseTransaction[];
  setExpenses: (tx: ExpenseTransaction[]) => void;
  bankTransactions: ExpenseTransaction[];
  setBankTransactions: (tx: ExpenseTransaction[]) => void;
  members: Member[];
  setMembers: (m: Member[]) => void;
  settings: AppSettings;
  setSettings: (s: AppSettings) => void;
  logAction: (action: string, details: string) => void;
  op2567p1?: OperatingTransaction[];
  setOp2567p1?: (tx: OperatingTransaction[]) => void;
  buildAllMonthPdf?: (monthOverride?: string) => React.ReactElement;
  buildMeetingPackPdf?: (monthOverride?: string) => React.ReactElement;
  buildUpdatedPackPdf?: (monthOverride?: string) => React.ReactElement;
  activeDocTab?: "ledger" | "billing" | "monthly_shares" | "bank_account";
  setActiveDocTab?: (tab: "ledger" | "billing" | "monthly_shares" | "bank_account") => void;
  registerHeaderPrint?: (config: HeaderPrintConfig | null) => void;
  registerHeaderSearch?: (config: HeaderSearchConfig | null) => void;
}

export default function IncomeExpense({
  expenses: ledgerExpenses,
  setExpenses: setLedgerExpenses,
  bankTransactions,
  setBankTransactions,
  members,
  setMembers,
  settings,
  setSettings,
  logAction,
  op2567p1,
  setOp2567p1,
  buildAllMonthPdf,
  buildMeetingPackPdf,
  buildUpdatedPackPdf,
  activeDocTab,
  setActiveDocTab,
  registerHeaderPrint,
  registerHeaderSearch,
}: IncomeExpenseProps) {
  const [isClient, setIsClient] = useState(false);
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState("");
  const [highlightedJumpKey, setHighlightedJumpKey] = useState<string | null>(null);
  const quickSearchInputRef = useRef<HTMLInputElement>(null);
  const quickSearchContainerRef = useRef<HTMLDivElement>(null);
  const [schoolCheckoffModal, setSchoolCheckoffModal] = useState<{
    schoolName: string;
    receiptTitle: string;
    receiptDate: string;
    billingMonth: string;
    billingFy: string;
  } | null>(null);
  const [schoolCheckoffs, setSchoolCheckoffs] = useState<Record<string, { paid: boolean; lifeLoan: boolean }>>(() => {
    if (settings.schoolCheckoffs) return settings.schoolCheckoffs;
    try {
      const saved = localStorage.getItem("prasat_v3_school_checkoffs");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [draftCheckoffs, setDraftCheckoffs] = useState<Record<string, { paid: boolean; lifeLoan: boolean }>>({});
  const [ledgerContextMenu, setLedgerContextMenu] = useState<{
    x: number;
    y: number;
    id: number;
    isBank: boolean;
    description: string;
    amountText: string;
  } | null>(null);

  useEffect(() => {
    if (!ledgerContextMenu) return;
    const closeMenu = () => setLedgerContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLedgerContextMenu(null);
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("keydown", onKey);
    };
  }, [ledgerContextMenu]);

  const [schoolAttachments, setSchoolAttachments] = useState<Record<string, { name: string; dataUrl: string }>>(() => {
    try {
      const saved = localStorage.getItem("prasat_v3_school_attachments");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const groupHoverTimeoutRef = useRef<number | null>(null);
  const attachFileInputRef = useRef<HTMLInputElement>(null);
  const memberAttachInputRef = useRef<HTMLInputElement>(null);
  const [pendingMemberAttachKey, setPendingMemberAttachKey] = useState<string | null>(null);

  const handleGroupMouseEnter = () => {
    if (groupHoverTimeoutRef.current !== null) {
      window.clearTimeout(groupHoverTimeoutRef.current);
      groupHoverTimeoutRef.current = null;
    }
    setIsGroupExpanded(true);
  };

  const handleGroupMouseLeave = () => {
    if (schoolCheckoffModal) return;
    if (groupHoverTimeoutRef.current !== null) {
      window.clearTimeout(groupHoverTimeoutRef.current);
    }
    groupHoverTimeoutRef.current = window.setTimeout(() => {
      setIsGroupExpanded(false);
      groupHoverTimeoutRef.current = null;
    }, 120);
  };
  const [txFormMode, setTxFormMode] = useState<"smart" | "legacy">("smart");
  const [smartSearchText, setSmartSearchText] = useState("");
  const [showSmartSuggestions, setShowSmartSuggestions] = useState(false);
  const [smartSelectedMember, setSmartSelectedMember] = useState<Member | null>(null);
  const [smartStockAmount, setSmartStockAmount] = useState<string>("");
  const [smartLoanNormalBorrow, setSmartLoanNormalBorrow] = useState<string>("");
  const [smartLoanEmergencyBorrow, setSmartLoanEmergencyBorrow] = useState<string>("");
  const [smartLoanNormalRepay, setSmartLoanNormalRepay] = useState<string>("");
  const [smartLoanEmergencyRepay, setSmartLoanEmergencyRepay] = useState<string>("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalGroup, setModalGroup] = useState<"record" | "borrow" | "payoff" | null>(null);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [isResignMemberModalOpen, setIsResignMemberModalOpen] = useState(false);
  const [showExtendedFab, setShowExtendedFab] = useState(false);
  const [showMainFabMenu, setShowMainFabMenu] = useState(false);
  const [fabTimer, setFabTimer] = useState<NodeJS.Timeout | null>(null);
  const [isGroupExpanded, setIsGroupExpanded] = useState(true);
  const [internalActiveTab, setInternalActiveTab] = useState<"ledger" | "billing" | "monthly_shares" | "bank_account">("ledger");
  const activeTab = activeDocTab ?? internalActiveTab;
  void (setActiveDocTab ?? setInternalActiveTab);
  const [showHistoryDiff, setShowHistoryDiff] = useState(false);
  const [sheetVersion, setSheetVersion] = useState<"updated" | "baseline">("updated");
  const [editingLedgerTx, setEditingLedgerTx] = useState<{
    id: number;
    isBank: boolean;
    date: string;
    description: string;
    income: string;
    expense: string;
  } | null>(null);

  // Actual payment adjustment fields (Single Source of Truth -> Billing & Shares sync)
  const [actualStockInput, setActualStockInput] = useState<string>("");
  const [actualNormalPayInput, setActualNormalPayInput] = useState<string>("");
  const [actualEmergencyPayInput, setActualEmergencyPayInput] = useState<string>("");
  const [actualInterestInput, setActualInterestInput] = useState<string>("");
  const [actualPaymentNote, setActualPaymentNote] = useState<string>("");

  const expenses = activeTab === "bank_account" ? bankTransactions : ledgerExpenses;
  const setExpenses = activeTab === "bank_account" ? setBankTransactions : setLedgerExpenses;

  const allSchools = Array.from(new Set([
    "กลุ่มโรงเรียนปราสาท",
    "โรงเรียนนิคมสร้างตนเอง 1",
    "โรงเรียนนิคมสร้างตนเอง 2",
    "โรงเรียนบ้านปราสาททอง",
    "โรงเรียนบ้านละหอกตะแบง",
    "โรงเรียนบ้านนิคมพัฒนาสายตรี 2",
    "โรงเรียนบ้านโคกระเหย",
    "โรงเรียนบ้านสายโท 1",
    "สมาชิกสมทบ",
    ...members.map(m => m.school).filter(Boolean)
  ]));

  const aggregatedBySchool = (membersToAggregate: Member[]) => {
    return allSchools.filter(s => s !== "กลุ่มโรงเรียนปราสาท").map(school => {
      const schoolMembers = membersToAggregate.filter(m => m.school === school);
      if (schoolMembers.length === 0) return null;
      
      return {
        id: school as unknown as number,
        memberId: "",
        name: school,
        school: school,
        fee: schoolMembers.reduce((sum, m) => sum + (m.fee || 0), 0),
        stockPrevious: schoolMembers.reduce((sum, m) => sum + (m.stockPrevious || 0), 0),
        calculatedStockPrevious: schoolMembers.reduce((sum, m) => sum + ((m as any).calculatedStockPrevious || m.stockPrevious || 0), 0),
        stockMonthly: schoolMembers.reduce((sum, m) => sum + (m.stockMonthly || 0), 0),
        loanEmergencyPay: schoolMembers.reduce((sum, m) => sum + (m.loanEmergencyPay || 0), 0),
        loanNormalPay: schoolMembers.reduce((sum, m) => sum + (m.loanNormalPay || 0), 0),
        loanInterest: schoolMembers.reduce((sum, m) => sum + (m.loanInterest || 0), 0),
        loanBalanceOct: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceOct || 0), 0),
        loanBalanceNov: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceNov || 0), 0),
        loanBalanceJun: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceJun || 0), 0),
        loanBalanceJul: schoolMembers.reduce((sum, m) => sum + (m.loanBalanceJul || 0), 0),
        interestAccumulated: schoolMembers.reduce((sum, m) => sum + (m.interestAccumulated || 0), 0),
        loanNormalCount: schoolMembers.find(m => (m.loanNormalPay || 0) > 0)?.loanNormalCount,
        loanEmergencyCount: schoolMembers.find(m => (m.loanEmergencyPay || 0) > 0)?.loanEmergencyCount,
        stockMonths: schoolMembers.reduce((acc, m) => {
          if (m.stockMonths) {
            Object.keys(m.stockMonths).forEach(k => {
              acc[k] = (acc[k] || 0) + (m.stockMonths![k] || 0);
            });
          }
          return acc;
        }, {} as Record<string, number>),
        registerDate: "",
        birthDate: ""
      } as Member;
    }).filter(Boolean) as Member[];
  };

  function getPreviousThaiMonth(currentMonth: string): string {
    const thMonths = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    const idx = thMonths.indexOf(currentMonth);
    if (idx === -1) {
      const shortMonths = [
        "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
        "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
      ];
      const sIdx = shortMonths.indexOf(currentMonth);
      if (sIdx !== -1) {
        const prevIdx = (sIdx - 1 + 12) % 12;
        return shortMonths[prevIdx];
      }
      return "ก่อนหน้า";
    }
    const prevIdx = (idx - 1 + 12) % 12;
    return thMonths[prevIdx];
  }

  function getThaiCurrentMonth(): string {
    const thMonths = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    return thMonths[new Date().getMonth()];
  }

  function getThaiYearSuffixForMonth(monthName: string): string {
    const fiscalYear = parseInt(settings.fiscalYear) || 2567;
    const isOctNovDec = ["ตุลาคม", "พฤศจิกายน", "ธันวาคม", "ต.ค.", "พ.ย.", "ธ.ค."].some(m => monthName.includes(m));
    const targetYear = isOctNovDec ? fiscalYear - 1 : fiscalYear;
    return (targetYear % 100).toString().padStart(2, "0");
  }



  // Month filtering synced directly with global top-bar month selector (settings.monthName)
  const selectedMonth = getFullMonthName(settings.monthName || getThaiCurrentMonth());
  const setSelectedMonth = (nextMonth: string) => {
    const full = getFullMonthName(nextMonth);
    if (full && full !== settings.monthName) {
      setSettings({ ...settings, monthName: full });
    }
  };
  const months = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
  ];
  const fiscalMonths = [
    "ตุลาคม", "พฤศจิกายน", "ธันวาคม", "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน"
  ];

  // New general transaction states
  const fiscalStartYear = parseInt(settings.fiscalYear) - 544;
  const minFiscalDate = `${fiscalStartYear}-10-01`;
  const maxFiscalDate = `${fiscalStartYear + 1}-09-30`;

  const [newMemberRegisterDate, setNewMemberRegisterDate] = useState(() => getTodayManualThaiDate());

  useEffect(() => {
    if (!isAddMemberModalOpen) return;
    const today = new Date();
    const todayIso = toIsoDateString(today);
    const activeMonth = selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth;
    const meetingKey = `${settings.fiscalYear}-${getShortMonthName(activeMonth)}`;
    const cutoffStr = settings.meetingDates?.[meetingKey];
    const cutoffIso = cutoffStr ? toIsoDateString(cutoffStr) : "";

    if (cutoffIso && todayIso > cutoffIso && todayIso.slice(0, 7) === cutoffIso.slice(0, 7)) {
      const nextMonthFirst = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      setNewMemberRegisterDate(`1/${String(nextMonthFirst.getMonth() + 1).padStart(2, "0")}/${nextMonthFirst.getFullYear() + 543}`);
    } else {
      setNewMemberRegisterDate(getTodayManualThaiDate());
    }
  }, [isAddMemberModalOpen, selectedMonth, settings.fiscalYear, settings.monthName, settings.meetingDates]);

  const [newDate, setNewDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    const current = `${year}-${month}-${day}`;
    if (current >= minFiscalDate && current <= maxFiscalDate) {
      return current;
    }
    return minFiscalDate;
  });

  useEffect(() => {
    if (newDate < minFiscalDate || newDate > maxFiscalDate) {
      setNewDate(minFiscalDate);
    }
  }, [settings.fiscalYear, minFiscalDate, maxFiscalDate]);

  useEffect(() => {
    if (selectedMonth !== "ทั้งหมด") {
      const monthIdx = months.indexOf(selectedMonth);
      if (monthIdx !== -1) {
        const today = new Date();
        const year = today.getFullYear();
        // If fiscal month is Oct, Nov, Dec, it might be previous year compared to Jan-Sep. But let's just use current year.
        let targetYear = year;
        if (monthIdx >= 9 && today.getMonth() < 9) {
            // Selected Oct-Dec but we are in Jan-Sep, it means previous year
            targetYear = year - 1;
        } else if (monthIdx < 9 && today.getMonth() >= 9) {
            // Selected Jan-Sep but we are in Oct-Dec, it means next year
            targetYear = year + 1;
        }
        const mStr = String(monthIdx + 1).padStart(2, "0");
        setNewDate(`${targetYear}-${mStr}-01`);
      }
    }
  }, [selectedMonth]);
  const [newDescCategory, setNewDescCategory] = useState("ยื่นกู้สามัญ");
  const [loanType, setLoanType] = useState<"กู้สามัญ" | "กู้ฉุกเฉิน" | "เพื่อชีวิต">("กู้สามัญ");
  const [memberAction, setMemberAction] = useState<"สมัครสมาชิก" | "ลาออก">("สมัครสมาชิก");
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newInc, setNewInc] = useState(0);
  const [newExp, setNewExp] = useState(0);
  const [bankTxAmount, setBankTxAmount] = useState<string>("");
  const [newLoanAmount, setNewLoanAmount] = useState<number>(0);
  const [isMonthlyRollover, setIsMonthlyRollover] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [deductCurrentMonthBill, setDeductCurrentMonthBill] = useState<boolean>(true);
  const [negativeConfirmInput, setNegativeConfirmInput] = useState<string>("");

  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberId, setNewMemberId] = useState("");
  const [newMemberSchool, setNewMemberSchool] = useState("");
  const [newMemberEmploymentType, setNewMemberEmploymentType] = useState<string>("ข้าราชการ");
  const [newMemberInitialStock, setNewMemberInitialStock] = useState<number>(0);
  const [newMemberBirthDate, setNewMemberBirthDate] = useState("");
  const [isNewExpEditable, setIsNewExpEditable] = useState(false);
  const [isNewIncEditable, setIsNewIncEditable] = useState(false);
  const [receiveType, setReceiveType] = useState<"repay" | "bank_interest" | "general">("repay");
  const [loanRepayType, setLoanRepayType] = useState<"กู้สามัญ" | "กู้ฉุกเฉิน" | "ทั้งกู้สามัญและกู้ฉุกเฉิน">("กู้สามัญ");

  const [resignSchool, setResignSchool] = useState("");
  const [resignMemberId, setResignMemberId] = useState("");
  const [isResignProcessModalOpen, setIsResignProcessModalOpen] = useState(false);
  const [resignConfirmInput, setResignConfirmInput] = useState("");
  const [resignDividendPercent, setResignDividendPercent] = useState<number>(5);
  const [resignOtherExpenses, setResignOtherExpenses] = useState<number>(0);

  const generateNextMemberId = (): string => {
    const activeIds = members.map(m => parseInt(m.memberId, 10)).filter(id => !isNaN(id));
    
    // Get resigned IDs
    let resignedIds: number[] = [];
    try {
      const savedResigned = localStorage.getItem("prasat_v3_resigned_records");
      if (savedResigned) {
        const records = JSON.parse(savedResigned);
        resignedIds = records.map((r: any) => parseInt(r.memberId, 10)).filter((id: number) => !isNaN(id));
      }
    } catch (e) { }

    const availableResignedIds = resignedIds.filter(id => !activeIds.includes(id));
    if (availableResignedIds.length > 0) {
      const minResignedId = Math.min(...availableResignedIds);
      return minResignedId.toString().padStart(3, '0');
    }
    const maxActiveId = activeIds.length > 0 ? Math.max(...activeIds) : 0;
    return (maxActiveId + 1).toString().padStart(3, '0');
  };

  const determineNewMemberId = (name: string): string => {
    const activeIds = members.map(m => parseInt(m.memberId, 10)).filter(id => !isNaN(id));
    let resignedIds: number[] = [];
    let matchedId: string | null = null;
    
    try {
      const savedResigned = localStorage.getItem("prasat_v3_resigned_records");
      if (savedResigned) {
        const records = JSON.parse(savedResigned);
        resignedIds = records.map((r: any) => parseInt(r.memberId, 10)).filter((id: number) => !isNaN(id));
        
        const matched = records.find((r: any) => r.name.trim() === name.trim());
        if (matched && matched.memberId) {
          matchedId = matched.memberId;
        }
      }
    } catch (e) { }

    if (matchedId) {
      return matchedId;
    }

    // New member: run number sequentially from existing ones (highest used ID + 1)
    const maxId = Math.max(0, ...activeIds, ...resignedIds);
    return (maxId + 1).toString().padStart(3, '0');
  };

  useEffect(() => {
    if (newMemberName.trim().length > 2) {
      const savedResigned = localStorage.getItem("prasat_v3_resigned_records");
      if (savedResigned) {
        try {
          const records = JSON.parse(savedResigned);
          const matched = records.find((r: any) => r.name === newMemberName.trim());
          if (matched && matched.memberId && !newMemberId) {
            setNewMemberId(matched.memberId);
          }
        } catch (e) { }
      }
    }
  }, [newMemberName, newMemberId]);

  const ledgerRef = useRef<HTMLDivElement>(null);
  const ledgerInnerRef = useRef<HTMLDivElement>(null);
  const billingRef = useRef<HTMLDivElement>(null);
  const billingInnerRef = useRef<HTMLDivElement>(null);
  const sharesRef = useRef<HTMLDivElement>(null);
  const sharesInnerRef = useRef<HTMLDivElement>(null);

  const [billingSchool, setBillingSchool] = useState<string>("กลุ่มโรงเรียนปราสาท");
  const [shareSchool, setShareSchool] = useState<string>("กลุ่มโรงเรียนปราสาท");
  const [isLedgerExpanded, setIsLedgerExpanded] = useState(false);
  const [ledgerScale, setLedgerScale] = useState(1);
  const [ledgerInnerHeight, setLedgerInnerHeight] = useState<number | null>(null);
  const [isBillingExpanded, setIsBillingExpanded] = useState(false);
  const [isSharesExpanded, setIsSharesExpanded] = useState(false);
  const [billingScale, setBillingScale] = useState(1);
  const [billingInnerHeight, setBillingInnerHeight] = useState<number | null>(null);
  const [sharesScale, setSharesScale] = useState(1);
  const [sharesInnerHeight, setSharesInnerHeight] = useState<number | null>(null);
  const [txFormError, setTxFormError] = useState<string>("");
  const [memberFormError, setMemberFormError] = useState<string>("");
  const [resignFormError, setResignFormError] = useState<string>("");
  const [bankTxDesc, setBankTxDesc] = useState<string>("");
  const [lastAddedTxId, setLastAddedTxId] = useState<number | null>(null);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    const measureSheet = (
      outer: HTMLDivElement | null,
      inner: HTMLDivElement | null,
      minNaturalWidth: number
    ) => {
      if (!outer || !inner) return null;
      const availableWidth = outer.clientWidth;
      const tableEl = inner.querySelector("table");
      const naturalWidth = Math.max(
        inner.scrollWidth,
        inner.offsetWidth,
        tableEl ? tableEl.scrollWidth : 0,
        tableEl ? tableEl.offsetWidth : 0,
        minNaturalWidth
      );
      const naturalHeight = Math.max(inner.scrollHeight, inner.offsetHeight);
      const nextScale =
        availableWidth > 0 && naturalWidth > availableWidth
          ? Math.max(0.1, (availableWidth - 2) / naturalWidth)
          : 1;
      return { nextScale, naturalHeight };
    };

    const updateMeasurements = () => {
      if (activeTab === "ledger" || activeTab === "bank_account") {
        const res = measureSheet(ledgerRef.current, ledgerInnerRef.current, 794);
        if (res) {
          setLedgerScale(res.nextScale);
          setLedgerInnerHeight(res.naturalHeight);
        }
      }
      if (activeTab === "billing") {
        const res = measureSheet(billingRef.current, billingInnerRef.current, 1122);
        if (res) {
          setBillingScale(res.nextScale);
          setBillingInnerHeight(res.naturalHeight);
        }
      }
      if (activeTab === "monthly_shares") {
        const res = measureSheet(sharesRef.current, sharesInnerRef.current, 1200);
        if (res) {
          setSharesScale(res.nextScale);
          setSharesInnerHeight(res.naturalHeight);
        }
      }
    };

    updateMeasurements();
    const rafId = requestAnimationFrame(updateMeasurements);
    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) updateMeasurements();
      });
    }

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateMeasurements) : null;
    if (observer) {
      if (ledgerRef.current) observer.observe(ledgerRef.current);
      if (ledgerInnerRef.current) {
        observer.observe(ledgerInnerRef.current);
        const ledgerTable = ledgerInnerRef.current.querySelector("table");
        if (ledgerTable) observer.observe(ledgerTable);
      }
      if (billingRef.current) observer.observe(billingRef.current);
      if (billingInnerRef.current) {
        observer.observe(billingInnerRef.current);
        const billingTable = billingInnerRef.current.querySelector("table");
        if (billingTable) observer.observe(billingTable);
      }
      if (sharesRef.current) observer.observe(sharesRef.current);
      if (sharesInnerRef.current) {
        observer.observe(sharesInnerRef.current);
        const sharesTable = sharesInnerRef.current.querySelector("table");
        if (sharesTable) observer.observe(sharesTable);
      }
    }
    window.addEventListener("resize", updateMeasurements);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("resize", updateMeasurements);
    };
  }, [
    activeTab,
    billingSchool,
    shareSchool,
    selectedMonth,
    members.length,
    ledgerExpenses.length,
    bankTransactions.length,
    isGroupExpanded,
    isLedgerExpanded,
    isBillingExpanded,
    isSharesExpanded,
  ]);

  // Propagation-based monthly filtering and carryover logic
  const isGroupItemName = (desc: string) => {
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
      "รับเงินจาก สมาชิกสมทบ"
    ];
    return targets.some(target => desc.includes(target));
  };

  // Single Source of Truth via accountingEngine.ts
  const monthlyComputation = useMemo(
    () => computeMonthlyMembers(members, ledgerExpenses, settings, selectedMonth),
    [members, ledgerExpenses, settings, selectedMonth]
  );

  const ledgerSnapshot = useMemo(
    () =>
      buildMonthlyLedgerSnapshot(
        activeTab === "bank_account" ? bankTransactions : ledgerExpenses,
        members,
        settings,
        selectedMonth,
        activeTab !== "bank_account"
      ),
    [activeTab, bankTransactions, ledgerExpenses, members, settings, selectedMonth]
  );

  const filteredProcessedExpenses: any[] = useMemo(() => {
    const rows = ledgerSnapshot.rows || [];
    if (activeTab === "bank_account" || selectedMonth === "ทั้งหมด") {
      return rows;
    }
    if (rows.length <= 1) return rows;
    const openingRow = rows[0]?.id === "monthly-opening" ? rows[0] : null;
    const bodyRows = openingRow ? rows.slice(1) : rows;
    const txsWithPriority = resolveTxsWithPriority(bodyRows);
    const sortedBody = [...txsWithPriority].sort((a, b) => {
      if (a.resolvedPriority !== b.resolvedPriority) {
        return a.resolvedPriority - b.resolvedPriority;
      }
      const dayA = getDayNum(a.date || "");
      const dayB = getDayNum(b.date || "");
      if (dayA !== dayB) return dayA - dayB;
      return (a.id || 0) - (b.id || 0);
    });
    let currentBalance = openingRow ? openingRow.balance : 0;
    const recomputedBody = sortedBody.map((tx) => {
      currentBalance = currentBalance + (tx.income || 0) - (tx.expense || 0);
      return { ...tx, balance: currentBalance };
    });
    return openingRow ? [openingRow, ...recomputedBody] : recomputedBody;
  }, [ledgerSnapshot.rows, activeTab, selectedMonth]);

  const selectedMonthlyOpening =
    selectedMonth === "ทั้งหมด"
      ? 0
      : filteredProcessedExpenses.find((tx) => tx.id === "monthly-opening")?.income || 0;

  const displayedTotalInc = filteredProcessedExpenses.reduce((sum, tx) => {
    if (tx.id === "monthly-opening" || isOpeningTx(tx)) return sum;
    return sum + tx.income;
  }, 0);

  const displayedTotalExp = filteredProcessedExpenses.reduce((sum, tx) => {
    if (tx.id === "monthly-opening" || isOpeningTx(tx)) return sum;
    return sum + tx.expense;
  }, 0);

  const displayedFinalBalValue =
    filteredProcessedExpenses.length > 0
      ? filteredProcessedExpenses[filteredProcessedExpenses.length - 1].balance
      : 0;

  const activeMembers: ComputedMemberMonth[] =
    sheetVersion === "baseline" ? monthlyComputation.baselineMembers : monthlyComputation.updatedMembers;

  const baselineMembersList = monthlyComputation.baselineMembers;
  const changedMembers = monthlyComputation.changedMembers;

  // Map baseline rows by id or school name for instant History Comparison (#991b1b) lookup
  const baselineLookup = useMemo(() => {
    const map = new Map<string, ComputedMemberMonth>();
    baselineMembersList.forEach((bm) => {
      map.set(`m-${bm.id}`, bm);
    });
    const schoolBaselines = aggregateMembersBySchool(baselineMembersList);
    schoolBaselines.forEach((sb) => {
      map.set(`s-${sb.school}`, sb as ComputedMemberMonth);
    });
    return map;
  }, [baselineMembersList]);

  const getBaselineForRow = (m: Member): any => {
    return baselineLookup.get(`m-${m.id}`) || baselineLookup.get(`s-${m.school}`);
  };

  // Synchronize loan amount for "เพื่อชีวิต" based on the selected member
  useEffect(() => {
    if (newDescCategory === "กู้เงิน" && loanType === "เพื่อชีวิต") {
      if (newName.trim()) {
        const found = activeMembers.find((am) => am.name.trim() === newName.trim());
        const amt = found ? found.loanNormalPay || found.loanEmergencyPay || 1000 : 0;
        setNewLoanAmount(amt);
        setNewExp(amt);
      } else {
        setNewLoanAmount(0);
        setNewExp(0);
      }
    }
  }, [loanType, newName, newDescCategory, activeMembers]);

  const selectedMemberObj = useMemo(() => {
    if (selectedMemberId !== null) {
      const byId = activeMembers.find((am) => am.id === selectedMemberId);
      if (byId && byId.name.trim() === newName.trim()) return byId;
    }
    if (!newName.trim()) return undefined;
    return activeMembers.find((am) => am.name.trim() === newName.trim());
  }, [activeMembers, selectedMemberId, newName]);

  const selectedBaselineMemberObj = useMemo(() => {
    if (selectedMemberObj) {
      return baselineMembersList.find((bm) => bm.id === selectedMemberObj.id);
    }
    return undefined;
  }, [baselineMembersList, selectedMemberObj]);

  const isLifeLoanAndNoDebt =
    newDescCategory === "กู้เงิน" &&
    loanType === "เพื่อชีวิต" &&
    (!selectedMemberObj || selectedMemberObj.loanBalanceOct <= 0);

  const activeTxMonthName = useMemo(() => {
    const parsed = parseDateParts(newDate);
    if (parsed && months[parsed.month - 1]) {
      return months[parsed.month - 1];
    }
    return selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth;
  }, [newDate, selectedMonth, settings.monthName]);

  const memberHasPaidCurrentMonth = useMemo(() => {
    if (!selectedMemberObj) return false;
    const memberSchool = selectedMemberObj.school || "";
    const shortSchool = memberSchool.replace(/^โรงเรียน/, "รร.").trim();
    return expenses.some((tx) => {
      const txMonth = tx.billingMonth
        ? getFullMonthName(tx.billingMonth)
        : (() => {
            const p = parseDateParts(tx.date);
            return p ? months[p.month - 1] : "";
          })();
      if (txMonth !== activeTxMonthName) return false;
      const matchesMember =
        (tx.memberId && tx.memberId === selectedMemberObj.memberId) ||
        (tx.memberName && tx.memberName.trim() === selectedMemberObj.name.trim()) ||
        (tx.description && tx.description.includes(selectedMemberObj.name));
      if (
        matchesMember &&
        (tx.txCategory === "actual_payment" ||
          (tx.txCategory === "loan_borrow" && (tx.deductedBillingAmount || 0) > 0))
      ) {
        return true;
      }
      if (
        memberSchool &&
        isGroupItemName(tx.description) &&
        (tx.description.includes(memberSchool) || (shortSchool && tx.description.includes(shortSchool)))
      ) {
        return true;
      }
      return false;
    });
  }, [expenses, selectedMemberObj, activeTxMonthName]);

  const currentMonthBillingBreakdown = useMemo(() => {
    if (!selectedMemberObj) {
      return { stock: 0, emergencyPay: 0, normalPay: 0, interest: 0, fee: 0, total: 0 };
    }
    const stock = selectedMemberObj.stockMonthly || 0;
    const emergencyPay = selectedMemberObj.loanEmergencyPay || 0;
    const normalPay = selectedMemberObj.loanNormalPay || 0;
    const interest = selectedMemberObj.loanInterest || 0;
    const fee = selectedMemberObj.fee || 0;
    return {
      stock,
      emergencyPay,
      normalPay,
      interest,
      fee,
      total: stock + emergencyPay + normalPay + interest + fee,
    };
  }, [selectedMemberObj]);

  useEffect(() => {
    if (newDescCategory === "ยื่นกู้สามัญ" || newDescCategory === "ยื่นกู้ฉุกเฉิน") {
      setDeductCurrentMonthBill(!memberHasPaidCurrentMonth && currentMonthBillingBreakdown.total > 0);
    }
  }, [selectedMemberObj?.id, newDescCategory, memberHasPaidCurrentMonth, currentMonthBillingBreakdown.total]);

  const loanEligibility = useMemo(() => {
    if (!selectedMemberObj || (newDescCategory !== "ยื่นกู้สามัญ" && newDescCategory !== "ยื่นกู้ฉุกเฉิน")) {
      return null;
    }
    const memberTotalStock =
      selectedMemberObj.updatedTotalStock ??
      ((selectedMemberObj.calculatedStockPrevious ?? selectedMemberObj.stockPrevious ?? 0) +
        (selectedMemberObj.stockMonthly || 0));
    const ruleType = newDescCategory === "ยื่นกู้สามัญ" ? "normal" : "emergency";
    return evaluateMemberLoanEligibility(
      selectedMemberObj,
      memberTotalStock,
      ruleType,
      settings.loanRules,
      newDate
    );
  }, [selectedMemberObj, newDescCategory, settings.loanRules, newDate]);

  const loanOldDebt = useMemo(() => {
    if (!selectedMemberObj) return 0;
    if (newDescCategory === "ยื่นกู้สามัญ") return selectedMemberObj.loanBalanceOct || 0;
    if (newDescCategory === "ยื่นกู้ฉุกเฉิน") return selectedMemberObj.loanBalanceNov || 0;
    return 0;
  }, [selectedMemberObj, newDescCategory]);

  const loanBillingDeduction = useMemo(() => {
    if (
      (newDescCategory !== "ยื่นกู้สามัญ" && newDescCategory !== "ยื่นกู้ฉุกเฉิน") ||
      !selectedMemberObj ||
      !deductCurrentMonthBill
    ) {
      return 0;
    }
    return currentMonthBillingBreakdown.total;
  }, [newDescCategory, selectedMemberObj, deductCurrentMonthBill, currentMonthBillingBreakdown.total]);

  const loanAfterOldDebt = Math.max(0, (newLoanAmount || 0) - loanOldDebt);
  const loanNetDisbursement = Math.max(0, (newLoanAmount || 0) - loanOldDebt - loanBillingDeduction);

  useEffect(() => {
    if (
      (newDescCategory === "ยื่นกู้สามัญ" || newDescCategory === "ยื่นกู้ฉุกเฉิน") &&
      !isNewExpEditable
    ) {
      setNewExp(selectedMemberObj ? loanNetDisbursement : Math.max(0, newLoanAmount || 0));
    }
  }, [newDescCategory, isNewExpEditable, selectedMemberObj, loanNetDisbursement, newLoanAmount]);

  const referenceCashBalance = useMemo(() => {
    if (activeTab === "bank_account") return displayedFinalBalValue;
    if (selectedMonth === "ทั้งหมด" || activeTxMonthName === selectedMonth) {
      return displayedFinalBalValue;
    }
    const snap = buildMonthlyLedgerSnapshot(ledgerExpenses, members, settings, activeTxMonthName, true);
    const rows = snap.rows || [];
    return rows.length > 0 ? rows[rows.length - 1].balance : 0;
  }, [activeTab, displayedFinalBalValue, selectedMonth, activeTxMonthName, ledgerExpenses, members, settings]);

  const pendingCashDelta = useMemo(() => {
    if (activeTab === "bank_account") {
      return Number(bankTxAmount) || 0;
    }
    if (newDescCategory === "บันทึกยอดชำระจริงรายบุคคล") {
      return (
        Math.max(0, Number(actualStockInput) || 0) +
        Math.max(0, Number(actualNormalPayInput) || 0) +
        Math.max(0, Number(actualEmergencyPayInput) || 0) +
        Math.max(0, Number(actualInterestInput) || 0)
      );
    }
    if (newDescCategory === "ยื่นกู้สามัญ" || newDescCategory === "ยื่นกู้ฉุกเฉิน") {
      return -(Number(newExp) || 0);
    }
    if (
      newDescCategory === "ปิดยอดกู้สามัญ" ||
      newDescCategory === "ปิดยอดกู้ฉุกเฉิน" ||
      newDescCategory === "เพิ่มหุ้นรายเดือน"
    ) {
      return Number(newInc) || 0;
    }
    return (Number(newInc) || 0) - (Number(newExp) || 0);
  }, [
    activeTab,
    bankTxAmount,
    newDescCategory,
    actualStockInput,
    actualNormalPayInput,
    actualEmergencyPayInput,
    actualInterestInput,
    newInc,
    newExp,
  ]);

  const projectedCashBalance = referenceCashBalance + pendingCashDelta;
  const willBalanceGoNegative = pendingCashDelta < 0 && projectedCashBalance < 0;

  useEffect(() => {
    if (!willBalanceGoNegative && negativeConfirmInput) {
      setNegativeConfirmInput("");
    }
  }, [willBalanceGoNegative]);

  const billingMembers =
    billingSchool === "กลุ่มโรงเรียนปราสาท"
      ? aggregateMembersBySchool(activeMembers)
      : activeMembers.filter((m) => m.school === billingSchool);
  const shareMembers =
    shareSchool === "กลุ่มโรงเรียนปราสาท"
      ? aggregateMembersBySchool(activeMembers)
      : activeMembers.filter((m) => m.school === shareSchool);
  const uniformSchoolRowCount = useMemo(
    () => getUniformSchoolRowCount(activeMembers, 15),
    [activeMembers]
  );

  const activeMeetingCutoffIso = getMeetingCutoffIso(settings, selectedMonth);


  const isLoanItem = (desc: string) => {
    return desc.startsWith("กู้เพื่อชีวิต") ||
           desc.startsWith("เพื่อชีวิต") ||
           desc.startsWith("กู้สามัญ") ||
           desc.startsWith("กู้ฉุกเฉิน") ||
           desc.startsWith("ยื่นกู้สามัญ") ||
           desc.startsWith("ยื่นกู้ฉุกเฉิน");
  };

  const isNumberedItem = (desc: string) => {
    return /^\d+\./.test(desc.trim());
  };

  // Visual rows logic for UI display - flat list with expandable group
  interface GroupedVisualRow {
    type: "item" | "group-header";
    id: string | number;
    tx: any;
    isChildOfGroup?: boolean;
    isFirstChildOfGroup?: boolean;
    displayDate?: string;
    displayDescription?: string;
  }

  const visualRows: GroupedVisualRow[] = [];
  let groupHeaderAdded = false;
  let groupSumIncome = 0;
  let groupSumExpense = 0;
  let groupLastBalance = 0;
  let groupDate = "";
  const groupChildren: any[] = [];
  let currentLoanType = "";
  let lastTxDate = "";
  let lastWasNewMember = false;
  let lastShownDisplayDate = "";

  const prevMonthName = getPreviousThaiMonth(selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth);
  const groupTitle = `รับเงินจาก เดือน ${prevMonthName}`;

  filteredProcessedExpenses.forEach((tx) => {
    if (isGroupItemName(tx.description)) {
      if (!groupDate) groupDate = formatThaiDate(tx.date || `1 พ.ค. ${getThaiYearSuffixForMonth("พ.ค.")}`);
      groupSumIncome += tx.income;
      groupSumExpense += tx.expense;
      groupLastBalance = tx.balance;
      groupChildren.push(tx);
    } else {
      if (groupChildren.length > 0 && !groupHeaderAdded) {
        if (!isGroupExpanded) {
          visualRows.push({
            type: "group-header",
            id: "group-receipts-prev-month",
            tx: {
              id: 99999,
              date: groupDate,
              description: groupTitle,
              income: groupSumIncome,
              expense: groupSumExpense,
              balance: groupLastBalance,
              childrenCount: groupChildren.length,
            }
          });
        } else {
          groupChildren.forEach((childTx, childIdx) => {
            visualRows.push({
              type: "item",
              id: `child-${childTx.id}`,
              tx: childTx,
              isChildOfGroup: true,
              isFirstChildOfGroup: childIdx === 0,
              displayDate: childIdx === 0 ? groupDate : "",
              displayDescription: childTx.description,
            });
          });
        }
        groupHeaderAdded = true;
        if (groupDate) lastTxDate = groupDate;
      }

      let displayDate = "";
      let displayDescription = tx.description || "";

      const isNewMember = tx.date === "สมาชิกใหม่" || displayDescription.includes("สมัครสมาชิก") || displayDescription.includes("สมัครใหม่") || displayDescription.includes("สมาชิกใหม่") || displayDescription.includes("จำนวนหุ้น");
      const isResigned = displayDescription.includes("ลาออก");
      const isRepayment = displayDescription.includes("ชำระหนี้");

      if (isNewMember) {
        if (lastWasNewMember) {
          displayDate = "";
        } else {
          displayDate = "สมาชิกใหม่";
          lastWasNewMember = true;
        }
        displayDescription = displayDescription
          .replace(/^(สมัครสมาชิกใหม่|สมัครสมาชิก|สมัครใหม่|สมาชิกใหม่)\s*:?\s*/, "")
          .replace(/\s+/g, " ")
          .trim();
        currentLoanType = "";
      } else {
        lastWasNewMember = false;
        if (isResigned) {
          displayDate = "ลาออก";
          displayDescription = displayDescription
            .replace(/^จำหน่ายสมาชิก\s*\/\s*ลาออก\s*:?\s*/, "")
            .replace(/^ลาออก\s*:?\s*/, "")
            .replace("ลาออก", "")
            .replace(/\s+/g, " ")
            .trim();
          currentLoanType = "";
        } else if (isRepayment) {
          displayDate = "ชำระหนี้";
          displayDescription = displayDescription.replace("ชำระหนี้", "").replace(/\s+/g, " ").trim();
          currentLoanType = "";
        } else if (isLoanItem(tx.description)) {
          let loanType = "";
          let details = tx.description;

          if (tx.description.startsWith("กู้เพื่อชีวิต")) {
            loanType = "กู้เพื่อชีวิต";
            details = tx.description.replace("กู้เพื่อชีวิต", "").trim();
          } else if (tx.description.startsWith("เพื่อชีวิต")) {
            loanType = "กู้เพื่อชีวิต";
            details = tx.description.replace("เพื่อชีวิต", "").trim();
          } else if (tx.description.startsWith("ยื่นกู้สามัญ")) {
            loanType = "กู้สามัญ";
            details = tx.description.replace("ยื่นกู้สามัญ", "").trim();
          } else if (tx.description.startsWith("กู้สามัญ")) {
            loanType = "กู้สามัญ";
            details = tx.description.replace("กู้สามัญ", "").trim();
          } else if (tx.description.startsWith("ยื่นกู้ฉุกเฉิน")) {
            loanType = "กู้ฉุกเฉิน";
            details = tx.description.replace("ยื่นกู้ฉุกเฉิน", "").trim();
          } else if (tx.description.startsWith("กู้ฉุกเฉิน")) {
            loanType = "กู้ฉุกเฉิน";
            details = tx.description.replace("กู้ฉุกเฉิน", "").trim();
          }

          if (currentLoanType !== loanType) {
            displayDate = loanType;
            currentLoanType = loanType;
          } else {
            displayDate = "";
          }
          displayDescription = details;
        } else if (isNumberedItem(tx.description) && currentLoanType !== "") {
          displayDate = "";
          displayDescription = tx.description;
        } else {
          currentLoanType = "";
          const rawDate = tx.date || "";
          if (rawDate !== "" && areDatesSame(rawDate, lastTxDate)) {
            displayDate = "";
          } else {
            displayDate = rawDate;
          }
        }
      }

      // Suppress consecutive identical display dates for major categories
      if (displayDate === "ชำระหนี้" || displayDate === "ลาออก" || displayDate === "กู้เพื่อชีวิต" || displayDate === "กู้สามัญ" || displayDate === "กู้ฉุกเฉิน" || displayDate === "สมาชิกใหม่") {
        if (displayDate === lastShownDisplayDate) {
          displayDate = "";
        } else {
          lastShownDisplayDate = displayDate;
        }
      } else if (displayDate !== "") {
        lastShownDisplayDate = "";
      }

      if (tx.date) {
        lastTxDate = tx.date;
      }

      visualRows.push({
        type: "item",
        id: tx.id,
        tx: tx,
        isChildOfGroup: false,
        displayDate,
        displayDescription
      });
    }
  });

  if (groupChildren.length > 0 && !groupHeaderAdded) {
    if (!isGroupExpanded) {
      visualRows.push({
        type: "group-header",
        id: "group-receipts-prev-month",
        tx: {
          id: 99999,
          date: groupDate,
          description: groupTitle,
          income: groupSumIncome,
          expense: groupSumExpense,
          balance: groupLastBalance,
          childrenCount: groupChildren.length,
        }
      });
    } else {
      groupChildren.forEach((childTx, childIdx) => {
        visualRows.push({
          type: "item",
          id: `child-${childTx.id}`,
          tx: childTx,
          isChildOfGroup: true,
          isFirstChildOfGroup: childIdx === 0,
          displayDate: childIdx === 0 ? groupDate : "",
          displayDescription: childTx.description,
        });
      });
    }
    groupHeaderAdded = true;
    if (groupDate) lastTxDate = groupDate;
  }

  function getNextThaiMonth(currentMonth: string): string {
    const thMonths = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    const idx = thMonths.indexOf(currentMonth);
    if (idx === -1) {
      const shortMonths = [
        "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
        "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
      ];
      const sIdx = shortMonths.indexOf(currentMonth);
      if (sIdx !== -1) {
        const nextIdx = (sIdx + 1) % 12;
        return shortMonths[nextIdx];
      }
      return currentMonth;
    }
    const nextIdx = (idx + 1) % 12;
    return thMonths[nextIdx];
  }

  const formatThaiShortDate = (dateStr: string): string => {
    return formatThaiDate(dateStr);
  };

  const syncSelectedMonthForDate = (dateStr: string) => {
    if (activeTab !== "ledger" || selectedMonth === "ทั้งหมด") return;
    const parsed = parseDateParts(dateStr);
    if (!parsed) return;
    const targetMonth = months[parsed.month - 1];
    if (targetMonth && fiscalMonths.includes(targetMonth) && targetMonth !== selectedMonth) {
      setSelectedMonth(targetMonth);
    }
  };

  const flashAddedTx = (id: number) => {
    setLastAddedTxId(id);
    setTimeout(() => {
      setLastAddedTxId((prev) => (prev === id ? null : prev));
    }, 2600);
  };

  const handleAddMemberFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMemberFormError("");

    if (!newMemberName.trim()) {
      setMemberFormError("กรุณากรอกชื่อ-สกุลให้ครบถ้วน");
      return;
    }
    if (!newMemberBirthDate.trim() || !toIsoDateString(newMemberBirthDate)) {
      setMemberFormError("กรุณากรอกวันเกิดให้ถูกต้อง");
      return;
    }
    if (!newMemberSchool.trim()) {
      setMemberFormError("กรุณาเลือกโรงเรียน / สังกัด");
      return;
    }
    if (!newMemberEmploymentType.trim()) {
      setMemberFormError("กรุณาเลือกประเภทบุคลากร");
      return;
    }
    if (!newMemberRegisterDate.trim() || !toIsoDateString(newMemberRegisterDate)) {
      setMemberFormError("กรุณากรอกวันที่เป็นสมาชิกให้ถูกต้อง");
      return;
    }
    if (!newMemberInitialStock || newMemberInitialStock <= 0) {
      setMemberFormError("กรุณาระบุหุ้นเริ่มต้นมากกว่า 0 บาท");
      return;
    }

    const effectiveRegDate = newMemberRegisterDate.trim();
    const formattedDate = formatThaiDate(effectiveRegDate) || effectiveRegDate;
    const assignedId = determineNewMemberId(newMemberName);

    const newMember: Member = {
      id: Math.max(0, ...members.map(m => m.id)) + 1,
      memberId: assignedId,
      name: newMemberName,
      school: newMemberSchool,
      employmentType: newMemberEmploymentType,
      birthDate: newMemberBirthDate,
      contractEndDate: "",
      fee: 20,
      stockPrevious: 0,
      stockMonthly: newMemberInitialStock,
      loanEmergencyPay: 0,
      loanNormalPay: 0,
      loanInterest: 0,
      loanBalanceOct: 0,
      loanBalanceNov: 0,
      interestAccumulated: 0,
      registerDate: toIsoDateString(effectiveRegDate) || effectiveRegDate,
    };

    setMembers([...members, newMember]);
    logAction("เพิ่ม", `เพิ่มสมาชิกใหม่: ${newMember.name} (${newMember.memberId}) วันที่สมัคร: ${formattedDate} ออมหุ้นรายเดือน: ${newMemberInitialStock} บาท วันเกิด: ${formatThaiDate(newMemberBirthDate) || "-"}`);

    const baseId = Math.max(0, ...expenses.map((t) => t.id));

    const stockTx: ExpenseTransaction = {
      id: baseId + 1,
      date: formattedDate,
      description: `สมัครสมาชิกใหม่: ${newMember.name} (จำนวนหุ้น ${newMemberInitialStock.toLocaleString("th-TH")} บาท)`,
      income: newMemberInitialStock,
      expense: 0,
    };

    const newParsed = parseDateParts(effectiveRegDate);
    const existingFeeTxIndex = expenses.findIndex(tx => {
      if (tx.description !== "รับเงินค่าธรรมเนียมสมัครสมาชิกใหม่") return false;
      const txParsed = parseDateParts(tx.date);
      if (newParsed && txParsed) {
        return txParsed.month === newParsed.month && txParsed.beYear === newParsed.beYear;
      }
      return false;
    });

    const existingFeeTransferIdx = expenses.findIndex(tx => {
      if (
        tx.description !== "จ่ายค่าธรรมเนียมไปทุนดำเนินการ" &&
        tx.description !== "จ่ายค่าธรรมเนียมสมัครสมาชิกใหม่เข้าทุนดำเนินการ"
      )
        return false;
      const txParsed = parseDateParts(tx.date);
      if (newParsed && txParsed) {
        return txParsed.month === newParsed.month && txParsed.beYear === newParsed.beYear;
      }
      return false;
    });

    let newExpenses = [...expenses];
    let nextId = baseId + 1;
    newExpenses.push({ ...stockTx, id: nextId++ });

    if (existingFeeTxIndex !== -1) {
      newExpenses[existingFeeTxIndex] = {
        ...newExpenses[existingFeeTxIndex],
        income: newExpenses[existingFeeTxIndex].income + 20
      };
    } else {
      newExpenses.push({
        id: nextId++,
        date: formattedDate,
        description: "รับเงินค่าธรรมเนียมสมัครสมาชิกใหม่",
        income: 20,
        expense: 0,
      });
    }

    if (existingFeeTransferIdx !== -1) {
      newExpenses[existingFeeTransferIdx] = {
        ...newExpenses[existingFeeTransferIdx],
        description: "จ่ายค่าธรรมเนียมไปทุนดำเนินการ",
        expense: newExpenses[existingFeeTransferIdx].expense + 20
      };
    } else {
      newExpenses.push({
        id: nextId++,
        date: formattedDate,
        description: "จ่ายค่าธรรมเนียมไปทุนดำเนินการ",
        income: 0,
        expense: 20,
      });
    }

    setExpenses(newExpenses);

    // ยกยอดค่าธรรมเนียมสมัครสมาชิกใหม่เข้าบัญชีทุนดำเนินการอัตโนมัติ
    if (setOp2567p1 && op2567p1) {
      const existingOpIdx = op2567p1.findIndex((tx) => {
        if (!tx.description || !tx.description.includes("ค่าธรรมเนียมสมัครสมาชิกใหม่")) return false;
        const txParsed = parseDateParts(tx.date);
        if (newParsed && txParsed) {
          return txParsed.month === newParsed.month && txParsed.beYear === newParsed.beYear;
        }
        return false;
      });
      if (existingOpIdx !== -1) {
        const updatedOp = [...op2567p1];
        updatedOp[existingOpIdx] = {
          ...updatedOp[existingOpIdx],
          description: "รับค่าธรรมเนียมสมัครสมาชิกใหม่",
          income: updatedOp[existingOpIdx].income + 20,
        };
        setOp2567p1(updatedOp);
      } else {
        const nextOpId = Math.max(0, ...op2567p1.map((t) => t.id)) + 1;
        setOp2567p1([
          ...op2567p1,
          {
            id: nextOpId,
            date: formattedDate,
            description: "รับค่าธรรมเนียมสมัครสมาชิกใหม่",
            income: 20,
            expense: 0,
          },
        ]);
      }
    }

    syncSelectedMonthForDate(effectiveRegDate);
    flashAddedTx(stockTx.id);
    
    logAction("เพิ่ม", `บันทึกบัญชีรายรับ-รายจ่ายเงินอัตโนมัติสำหรับสมาชิกใหม่: ${newMember.name}`);

    setNewMemberName("");
    setNewMemberBirthDate("");
    setNewMemberSchool("");
    setNewMemberEmploymentType("ข้าราชการ");
    setNewMemberInitialStock(0);
    setIsAddMemberModalOpen(false);
  };

  const handleResignMemberFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMemberFormError("");
    if (!newDate.trim() || !toIsoDateString(newDate)) {
      setMemberFormError("กรุณากรอกวันที่ให้ถูกต้อง");
      return;
    }
    if (!resignSchool.trim()) {
      setMemberFormError("กรุณาเลือกโรงเรียน / สังกัด");
      return;
    }
    if (!resignMemberId.trim()) {
      setMemberFormError("กรุณาเลือกรายชื่อสมาชิก");
      return;
    }
    setIsResignMemberModalOpen(false);
    setIsResignProcessModalOpen(true);
  };

  // Add General Transaction
  const handleAddGeneralTx = (e: React.FormEvent) => {
    e.preventDefault();

    const formattedDate = formatThaiDate(newDate);
    const dateToUse = formattedDate || newDate;

    let income = 0;
    let expense = 0;
    let finalDesc = "";
    let txExtra: Partial<ExpenseTransaction> = {};

    const member = selectedMemberObj ? members.find((m) => m.id === selectedMemberObj.id) : undefined;
    const nameStr = member ? member.name : "";

    setTxFormError("");

    if (newDescCategory !== "ระบุรายละเอียดเอง" && !member) {
      setTxFormError("กรุณาเลือกชื่อสมาชิกจากข้อมูลสมาชิกในระบบเท่านั้น");
      return;
    }

    if (member && member.school === "ศูนย์วิชาการกลุ่ม") {
      if (newDescCategory === "ยื่นกู้สามัญ" || newDescCategory === "ยื่นกู้ฉุกเฉิน") {
        setTxFormError("ศูนย์วิชาการกลุ่ม ไม่สามารถยื่นกู้ได้");
        return;
      }
    }

    if (newDescCategory === "บันทึกยอดชำระจริงรายบุคคล") {
      if (!member) {
        setTxFormError("กรุณาเลือกสมาชิกจากรายชื่อก่อนบันทึกยอดชำระจริง");
        return;
      }
      const stockVal = Math.max(0, Number(actualStockInput) || 0);
      const normalVal = Math.max(0, Number(actualNormalPayInput) || 0);
      const emergVal = Math.max(0, Number(actualEmergencyPayInput) || 0);
      const intVal = Math.max(0, Number(actualInterestInput) || 0);
      income = stockVal + normalVal + emergVal + intVal;
      if (income <= 0) {
        setTxFormError("กรุณาระบุยอดชำระจริงอย่างน้อย 1 รายการ");
        return;
      }
      const parts: string[] = [];
      if (stockVal > 0) parts.push(`หุ้น ${formatNum(stockVal, 0)}`);
      if (emergVal > 0) parts.push(`ฉุกเฉิน ${formatNum(emergVal, 0)}`);
      if (normalVal > 0) parts.push(`สามัญ ${formatNum(normalVal, 0)}`);
      if (intVal > 0) parts.push(`ดอกเบี้ย ${formatNum(intVal, 0)}`);
      const noteSuffix = actualPaymentNote.trim() ? ` - ${actualPaymentNote.trim()}` : "";
      finalDesc = `รับชำระจริง ${member.name} (${parts.join(" · ")})${noteSuffix}`;
      txExtra = {
        txCategory: "actual_payment",
        memberId: member.memberId,
        memberName: member.name,
        billingMonth: activeTxMonthName,
        actualStockAmount: stockVal,
        actualLoanNormalPay: normalVal,
        actualLoanEmergencyPay: emergVal,
        actualLoanInterest: intVal,
      };
    } else if (newDescCategory === "ยื่นกู้สามัญ" || newDescCategory === "ยื่นกู้ฉุกเฉิน") {
      const requestedLoan = Math.max(0, Number(newLoanAmount) || 0);
      if (requestedLoan <= 0) {
        setTxFormError("กรุณาระบุวงเงินขอกู้ใหม่ให้มากกว่า 0 บาท");
        return;
      }
      if (!loanEligibility || !loanEligibility.canBorrow || loanEligibility.maxLoanAmount <= 0) {
        setTxFormError(loanEligibility?.reason || "สมาชิกยังไม่มีสิทธิ์ยื่นกู้ตามระเบียบเงินกู้");
        return;
      }
      if (requestedLoan > loanEligibility.maxLoanAmount) {
        setTxFormError(
          `วงเงินขอกู้ (${formatNum(requestedLoan, 0)} บาท) เกินกรอบระเบียบเงินกู้ (กู้ได้สูงสุด ${formatNum(
            loanEligibility.maxLoanAmount,
            0
          )} บาท)`
        );
        return;
      }
      const totalRequiredDeduction = loanOldDebt + loanBillingDeduction;
      if (requestedLoan < totalRequiredDeduction) {
        setTxFormError(
          `วงเงินขอกู้ใหม่ (${formatNum(requestedLoan, 0)} บาท) น้อยกว่ายอดหักหนี้เดิมและค่าเรียกเก็บเดือนนี้รวม ${formatNum(
            totalRequiredDeduction,
            0
          )} บาท`
        );
        return;
      }

      expense = Math.max(0, Number(newExp) || 0);
      const loanReqStr = formatNum(requestedLoan, 0);
      const actualReceivedStr = formatNum(expense, 0);
      const deductionParts: string[] = [];
      if (loanOldDebt > 0) deductionParts.push(`หักหนี้เดิม ${formatNum(loanOldDebt, 0)} บ.`);
      if (loanBillingDeduction > 0) {
        deductionParts.push(`หักเรียกเก็บเดือน${activeTxMonthName} ${formatNum(loanBillingDeduction, 0)} บ.`);
      }
      const deductionNote = deductionParts.length > 0 ? ` (${deductionParts.join(", ")})` : "";
      finalDesc = `${newDescCategory} ${nameStr} ขอกู้ ${loanReqStr} บาท${deductionNote} รับเงินจริง ${actualReceivedStr} บาท`;
      txExtra = {
        txCategory: "loan_borrow",
        memberId: member?.memberId,
        memberName: nameStr || undefined,
        billingMonth: activeTxMonthName,
        loanAmount: requestedLoan,
        deductedOldDebt: loanOldDebt,
        deductedBillingAmount: loanBillingDeduction,
      };
    } else if (newDescCategory === "ปิดยอดกู้สามัญ" || newDescCategory === "ปิดยอดกู้ฉุกเฉิน") {
      income = Number(newInc) || 0;
      finalDesc = `${nameStr} ชำระหนี้ (${newDescCategory.replace("ปิดยอด", "")})`;
      txExtra = {
        txCategory: "loan_repay",
        memberId: member?.memberId,
        memberName: nameStr || undefined,
        billingMonth: activeTxMonthName,
      };
    } else if (newDescCategory === "เพิ่มหุ้นรายเดือน") {
      income = Number(newInc) || 0;
      finalDesc = `รับเงินจาก${nameStr} (เพิ่มหุ้นรายเดือน)`;
      txExtra = {
        txCategory: "stock_adjust",
        memberId: member?.memberId,
        memberName: nameStr || undefined,
        billingMonth: activeTxMonthName,
      };
    } else if (newDescCategory === "ระบุรายละเอียดเอง") {
      income = Number(newInc) || 0;
      expense = Number(newExp) || 0;
      finalDesc = newDesc;
      txExtra = {
        txCategory: "general",
      };
    }

    if (!finalDesc.trim()) return;

    const nextBalance = referenceCashBalance + income - expense;
    if (expense > income && nextBalance < 0 && negativeConfirmInput.trim() !== "ยืนยัน") {
      setTxFormError(
        `ยอดเงินคงเหลือจะติดลบ (${formatNum(nextBalance, 0)} บาท) หากต้องการยืนยันทำรายการจริง กรุณาพิมพ์คำว่า "ยืนยัน"`
      );
      return;
    }

    const baseId = Math.max(...expenses.map((t) => t.id), 0);
    const newTx: ExpenseTransaction = {
      id: baseId + 1,
      date: dateToUse,
      description: finalDesc,
      income: income,
      expense: expense,
      ...txExtra,
    };
    
    setExpenses([...expenses, newTx]);
    syncSelectedMonthForDate(newDate);
    flashAddedTx(newTx.id);
    logAction("เพิ่ม", `เพิ่มรายการบัญชีรับ-จ่าย: ${finalDesc} (รับ ${income}, จ่าย ${expense})`);

    // Automatically update member tables for next month if checked
    if (isMonthlyRollover) {
      setMembers(members.map(m => {
        const computed = activeMembers.find(am => am.id === m.id);
        return {
          ...m,
          stockPrevious: m.stockPrevious + m.stockMonthly,
          loanBalanceOct: computed ? computed.loanBalanceNov : m.loanBalanceNov,
          loanBalanceNov: computed ? computed.loanBalanceNov : m.loanBalanceNov,
          loanNormalPay: computed ? (computed.loanBalanceNov > 0 ? (computed.loanNormalPay === 0 ? m.loanNormalPay : computed.loanNormalPay) : 0) : m.loanNormalPay,
          loanEmergencyPay: computed ? (computed.loanBalanceNov > 0 ? (computed.loanEmergencyPay === 0 ? m.loanEmergencyPay : computed.loanEmergencyPay) : 0) : m.loanEmergencyPay,
          loanNormalCount: computed ? computed.loanNormalCount : m.loanNormalCount,
          loanEmergencyCount: computed ? computed.loanEmergencyCount : m.loanEmergencyCount,
        };
      }));
      
      const nextMonthName = getNextThaiMonth(settings.monthName);
      setSettings({
        ...settings,
        monthName: nextMonthName,
      });
      logAction("แก้ไข", `ประมวลผลสิ้นเดือนและอัปเดตทะเบียนออมทรัพย์อัตโนมัติ (เข้าสู่รอบเดือน ${nextMonthName})`);
    }

    // Clear forms
    setNewDate(() => {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, "0");
      const day = String(today.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    });
    setNewDescCategory("ยื่นกู้สามัญ");
    setNewName("");
    setSelectedMemberId(null);
    setNewDesc("");
    setNewInc(0);
    setNewExp(0);
    setNewLoanAmount(0);
    setActualStockInput("");
    setActualNormalPayInput("");
    setActualEmergencyPayInput("");
    setActualInterestInput("");
    setActualPaymentNote("");
    setNegativeConfirmInput("");
    setTxFormError("");
    setIsNewExpEditable(false);
    setIsNewIncEditable(false);
    setIsMonthlyRollover(false);
    setIsAddModalOpen(false);
  };

  const handleAddBankTx = (e: React.FormEvent) => {
    e.preventDefault();
    setTxFormError("");
    if (!bankTxAmount.trim()) return;

    const amount = Number(bankTxAmount);
    if (isNaN(amount) || amount === 0) return;

    const nextBankBalance = referenceCashBalance + amount;
    if (amount < 0 && nextBankBalance < 0 && negativeConfirmInput.trim() !== "ยืนยัน") {
      setTxFormError(
        `ยอดเงินในบัญชีจะติดลบ (${formatNum(nextBankBalance, 0)} บาท) หากต้องการยืนยันทำรายการจริง กรุณาพิมพ์คำว่า "ยืนยัน"`
      );
      return;
    }

    const formattedDate = formatThaiShortDate(newDate);
    const baseId = Math.max(...bankTransactions.map((t) => t.id), 0);

    const newTx: ExpenseTransaction = {
      id: baseId + 1,
      date: formattedDate || newDate,
      description: bankTxDesc.trim() || (amount > 0 ? "ฝากเงิน" : "ถอนเงิน"),
      income: amount > 0 ? amount : 0,
      expense: amount < 0 ? Math.abs(amount) : 0,
    };

    setBankTransactions([...bankTransactions, newTx]);
    flashAddedTx(newTx.id);
    logAction("เพิ่ม", `เพิ่มรายการบัญชีธนาคาร: ${newTx.description} จำนวน ${Math.abs(amount)} บาท`);

    setNewDate(() => {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, "0");
      const day = String(today.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    });
    setBankTxAmount("");
    setBankTxDesc("");
    setNegativeConfirmInput("");
    setTxFormError("");
    setIsAddModalOpen(false);
  };

  const printStateRef = useRef({
    activeTab,
    filteredProcessedExpenses,
    bankTransactions,
    settings,
    activeMembers,
    billingMembers,
    shareMembers,
    billingSchool,
    shareSchool,
    isGroupExpanded,
    selectedMonth,
    op2567p1,
    monthlyComputation,
    buildMeetingPackPdf,
    buildUpdatedPackPdf,
  });
  printStateRef.current = {
    activeTab,
    filteredProcessedExpenses,
    bankTransactions,
    settings,
    activeMembers,
    billingMembers,
    shareMembers,
    billingSchool,
    shareSchool,
    isGroupExpanded,
    selectedMonth,
    op2567p1,
    monthlyComputation,
    buildMeetingPackPdf,
    buildUpdatedPackPdf,
  };

  useEffect(() => {
    if (!registerHeaderPrint) return;
    registerHeaderPrint({
      getSingleDocument: () => {
        const s = printStateRef.current;
        const singleMode =
          s.activeTab === "billing"
            ? "billing_only"
            : s.activeTab === "monthly_shares"
            ? "shares_only"
            : s.activeTab === "bank_account"
            ? "bank_only"
            : "ledger_only";
        return (
          <PDFDocument1
            mode={singleMode}
            transactions={s.filteredProcessedExpenses}
            bankTransactions={s.bankTransactions}
            settings={s.settings}
            members={s.activeMembers}
            billingMembers={s.billingMembers}
            shareMembers={s.shareMembers}
            billingSchool={s.billingSchool}
            shareSchool={s.shareSchool}
            isGroupExpanded={s.isGroupExpanded}
            selectedMonth={s.selectedMonth}
            title={s.activeTab === "bank_account" ? "บัญชีธนาคาร" : undefined}
            operatingCapital={
              s.op2567p1
                ? s.op2567p1.reduce((sum, tx, idx) => (idx === 0 ? tx.income : sum + tx.income - tx.expense), 0)
                : 0
            }
          />
        );
      },
      getMeetingPackDocument: () => {
        const s = printStateRef.current;
        return s.buildMeetingPackPdf
          ? s.buildMeetingPackPdf(s.selectedMonth)
          : (
            <PDFDocument1
              mode="meeting_pack"
              transactions={s.filteredProcessedExpenses}
              bankTransactions={s.bankTransactions}
              operatingTransactions={s.op2567p1}
              settings={s.settings}
              members={s.monthlyComputation.baselineMembers}
              billingMembers={
                s.billingSchool === "กลุ่มโรงเรียนปราสาท"
                  ? aggregateMembersBySchool(s.monthlyComputation.baselineMembers)
                  : s.monthlyComputation.baselineMembers.filter((m) => m.school === s.billingSchool)
              }
              shareMembers={
                s.shareSchool === "กลุ่มโรงเรียนปราสาท"
                  ? aggregateMembersBySchool(s.monthlyComputation.baselineMembers)
                  : s.monthlyComputation.baselineMembers.filter((m) => m.school === s.shareSchool)
              }
              billingSchool={s.billingSchool}
              shareSchool={s.shareSchool}
              isGroupExpanded={s.isGroupExpanded}
              selectedMonth={s.selectedMonth}
              operatingCapital={
                s.op2567p1
                  ? s.op2567p1.reduce((sum, tx, idx) => (idx === 0 ? tx.income : sum + tx.income - tx.expense), 0)
                  : 0
              }
            />
          );
      },
      getUpdatedPackDocument: () => {
        const s = printStateRef.current;
        return s.buildUpdatedPackPdf
          ? s.buildUpdatedPackPdf(s.selectedMonth)
          : (
            <PDFDocument1
              mode="updated_pack"
              transactions={s.filteredProcessedExpenses}
              bankTransactions={s.bankTransactions}
              operatingTransactions={s.op2567p1}
              settings={s.settings}
              members={s.monthlyComputation.updatedMembers}
              billingMembers={
                s.billingSchool === "กลุ่มโรงเรียนปราสาท"
                  ? aggregateMembersBySchool(s.monthlyComputation.updatedMembers)
                  : s.monthlyComputation.updatedMembers.filter((m) => m.school === s.billingSchool)
              }
              shareMembers={
                s.shareSchool === "กลุ่มโรงเรียนปราสาท"
                  ? aggregateMembersBySchool(s.monthlyComputation.updatedMembers)
                  : s.monthlyComputation.updatedMembers.filter((m) => m.school === s.shareSchool)
              }
              billingSchool={s.billingSchool}
              shareSchool={s.shareSchool}
              isGroupExpanded={s.isGroupExpanded}
              selectedMonth={s.selectedMonth}
              operatingCapital={
                s.op2567p1
                  ? s.op2567p1.reduce((sum, tx, idx) => (idx === 0 ? tx.income : sum + tx.income - tx.expense), 0)
                : 0
              }
            />
          );
      },
      selectedMonthLabel: selectedMonth,
      singleTitle:
        activeTab === "billing"
          ? `ใบเรียกเก็บประจำเดือน ${selectedMonth}`
          : activeTab === "monthly_shares"
          ? `บัญชีแสดงรายละเอียดเงินค่าหุ้น ประจำเดือน ${selectedMonth}`
          : activeTab === "bank_account"
          ? `บัญชีแสดงรายละเอียดบัญชีธนาคาร ประจำเดือน ${selectedMonth}`
          : `บัญชีรายรับ-รายจ่าย ประจำเดือน ${selectedMonth}`,
      singleFileName: `${activeTab}-${selectedMonth}-${settings.fiscalYear}`,
    });
  }, [registerHeaderPrint, activeTab, selectedMonth, settings.fiscalYear]);

  useEffect(() => {
    if (!registerHeaderPrint) return;
    return () => registerHeaderPrint(null);
  }, [registerHeaderPrint]);

  useEffect(() => {
    if (!registerHeaderSearch) return;
    registerHeaderSearch({
      onClick: () => {
        setIsQuickSearchOpen((v) => !v);
        setTimeout(() => quickSearchInputRef.current?.focus(), 40);
      },
      ariaLabel: "ค้นหารายการ",
      title: "ค้นหารายการและไปยังรายการนั้นทันที",
    });
    return () => registerHeaderSearch(null);
  }, [registerHeaderSearch]);

  useEffect(() => {
    if (!isQuickSearchOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (quickSearchContainerRef.current && !quickSearchContainerRef.current.contains(e.target as Node)) {
        setIsQuickSearchOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsQuickSearchOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isQuickSearchOpen]);

  useEffect(() => {
    setIsQuickSearchOpen(false);
    setQuickSearchQuery("");
  }, [activeTab]);

  return (
    <div className="space-y-3 sm:space-y-5 pb-16 sm:pb-0" id="income-expense-management">
      {/* Right-Click Emergency Delete Context Menu */}
      {ledgerContextMenu && (
        <div
          style={{ left: ledgerContextMenu.x, top: ledgerContextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[70] w-64 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl shadow-2xl p-2 space-y-1 print:hidden"
        >
          <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800">
            <div className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {ledgerContextMenu.description}
            </div>
            {ledgerContextMenu.amountText && (
              <div className="text-base text-zinc-500 dark:text-zinc-400 tabular-nums">
                {ledgerContextMenu.amountText}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (ledgerContextMenu.isBank) {
                setBankTransactions(bankTransactions.filter((t) => t.id !== ledgerContextMenu.id));
                logAction("ลบฉุกเฉิน", `ลบรายการบัญชีธนาคาร: ${ledgerContextMenu.description}`);
              } else {
                setLedgerExpenses(ledgerExpenses.filter((t) => t.id !== ledgerContextMenu.id));
                logAction("ลบฉุกเฉิน", `ลบรายการบัญชีรายรับ-รายจ่าย: ${ledgerContextMenu.description}`);
              }
              setLedgerContextMenu(null);
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-base font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
          >
            <span className="w-9 h-9 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 size={16} />
            </span>
            <span>ลบรายการ (ฉุกเฉิน)</span>
          </button>
        </div>
      )}

      {/* Quick Search & Jump-to-Row Bar (Triggered from Topbar Search Icon) */}
      {isQuickSearchOpen && (
        <div ref={quickSearchContainerRef} className="relative z-30 print:hidden">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-3xl shadow-2xl p-3 sm:p-4 space-y-2.5">
            <div className="relative flex items-center">
              <Search className="absolute left-3.5 text-[#009b77] pointer-events-none" size={18} />
              <input
                ref={quickSearchInputRef}
                type="text"
                autoFocus
                value={quickSearchQuery}
                onChange={(e) => setQuickSearchQuery(e.target.value)}
                placeholder={
                  activeTab === "ledger"
                    ? "ค้นหารายการบัญชีรายรับ-รายจ่าย (ชื่อ, รายละเอียด, วันที่, ยอดเงิน)..."
                    : activeTab === "bank_account"
                    ? "ค้นหารายการบัญชีธนาคาร (รายละเอียด, วันที่, ยอดเงิน)..."
                    : activeTab === "billing"
                    ? "ค้นหารายชื่อ / รหัสสมาชิก / โรงเรียน ในใบเรียกเก็บ..."
                    : "ค้นหารายชื่อ / รหัสสมาชิก / โรงเรียน ในบัญชีค่าหุ้น..."
                }
                className="w-full pl-11 pr-10 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] font-medium"
              />
              <button
                type="button"
                onClick={() => {
                  if (quickSearchQuery) {
                    setQuickSearchQuery("");
                    quickSearchInputRef.current?.focus();
                  } else {
                    setIsQuickSearchOpen(false);
                  }
                }}
                aria-label="ปิดค้นหา"
                className="absolute right-2.5 w-8 h-8 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {(() => {
              const q = quickSearchQuery.trim().toLowerCase();
              type JumpResult = {
                jumpKey: string;
                title: string;
                subtitle: string;
                needsExpandGroup?: boolean;
              };
              let results: JumpResult[] = [];

              if (activeTab === "ledger" || activeTab === "bank_account") {
                const searchable: { id: string; date: string; description: string; income: number; expense: number; balance: number; needsExpandGroup?: boolean }[] = [];
                visualRows.forEach((r) => {
                  searchable.push({
                    id: String(r.id),
                    date: r.tx.date ? formatThaiDate(r.tx.date) : "",
                    description: r.displayDescription || r.tx.description || "-",
                    income: r.tx.income || 0,
                    expense: r.tx.expense || 0,
                    balance: r.tx.balance || 0,
                  });
                });
                if (!isGroupExpanded && groupChildren.length > 0) {
                  groupChildren.forEach((childTx) => {
                    searchable.push({
                      id: `child-${childTx.id}`,
                      date: groupDate || (childTx.date ? formatThaiDate(childTx.date) : ""),
                      description: childTx.description || "-",
                      income: childTx.income || 0,
                      expense: childTx.expense || 0,
                      balance: childTx.balance || 0,
                      needsExpandGroup: true,
                    });
                  });
                }
                const filtered = q
                  ? searchable.filter(
                      (item) =>
                        item.description.toLowerCase().includes(q) ||
                        item.date.toLowerCase().includes(q) ||
                        String(item.income).includes(q) ||
                        String(item.expense).includes(q)
                    )
                  : searchable;
                results = filtered.slice(0, 15).map((item) => ({
                  jumpKey: `ledger-${item.id}`,
                  title: item.description,
                  subtitle: `${item.date || "-"} · ${
                    item.income > 0
                      ? `รับ ${formatNum(item.income, 0)} บ.`
                      : item.expense > 0
                      ? `จ่าย ${formatNum(item.expense, 0)} บ.`
                      : `คงเหลือ ${formatNum(item.balance, 0)} บ.`
                  }`,
                  needsExpandGroup: item.needsExpandGroup,
                }));
              } else if (activeTab === "billing") {
                const filtered = q
                  ? billingMembers.filter(
                      (m) =>
                        (m.name || "").toLowerCase().includes(q) ||
                        (m.memberId || "").toLowerCase().includes(q) ||
                        (m.school || "").toLowerCase().includes(q)
                    )
                  : billingMembers;
                results = filtered.slice(0, 15).map((m) => ({
                  jumpKey: `billing-${m.id}`,
                  title: m.name,
                  subtitle: `รหัส ${m.memberId ? String(m.memberId).padStart(3, "0") : "-"} · ${m.school || "-"} · รวม ${formatNum(
                    m.stockMonthly + m.loanEmergencyPay + m.loanNormalPay + m.loanInterest,
                    0
                  )} บ.`,
                }));
              } else if (activeTab === "monthly_shares") {
                const filtered = q
                  ? shareMembers.filter(
                      (m) =>
                        (m.name || "").toLowerCase().includes(q) ||
                        (m.memberId || "").toLowerCase().includes(q) ||
                        (m.school || "").toLowerCase().includes(q)
                    )
                  : shareMembers;
                results = filtered.slice(0, 15).map((m) => ({
                  jumpKey: `shares-${m.id}`,
                  title: m.name,
                  subtitle: `รหัส ${m.memberId ? String(m.memberId).padStart(3, "0") : "-"} · ${m.school || "-"} · หุ้นยกมา ${formatNum(
                    m.stockPrevious || 0,
                    0
                  )} บ.`,
                }));
              }

              const jumpToRow = (res: JumpResult) => {
                if (res.needsExpandGroup) {
                  setIsGroupExpanded(true);
                }
                setIsQuickSearchOpen(false);
                const delay = res.needsExpandGroup ? 80 : 20;
                setTimeout(() => {
                  const targetEl = document.querySelector(`[data-jump-key="${res.jumpKey}"]`) as HTMLElement | null;
                  if (targetEl) {
                    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
                    setHighlightedJumpKey(res.jumpKey);
                    setTimeout(() => {
                      setHighlightedJumpKey((prev) => (prev === res.jumpKey ? null : prev));
                    }, 2600);
                  }
                }, delay);
              };

              if (results.length === 0) {
                return (
                  <div className="py-4 text-center text-base text-zinc-400">
                    ไม่พบรายการที่ตรงกับ "{quickSearchQuery}"
                  </div>
                );
              }

              return (
                <div className="max-h-72 overflow-y-auto space-y-1 pr-1">
                  {results.map((res) => (
                    <button
                      key={res.jumpKey}
                      type="button"
                      onClick={() => jumpToRow(res)}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl text-left hover:bg-emerald-50/90 dark:hover:bg-emerald-950/40 text-zinc-800 dark:text-zinc-100 hover:text-[#009b77] transition-all cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-9 h-9 rounded-2xl bg-zinc-100 dark:bg-zinc-800 group-hover:bg-[#009b77] group-hover:text-white text-zinc-500 flex items-center justify-center shrink-0 transition-colors">
                          <Search size={16} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-base font-bold truncate">{res.title}</div>
                          <div className="text-base text-zinc-500 dark:text-zinc-400 truncate tabular-nums">{res.subtitle}</div>
                        </div>
                      </div>
                      <ChevronRight size={18} className="text-zinc-400 group-hover:text-[#009b77] shrink-0" />
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {/* Contextual Toolbar: School Filter + History Button (only shown for billing/monthly_shares) */}
      {(activeTab === "billing" || activeTab === "monthly_shares") && (
        <div className="pb-1">
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 w-full">
            <div className="flex-1 min-w-0 sm:flex-initial sm:w-60 md:w-64">
                <CustomSelect
                  value={activeTab === "billing" ? billingSchool : shareSchool}
                  onChange={(val) =>
                    activeTab === "billing" ? setBillingSchool(val) : setShareSchool(val)
                  }
                  ariaLabel="เลือกโรงเรียน"
                  leftIcon={<Building2 className="text-[#009b77]" size={16} />}
                  optionIcon={<Building2 size={16} />}
                  options={allSchools.map((school) => ({ value: school, label: school }))}
                  triggerClassName="w-full h-9 sm:h-10 px-3 flex items-center justify-between gap-2 bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-700/80 text-zinc-800 dark:text-zinc-200 rounded-xl text-base font-semibold shadow-2xs hover:border-[#009b77]/60 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowHistoryDiff((v) => !v)}
                title="ดูประวัติการเปลี่ยนแปลงยอดชำระจริง (เทียบกับยอดเรียกเก็บตั้งต้น)"
                aria-label="ดูประวัติการเปลี่ยนแปลงยอดชำระจริง"
                className={`relative h-9 sm:h-10 min-w-[36px] sm:min-w-[40px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-bold shadow-2xs transition-colors shrink-0 ${
                  showHistoryDiff
                    ? "border-[#991b1b] bg-[#991b1b] text-white hover:bg-[#7f1d1d]"
                    : changedMembers.length > 0
                      ? "border-red-300 dark:border-red-900 bg-red-50/90 dark:bg-red-950/30 text-[#991b1b] dark:text-red-300 hover:bg-red-100"
                      : "border-zinc-200/90 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-[#991b1b] hover:text-[#991b1b]"
                }`}
              >
                <History size={16} />
                {changedMembers.length > 0 && (
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded-full text-base font-extrabold inline-flex items-center justify-center tabular-nums ${
                      showHistoryDiff ? "bg-white text-[#991b1b]" : "bg-[#991b1b] text-white"
                    }`}
                  >
                    {changedMembers.length}
                  </span>
                )}
              </button>
          </div>
        </div>
      )}

      {(activeTab === "ledger" || activeTab === "bank_account") && (
        <div className="space-y-4 pb-24 sm:pb-8" id="general-ledger-container">
          <div className="overflow-hidden flex flex-col">
            {/* Live A4 PDF-Style Accounting Sheet */}
            <div className="w-full">
              <div
                ref={ledgerRef}
                className={`w-full ${isLedgerExpanded || ledgerScale >= 1 ? "overflow-x-auto" : "overflow-hidden"}`}
                style={
                  !isLedgerExpanded && ledgerScale < 1 && ledgerInnerHeight
                    ? { height: `${Math.ceil(ledgerInnerHeight * ledgerScale) + 4}px` }
                    : undefined
                }
              >
                <div
                  ref={ledgerInnerRef}
                  className={`flex flex-col w-[794px] min-w-[794px] bg-white text-black px-8 py-9 border border-zinc-200/90 shadow-sm ${
                    ledgerScale >= 1 ? "mx-auto" : ""
                  }`}
                  style={
                    !isLedgerExpanded && ledgerScale < 1
                      ? {
                          transform: `scale(${ledgerScale})`,
                          transformOrigin: "top left",
                        }
                      : undefined
                  }
                >
                  {/* Formal PDF Document Header */}
                  <div className="text-center font-bold mb-5 text-black leading-snug">
                    <p className="text-[20px]">
                      {activeTab === "bank_account" ? "บัญชีแสดงรายละเอียดบัญชีธนาคาร" : "บัญชีแสดงรายรับ-รายจ่ายเงิน"}
                    </p>
                    <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
                    <p className="text-[16px] mt-0.5 font-semibold">
                      {activeTab === "bank_account"
                        ? `บัญชีธนาคาร ธ.ก.ส. เลขที่ 020-1898-49905 ปีงบประมาณ ${settings.fiscalYear}`
                        : selectedMonth === "ทั้งหมด"
                          ? `ประจำปีงบประมาณ ${settings.fiscalYear}`
                          : `ประจำเดือน ${selectedMonth} (รับเงินจาก ${prevMonthName}) ปีงบประมาณ ${settings.fiscalYear}`}
                    </p>
                  </div>

                  {/* Formal PDF Black-Bordered Table */}
                  <table className="w-full table-fixed border-collapse border border-black text-[15px] text-black tabular-nums">
                    <thead>
                      <tr>
                        <th className="border border-black py-2 px-2 text-center font-bold w-[15%]">วันที่</th>
                        <th className="border border-black py-2 px-2 text-center font-bold w-[45%]">รายการ</th>
                        <th className="border border-black py-2 px-2 text-center font-bold w-[13%]">
                          {activeTab === "bank_account" ? "ฝาก (รายรับ)" : "รายรับ"}
                        </th>
                        <th className="border border-black py-2 px-2 text-center font-bold w-[13%]">
                          {activeTab === "bank_account" ? "ถอน (รายจ่าย)" : "รายจ่าย"}
                        </th>
                        <th className="border border-black py-2 px-2 text-center font-bold w-[14%]">คงเหลือ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const isFeeTransferRow = (r: any) => {
                          const d = r?.tx?.description || r?.displayDescription || "";
                          return (
                            d === "จ่ายค่าธรรมเนียมไปทุนดำเนินการ" ||
                            d === "จ่ายค่าธรรมเนียมสมัครสมาชิกใหม่เข้าทุนดำเนินการ"
                          );
                        };
                        const mainRows = visualRows.filter((r) => !isFeeTransferRow(r));
                        const footerFeeRows = visualRows.filter((r) => isFeeTransferRow(r));

                        const renderLedgerRow = (row: any) => {
                          const tx = row.tx;
                          const isNewHighlight = lastAddedTxId !== null && tx.id === lastAddedTxId;

                          if (row.type === "group-header") {
                            return (
                              <tr
                                key={row.id}
                                data-jump-key={`ledger-${row.id}`}
                                onClick={() => setIsGroupExpanded(!isGroupExpanded)}
                                className={`hover:bg-emerald-50/50 cursor-pointer transition-colors ${
                                  highlightedJumpKey === `ledger-${row.id}` ? "bg-emerald-100/90 ring-2 ring-[#009b77]" : ""
                                }`}
                                title="คลิกเพื่อขยายรายละเอียดรายโรงเรียน"
                              >
                                <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap">
                                  {tx.date ? formatThaiDate(tx.date) : ""}
                                </td>
                                <td className="border border-black py-1.5 px-2.5 text-left font-bold">
                                  <span className="flex items-center justify-between gap-2 w-full">
                                    <span>{tx.description}</span>
                                    {isGroupExpanded ? (
                                      <ChevronDown size={14} className="text-[#00b074] shrink-0 print:hidden" />
                                    ) : (
                                      <ChevronRight size={14} className="text-[#00b074] shrink-0 print:hidden" />
                                    )}
                                  </span>
                                </td>
                                <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                                  {tx.income > 0 ? formatNum(tx.income) : "-"}
                                </td>
                                <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                                  {tx.expense > 0 ? formatNum(tx.expense) : "-"}
                                </td>
                                <td className="border border-black py-1.5 px-2 text-right font-bold whitespace-nowrap">
                                  {formatNum(tx.balance)}
                                </td>
                              </tr>
                            );
                          }

                          const sourceList = activeTab === "bank_account" ? bankTransactions : ledgerExpenses;
                          const rawEditableTx =
                            typeof tx.id === "number" ? sourceList.find((item) => item.id === tx.id) : undefined;
                          const isProtectedFeeTx =
                            rawEditableTx?.description === "รับเงินค่าธรรมเนียมสมัครสมาชิกใหม่" ||
                            rawEditableTx?.description === "จ่ายค่าธรรมเนียมไปทุนดำเนินการ" ||
                            rawEditableTx?.description === "จ่ายค่าธรรมเนียมสมัครสมาชิกใหม่เข้าทุนดำเนินการ";
                          const isEditableRow = Boolean(rawEditableTx && !isOpeningTx(rawEditableTx) && !isProtectedFeeTx);

                          const handleRowDoubleClick = () => {
                            if (!rawEditableTx || !isEditableRow) return;
                            setEditingLedgerTx({
                              id: rawEditableTx.id,
                              isBank: activeTab === "bank_account",
                              date: formatThaiDate(rawEditableTx.date) || rawEditableTx.date || "",
                              description: rawEditableTx.description || "",
                              income: String(rawEditableTx.income || 0),
                              expense: String(rawEditableTx.expense || 0),
                            });
                          };

                            const openSchoolCheckoff = () => {
                              const targetLedgerMonth = selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth;
                              const targetBillingMonth = getPreviousThaiMonth(targetLedgerMonth);
                              const targetBillingFy =
                                targetLedgerMonth === "ตุลาคม"
                                  ? String((parseInt(settings.fiscalYear, 10) || 2569) - 1)
                                  : settings.fiscalYear;
                              const uniqueSchoolsList = Array.from(
                                new Set([
                                  ...(members.map((m) => m.school).filter(Boolean) as string[]),
                                  "ศูนย์วิชาการกลุ่ม",
                                  "โรงเรียนนิคมสร้างตนเอง 2",
                                  "โรงเรียนบ้านปราสาททอง",
                                  "โรงเรียนบ้านละหอกตะแบง",
                                  "โรงเรียนบ้านนิคมพัฒนาสายตรี 2",
                                  "โรงเรียนนิคมสร้างตนเอง 1",
                                  "โรงเรียนบ้านโคกระเหย",
                                  "โรงเรียนบ้านสายโท 1",
                                  "สมาชิกสมทบ",
                                ])
                              );
                              const matchedSchool =
                                uniqueSchoolsList.find(
                                  (sch) =>
                                    tx.description === `รับเงินจาก ${getSchoolShortName(sch)}` ||
                                    tx.description === `รับเงินจาก${getSchoolShortName(sch)}` ||
                                    tx.description?.includes(getSchoolShortName(sch))
                                ) || "";
                              if (!matchedSchool) return;

                              const matchedShort = getSchoolShortName(matchedSchool);
                              const billingSnap = computeMonthlyMembers(
                                members,
                                ledgerExpenses,
                                { ...settings, fiscalYear: targetBillingFy, monthName: targetBillingMonth },
                                targetBillingMonth
                              );
                              const schoolMembersInMonth = billingSnap.updatedMembers.filter(
                                (m) => getSchoolShortName(m.school) === matchedShort
                              );
                              const initDraft: Record<string, { paid: boolean; lifeLoan: boolean }> = {};
                              schoolMembersInMonth.forEach((m) => {
                                const key = `${targetBillingFy}__${targetBillingMonth}__${m.memberId}`;
                                const hasExistingLifeLoan = ledgerExpenses.some(
                                  (etx) =>
                                    (etx.description || "").includes("เพื่อชีวิต") &&
                                    (etx.memberId === m.memberId || (etx.description || "").includes(m.name)) &&
                                    (etx.billingMonth === targetLedgerMonth || (etx.date && getFullMonthName(months[parseDateParts(etx.date)?.month ? parseDateParts(etx.date)!.month - 1 : -1] || "") === targetLedgerMonth))
                                );
                                initDraft[key] = schoolCheckoffs[key] || {
                                  paid: false,
                                  lifeLoan: hasExistingLifeLoan,
                                };
                              });
                              setDraftCheckoffs(initDraft);
                              setSchoolCheckoffModal({
                                schoolName: matchedSchool,
                                receiptTitle: row.displayDescription || tx.description || matchedSchool,
                                receiptDate: formatThaiDate(groupDate || tx.date || "") || "",
                                billingMonth: targetBillingMonth,
                                billingFy: targetBillingFy,
                              });
                            };

                            const canEmergencyDelete = Boolean(rawEditableTx && !isOpeningTx(rawEditableTx));

                            return (
                            <tr
                              key={row.id}
                              data-jump-key={`ledger-${row.id}`}
                              onClick={row.isChildOfGroup ? openSchoolCheckoff : undefined}
                              onDoubleClick={isEditableRow ? handleRowDoubleClick : undefined}
                              onContextMenu={
                                canEmergencyDelete && rawEditableTx
                                  ? (e) => {
                                      e.preventDefault();
                                      const amtText =
                                        rawEditableTx.income > 0
                                          ? `รายรับ ${formatNum(rawEditableTx.income, 0)} บ.`
                                          : rawEditableTx.expense > 0
                                          ? `รายจ่าย ${formatNum(rawEditableTx.expense, 0)} บ.`
                                          : "";
                                      setLedgerContextMenu({
                                        x: Math.min(e.clientX, window.innerWidth - 270),
                                        y: Math.min(e.clientY, window.innerHeight - 150),
                                        id: rawEditableTx.id,
                                        isBank: activeTab === "bank_account",
                                        description: rawEditableTx.description || "-",
                                        amountText: amtText,
                                      });
                                    }
                                  : undefined
                              }
                              title={
                                isEditableRow
                                  ? "ดับเบิลคลิกเพื่อแก้ไขหรือลบรายการนี้"
                                  : row.isChildOfGroup
                                    ? "คลิกเพื่อตรวจเช็ครายชื่อผู้จ่าย / ติ๊กจ่ายแล้ว หรือ กู้เพื่อชีวิต"
                                    : undefined
                              }
                              className={`transition-colors duration-700 ${
                                highlightedJumpKey === `ledger-${row.id}`
                                  ? "bg-emerald-100/90 ring-2 ring-[#009b77]"
                                  : isNewHighlight
                                  ? "bg-emerald-100/80"
                                  : isEditableRow
                                    ? "cursor-pointer hover:bg-amber-50/60"
                                    : row.isChildOfGroup
                                      ? "cursor-pointer hover:bg-emerald-50/60"
                                      : ""
                              }`}
                            >
                              <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap">
                                {row.displayDate === "-" ? "-" : (formatThaiDate(row.displayDate) || "")}
                              </td>
                              <td className="border border-black py-1.5 px-2.5 text-left">
                                {row.isFirstChildOfGroup ? (
                                  <span className="flex items-center justify-between gap-2 w-full">
                                    <span>{row.displayDescription || "-"}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setIsGroupExpanded(false);
                                      }}
                                      title="ยุบรวมรายการรับเงินประจำเดือน"
                                      className="p-0.5 rounded hover:bg-emerald-100 text-[#00b074] shrink-0 print:hidden cursor-pointer"
                                    >
                                      <ChevronDown size={13} />
                                    </button>
                                  </span>
                                ) : (
                                  row.displayDescription || "-"
                                )}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                                {tx.income > 0 ? formatNum(tx.income) : "-"}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                                {tx.expense > 0 ? formatNum(tx.expense) : "-"}
                              </td>
                              <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                                {formatNum(tx.balance)}
                              </td>
                            </tr>
                          );
                        };

                        const weightedRows = visualRows.reduce((sum, r) => {
                          const desc = r.type === "group-header" ? r.tx?.description || "" : r.displayDescription || "";
                          return sum + (desc.length > 42 ? 1.65 : 1);
                        }, 0);
                        const emptyCount = Math.max(0, Math.floor(22 - weightedRows));

                        return (
                          <>
                            {mainRows.map(renderLedgerRow)}
                            {Array.from({ length: emptyCount }).map((_, idx) => (
                              <tr key={`ledger-empty-${idx}`}>
                                <td className="border border-black py-1.5 px-2 text-center">-</td>
                                <td className="border border-black py-1.5 px-2.5 text-center">-</td>
                                <td className="border border-black py-1.5 px-2 text-right">-</td>
                                <td className="border border-black py-1.5 px-2 text-right">-</td>
                                <td className="border border-black py-1.5 px-2 text-right">-</td>
                              </tr>
                            ))}
                            {footerFeeRows.map(renderLedgerRow)}
                          </>
                        );
                      })()}

                      {/* Total Row matching PDFDocument1 */}
                      <tr className="font-bold">
                        <td colSpan={2} className="border border-black py-2 px-3 text-center">รวมทั้งสิ้น</td>
                        <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                          {formatNum(
                            (activeTab === "bank_account" || selectedMonth === "ทั้งหมด"
                              ? (filteredProcessedExpenses.find((t) => isOpeningTx(t))?.income || 0)
                              : selectedMonthlyOpening) + displayedTotalInc
                          )}
                        </td>
                        <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                          {formatNum(displayedTotalExp)}
                        </td>
                        <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                          {formatNum(displayedFinalBalValue)}
                        </td>
                      </tr>

                      {/* Thai Baht Text Row matching PDFDocument1 */}
                      <tr className="font-bold">
                        <td colSpan={2} className="border border-black py-2 px-3 text-center">
                          {activeTab === "bank_account" ? "ยอดคงเหลือ (ตัวอักษร)" : "ยอดยกไป (ตัวอักษร)"}
                        </td>
                        <td colSpan={3} className="border border-black py-2 px-3 text-center">
                          {thaiBahtText(displayedFinalBalValue)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Official 5-Signature Block matching PDFDocument1 */}
                  <div className="mt-8 mb-4 text-[15px] text-black space-y-6">
                    <div className="flex justify-center">
                      <span>ลงชื่อ........................................................ประธาน</span>
                    </div>
                    <div className="flex justify-between px-10">
                      <span>ลงชื่อ...................................................เหรัญญิก</span>
                      <span>ลงชื่อ........................................เลขานุการ</span>
                    </div>
                    <div className="flex justify-between px-10">
                      <span>ลงชื่อ...................................................ผู้ตรวจ</span>
                      <span>ลงชื่อ...............................................ผู้ตรวจ</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

        {/* Modal for editing/deleting a ledger row on double-click */}
        {editingLedgerTx && (
          <div className="fixed inset-0 z-[70] overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
              <button
                type="button"
                onClick={() => setEditingLedgerTx(null)}
                aria-label="ปิด"
                className="absolute top-5 right-5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X size={20} />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const nextDate = formatThaiDate(editingLedgerTx.date) || editingLedgerTx.date.trim();
                  const nextDesc = editingLedgerTx.description.trim();
                  const nextIncome = Math.max(0, Number(editingLedgerTx.income) || 0);
                  const nextExpense = Math.max(0, Number(editingLedgerTx.expense) || 0);
                  if (!nextDesc) return;

                  if (editingLedgerTx.isBank) {
                    setBankTransactions(
                      bankTransactions.map((t) =>
                        t.id === editingLedgerTx.id
                          ? { ...t, date: nextDate, description: nextDesc, income: nextIncome, expense: nextExpense }
                          : t
                      )
                    );
                    logAction("แก้ไข", `แก้ไขรายการบัญชีธนาคาร: ${nextDesc} (รับ ${nextIncome}, จ่าย ${nextExpense})`);
                  } else {
                    setLedgerExpenses(
                      ledgerExpenses.map((t) =>
                        t.id === editingLedgerTx.id
                          ? { ...t, date: nextDate, description: nextDesc, income: nextIncome, expense: nextExpense }
                          : t
                      )
                    );
                    logAction("แก้ไข", `แก้ไขรายการบัญชีรายรับ-รายจ่าย: ${nextDesc} (รับ ${nextIncome}, จ่าย ${nextExpense})`);
                  }
                  flashAddedTx(editingLedgerTx.id);
                  setEditingLedgerTx(null);
                }}
                className="space-y-4"
              >
                <div className="flex items-center gap-3 pb-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00b074] flex items-center justify-center shrink-0">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0 pr-8">
                    <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-xl">
                      {editingLedgerTx.isBank ? "แก้ไขรายการบัญชีธนาคาร" : "แก้ไขรายการบัญชี"}
                    </h3>
                    <p className="text-base text-zinc-500 dark:text-zinc-400 tabular-nums">
                      เงินคงเหลือ: <strong className={referenceCashBalance < 0 ? "text-rose-600" : "text-zinc-800 dark:text-zinc-200"}>{formatNum(referenceCashBalance, 0)} บ.</strong>
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    วันที่
                  </label>
                  <ManualDateInput
                    value={editingLedgerTx.date}
                    onChange={(val) => setEditingLedgerTx({ ...editingLedgerTx, date: val })}
                    placeholder="d/mm/yyyy"
                    ariaLabel="วันที่รายการ"
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]/40 focus:border-[#00b074] font-bold"
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    รายละเอียดรายการ
                  </label>
                  <input
                    type="text"
                    required
                    value={editingLedgerTx.description}
                    onChange={(e) => setEditingLedgerTx({ ...editingLedgerTx, description: e.target.value })}
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]/40 focus:border-[#00b074] font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      {editingLedgerTx.isBank ? "ฝาก (รายรับ)" : "รายรับ (บาท)"}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={editingLedgerTx.income}
                      onChange={(e) => setEditingLedgerTx({ ...editingLedgerTx, income: e.target.value })}
                      className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-950 text-emerald-600 dark:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-[#00b074]/40 focus:border-[#00b074] font-bold text-right tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">
                      {editingLedgerTx.isBank ? "ถอน (รายจ่าย)" : "รายจ่าย (บาท)"}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={editingLedgerTx.expense}
                      onChange={(e) => setEditingLedgerTx({ ...editingLedgerTx, expense: e.target.value })}
                      className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-950 text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500 font-bold text-right tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (editingLedgerTx.isBank) {
                        setBankTransactions(bankTransactions.filter((t) => t.id !== editingLedgerTx.id));
                        logAction("ลบ", `ลบรายการบัญชีธนาคาร: ${editingLedgerTx.description}`);
                      } else {
                        setLedgerExpenses(ledgerExpenses.filter((t) => t.id !== editingLedgerTx.id));
                        logAction("ลบ", `ลบรายการบัญชีรายรับ-รายจ่าย: ${editingLedgerTx.description}`);
                      }
                      setEditingLedgerTx(null);
                    }}
                    className="px-5 py-3.5 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 text-rose-600 dark:text-rose-400 font-bold text-base transition-colors cursor-pointer"
                  >
                    ลบรายการ
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-[#009b77] hover:bg-[#008565] text-white font-bold text-base py-3.5 rounded-2xl transition-all shadow-sm cursor-pointer"
                  >
                    บันทึกการแก้ไข
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal for adding new member */}
        {isAddMemberModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
              <button
                onClick={() => setIsAddMemberModalOpen(false)}
                aria-label="ปิด"
                className="absolute top-5 right-5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X size={20} />
              </button>
              
              <form onSubmit={handleAddMemberFormSubmit} className="space-y-4">
                <div className="flex flex-col gap-3.5 pb-1">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00b074] flex items-center justify-center shrink-0">
                      <Users size={22} />
                    </div>
                    <div>
                      <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-xl">
                        จัดการสมาชิก
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 bg-zinc-100 dark:bg-zinc-800 p-1.5 rounded-2xl gap-1">
                    <button
                      type="button"
                      onClick={() => {}}
                      className="py-2.5 px-3 rounded-xl text-base font-bold bg-white dark:bg-zinc-900 text-[#00b074] shadow-xs"
                    >
                      สมัครสมาชิกใหม่
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddMemberModalOpen(false);
                        setIsResignMemberModalOpen(true);
                        setMemberFormError("");
                      }}
                      className="py-2.5 px-3 rounded-xl text-base font-bold text-zinc-500 hover:text-rose-600 transition-colors"
                    >
                      ลาออก
                    </button>
                  </div>
                </div>

                {memberFormError && (
                  <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-base font-bold text-rose-600 dark:text-rose-400 flex items-start gap-2">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                    <span>{memberFormError}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-base font-bold text-slate-500 uppercase tracking-wider mb-1.5">ชื่อ-สกุล *</label>
                      <input
                        type="text"
                        required
                        placeholder="คำนำหน้า ชื่อ นามสกุล"
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                      />
                    </div>
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-base font-bold text-slate-500 uppercase tracking-wider mb-1.5">วันเกิด *</label>
                      <ManualDateInput
                        value={newMemberBirthDate}
                        onChange={(val) => {
                          setNewMemberBirthDate(val);
                          const safeDate = toIsoDateString(val);
                          if (safeDate) {
                            const birth = new Date(safeDate);
                            const today = new Date();
                            let age = today.getFullYear() - birth.getFullYear();
                            const m = today.getMonth() - birth.getMonth();
                            if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
                              age--;
                            }
                            if (age > 60) {
                              setNewMemberSchool("สมาชิกสมทบ");
                              setNewMemberEmploymentType("ข้าราชการบำนาญ");
                            }
                          }
                        }}
                        required
                        placeholder="d/mm/yyyy"
                        ariaLabel="วันเกิด"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                      />
                    </div>
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-base font-bold text-slate-500 uppercase tracking-wider mb-1.5">โรงเรียน/สังกัด *</label>
                      <CustomSelect
                        value={newMemberSchool}
                        onChange={setNewMemberSchool}
                        placeholder="-- เลือกโรงเรียน/สังกัด --"
                        ariaLabel="โรงเรียน/สังกัด"
                        optionIcon={<Building2 size={16} />}
                        options={[
                          { value: "", label: "-- เลือกโรงเรียน/สังกัด --" },
                          { value: "ศูนย์วิชาการกลุ่ม", label: "ศูนย์วิชาการกลุ่ม" },
                          { value: "โรงเรียนนิคมสร้างตนเอง 2", label: "โรงเรียนนิคมสร้างตนเอง 2" },
                          { value: "โรงเรียนบ้านปราสาททอง", label: "โรงเรียนบ้านปราสาททอง" },
                          { value: "โรงเรียนบ้านละหอกตะแบง", label: "โรงเรียนบ้านละหอกตะแบง" },
                          { value: "โรงเรียนนิคมพัฒนาสายตรี 2", label: "โรงเรียนนิคมพัฒนาสายตรี 2" },
                          { value: "โรงเรียนนิคมสร้างตนเอง 1", label: "โรงเรียนนิคมสร้างตนเอง 1" },
                          { value: "โรงเรียนบ้านโคกระเหย", label: "โรงเรียนบ้านโคกระเหย" },
                          { value: "โรงเรียนบ้านสายโท 1", label: "โรงเรียนบ้านสายโท 1" },
                          { value: "สมาชิกสมทบ", label: "สมาชิกสมทบ" },
                        ]}
                      />
                    </div>
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-base font-bold text-slate-500 uppercase tracking-wider mb-1.5">ประเภทบุคลากร *</label>
                      <CustomSelect
                        value={newMemberEmploymentType}
                        onChange={setNewMemberEmploymentType}
                        ariaLabel="ประเภทบุคลากร"
                        optionIcon={<Briefcase size={16} />}
                        options={[
                          { value: "ข้าราชการ", label: "ข้าราชการ" },
                          { value: "พนักงานราชการ", label: "พนักงานราชการ" },
                          { value: "ครูอัตราจ้าง", label: "ครูอัตราจ้าง" },
                          { value: "ลูกจ้างประจำ", label: "ลูกจ้างประจำ" },
                          { value: "ข้าราชการบำนาญ", label: "ข้าราชการบำนาญ" },
                        ]}
                      />
                    </div>
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-base font-bold text-slate-500 uppercase tracking-wider mb-1.5">วันที่เป็นสมาชิก *</label>
                      <ManualDateInput
                        value={newMemberRegisterDate}
                        onChange={(val) => setNewMemberRegisterDate(val)}
                        required
                        placeholder="d/mm/yyyy"
                        ariaLabel="วันที่เป็นสมาชิก"
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                      />
                    </div>
                    <div className="col-span-2 md:col-span-1">
                      <label className="block text-base font-bold text-slate-500 uppercase tracking-wider mb-1.5">หุ้นเริ่มต้น (บาท) *</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={newMemberInitialStock || ""}
                        placeholder="เช่น 500"
                        onChange={(e) => setNewMemberInitialStock(Number(e.target.value))}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                      />
                    </div>
                  </div>
                </div>
                
                <button
                  type="submit"
                  className="w-full mt-4 text-white font-semibold text-xs py-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>บันทึกข้อมูลสมาชิก</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Modal for resign member */}
        {isResignMemberModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
              <button
                onClick={() => setIsResignMemberModalOpen(false)}
                aria-label="ปิด"
                className="absolute top-5 right-5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X size={20} />
              </button>
              
              <form onSubmit={handleResignMemberFormSubmit} className="space-y-4">
                <div className="flex flex-col gap-3.5 pb-1">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center shrink-0">
                      <Users size={22} />
                    </div>
                    <div>
                      <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-xl">
                        จัดการสมาชิก
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 bg-zinc-100 dark:bg-zinc-800 p-1.5 rounded-2xl gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsResignMemberModalOpen(false);
                        setIsAddMemberModalOpen(true);
                        setNewMemberId(generateNextMemberId());
                        setMemberFormError("");
                      }}
                      className="py-2.5 px-3 rounded-xl text-base font-bold text-zinc-500 hover:text-[#00b074] transition-colors"
                    >
                      สมัครสมาชิกใหม่
                    </button>
                    <button
                      type="button"
                      onClick={() => {}}
                      className="py-2.5 px-3 rounded-xl text-base font-bold bg-white dark:bg-zinc-900 text-rose-600 shadow-xs"
                    >
                      ลาออก
                    </button>
                  </div>
                </div>

                {memberFormError && (
                  <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-base font-bold text-rose-600 dark:text-rose-400 flex items-start gap-2">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                    <span>{memberFormError}</span>
                  </div>
                )}

                <div className="space-y-4">
                  <div>
                    <label className="block text-base font-bold text-slate-400 dark:text-slate-400 mb-1">วันที่ *</label>
                    <ManualDateInput
                      value={newDate}
                      onChange={(val) => setNewDate(val)}
                      required
                      placeholder="d/mm/yyyy"
                      ariaLabel="วันที่"
                      className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-base font-bold text-slate-400 dark:text-slate-400 mb-1">โรงเรียน / สังกัด *</label>
                    <CustomSelect
                      value={resignSchool}
                      onChange={(val) => {
                        setResignSchool(val);
                        setResignMemberId("");
                      }}
                      placeholder="-- เลือกโรงเรียน/สังกัด --"
                      ariaLabel="โรงเรียน / สังกัด"
                      optionIcon={<Building2 size={16} />}
                      options={[
                        { value: "", label: "-- เลือกโรงเรียน/สังกัด --" },
                        { value: "ศูนย์วิชาการกลุ่ม", label: "ศูนย์วิชาการกลุ่ม" },
                        { value: "โรงเรียนนิคมสร้างตนเอง 2", label: "โรงเรียนนิคมสร้างตนเอง 2" },
                        { value: "โรงเรียนบ้านปราสาททอง", label: "โรงเรียนบ้านปราสาททอง" },
                        { value: "โรงเรียนบ้านละหอกตะแบง", label: "โรงเรียนบ้านละหอกตะแบง" },
                        { value: "โรงเรียนนิคมพัฒนาสายตรี 2", label: "โรงเรียนนิคมพัฒนาสายตรี 2" },
                        { value: "โรงเรียนนิคมสร้างตนเอง 1", label: "โรงเรียนนิคมสร้างตนเอง 1" },
                        { value: "โรงเรียนบ้านโคกระเหย", label: "โรงเรียนบ้านโคกระเหย" },
                        { value: "โรงเรียนบ้านสายโท 1", label: "โรงเรียนบ้านสายโท 1" },
                        { value: "สมาชิกสมทบ", label: "สมาชิกสมทบ" },
                      ]}
                    />
                  </div>

                  {resignSchool && (
                    <div>
                      <label className="block text-base font-bold text-slate-400 dark:text-slate-400 mb-1">รายชื่อสมาชิก *</label>
                      <CustomSelect
                        value={resignMemberId}
                        onChange={setResignMemberId}
                        placeholder="-- เลือกรายชื่อ --"
                        ariaLabel="รายชื่อสมาชิก"
                        optionIcon={<User size={16} />}
                        options={[
                          { value: "", label: "-- เลือกรายชื่อ --" },
                          ...members
                            .filter((m) => m.school === resignSchool)
                            .sort((a, b) => a.name.localeCompare(b.name))
                            .map((m) => {
                              const activeM = activeMembers.find((am) => am.memberId === m.memberId);
                              const debt = (activeM?.loanBalanceOct ?? m.loanBalanceOct ?? 0) + (activeM?.loanBalanceNov ?? m.loanBalanceNov ?? 0);
                              const stock = (activeM?.updatedTotalStock ?? ((m.stockPrevious || 0) + (m.stockMonthly || 0)));
                              const canResign = !(debt > 0 || (stock - debt) <= 0);
                              return {
                                value: m.memberId,
                                label: `${m.name}${!canResign ? " **" : ""} (รหัส: ${String(m.memberId).padStart(3, "0")})`,
                                disabled: !canResign,
                              };
                            }),
                        ]}
                      />
                    </div>
                  )}

                  {resignMemberId && (() => {
                    const m = activeMembers.find((am) => am.memberId === resignMemberId) || members.find((mem) => mem.memberId === resignMemberId);
                    if (!m) return null;
                    const stockTotal = (m as any).updatedTotalStock ?? ((m.stockPrevious || 0) + (m.stockMonthly || 0));
                    const debtTotal = (m.loanBalanceOct || 0) + (m.loanBalanceNov || 0);
                    const netAfterDebt = stockTotal - debtTotal;
                    return (
                      <div className="p-4 rounded-2xl bg-zinc-50/90 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700 space-y-2 text-base tabular-nums">
                        <div className="flex justify-between items-center">
                          <span className="text-zinc-600 dark:text-zinc-300 font-semibold">ทุนเรือนหุ้นสะสมรวม</span>
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">{formatNum(stockTotal, 0)} บาท</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-zinc-600 dark:text-zinc-300 font-semibold">หนี้สินคงค้างทั้งหมด</span>
                          <span className="font-bold text-rose-600 dark:text-rose-400">-{formatNum(debtTotal, 0)} บาท</span>
                        </div>
                        <div className="flex justify-between items-center pt-2 border-t border-zinc-200 dark:border-zinc-700">
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">เงินที่จะได้รับหลังหักหนี้</span>
                          <span className={`font-extrabold ${netAfterDebt >= 0 ? "text-[#009b77] dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                            {formatNum(netAfterDebt, 0)} บาท
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="bg-rose-50 dark:bg-rose-900/20 p-4 rounded-xl border border-rose-100 dark:border-rose-800/50">
                    <p className="text-xs text-rose-800 dark:text-rose-300">
                      <span className="font-bold">คำเตือน: </span>
                      การลาออกจะทำให้สมาชิกหลุดจากสถานะทันที และระบบจะคำนวณเงินคืน หรือหนี้คงค้างให้ในขั้นตอนถัดไป
                    </p>
                  </div>
                </div>
                
                <button
                  type="submit"
                  className="w-full mt-4 text-white font-semibold text-xs py-2.5 rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 cursor-pointer"
                >
                  <AlertTriangle size={14} />
                  <span>ตรวจสอบการลาออก / ลบ</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Modal for adding general transaction */}
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
              <button
                type="button"
                onClick={() => {
                  setIsAddModalOpen(false);
                  setTxFormError("");
                  setNegativeConfirmInput("");
                }}
                aria-label="ปิด"
                className="absolute top-5 right-5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X size={20} />
              </button>
              
              <form onSubmit={activeTab === "bank_account" ? handleAddBankTx : handleAddGeneralTx} className="space-y-4">
                <div className="flex items-center gap-3 pb-2">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00b074] flex items-center justify-center shrink-0">
                    <Plus size={22} />
                  </div>
                  <div className="min-w-0 pr-8">
                    <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-xl">
                      {activeTab === "bank_account"
                        ? "เพิ่มรายการบัญชีธนาคาร"
                        : modalGroup === "record"
                        ? "บันทึกรายการ"
                        : modalGroup === "borrow"
                        ? "ยื่นกู้"
                        : modalGroup === "payoff"
                        ? "ปิดยอด"
                        : "เพิ่มรายการธุรกรรมทั่วไป"}
                    </h3>
                    <p className="text-base text-zinc-500 dark:text-zinc-400 tabular-nums">
                      เงินคงเหลือ: <strong className={referenceCashBalance < 0 ? "text-rose-600" : "text-zinc-800 dark:text-zinc-200"}>{formatNum(referenceCashBalance, 0)} บ.</strong>
                    </p>
                  </div>
                </div>

                {txFormError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-base font-bold text-rose-600 dark:text-rose-400 flex items-start gap-2">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                    <span>{txFormError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-base font-bold text-slate-600 dark:text-slate-400 mb-1">วันที่ *</label>
                  <ManualDateInput
                    value={newDate}
                    onChange={(val) => setNewDate(val)}
                    required
                    placeholder="d/mm/yyyy"
                    ariaLabel="วันที่"
                    className="w-full px-3 py-2.5 rounded-xl text-base border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074] font-bold"
                  />
                </div>

                {activeTab === "bank_account" ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-base font-bold text-slate-600 dark:text-slate-400 mb-1">รายละเอียด (ไม่บังคับ)</label>
                      <input
                        type="text"
                        value={bankTxDesc}
                        onChange={(e) => setBankTxDesc(e.target.value)}
                        placeholder="เว้นว่างเพื่อใช้ 'ฝากเงิน' หรือ 'ถอนเงิน' อัตโนมัติ"
                        className="w-full px-3 py-2.5 rounded-xl text-base border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074] font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-base font-bold text-slate-600 dark:text-slate-400 mb-1">จำนวนเงิน (ฝากระบุค่าบวก, ถอนระบุค่าติดลบ) *</label>
                      <input
                        type="number"
                        required
                        value={bankTxAmount}
                        onChange={(e) => setBankTxAmount(e.target.value)}
                        placeholder="เช่น 5000 หรือ -2000"
                        className="w-full px-3 py-2.5 rounded-xl text-base border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074] font-bold"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    {modalGroup ? (
                      <div>
                        <label className="block text-base font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                          เลือกประเภท *
                        </label>
                        <div className="grid grid-cols-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl gap-1">
                          {(modalGroup === "record"
                            ? [
                                { value: "เพิ่มหุ้นรายเดือน", label: "ออมเพิ่มรายเดือน" },
                                { value: "ระบุรายละเอียดเอง", label: "ระบุเอง" },
                              ]
                            : modalGroup === "borrow"
                            ? [
                                { value: "ยื่นกู้สามัญ", label: "เงินกู้สามัญ" },
                                { value: "ยื่นกู้ฉุกเฉิน", label: "เงินกู้ฉุกเฉิน" },
                              ]
                            : [
                                { value: "ปิดยอดกู้สามัญ", label: "เงินกู้สามัญ" },
                                { value: "ปิดยอดกู้ฉุกเฉิน", label: "เงินกู้ฉุกเฉิน" },
                              ]
                          ).map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setNewDescCategory(opt.value);
                                setNewName("");
                                setSelectedMemberId(null);
                                setNewLoanAmount(0);
                                setNewExp(0);
                                setNewInc(0);
                                setActualStockInput("");
                                setActualNormalPayInput("");
                                setActualEmergencyPayInput("");
                                setActualInterestInput("");
                                setActualPaymentNote("");
                                setNegativeConfirmInput("");
                                setTxFormError("");
                              }}
                              className={`py-2 px-3 rounded-lg text-base font-bold transition-all ${
                                newDescCategory === opt.value
                                  ? "bg-white dark:bg-zinc-900 text-[#00b074] shadow-xs"
                                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-base font-bold text-slate-600 dark:text-slate-400 mb-1">ประเภทรายการบัญชี *</label>
                        <CustomSelect
                          value={newDescCategory}
                          onChange={(val) => {
                            setNewDescCategory(val);
                            setNewName("");
                            setSelectedMemberId(null);
                            setNewLoanAmount(0);
                            setNewExp(0);
                            setNewInc(0);
                            setActualStockInput("");
                            setActualNormalPayInput("");
                            setActualEmergencyPayInput("");
                            setActualInterestInput("");
                            setActualPaymentNote("");
                            setNegativeConfirmInput("");
                            setTxFormError("");
                          }}
                          ariaLabel="ประเภทรายการบัญชี"
                          optionIcon={<FileText size={16} />}
                          options={[
                            { value: "บันทึกยอดชำระจริงรายบุคคล", label: "บันทึกยอดชำระจริงรายบุคคล (ซิงค์ใบเรียกเก็บ & หุ้น)" },
                            { value: "ยื่นกู้สามัญ", label: "ยื่นกู้สามัญ" },
                            { value: "ยื่นกู้ฉุกเฉิน", label: "ยื่นกู้ฉุกเฉิน" },
                            { value: "ปิดยอดกู้สามัญ", label: "ปิดยอดกู้สามัญ" },
                            { value: "ปิดยอดกู้ฉุกเฉิน", label: "ปิดยอดกู้ฉุกเฉิน" },
                            { value: "เพิ่มหุ้นรายเดือน", label: "เพิ่มหุ้นรายเดือน" },
                            { value: "ระบุรายละเอียดเอง", label: "ระบุรายละเอียดเอง (อื่นๆ)" },
                          ]}
                        />
                      </div>
                    )}

                {newDescCategory !== "ระบุรายละเอียดเอง" ? (
                  <div className="relative">
                    <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1">
                      ชื่อสมาชิก (เลือกจากข้อมูลสมาชิกเท่านั้น) *
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        placeholder="คลิกหรือพิมพ์ค้นหาชื่อ / รหัส / โรงเรียน..."
                        value={newName}
                        onFocus={() => setShowSuggestions(true)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewName(val);
                          const exact = members.find((m) => m.name.trim() === val.trim());
                          setSelectedMemberId(exact ? exact.id : null);
                          setShowSuggestions(true);
                          setTxFormError("");
                        }}
                        className={`w-full px-3 py-2 pr-8 rounded-xl text-xs border bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 font-medium ${
                          selectedMemberObj
                            ? "border-[#00b074] focus:ring-[#00b074]"
                            : newName.trim()
                              ? "border-amber-400 focus:ring-amber-500"
                              : "border-slate-200 dark:border-slate-800 focus:ring-[#00b074]"
                        }`}
                      />
                      {newName && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewName("");
                            setSelectedMemberId(null);
                            setShowSuggestions(true);
                          }}
                          aria-label="ล้างชื่อสมาชิก"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    {selectedMemberObj ? (
                      <div className="mt-1 flex items-center justify-between text-base text-[#008c5c] dark:text-emerald-400 font-semibold">
                        <span className="inline-flex items-center gap-1 truncate">
                          <CheckCircle2 size={12} className="shrink-0" />
                          <span>
                            รหัส {String(selectedMemberObj.memberId).padStart(3, "0")} · {selectedMemberObj.school || "ไม่ระบุโรงเรียน"}
                          </span>
                        </span>
                      </div>
                    ) : (
                      newName.trim() !== "" && (
                        <p className="mt-1 text-base text-amber-600 dark:text-amber-400 font-semibold">
                          กรุณาคลิกเลือกสมาชิกจากรายการในระบบเท่านั้น (ไม่สามารถพิมพ์ชื่อเองได้)
                        </p>
                      )
                    )}

                    {/* Autocomplete Suggestions Dropdown */}
                    {showSuggestions && (
                      <div className="absolute z-20 w-full mt-2 bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 rounded-3xl shadow-2xl max-h-64 overflow-y-auto p-2 space-y-1">
                        {(() => {
                          const query = newName.toLowerCase().trim();
                          const matches = query
                            ? members.filter(
                                (m) =>
                                  (m.name || "").toLowerCase().includes(query) ||
                                  (m.memberId || "").toLowerCase().includes(query) ||
                                  (m.school || "").toLowerCase().includes(query)
                              )
                            : members;
                          if (matches.length === 0) {
                            return (
                              <div className="p-3 text-base text-zinc-400 text-center">
                                {members.length === 0
                                  ? "ยังไม่มีข้อมูลสมาชิกในระบบ กรุณาเพิ่มสมาชิกก่อน"
                                  : `ไม่พบสมาชิกที่ตรงกับ "${newName}"`}
                              </div>
                            );
                          }
                          return matches.slice(0, 12).map((m) => {
                            const isSelected = selectedMemberId === m.id;
                            return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setNewName(m.name);
                                setSelectedMemberId(m.id);
                                const baseM = baselineMembersList.find((bm) => bm.id === m.id);
                                const activeM = activeMembers.find((am) => am.id === m.id);
                                if (newDescCategory === "บันทึกยอดชำระจริงรายบุคคล") {
                                  setActualStockInput(String(baseM ? baseM.baselineStockMonthly : m.stockMonthly || 0));
                                  setActualNormalPayInput(String(baseM ? baseM.baselineLoanNormalPay : m.loanNormalPay || 0));
                                  setActualEmergencyPayInput(String(baseM ? baseM.baselineLoanEmergencyPay : m.loanEmergencyPay || 0));
                                  setActualInterestInput(String(baseM ? baseM.baselineLoanInterest : m.loanInterest || 0));
                                } else if (newDescCategory === "เพิ่มหุ้นรายเดือน") {
                                  setNewInc(activeM?.stockMonthly ?? m.stockMonthly);
                                } else if (newDescCategory === "ปิดยอดกู้สามัญ") {
                                  setNewInc(activeM?.loanBalanceOct ?? m.loanBalanceOct ?? 0);
                                } else if (newDescCategory === "ปิดยอดกู้ฉุกเฉิน") {
                                  setNewInc(activeM?.loanBalanceNov ?? m.loanBalanceNov ?? 0);
                                }
                                setShowSuggestions(false);
                                setTxFormError("");
                              }}
                              className={`w-full text-left px-3 py-2.5 rounded-2xl text-base flex items-center justify-between gap-3 transition-all cursor-pointer ${
                                isSelected
                                  ? "bg-emerald-50/90 dark:bg-emerald-950/40 text-[#009b77] dark:text-emerald-400 font-bold"
                                  : "text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/70"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <span
                                  className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                                    isSelected
                                      ? "bg-[#009b77] text-white shadow-xs"
                                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                                  }`}
                                >
                                  <User size={16} />
                                </span>
                                <div className="min-w-0">
                                  <div className="font-semibold truncate">{m.name}</div>
                                  <div className="text-base text-zinc-400 truncate">{m.school || "ไม่ระบุโรงเรียน"}</div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-base text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-xl tabular-nums">
                                  รหัส {String(m.memberId).padStart(3, "0")}
                                </span>
                                {isSelected && <span className="w-2 h-2 rounded-full bg-[#009b77]" />}
                              </div>
                            </button>
                            );
                          });
                        })()}
                      </div>
                    )}

                    {/* Click-away overlay to dismiss dropdown */}
                    {showSuggestions && (
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowSuggestions(false)}
                      />
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1">รายละเอียดทางบัญชีแบบกำหนดเอง *</label>
                    <input
                      type="text"
                      required
                      placeholder="เช่น ค่าใช้จ่ายเบ็ดเตล็ด..."
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                    />
                  </div>
                )}

                {newDescCategory === "บันทึกยอดชำระจริงรายบุคคล" ? (
                  <div className="space-y-3 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/40">
                    <div className="flex items-center justify-between text-base">
                      <span className="font-bold text-emerald-700 dark:text-emerald-300">
                        ยอดชำระจริงรอบเดือน {activeTxMonthName}
                      </span>
                      {selectedBaselineMemberObj && (
                        <span className="text-zinc-500 dark:text-zinc-400 font-semibold tabular-nums">
                          เรียกเก็บเดิม {formatNum(selectedBaselineMemberObj.baselineRowTotal, 0)} บ.
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-base font-bold text-slate-500 mb-1">
                          ค่าหุ้นรายเดือนจริง (เดิม {formatNum(selectedBaselineMemberObj?.baselineStockMonthly || 0, 0)})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={actualStockInput}
                          onChange={(e) => setActualStockInput(e.target.value)}
                          placeholder="เช่น 1500"
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                        />
                      </div>
                      <div>
                        <label className="block text-base font-bold text-slate-500 mb-1">
                          กู้ฉุกเฉินจ่ายจริง (เดิม {formatNum(selectedBaselineMemberObj?.baselineLoanEmergencyPay || 0, 0)})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={actualEmergencyPayInput}
                          onChange={(e) => setActualEmergencyPayInput(e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                        />
                      </div>
                      <div>
                        <label className="block text-base font-bold text-slate-500 mb-1">
                          กู้สามัญจ่ายจริง (เดิม {formatNum(selectedBaselineMemberObj?.baselineLoanNormalPay || 0, 0)})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={actualNormalPayInput}
                          onChange={(e) => setActualNormalPayInput(e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                        />
                      </div>
                      <div>
                        <label className="block text-base font-bold text-slate-500 mb-1">
                          ดอกเบี้ยจ่ายจริง (เดิม {formatNum(selectedBaselineMemberObj?.baselineLoanInterest || 0, 0)})
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={actualInterestInput}
                          onChange={(e) => setActualInterestInput(e.target.value)}
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 rounded-lg text-xs font-bold tabular-nums border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-base font-bold text-slate-500 mb-1">หมายเหตุ (ไม่บังคับ)</label>
                      <input
                        type="text"
                        value={actualPaymentNote}
                        onChange={(e) => setActualPaymentNote(e.target.value)}
                        placeholder="เช่น สมาชิกขอเพิ่มหุ้นเดือนนี้ / ชำระเกินงวด"
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                      />
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-emerald-200/70 dark:border-emerald-900/40 text-xs font-bold tabular-nums">
                      <span className="text-zinc-600 dark:text-zinc-300">ยอดรับจริงรวมทั้งสิ้น</span>
                      <span className="text-[#00b074] dark:text-emerald-400">
                        {formatNum(
                          (Number(actualStockInput) || 0) +
                            (Number(actualNormalPayInput) || 0) +
                            (Number(actualEmergencyPayInput) || 0) +
                            (Number(actualInterestInput) || 0),
                          0
                        )}{" "}
                        บาท
                      </span>
                    </div>
                  </div>
                ) : (newDescCategory === "ยื่นกู้สามัญ" || newDescCategory === "ยื่นกู้ฉุกเฉิน") ? (
                  <div className="space-y-3">
                    {/* Member Loan Eligibility & Deduction Breakdown Panel */}
                    {selectedMemberObj && loanEligibility && (
                      <div
                        className={`p-3 rounded-xl border text-xs space-y-2 ${
                          loanEligibility.canBorrow
                            ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/60"
                            : "bg-rose-50/70 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-800/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-zinc-800 dark:text-zinc-100">
                            สิทธิ์{newDescCategory}ตามระเบียบ
                          </span>
                          {loanEligibility.canBorrow ? (
                            <span className="font-extrabold text-[#008c5c] dark:text-emerald-300 tabular-nums">
                              กู้ได้สูงสุด {formatNum(loanEligibility.maxLoanAmount, 0)} บาท
                            </span>
                          ) : (
                            <span className="font-bold text-rose-600 dark:text-rose-400">
                              ยังไม่เข้าเกณฑ์กู้
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-base text-zinc-600 dark:text-zinc-300 tabular-nums">
                          <div>
                            หุ้นสะสม:{" "}
                            <strong className="text-zinc-900 dark:text-zinc-100">
                              {formatNum(loanEligibility.memberTotalStock, 0)} บ.
                            </strong>
                          </div>
                          <div>
                            อายุสมาชิก:{" "}
                            <strong className="text-zinc-900 dark:text-zinc-100">
                              {loanEligibility.durationMonths !== null
                                ? `${loanEligibility.durationMonths} เดือน`
                                : "สมาชิกเดิม"}
                            </strong>
                          </div>
                          {loanEligibility.matchedRule && (
                            <>
                              <div>
                                ผ่อนต้น/เดือน:{" "}
                                <strong className="text-zinc-900 dark:text-zinc-100">
                                  {loanEligibility.monthlyInstallment > 0
                                    ? `${formatNum(loanEligibility.monthlyInstallment, 0)} บ.`
                                    : "-"}
                                </strong>
                              </div>
                              <div>
                                เกณฑ์หุ้น:{" "}
                                <strong className="text-zinc-900 dark:text-zinc-100">
                                  {formatNum(loanEligibility.matchedRule.minStock, 0)} -{" "}
                                  {loanEligibility.matchedRule.maxStock !== null
                                    ? formatNum(loanEligibility.matchedRule.maxStock, 0)
                                    : "ขึ้นไป"}
                                </strong>
                              </div>
                            </>
                          )}
                        </div>

                        {loanEligibility.matchedRule?.condition && (
                          <div className="text-base text-zinc-600 dark:text-zinc-400">
                            เงื่อนไข: {loanEligibility.matchedRule.condition}
                          </div>
                        )}

                        {loanEligibility.reason && (
                          <div
                            className={`text-base font-semibold ${
                              loanEligibility.canBorrow
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {loanEligibility.reason}
                          </div>
                        )}

                        {/* Monthly Billing Deduction Option */}
                        <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
                          <label className="flex items-start gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={deductCurrentMonthBill}
                              disabled={currentMonthBillingBreakdown.total <= 0}
                              onChange={(e) => setDeductCurrentMonthBill(e.target.checked)}
                              className="mt-0.5 rounded border-zinc-300 text-[#00b074] focus:ring-[#00b074]"
                            />
                            <span className="text-base leading-snug text-zinc-700 dark:text-zinc-200">
                              <strong>หักค่าเรียกเก็บเดือน{activeTxMonthName}</strong>{" "}
                              {currentMonthBillingBreakdown.total > 0 ? (
                                <>
                                  ({formatNum(currentMonthBillingBreakdown.total, 0)} บ.){" "}
                                  <span
                                    className={
                                      memberHasPaidCurrentMonth
                                        ? "text-emerald-700 dark:text-emerald-400 font-semibold"
                                        : "text-amber-700 dark:text-amber-400 font-semibold"
                                    }
                                  >
                                    {memberHasPaidCurrentMonth ? "• พบการชำระเดือนนี้แล้ว" : "• ยังไม่พบการชำระเดือนนี้"}
                                  </span>
                                </>
                              ) : (
                                <span className="text-zinc-400">(ไม่มียอดเรียกเก็บเดือนนี้)</span>
                              )}
                            </span>
                          </label>

                          {deductCurrentMonthBill && currentMonthBillingBreakdown.total > 0 && (
                            <div className="pl-5 text-base text-zinc-500 dark:text-zinc-400 tabular-nums">
                              รายละเอียด: หุ้น {formatNum(currentMonthBillingBreakdown.stock, 0)}
                              {currentMonthBillingBreakdown.normalPay > 0
                                ? ` + ต้นสามัญ ${formatNum(currentMonthBillingBreakdown.normalPay, 0)}`
                                : ""}
                              {currentMonthBillingBreakdown.emergencyPay > 0
                                ? ` + ต้นฉุกเฉิน ${formatNum(currentMonthBillingBreakdown.emergencyPay, 0)}`
                                : ""}
                              {currentMonthBillingBreakdown.interest > 0
                                ? ` + ดอกเบี้ย ${formatNum(currentMonthBillingBreakdown.interest, 0)}`
                                : ""}
                              {currentMonthBillingBreakdown.fee > 0
                                ? ` + ค่าธรรมเนียม ${formatNum(currentMonthBillingBreakdown.fee, 0)}`
                                : ""}{" "}
                              บาท
                            </div>
                          )}

                          {/* Step-by-Step Disbursement Math */}
                          <div className="bg-white/80 dark:bg-zinc-900/70 rounded-lg p-2 space-y-0.5 text-base tabular-nums">
                            <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                              <span>1. วงเงินขอกู้ใหม่</span>
                              <span className="font-semibold">{formatNum(newLoanAmount || 0, 0)} บ.</span>
                            </div>
                            <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                              <span>2. หักหนี้กู้เดิมคงเหลือ</span>
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                -{formatNum(loanOldDebt, 0)} บ.
                              </span>
                            </div>
                            {loanBillingDeduction > 0 && (
                              <>
                                <div className="flex justify-between text-zinc-500 dark:text-zinc-400 text-base">
                                  <span>คงเหลือหลังหักหนี้เดิม</span>
                                  <span>{formatNum(loanAfterOldDebt, 0)} บ.</span>
                                </div>
                                <div className="flex justify-between text-zinc-600 dark:text-zinc-300">
                                  <span>3. หักค่าเรียกเก็บเดือน{activeTxMonthName}</span>
                                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                                    -{formatNum(loanBillingDeduction, 0)} บ.
                                  </span>
                                </div>
                              </>
                            )}
                            <div className="flex justify-between pt-1 mt-1 border-t border-zinc-200 dark:border-zinc-700 font-bold text-zinc-900 dark:text-zinc-100">
                              <span>รับเงินจริงสุทธิ</span>
                              <span className="text-[#008c5c] dark:text-emerald-400">
                                {formatNum(loanNetDisbursement, 0)} บ.
                              </span>
                            </div>
                            {(newLoanAmount || 0) > 0 && (newLoanAmount || 0) < loanOldDebt + loanBillingDeduction && (
                              <div className="text-base text-rose-600 dark:text-rose-400 font-bold pt-1">
                                วงเงินกู้ใหม่ไม่พอหักหนี้เดิมและค่าเรียกเก็บเดือนนี้ (ขาดอีก{" "}
                                {formatNum(loanOldDebt + loanBillingDeduction - (newLoanAmount || 0), 0)} บ.)
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center justify-between gap-1">
                          <span>วงเงินขอกู้ใหม่ (บาท) *</span>
                          {loanEligibility && loanEligibility.canBorrow && loanEligibility.maxLoanAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setNewLoanAmount(loanEligibility.maxLoanAmount);
                                setTxFormError("");
                              }}
                              className="text-base font-bold text-[#00b074] hover:underline shrink-0"
                            >
                              สูงสุด {formatNum(loanEligibility.maxLoanAmount, 0)}
                            </button>
                          )}
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          max={loanEligibility && loanEligibility.maxLoanAmount > 0 ? loanEligibility.maxLoanAmount : undefined}
                          required
                          placeholder="0.00"
                          value={newLoanAmount || ""}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setNewLoanAmount(val);
                            setTxFormError("");
                          }}
                          className={`w-full px-3 py-2 rounded-xl text-xs border bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 font-bold tabular-nums ${
                            loanEligibility && (newLoanAmount || 0) > loanEligibility.maxLoanAmount
                              ? "border-rose-500 focus:ring-rose-500"
                              : "border-slate-200 dark:border-slate-800 focus:ring-[#00b074]"
                          }`}
                        />
                        {loanEligibility && (newLoanAmount || 0) > loanEligibility.maxLoanAmount && (
                          <p className="mt-1 text-base font-bold text-rose-600 dark:text-rose-400">
                            เกินวงเงินตามระเบียบ (สูงสุด {formatNum(loanEligibility.maxLoanAmount, 0)} บ.)
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center justify-between">
                          <span>รับเงินจริง (รายจ่าย) *</span>
                          {isNewExpEditable && <span className="text-base text-[#00b074] font-medium">แก้ไขได้</span>}
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          placeholder="0.00"
                          readOnly={!isNewExpEditable}
                          onDoubleClick={() => setIsNewExpEditable(true)}
                          onBlur={() => setIsNewExpEditable(false)}
                          value={newExp || ""}
                          onChange={(e) => setNewExp(Number(e.target.value))}
                          className={`w-full px-3 py-2 rounded-xl text-xs border font-bold tabular-nums focus:outline-none transition-all ${
                            isNewExpEditable
                              ? "border-[#00b074] bg-transparent text-slate-800 dark:text-slate-100 cursor-text"
                              : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                          }`}
                        />
                      </div>
                    </div>

                    {(() => {
                      const loanPrincipalAmt = Math.max(0, Number(newLoanAmount) || 0);
                      const monthlyPrincipal = loanPrincipalAmt > 0 && (loanEligibility?.monthlyInstallment || 0) > 0
                        ? Math.min(loanPrincipalAmt, loanEligibility!.monthlyInstallment)
                        : (loanEligibility?.monthlyInstallment || 0);
                      const monthlyInterest = Math.round(loanPrincipalAmt * 0.015 * 100) / 100;
                      const monthlyTotal = monthlyPrincipal + monthlyInterest;
                      return (
                        <div>
                          <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1">
                            จ่ายเดือนละ (ต้นรวมดอก)
                          </label>
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={
                              loanPrincipalAmt > 0
                                ? `${formatNum(monthlyTotal, 0)} บาท (ต้น ${formatNum(monthlyPrincipal, 0)} + ดอก ${formatNum(monthlyInterest, 0)})`
                                : "0 บาท"
                            }
                            className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-100/90 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200 font-bold tabular-nums cursor-not-allowed focus:outline-none"
                          />
                        </div>
                      );
                    })()}
                  </div>
                ) : (newDescCategory === "ปิดยอดกู้สามัญ" || newDescCategory === "ปิดยอดกู้ฉุกเฉิน") ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1">จำนวนเงิน (รายรับสหกรณ์) (บาท) *</label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        placeholder="0.00"
                        value={newInc || ""}
                        onChange={(e) => setNewInc(Number(e.target.value))}
                        className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] font-bold tabular-nums"
                      />
                    </div>
                    {(() => {
                      const payoffPrincipal = newDescCategory === "ปิดยอดกู้สามัญ"
                        ? (selectedMemberObj?.loanBalanceOct || 0)
                        : (selectedMemberObj?.loanBalanceNov || 0);
                      const payoffInterest = Math.round(payoffPrincipal * 0.015 * 100) / 100;
                      const paidAmt = Math.max(0, Number(newInc) || 0);
                      const interestPaid = Math.min(paidAmt, payoffInterest);
                      const principalPaid = Math.min(Math.max(0, paidAmt - interestPaid), payoffPrincipal);
                      const remainingInterest = Math.max(0, payoffInterest - interestPaid);
                      const remainingPrincipal = Math.max(0, payoffPrincipal - principalPaid);
                      const remainingAfterPayoff = remainingPrincipal + remainingInterest;
                      return (
                        <div className="space-y-1.5">
                          <label className="block text-base font-bold text-slate-500 dark:text-slate-400">
                            ยอดคงเหลือหลังจากปิด (หักดอกเบี้ยก่อนค่อยหักต้น)
                          </label>
                          <input
                            type="text"
                            readOnly
                            tabIndex={-1}
                            value={`${formatNum(remainingAfterPayoff, 0)} บาท`}
                            className={`w-full px-4 py-3 rounded-2xl text-base border font-bold tabular-nums cursor-not-allowed focus:outline-none ${
                              remainingAfterPayoff === 0
                                ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 text-[#009b77] dark:text-emerald-400"
                                : "border-zinc-200/80 dark:border-zinc-700 bg-zinc-100/90 dark:bg-zinc-800/80 text-zinc-800 dark:text-zinc-200"
                            }`}
                          />
                          {selectedMemberObj && (
                            <div className="text-base text-zinc-500 dark:text-zinc-400 tabular-nums">
                              หักดอกเบี้ย {formatNum(interestPaid, 0)} บ. · หักต้น {formatNum(principalPaid, 0)} บ. | คงเหลือต้น {formatNum(remainingPrincipal, 0)} บ. + ดอก {formatNum(remainingInterest, 0)} บ.
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ) : newDescCategory === "เพิ่มหุ้นรายเดือน" ? (
                  <div>
                    <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1 flex items-center justify-between">
                      <span>จำนวนเงิน (รายรับสหกรณ์) (บาท) *</span>
                      {isNewIncEditable && <span className="text-base text-[#00b074] font-medium">แก้ไขได้</span>}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      placeholder="0.00"
                      readOnly={!isNewIncEditable}
                      onDoubleClick={() => setIsNewIncEditable(true)}
                      onBlur={() => setIsNewIncEditable(false)}
                      value={newInc || ""}
                      onChange={(e) => setNewInc(Number(e.target.value))}
                      className={`w-full px-3 py-2 rounded-xl text-xs border font-bold focus:outline-none transition-all ${
                        isNewIncEditable
                          ? "border-[#00b074] bg-transparent text-slate-800 dark:text-slate-100 cursor-text"
                          : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 cursor-not-allowed"
                      }`}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1">จำนวนรายรับ (บาท)</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={newInc || ""}
                        onChange={(e) => setNewInc(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                      />
                    </div>
                    <div>
                      <label className="block text-base font-bold text-slate-500 dark:text-slate-400 mb-1">จำนวนรายจ่าย (บาท)</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={newExp || ""}
                        onChange={(e) => setNewExp(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-slate-800 bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00b074]"
                      />
                    </div>
                  </div>
                )}
                  </>
                )}

                {/* Negative Balance Confirmation Guard */}
                {willBalanceGoNegative && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 space-y-2">
                    <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                      <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-bold">คำเตือน: ยอดเงินคงเหลือจะติดลบ</div>
                        <div className="text-base tabular-nums">
                          คงเหลือเดิม {formatNum(referenceCashBalance, 0)} บ. → หลังทำรายการจะเหลือ{" "}
                          <strong>{formatNum(projectedCashBalance, 0)} บาท</strong>
                        </div>
                      </div>
                    </div>
                    <div>
                      <label className="block text-base font-bold text-rose-700 dark:text-rose-300 mb-1">
                        หากต้องการบันทึกรายการให้เงินติดลบจริง กรุณาพิมพ์คำว่า &quot;ยืนยัน&quot;
                      </label>
                      <input
                        type="text"
                        value={negativeConfirmInput}
                        onChange={(e) => {
                          setNegativeConfirmInput(e.target.value);
                          setTxFormError("");
                        }}
                        placeholder="พิมพ์คำว่า ยืนยัน"
                        className="w-full px-3 py-2 rounded-lg text-xs font-bold border border-rose-300 dark:border-rose-700 bg-white dark:bg-zinc-900 text-rose-700 dark:text-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={activeTab !== "bank_account" && txFormMode !== "smart" && isLifeLoanAndNoDebt}
                  className={`w-full mt-2 text-white font-semibold text-base py-3 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 ${
                    activeTab !== "bank_account" && txFormMode !== "smart" && isLifeLoanAndNoDebt
                      ? "bg-slate-300 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50"
                      : willBalanceGoNegative
                        ? negativeConfirmInput.trim() === "ยืนยัน"
                          ? "bg-rose-600 hover:bg-rose-700 cursor-pointer"
                          : "bg-rose-400 hover:bg-rose-500 cursor-pointer"
                        : "bg-[#00b074] hover:bg-[#009662] cursor-pointer"
                  }`}
                >
                  <Plus size={18} />
                  <span>
                    {willBalanceGoNegative
                      ? "ยืนยันบันทึก (ยอดเงินติดลบ)"
                      : activeTab === "bank_account"
                        ? "บันทึกรายการธนาคาร"
                        : txFormMode === "smart"
                          ? "บันทึกธุรกรรมด่วน"
                          : "บันทึกธุรกรรม"}
                  </span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Resign Process Modal */}
        {isResignProcessModalOpen && (
          <div className="fixed inset-0 z-[60] overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
              <button
                onClick={() => {
                  setIsResignProcessModalOpen(false);
                  setIsAddModalOpen(true);
                }}
                aria-label="ปิดหน้าต่าง"
                className="absolute top-5 right-5 w-9 h-9 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
              >
                <X size={20} />
              </button>
              
              {(() => {
                const memberToResign =
                  monthlyComputation.updatedMembers.find(m => m.memberId === resignMemberId) ||
                  members.find(m => m.memberId === resignMemberId);
                if (!memberToResign) return <div className="text-center p-4">ไม่พบข้อมูลสมาชิก</div>;

                const totalStock = (memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0);
                const totalLoan = memberToResign.loanBalanceNov || 0;
                const isSept30 = toIsoDateString(newDate).endsWith("-09-30");
                const actualDividendPercent = isSept30 ? resignDividendPercent : 0;
                const dividendAmount = Math.round(totalStock * (actualDividendPercent / 100) * 100) / 100;
                const netAmount = totalStock - totalLoan + dividendAmount - resignOtherExpenses;

                const handleConfirmResign = () => {
                  if (resignConfirmInput.trim() !== "ยืนยัน") {
                    setResignFormError("กรุณาพิมพ์คำว่า ยืนยัน ให้ถูกต้อง");
                    return;
                  }
                  setResignFormError("");

                  const newRecord = {
                    id: Date.now().toString(),
                    memberId: memberToResign.memberId,
                    name: memberToResign.name,
                    school: memberToResign.school,
                    employmentType: memberToResign.employmentType,
                    resignDate: newDate,
                    totalStock,
                    totalLoan,
                    dividendPercent: actualDividendPercent,
                    dividendAmount,
                    otherExpenses: resignOtherExpenses,
                    netAmount,
                    calculatedAt: new Date().toISOString(),
                  };

                  const saved = localStorage.getItem("prasat_v3_resigned_records");
                  const records = saved ? JSON.parse(saved) : [];
                  localStorage.setItem("prasat_v3_resigned_records", JSON.stringify([newRecord, ...records]));

                  setMembers(members.filter((m) => m.id !== memberToResign.id));

                  const detailParts = [
                    `คืนหุ้น ${totalStock.toLocaleString("th-TH")}`,
                    totalLoan > 0 ? `หักหนี้ ${totalLoan.toLocaleString("th-TH")}` : null,
                    dividendAmount > 0 ? `บวกปันผล ${dividendAmount.toLocaleString("th-TH")}` : null,
                    resignOtherExpenses > 0 ? `หักค่าใช้จ่ายอื่นๆ ${resignOtherExpenses.toLocaleString("th-TH")}` : null,
                    netAmount >= 0
                      ? `รับจริง ${netAmount.toLocaleString("th-TH")} บ.`
                      : `ต้องชำระเพิ่ม ${Math.abs(netAmount).toLocaleString("th-TH")} บ.`,
                  ]
                    .filter(Boolean)
                    .join(" ");

                  const newTx: ExpenseTransaction = {
                    id: Math.max(0, ...expenses.map((t) => t.id)) + 1,
                    date: formatThaiDate(newDate) || newDate,
                    description: `ลาออก: ${memberToResign.name} (${detailParts})`,
                    income: netAmount < 0 ? Math.abs(netAmount) : 0,
                    expense: netAmount > 0 ? netAmount : 0,
                  };
                  setExpenses([...expenses, newTx]);
                  syncSelectedMonthForDate(newDate);
                  flashAddedTx(newTx.id);
                  
                  logAction(
                    "จำหน่าย",
                    `จำหน่ายสมาชิก/ลาออก: ${memberToResign.name} (${memberToResign.memberId}) มีผลวันที่: ${formatThaiDate(newDate)}, คืนหุ้น: ${totalStock}, หักหนี้: ${totalLoan}, ปันผล: ${dividendAmount}, หักอื่นๆ: ${resignOtherExpenses}, ยอดรับสุทธิ: ${netAmount}`
                  );

                  setIsResignProcessModalOpen(false);
                  setResignConfirmInput("");
                  setResignMemberId("");
                  setResignOtherExpenses(0);
                };

                return (
                  <div className="space-y-5">
                    <div className="flex items-start gap-3.5 pr-8">
                      <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100 dark:border-rose-900/50">
                        <UserMinus size={22} />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                          ดำเนินการลาออกสมาชิก
                        </h3>
                        <p className="text-base text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {memberToResign.name}
                        </p>
                      </div>
                    </div>

                    {resignFormError && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-600 dark:text-rose-400">
                        {resignFormError}
                      </div>
                    )}

                    <div className="space-y-3 text-xs">
                      <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-800/50 p-2 rounded-lg">
                        <span className="text-slate-500 font-bold">ทุนเรือนหุ้นสะสมรวม</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{totalStock.toLocaleString()} บาท</span>
                      </div>
                      <div className="flex justify-between items-center bg-rose-50 dark:bg-rose-900/20 p-2 rounded-lg">
                        <span className="text-rose-600 font-bold">หนี้สินคงค้างทั้งหมด</span>
                        <span className="font-bold text-rose-600">-{totalLoan.toLocaleString()} บาท</span>
                      </div>
                      {isSept30 && (
                        <div className="flex justify-between items-center bg-green-50 dark:bg-green-900/20 p-2 rounded-lg">
                          <span className="text-green-600 font-bold">เงินปันผล ({resignDividendPercent}%)</span>
                          <span className="font-bold text-green-600">+{dividendAmount.toLocaleString()} บาท</span>
                        </div>
                      )}
                      
                      <div className="flex justify-between items-center bg-amber-50 dark:bg-amber-900/20 p-2 rounded-lg">
                        <span className="text-amber-700 dark:text-amber-300 font-bold flex-1">ค่าใช้จ่ายอื่นๆ (ระบุยอดที่ต้องหัก)</span>
                        <input
                          type="number"
                          min={0}
                          value={resignOtherExpenses || ""}
                          onChange={(e) => setResignOtherExpenses(Number(e.target.value))}
                          className="w-24 px-2 py-1 rounded text-right text-xs border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-950 text-amber-700 dark:text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-500 font-bold"
                          placeholder="0"
                        />
                      </div>
                      
                      <div className="flex justify-between items-center bg-purple-50 dark:bg-purple-900/20 p-3 rounded-lg border border-purple-100 dark:border-purple-800/50">
                        <span className="text-purple-700 dark:text-purple-300 font-bold text-sm">ยอดเงินสุทธิที่ได้รับ</span>
                        <span className={`font-black text-sm ${netAmount < 0 ? "text-rose-600" : "text-purple-700 dark:text-purple-300"}`}>
                          {netAmount < 0 ? "" : "+"}{netAmount.toLocaleString()} บาท
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                      <div className="text-base text-zinc-600 dark:text-zinc-300 font-bold">
                        พิมพ์คำว่า <span className="text-rose-600 font-extrabold text-base bg-rose-50 dark:bg-rose-950/20 px-1.5 py-0.5 rounded">ยืนยัน</span> เพื่อดำเนินการลาออก *
                      </div>
                      <input
                        type="text"
                        value={resignConfirmInput}
                        onChange={(e) => setResignConfirmInput(e.target.value)}
                        placeholder="พิมพ์ ยืนยัน"
                        className="w-full px-4 py-3 rounded-2xl text-base border border-rose-200 dark:border-rose-800 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 text-center font-bold transition-all"
                      />
                      <button
                        onClick={handleConfirmResign}
                        disabled={resignConfirmInput.trim() !== "ยืนยัน"}
                        className="w-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-base py-3.5 rounded-2xl transition-all shadow-md shadow-rose-600/20 flex items-center justify-center gap-2"
                      >
                        <UserMinus size={18} />
                        ยืนยันการลาออกและจำหน่ายสมาชิก
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* School Monthly Payment Checkoff & Life Loan Modal */}
        {schoolCheckoffModal && (() => {
          const billingSnap = computeMonthlyMembers(
            members,
            ledgerExpenses,
            { ...settings, fiscalYear: schoolCheckoffModal.billingFy, monthName: schoolCheckoffModal.billingMonth },
            schoolCheckoffModal.billingMonth
          );
          const billingFyNum = parseInt(schoolCheckoffModal.billingFy, 10) || 2569;
          const directPaymentTxs = billingSnap.resolvedExpenses.filter((tx) => {
            if (
              tx.effectiveBillingFiscalYear !== billingFyNum ||
              tx.effectiveBillingMonth !== schoolCheckoffModal.billingMonth
            ) {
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
          const matchedModalShort = getSchoolShortName(schoolCheckoffModal.schoolName);
          const schoolMembersList = billingSnap.updatedMembers.filter((m) => {
            if (getSchoolShortName(m.school) !== matchedModalShort) return false;
            const memberDirectCash = directPaymentTxs
              .filter((tx) => doesTxMatchMember(tx, m))
              .reduce((sum, tx) => {
                if (tx.txCategory === "loan_borrow" && (tx.deductedBillingAmount || 0) > 0) {
                  return sum + (tx.deductedBillingAmount || 0);
                }
                return sum + (tx.income || 0);
              }, 0);
            return Math.max(0, m.updatedRowTotal - memberDirectCash) > 0;
          });
          const targetLedgerMonth = selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth;

          const handleSaveSchoolCheckoffs = () => {
            const nextCheckoffs = { ...schoolCheckoffs, ...draftCheckoffs };
            setSchoolCheckoffs(nextCheckoffs);
            setSettings({ ...settings, schoolCheckoffs: nextCheckoffs });
            try {
              localStorage.setItem("prasat_v3_school_checkoffs", JSON.stringify(nextCheckoffs));
            } catch {
              // ignore storage quota errors
            }

            // Remove previously auto-generated กู้เพื่อชีวิต rows for this school's members in targetLedgerMonth
            const schoolMemberIds = new Set(schoolMembersList.map((m) => m.memberId));
            const schoolMemberNames = new Set(schoolMembersList.map((m) => m.name));
            let updatedExpenses = ledgerExpenses.filter((etx) => {
              const isAutoLifeLoan =
                etx.txCategory === "loan_borrow" &&
                (etx.description || "").startsWith("กู้เพื่อชีวิต ") &&
                (etx.billingMonth === targetLedgerMonth) &&
                ((etx.memberId && schoolMemberIds.has(etx.memberId)) ||
                  (etx.memberName && schoolMemberNames.has(etx.memberName)));
              return !isAutoLifeLoan;
            });

            let nextId = Math.max(0, ...updatedExpenses.map((t) => (typeof t.id === "number" ? t.id : 0))) + 1;
            const addedLifeLoanNames: string[] = [];

            schoolMembersList.forEach((m) => {
              const key = `${schoolCheckoffModal.billingFy}__${schoolCheckoffModal.billingMonth}__${m.memberId}`;
              const st = nextCheckoffs[key] || { paid: false, lifeLoan: false };
              const unpaidPrincipal = (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0);
              if (st.lifeLoan && unpaidPrincipal > 0) {
                const txDate = schoolCheckoffModal.receiptDate || getTodayManualThaiDate();
                updatedExpenses.push({
                  id: nextId++,
                  date: txDate,
                  description: `กู้เพื่อชีวิต ${m.name}`,
                  income: 0,
                  expense: unpaidPrincipal,
                  txCategory: "loan_borrow",
                  memberId: m.memberId,
                  memberName: m.name,
                  billingMonth: targetLedgerMonth,
                  loanAmount: unpaidPrincipal,
                });
                addedLifeLoanNames.push(`${m.name} (${formatNum(unpaidPrincipal, 0)} บ.)`);
              }
            });

            setLedgerExpenses(updatedExpenses);
            logAction(
              "ตรวจรับเงินรายโรงเรียน",
              `${schoolCheckoffModal.receiptTitle} (${schoolCheckoffModal.billingMonth})` +
                (addedLifeLoanNames.length > 0 ? ` · กู้เพื่อชีวิต: ${addedLifeLoanNames.join(", ")}` : "")
            );
            setSchoolCheckoffModal(null);
          };

          const totalLifeLoanExpense = schoolMembersList.reduce((sum, m) => {
            const key = `${schoolCheckoffModal.billingFy}__${schoolCheckoffModal.billingMonth}__${m.memberId}`;
            const st = draftCheckoffs[key] || { paid: false, lifeLoan: false };
            const principal = (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0);
            return sum + (st.lifeLoan ? principal : 0);
          }, 0);

          const totalCashExpected = schoolMembersList.reduce((sum, m) => {
            const key = `${schoolCheckoffModal.billingFy}__${schoolCheckoffModal.billingMonth}__${m.memberId}`;
            const st = draftCheckoffs[key] || { paid: false, lifeLoan: false };
            if (!st.paid && !st.lifeLoan) return sum;
            const stockAndInterest = (m.stockMonthly || 0) + (m.loanInterest || 0);
            const principal = (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0);
            return sum + (st.lifeLoan ? stockAndInterest : stockAndInterest + principal);
          }, 0);

          const allPaidChecked =
            schoolMembersList.length > 0 &&
            schoolMembersList.every((m) => {
              const key = `${schoolCheckoffModal.billingFy}__${schoolCheckoffModal.billingMonth}__${m.memberId}`;
              const st = draftCheckoffs[key] || { paid: false, lifeLoan: false };
              return st.paid && !st.lifeLoan;
            });

          const handleToggleAllPaid = () => {
            const nextVal = !allPaidChecked;
            setDraftCheckoffs((prev) => {
              const next = { ...prev };
              schoolMembersList.forEach((m) => {
                const key = `${schoolCheckoffModal.billingFy}__${schoolCheckoffModal.billingMonth}__${m.memberId}`;
                next[key] = { paid: nextVal, lifeLoan: false };
              });
              return next;
            });
          };

          const attachKey = `${schoolCheckoffModal.billingFy}__${schoolCheckoffModal.billingMonth}__${schoolCheckoffModal.schoolName}`;
          const currentAttachment = schoolAttachments[attachKey];

          const handleAttachFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = typeof reader.result === "string" ? reader.result : "";
              const nextMap = { ...schoolAttachments, [attachKey]: { name: file.name, dataUrl } };
              setSchoolAttachments(nextMap);
              try {
                localStorage.setItem("prasat_v3_school_attachments", JSON.stringify(nextMap));
              } catch {
                // ignore storage quota errors
              }
            };
            reader.readAsDataURL(file);
            e.target.value = "";
          };

          const handleRemoveAttachment = () => {
            const nextMap = { ...schoolAttachments };
            delete nextMap[attachKey];
            setSchoolAttachments(nextMap);
            try {
              localStorage.setItem("prasat_v3_school_attachments", JSON.stringify(nextMap));
            } catch {
              // ignore storage quota errors
            }
          };

          const handleMemberAttachFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            if (!file || !pendingMemberAttachKey) return;
            const targetKey = pendingMemberAttachKey;
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = typeof reader.result === "string" ? reader.result : "";
              const nextMap = { ...schoolAttachments, [targetKey]: { name: file.name, dataUrl } };
              setSchoolAttachments(nextMap);
              try {
                localStorage.setItem("prasat_v3_school_attachments", JSON.stringify(nextMap));
              } catch {
                // ignore storage quota errors
              }
            };
            reader.readAsDataURL(file);
            e.target.value = "";
            setPendingMemberAttachKey(null);
          };

          const handleRemoveMemberAttachment = (memberKey: string) => {
            const nextMap = { ...schoolAttachments };
            delete nextMap[memberKey];
            setSchoolAttachments(nextMap);
            try {
              localStorage.setItem("prasat_v3_school_attachments", JSON.stringify(nextMap));
            } catch {
              // ignore storage quota errors
            }
          };

          return (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-8 sm:p-4">
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-4xl relative my-auto space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[#009b77] flex items-center justify-center shrink-0 border border-emerald-100 dark:border-emerald-900/50">
                      <Building2 size={22} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                        {schoolCheckoffModal.receiptTitle}
                      </h3>
                      <p className="text-base text-zinc-500 dark:text-zinc-400 mt-0.5">
                        เรียกเก็บประจำเดือน {schoolCheckoffModal.billingMonth} · สมาชิก {schoolMembersList.length} คน
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={attachFileInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleAttachFileChange}
                      className="hidden"
                    />
                    <input
                      ref={memberAttachInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleMemberAttachFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => attachFileInputRef.current?.click()}
                      title={currentAttachment ? `แนบไฟล์กลุ่มแล้ว: ${currentAttachment.name}` : "แนบไฟล์แบบกลุ่ม (ทั้งโรงเรียน)"}
                      aria-label="แนบไฟล์แบบกลุ่ม"
                      className={`px-3.5 py-2 rounded-2xl text-base font-bold border inline-flex items-center gap-2 transition-all cursor-pointer ${
                        currentAttachment
                          ? "bg-emerald-50 border-[#009b77]/40 text-[#009b77] dark:bg-emerald-950/40 dark:text-emerald-400"
                          : "bg-zinc-50 border-zinc-200 text-zinc-600 hover:border-[#009b77]/50 hover:text-[#009b77] dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      <Paperclip size={17} />
                      <span>แนบไฟล์กลุ่ม</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleAllPaid}
                      className={`px-3.5 py-2 rounded-2xl text-base font-bold border transition-all cursor-pointer inline-flex items-center gap-2 ${
                        allPaidChecked
                          ? "bg-emerald-50 border-[#009b77]/40 text-[#009b77] dark:bg-emerald-950/40 dark:text-emerald-400"
                          : "bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-[#009b77]/50 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
                      }`}
                    >
                      <CheckCircle2 size={16} />
                      <span>จ่ายแล้วทั้งหมด</span>
                    </button>
                  </div>
                </div>

                {currentAttachment && (
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 text-base">
                    <a
                      href={currentAttachment.dataUrl}
                      download={currentAttachment.name}
                      className="inline-flex items-center gap-2 font-semibold text-[#009b77] dark:text-emerald-400 hover:underline truncate"
                    >
                      <Paperclip size={16} className="shrink-0" />
                      <span className="truncate">{currentAttachment.name}</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleRemoveAttachment}
                      aria-label="ลบไฟล์แนบ"
                      className="text-zinc-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="max-h-[55vh] overflow-auto rounded-2xl border border-zinc-200/80 dark:border-zinc-800">
                  {schoolMembersList.length === 0 ? (
                    <div className="py-8 text-center text-base text-zinc-400">
                      ไม่พบข้อมูลสมาชิกในสังกัดนี้
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-base">
                      <thead className="sticky top-0 z-10 bg-zinc-50 dark:bg-zinc-800/95 border-b border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300">
                        <tr>
                          <th className="py-3 px-3 font-bold text-center whitespace-nowrap">รหัส</th>
                          <th className="py-3 px-3 font-bold whitespace-nowrap">ชื่อ-สกุล</th>
                          <th className="py-3 px-3 font-bold text-right whitespace-nowrap">หุ้น</th>
                          <th className="py-3 px-3 font-bold text-right whitespace-nowrap">ฉุกเฉิน</th>
                          <th className="py-3 px-3 font-bold text-right whitespace-nowrap">สามัญ</th>
                          <th className="py-3 px-3 font-bold text-right whitespace-nowrap">ดอก</th>
                          <th className="py-3 px-3 font-bold text-right whitespace-nowrap">รวม</th>
                          <th className="py-3 px-3 font-bold text-center whitespace-nowrap">สถานะ</th>
                          <th className="py-3 px-3 font-bold text-center whitespace-nowrap">แนบสลิป</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                        {schoolMembersList.map((m) => {
                          const key = `${schoolCheckoffModal.billingFy}__${schoolCheckoffModal.billingMonth}__${m.memberId}`;
                          const st = draftCheckoffs[key] || { paid: false, lifeLoan: false };
                          const emergPay = m.loanEmergencyPay || 0;
                          const normalPay = m.loanNormalPay || 0;
                          const principal = emergPay + normalPay;
                          const stockAndInterest = (m.stockMonthly || 0) + (m.loanInterest || 0);
                          const fullTotal = stockAndInterest + principal;
                          const isUnset = !st.paid && !st.lifeLoan;
                          const memberAttachment = schoolAttachments[key];

                          return (
                            <tr
                              key={m.id}
                              className={`transition-colors ${
                                st.lifeLoan
                                  ? "bg-amber-50/70 dark:bg-amber-950/20"
                                  : st.paid
                                  ? "bg-emerald-50/30 dark:bg-emerald-950/10"
                                  : "bg-white dark:bg-zinc-900"
                              }`}
                            >
                              <td className="py-3 px-3 text-center font-mono tabular-nums text-zinc-500 whitespace-nowrap">
                                {String(m.memberId).padStart(3, "0")}
                              </td>
                              <td className="py-3 px-3 font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                {m.name}
                              </td>
                              <td className="py-3 px-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                {(m.stockMonthly || 0) > 0 ? formatNum(m.stockMonthly || 0, 0) : "-"}
                              </td>
                              <td className="py-3 px-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                {emergPay > 0 ? formatNum(emergPay, 0) : "-"}
                              </td>
                              <td className="py-3 px-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                {normalPay > 0 ? formatNum(normalPay, 0) : "-"}
                              </td>
                              <td className="py-3 px-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                {(m.loanInterest || 0) > 0 ? formatNum(m.loanInterest || 0, 0) : "-"}
                              </td>
                              <td className="py-3 px-3 text-right font-bold tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                                {isUnset ? "-" : formatNum(st.lifeLoan ? stockAndInterest : fullTotal, 0)}
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <div className="inline-flex items-center p-1 rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/70 dark:border-zinc-700 gap-1">
                                  <button
                                    type="button"
                                    title="รอตรวจสอบ"
                                    aria-label={`รอตรวจสอบ ${m.name}`}
                                    onClick={() =>
                                      setDraftCheckoffs((prev) => ({
                                        ...prev,
                                        [key]: { paid: false, lifeLoan: false },
                                      }))
                                    }
                                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                                      isUnset
                                        ? "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 shadow-xs"
                                        : "text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                                    }`}
                                  >
                                    <Clock size={16} />
                                  </button>
                                  <button
                                    type="button"
                                    title="จ่ายแล้ว"
                                    aria-label={`จ่ายแล้ว ${m.name}`}
                                    onClick={() =>
                                      setDraftCheckoffs((prev) => ({
                                        ...prev,
                                        [key]: { paid: true, lifeLoan: false },
                                      }))
                                    }
                                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                                      st.paid
                                        ? "bg-[#009b77] text-white shadow-xs"
                                        : "text-zinc-400 hover:text-[#009b77]"
                                    }`}
                                  >
                                    <CheckCircle2 size={16} />
                                  </button>
                                  {principal > 0 && (
                                    <button
                                      type="button"
                                      title="กู้เพื่อชีวิต"
                                      aria-label={`กู้เพื่อชีวิต ${m.name}`}
                                      onClick={() =>
                                        setDraftCheckoffs((prev) => ({
                                          ...prev,
                                          [key]: { paid: false, lifeLoan: true },
                                        }))
                                      }
                                      className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                                        st.lifeLoan
                                          ? "bg-amber-500 text-white shadow-xs"
                                          : "text-zinc-400 hover:text-amber-600"
                                      }`}
                                    >
                                      <ShieldCheck size={16} />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                {memberAttachment ? (
                                  <div className="inline-flex items-center gap-1">
                                    <a
                                      href={memberAttachment.dataUrl}
                                      download={memberAttachment.name}
                                      title={`ดาวน์โหลด: ${memberAttachment.name}`}
                                      aria-label={`ดาวน์โหลด ${memberAttachment.name}`}
                                      className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800 text-[#009b77] dark:text-emerald-400 inline-flex items-center justify-center hover:bg-emerald-100 transition-colors"
                                    >
                                      <Paperclip size={16} />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveMemberAttachment(key)}
                                      title={`ลบไฟล์ ${memberAttachment.name}`}
                                      aria-label={`ลบสลิป ${m.name}`}
                                      className="w-6 h-6 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center cursor-pointer"
                                    >
                                      <X size={13} />
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPendingMemberAttachKey(key);
                                      memberAttachInputRef.current?.click();
                                    }}
                                    title={`แนบสลิป (${m.name})`}
                                    aria-label={`แนบสลิป ${m.name}`}
                                    className="w-9 h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-500 hover:border-[#009b77]/50 hover:text-[#009b77] inline-flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <Paperclip size={16} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-zinc-50/90 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700 space-y-1.5 text-base tabular-nums">
                  <div className="flex justify-between items-center">
                    <span className="text-zinc-600 dark:text-zinc-300 font-semibold">ยอดรับเงินสุทธิ</span>
                    <span className="font-bold text-[#009b77] dark:text-emerald-400">{formatNum(totalCashExpected, 0)} บาท</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-zinc-600 dark:text-zinc-300 font-semibold">รายจ่ายกู้เพื่อชีวิต (บันทึกลงเดือน{targetLedgerMonth})</span>
                    <span className="font-bold text-amber-700 dark:text-amber-400">{formatNum(totalLifeLoanExpense, 0)} บาท</span>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setSchoolCheckoffModal(null)}
                    className="flex-1 py-3.5 rounded-2xl text-base font-bold border border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSchoolCheckoffs}
                    className="flex-1 py-3.5 rounded-2xl text-base font-bold bg-[#009b77] hover:bg-[#008565] text-white shadow-md shadow-emerald-600/20 transition-all cursor-pointer"
                  >
                    บันทึกข้อมูล
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* History Comparison Banner (Dark Red #991b1b) for Billing & Monthly Shares */}
        {(activeTab === "billing" || activeTab === "monthly_shares") && showHistoryDiff && (
          <div className="bg-red-50/90 dark:bg-red-950/25 border border-red-200 dark:border-red-900/60 rounded-2xl p-3 sm:p-4 space-y-2.5 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <History size={16} className="text-[#991b1b] dark:text-red-400 shrink-0" />
                <span className="text-xs sm:text-sm font-extrabold text-[#991b1b] dark:text-red-300">
                  ประวัติการปรับยอดจ่ายจริงเทียบกับใบเรียกเก็บตั้งต้น ({selectedMonth})
                </span>
              </div>
              <div className="inline-flex items-center bg-white dark:bg-zinc-900 p-0.5 rounded-xl border border-red-200/80 dark:border-red-900/50 text-base font-bold">
                <button
                  type="button"
                  onClick={() => setSheetVersion("updated")}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    sheetVersion === "updated"
                      ? "bg-[#00b074] text-white"
                      : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900"
                  }`}
                >
                  ชุดสรุปเล่ม (อัพเดทจริง)
                </button>
                <button
                  type="button"
                  onClick={() => setSheetVersion("baseline")}
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    sheetVersion === "baseline"
                      ? "bg-[#991b1b] text-white"
                      : "text-zinc-600 dark:text-zinc-300 hover:text-zinc-900"
                  }`}
                >
                  ชุดประชุม (ยอดเดิมตั้งต้น)
                </button>
              </div>
            </div>

            {activeMeetingCutoffIso && (
              <div className="text-base text-zinc-600 dark:text-zinc-300">
                วันตัดยอดประชุมเดือน{selectedMonth}: <strong className="text-zinc-900 dark:text-zinc-100">{formatThaiDate(activeMeetingCutoffIso)}</strong> (รายการหลังวันตัดยอดจะยกไปเข้าบัญชีรับ-จ่ายเดือนถัดไปอัตโนมัติ)
              </div>
            )}

            {changedMembers.length === 0 ? (
              <div className="text-xs text-zinc-600 dark:text-zinc-300 bg-white/80 dark:bg-zinc-900/70 rounded-xl px-3 py-2 border border-red-100 dark:border-red-900/40">
                ยังไม่มีรายการแก้ไขยอดชำระจริงที่ต่างจากยอดเรียกเก็บตั้งต้นในเดือน{selectedMonth}
              </div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {changedMembers.map((cm) => (
                  <div
                    key={cm.id}
                    className="bg-white dark:bg-zinc-900 rounded-xl px-3 py-2 border border-red-200/70 dark:border-red-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">{cm.name}</span>
                      <span className="text-base text-zinc-500 ml-1.5">({cm.school})</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 tabular-nums">
                      {cm.changes.map((chg, cIdx) => (
                        <span
                          key={`${cm.id}-${chg.field}-${cIdx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/50 text-base"
                        >
                          <span className="text-zinc-600 dark:text-zinc-300">{chg.label}:</span>
                          <span className="font-extrabold text-[#991b1b] dark:text-red-400 line-through">
                            {formatNum(chg.before, 0)}
                          </span>
                          <span className="text-zinc-400">→</span>
                          <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                            {formatNum(chg.after, 0)}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "billing" && (
          <div className="overflow-hidden flex flex-col">
            <div className="p-2.5 sm:p-5 w-full bg-white text-black rounded-2xl">
              <div
                ref={billingRef}
                className={`w-full ${isBillingExpanded || billingScale >= 1 ? "overflow-x-auto" : "overflow-hidden"}`}
                style={
                  !isBillingExpanded && billingScale < 1 && billingInnerHeight
                    ? { height: `${Math.ceil(billingInnerHeight * billingScale) + 4}px` }
                    : undefined
                }
              >
                <div
                  className="inline-flex flex-col w-max min-w-[1122px]"
                  ref={billingInnerRef}
                  style={
                    !isBillingExpanded && billingScale < 1
                      ? {
                          transform: `scale(${billingScale})`,
                          transformOrigin: "top left",
                        }
                      : undefined
                  }
                >
                <div className="text-center font-bold mb-4 text-black">
                  <p className="text-[24px]">บัญชีแสดงรายละเอียดเงินสวัสดิการออมทรัพย์กลุ่มครูปราสาท</p>
                  <p className="text-[18px] mt-1">{billingSchool}</p>
                  <p className="text-[18px] mt-1">
                    ประจำเดือน {selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth} พ.ศ. {settings.fiscalYear}
                    {sheetVersion === "baseline" ? " (ยอดเรียกเก็บตั้งต้น - ชุดประชุม)" : ""}
                  </p>
                </div>
                
                <table className="w-full border-collapse border border-black text-[16px] text-center text-black tabular-nums">
                  <thead>
                    <tr>
                      <th className="border border-black p-0 align-middle w-10 font-bold text-[16px]" rowSpan={3}><div className="flex items-center justify-center -rotate-90 h-24 w-10 text-[16px] font-bold">ที่</div></th>
                      <th className="border border-black p-0 align-middle w-14 font-bold text-[16px]" rowSpan={3}><div className="flex items-center justify-center -rotate-90 h-24 w-14 text-[16px] font-bold">สมาชิกเลขที่</div></th>
                      <th className="border border-black p-2 align-middle font-bold text-[16px]" rowSpan={3}>ชื่อ - สกุล</th>
                      <th className="border border-black p-0 align-middle w-10 font-bold text-[16px]" rowSpan={3}>
                        <div className="flex items-center justify-center -rotate-90 h-24 w-10 text-[15px] font-bold whitespace-nowrap">ค่าธรรมเนียม</div>
                      </th>
                      <th className="border border-black p-1 align-middle font-bold text-[16px]" colSpan={3}>หุ้นสะสม (บาท)</th>
                      <th className="border border-black p-1 align-middle font-bold text-[16px]" colSpan={3}>ยอดหักเงินกู้</th>
                      <th className="border border-black p-1 align-middle font-bold w-24 text-[16px]" rowSpan={3}>รวมเงิน<br/>ทั้งสิ้น</th>
                      <th className="border border-black p-1 align-middle font-bold text-[16px]" colSpan={2}>เงินกู้คงเหลือ</th>
                      <th className="border border-black p-1 align-middle font-bold w-16 text-[16px]" rowSpan={3}>ดอกเบี้ย<br/>สะสม</th>
                    </tr>
                    <tr>
                      <th className="border border-black p-1 font-bold w-20 text-[16px]" rowSpan={2}>หุ้นสะสม<br/>เดือน<br/>{getPreviousThaiMonth(selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth)}</th>
                      <th className="border border-black p-1 font-bold w-20 text-[16px]" rowSpan={2}>ค่าหุ้น<br/>รายเดือน</th>
                      <th className="border border-black p-1 font-bold w-20 text-[16px]" rowSpan={2}>ทุนเรือนหุ้น<br/>รวม</th>
                      <th className="border border-black p-1 font-bold text-[16px]" colSpan={2}>เงินกู้</th>
                      <th className="border border-black p-1 font-bold w-16 text-[16px]" rowSpan={2}>ดอกเบี้ย</th>
                      <th className="border border-black p-1 font-bold w-24 text-[16px]" rowSpan={2}>{selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth}</th>
                      <th className="border border-black p-1 font-bold w-24 text-[16px]" rowSpan={2}>{getNextThaiMonth(selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth)}</th>
                    </tr>
                    <tr>
                      <th className="border border-black p-1 font-bold w-20 text-[16px]">ฉุกเฉิน</th>
                      <th className="border border-black p-1 font-bold w-20 text-[16px]">สามัญ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {billingMembers.map((m, idx) => {
                      const rowTotal = m.stockMonthly + m.loanEmergencyPay + m.loanNormalPay + m.loanInterest;
                      const baseRow = getBaselineForRow(m);
                      const baseStockMonthly = baseRow ? (baseRow.stockMonthly || 0) : m.stockMonthly;
                      const baseEmergPay = baseRow ? (baseRow.loanEmergencyPay || 0) : m.loanEmergencyPay;
                      const baseNormalPay = baseRow ? (baseRow.loanNormalPay || 0) : m.loanNormalPay;
                      const baseInterest = baseRow ? (baseRow.loanInterest || 0) : m.loanInterest;
                      const baseRowTotal = baseStockMonthly + baseEmergPay + baseNormalPay + baseInterest;

                      const diffStock = showHistoryDiff && sheetVersion === "updated" && baseStockMonthly !== m.stockMonthly;
                      const diffEmerg = showHistoryDiff && sheetVersion === "updated" && baseEmergPay !== m.loanEmergencyPay;
                      const diffNormal = showHistoryDiff && sheetVersion === "updated" && baseNormalPay !== m.loanNormalPay;
                      const diffInterest = showHistoryDiff && sheetVersion === "updated" && baseInterest !== m.loanInterest;
                      const diffTotal = showHistoryDiff && sheetVersion === "updated" && baseRowTotal !== rowTotal;
                      const rowHasDiff = diffStock || diffEmerg || diffNormal || diffInterest || diffTotal;

                      return (
                        <tr
                          key={m.id}
                          data-jump-key={`billing-${m.id}`}
                          className={`transition-colors duration-500 ${
                            highlightedJumpKey === `billing-${m.id}`
                              ? "bg-emerald-100/90 ring-2 ring-[#009b77]"
                              : rowHasDiff
                              ? "bg-red-50/40"
                              : ""
                          }`}
                        >
                          <td className="border border-black p-1.5">{idx + 1}</td>
                          <td className="border border-black p-1.5">{m.memberId ? String(m.memberId).padStart(3, '0') : "-"}</td>
                          <td className="border border-black p-1.5 text-left pl-2 whitespace-nowrap">
                            {m.name}
                            {rowHasDiff && (
                              <span className="ml-1.5 text-base font-extrabold text-[#991b1b]">(ปรับยอด)</span>
                            )}
                          </td>
                          <td className="border border-black p-1.5">{m.fee > 0 ? formatNum(m.fee) : "-"}</td>
                          <td className="border border-black p-1.5">{((m as any).calculatedStockPrevious || m.stockPrevious) > 0 ? formatNum((m as any).calculatedStockPrevious || m.stockPrevious, 0) : "-"}</td>
                          <td className={`border border-black p-1.5 ${diffStock ? "bg-red-100/80" : ""}`}>
                            {diffStock && (
                              <div className="text-base font-extrabold text-[#991b1b] leading-tight">
                                เดิม {formatNum(baseStockMonthly, 0)}
                              </div>
                            )}
                            <div className={diffStock ? "font-bold" : ""}>{m.stockMonthly > 0 ? formatNum(m.stockMonthly, 0) : "-"}</div>
                          </td>
                          <td className={`border border-black p-1.5 ${diffStock ? "bg-red-50/80 font-bold" : ""}`}>
                            {(((m as any).calculatedStockPrevious || m.stockPrevious) + m.stockMonthly) > 0 ? formatNum(((m as any).calculatedStockPrevious || m.stockPrevious) + m.stockMonthly, 0) : "-"}
                          </td>
                          <td className={`border border-black p-0 ${diffEmerg ? "bg-red-100/80" : ""}`}>
                            {diffEmerg && (
                              <div className="text-base font-extrabold text-[#991b1b] leading-tight pt-0.5">
                                เดิม {formatNum(baseEmergPay, 0)}
                              </div>
                            )}
                            {m.loanEmergencyPay > 0 ? (
                              <div className="flex w-full h-full min-h-[24px]">
                                <div className="w-1/3 border-r border-dashed border-black flex items-center justify-center">{m.loanEmergencyCount || 1}</div>
                                <div className={`w-2/3 flex items-center justify-center ${diffEmerg ? "font-bold" : ""}`}>{formatNum(m.loanEmergencyPay, 0)}</div>
                              </div>
                            ) : <div className="flex w-full h-full min-h-[24px] items-center justify-center">-</div>}
                          </td>
                          <td className={`border border-black p-0 ${diffNormal ? "bg-red-100/80" : ""}`}>
                            {diffNormal && (
                              <div className="text-base font-extrabold text-[#991b1b] leading-tight pt-0.5">
                                เดิม {formatNum(baseNormalPay, 0)}
                              </div>
                            )}
                            {m.loanNormalPay > 0 ? (
                              <div className="flex w-full h-full min-h-[24px]">
                                <div className="w-1/3 border-r border-dashed border-black flex items-center justify-center">{m.loanNormalCount || 1}</div>
                                <div className={`w-2/3 flex items-center justify-center ${diffNormal ? "font-bold" : ""}`}>{formatNum(m.loanNormalPay, 0)}</div>
                              </div>
                            ) : <div className="flex w-full h-full min-h-[24px] items-center justify-center">-</div>}
                          </td>
                          <td className={`border border-black p-1.5 ${diffInterest ? "bg-red-100/80" : ""}`}>
                            {diffInterest && (
                              <div className="text-base font-extrabold text-[#991b1b] leading-tight">
                                เดิม {formatNum(baseInterest, 0)}
                              </div>
                            )}
                            <div className={diffInterest ? "font-bold" : ""}>{m.loanInterest > 0 ? formatNum(m.loanInterest, 0) : "-"}</div>
                          </td>
                          <td className={`border border-black p-1.5 ${diffTotal ? "bg-red-100/80" : ""}`}>
                            {diffTotal && (
                              <div className="text-base font-extrabold text-[#991b1b] leading-tight">
                                เดิม {formatNum(baseRowTotal, 0)}
                              </div>
                            )}
                            <div className={diffTotal ? "font-bold" : ""}>{rowTotal > 0 ? formatNum(rowTotal) : "-"}</div>
                          </td>
                          <td className="border border-black p-1.5 text-center">
                            {((m.loanBalanceJun !== undefined && selectedMonth === "มิถุนายน" ? m.loanBalanceJun : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0) + (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0))) > 0 ? formatNum(m.loanBalanceJun !== undefined && selectedMonth === "มิถุนายน" ? m.loanBalanceJun : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0) + (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0)), 0) : "-")}
                          </td>
                          <td className="border border-black p-1.5 text-center">
                            {((m.loanBalanceJul !== undefined && selectedMonth === "มิถุนายน" ? m.loanBalanceJul : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0))) > 0 ? formatNum(m.loanBalanceJul !== undefined && selectedMonth === "มิถุนายน" ? m.loanBalanceJul : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0)), 0) : "-")}
                          </td>
                          <td className="border border-black p-1.5">{m.interestAccumulated > 0 ? formatNum(m.interestAccumulated, 0) : "-"}</td>
                        </tr>
                      );
                    })}
                    {Array.from({ length: Math.max(0, uniformSchoolRowCount - billingMembers.length) }).map((_, idx) => (
                      <tr key={`empty-${idx}`}>
                        <td className="border border-black p-1.5 text-transparent">.</td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                      </tr>
                    ))}
                    <tr className="font-bold">
                      <td colSpan={3} className="border border-black p-2 text-center">รวมทั้งสิ้น</td>
                      <td className="border border-black p-2">{formatNum(billingMembers.reduce((sum, m) => sum + m.fee, 0), 0) || "0"}</td>
                      <td className="border border-black p-2">{formatNum(billingMembers.reduce((sum, m) => sum + ((m as any).calculatedStockPrevious || m.stockPrevious), 0), 0)}</td>
                      <td className="border border-black p-2">{formatNum(billingMembers.reduce((sum, m) => sum + m.stockMonthly, 0), 0)}</td>
                      <td className="border border-black p-2">{formatNum(billingMembers.reduce((sum, m) => sum + (((m as any).calculatedStockPrevious || m.stockPrevious) + m.stockMonthly), 0), 0)}</td>
                      <td className="border border-black p-2">{formatNum(billingMembers.reduce((sum, m) => sum + m.loanEmergencyPay, 0), 0)}</td>
                      <td className="border border-black p-2">{formatNum(billingMembers.reduce((sum, m) => sum + m.loanNormalPay, 0), 0)}</td>
                      <td className="border border-black p-2">{formatNum(billingMembers.reduce((sum, m) => sum + m.loanInterest, 0), 0)}</td>
                      <td className="border border-black p-2">
                        {formatNum(billingMembers.reduce((sum, m) => sum + (m.stockMonthly + m.loanEmergencyPay + m.loanNormalPay + m.loanInterest), 0))}
                      </td>
                      <td className="border border-black p-2">
                        {formatNum(billingMembers.reduce((sum, m) => sum + (m.loanBalanceJun !== undefined && selectedMonth === "มิถุนายน" ? m.loanBalanceJun : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0) + (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0))), 0), 0)}
                      </td>
                      <td className="border border-black p-2">
                        {formatNum(billingMembers.reduce((sum, m) => sum + (m.loanBalanceJul !== undefined && selectedMonth === "มิถุนายน" ? m.loanBalanceJul : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0))), 0), 0)}
                      </td>
                      <td className="border border-black p-2">
                        {formatNum(billingMembers.reduce((sum, m) => sum + m.interestAccumulated, 0), 0)}
                      </td>
                    </tr>
                    <tr className="font-bold">
                      <td colSpan={3} className="border border-black p-2 text-center">รวมเงิน (ตัวอักษร)</td>
                      <td colSpan={11} className="border border-black p-2 text-left pl-4">
                        {(() => {
                          const total = billingMembers.reduce((sum, m) => sum + (m.stockMonthly + m.loanEmergencyPay + m.loanNormalPay + m.loanInterest), 0);
                          return thaiBahtText(total);
                        })()}
                      </td>
                    </tr>
                  </tbody>
                </table>
                
                <div className="flex mt-8 mb-6 text-[16px] text-black w-full px-4">
                  <div className="w-1/3 flex flex-col font-bold leading-relaxed">
                    <p>โอนเงิน</p>
                    <p>บัญชีกลุ่มสวัสดิการครูปราสาท</p>
                    <p>020-1898-49905</p>
                    <p>ธนาคาร ธ.ก.ส.</p>
                  </div>
                  <div className="w-2/3 flex flex-col justify-center gap-8 pl-10">
                    <div className="flex justify-between">
                      <div className="w-1/2">(ลงชื่อ).................................... ประธาน</div>
                      <div className="w-1/2">(ลงชื่อ).................................... เหรัญญิก</div>
                    </div>
                    <div className="flex justify-between">
                      <div className="w-1/2">(ลงชื่อ).................................... ผู้ตรวจ</div>
                      <div className="w-1/2">(ลงชื่อ).................................... ผู้ตรวจ</div>
                    </div>
                  </div>
                </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "monthly_shares" && (
          <div className="overflow-hidden flex flex-col">
            <div className="p-2.5 sm:p-5 w-full bg-white text-black rounded-2xl">
              <div
                ref={sharesRef}
                className={`w-full ${isSharesExpanded || sharesScale >= 1 ? "overflow-x-auto" : "overflow-hidden"}`}
                style={
                  !isSharesExpanded && sharesScale < 1 && sharesInnerHeight
                    ? { height: `${Math.ceil(sharesInnerHeight * sharesScale) + 4}px` }
                    : undefined
                }
              >
                <div
                  className="inline-flex flex-col w-max min-w-[1200px]"
                  ref={sharesInnerRef}
                  style={
                    !isSharesExpanded && sharesScale < 1
                      ? {
                          transform: `scale(${sharesScale})`,
                          transformOrigin: "top left",
                        }
                      : undefined
                  }
                >
                <div className="text-center font-bold mb-5 text-black">
                  <p className="text-[24px]">
                    บัญชีแสดงรายละเอียดเงินค่าหุ้นปีงบประมาณ {settings.fiscalYear} {shareSchool}
                    {sheetVersion === "baseline" ? " (ยอดตั้งต้น - ชุดประชุม)" : ""}
                  </p>
                  <p className="text-[18px] mt-1">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
                </div>
                
                <table className="w-full border-collapse border border-black text-base text-center text-black tabular-nums">
                  <thead>
                    <tr>
                      <th className="border border-black p-2 align-middle w-10 font-bold text-base bg-slate-50" rowSpan={2}>ที่</th>
                      <th className="border border-black p-2 align-middle w-12 font-bold text-base bg-slate-50" rowSpan={2}>สมาชิก<br/>เลขที่</th>
                      <th className="border border-black p-2 align-middle font-bold text-base bg-slate-50 w-auto" rowSpan={2}>ชื่อ-สกุล</th>
                      <th className="border border-black p-2 align-middle w-16 font-bold text-base bg-slate-50" rowSpan={2}>ยกมา<br/>จากต้นปี</th>
                      <th className="border border-black p-1.5 align-middle font-bold text-base bg-slate-50" colSpan={3}>หุ้น ปี พ.ศ. {parseInt(settings.fiscalYear) - 1}</th>
                      <th className="border border-black p-1.5 align-middle font-bold text-base bg-slate-50" colSpan={9}>หุ้น ปี พ.ศ. {settings.fiscalYear}</th>
                      <th className="border border-black p-2 align-middle w-16 font-bold text-base bg-slate-50" rowSpan={2}>รวม</th>
                    </tr>
                    <tr>
                      {fiscalMonths.map((m) => (
                        <th key={m} className="border border-black p-1.5 font-bold w-16 text-base bg-slate-50">{getShortMonthName(m)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shareMembers.map((m, idx) => {
                      const currentMonthIdx = fiscalMonths.indexOf(selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth);
                      const monthsMap: Record<string, number> | undefined = (m as any).updatedMonthsData || m.stockMonths;
                      const baseRow = getBaselineForRow(m);
                      const baseMonthsMap: Record<string, number> | undefined = baseRow
                        ? ((baseRow as any).baselineMonthsData || (baseRow as any).updatedMonthsData || baseRow.stockMonths)
                        : undefined;

                      let yearStockContributed = 0;
                      let baseYearStockContributed = 0;
                      fiscalMonths.slice(0, currentMonthIdx + 1).forEach((month) => {
                        const shortMo = getShortMonthName(month);
                        const val =
                          monthsMap && monthsMap[shortMo] !== undefined
                            ? monthsMap[shortMo]
                            : monthsMap && monthsMap[month] !== undefined
                              ? monthsMap[month]
                              : isMemberActiveInFiscalMonthAndYear(m, month, settings.fiscalYear)
                                ? m.stockMonthly
                                : 0;
                        yearStockContributed += val;

                        const baseVal =
                          baseMonthsMap && baseMonthsMap[shortMo] !== undefined
                            ? baseMonthsMap[shortMo]
                            : baseMonthsMap && baseMonthsMap[month] !== undefined
                              ? baseMonthsMap[month]
                              : baseRow && isMemberActiveInFiscalMonthAndYear(baseRow, month, settings.fiscalYear)
                                ? baseRow.stockMonthly
                                : val;
                        baseYearStockContributed += baseVal;
                      });

                      const totalRow = m.stockPrevious + yearStockContributed;
                      const baseTotalRow = (baseRow ? baseRow.stockPrevious : m.stockPrevious) + baseYearStockContributed;
                      const diffRowTotal = showHistoryDiff && sheetVersion === "updated" && baseTotalRow !== totalRow;

                      return (
                        <tr
                          key={m.id}
                          data-jump-key={`shares-${m.id}`}
                          className={`transition-colors duration-500 ${
                            highlightedJumpKey === `shares-${m.id}`
                              ? "bg-emerald-100/90 ring-2 ring-[#009b77]"
                              : diffRowTotal
                              ? "bg-red-50/40"
                              : "hover:bg-slate-50/40"
                          }`}
                        >
                          <td className="border border-black p-1.5 font-medium">{idx + 1}</td>
                          <td className="border border-black p-1.5">{m.memberId ? String(m.memberId).padStart(3, '0') : "-"}</td>
                          <td className="border border-black p-1.5 text-left pl-3 whitespace-nowrap font-medium text-base">
                            {m.name}
                            {diffRowTotal && (
                              <span className="ml-1.5 text-base font-extrabold text-[#991b1b]">(ปรับยอด)</span>
                            )}
                          </td>
                          <td className="border border-black p-1.5 text-right pr-3 font-mono">
                            {m.stockPrevious > 0 ? formatNum(m.stockPrevious, 0) : ""}
                          </td>
                          {fiscalMonths.map((month, mIdx) => {
                            const shortMo = getShortMonthName(month);
                            const isMemActive = isMemberActiveInFiscalMonthAndYear(m, month, settings.fiscalYear);
                            const cellValue =
                              monthsMap && monthsMap[shortMo] !== undefined
                                ? monthsMap[shortMo]
                                : monthsMap && monthsMap[month] !== undefined
                                  ? monthsMap[month]
                                  : isMemActive
                                    ? m.stockMonthly
                                    : 0;
                            const baseCellValue =
                              baseMonthsMap && baseMonthsMap[shortMo] !== undefined
                                ? baseMonthsMap[shortMo]
                                : baseMonthsMap && baseMonthsMap[month] !== undefined
                                  ? baseMonthsMap[month]
                                  : cellValue;
                            const cellDiff = showHistoryDiff && sheetVersion === "updated" && mIdx <= currentMonthIdx && baseCellValue !== cellValue;

                            return (
                              <td key={month} className={`border border-black p-1.5 font-mono ${cellDiff ? "bg-red-100/80" : ""}`}>
                                {cellDiff && (
                                  <div className="text-base font-extrabold text-[#991b1b] leading-tight">
                                    เดิม {formatNum(baseCellValue, 0)}
                                  </div>
                                )}
                                <div className={cellDiff ? "font-bold" : ""}>
                                  {mIdx <= currentMonthIdx && cellValue > 0 ? formatNum(cellValue, 0) : ""}
                                </div>
                              </td>
                            );
                          })}
                          <td className={`border border-black p-1.5 text-right pr-3 font-bold font-mono ${diffRowTotal ? "bg-red-100/80" : ""}`}>
                            {diffRowTotal && (
                              <div className="text-base font-extrabold text-[#991b1b] leading-tight">
                                เดิม {formatNum(baseTotalRow, 0)}
                              </div>
                            )}
                            <div>{formatNum(totalRow, 0)}</div>
                          </td>
                        </tr>
                      );
                    })}
                    {/* Equal blank rows across all schools */}
                    {Array.from({ length: Math.max(0, uniformSchoolRowCount - shareMembers.length) }).map((_, idx) => (
                      <tr key={`empty-${idx}`}>
                        <td className="border border-black p-1.5 text-transparent">.</td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        <td className="border border-black p-1.5"></td>
                        {fiscalMonths.map((m) => (
                          <td key={`empty-${m}`} className="border border-black p-1.5"></td>
                        ))}
                        <td className="border border-black p-1.5"></td>
                      </tr>
                    ))}
                    <tr className="font-bold bg-slate-50/50">
                      <td colSpan={3} className="border border-black p-2 text-center text-[13.5px]">รวมทั้งสิ้น</td>
                      <td className="border border-black p-2 text-right pr-3 font-mono text-[13.5px]">
                        {formatNum(shareMembers.reduce((sum, member) => sum + member.stockPrevious, 0), 0)}
                      </td>
                      {fiscalMonths.map((month, mIdx) => {
                        const shortMo = getShortMonthName(month);
                        const currentMonthIdx = fiscalMonths.indexOf(selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth);
                        const monthTotal = shareMembers.reduce((sum, member) => {
                          const monthsMap: Record<string, number> | undefined = (member as any).updatedMonthsData || member.stockMonths;
                          const isMemActive = isMemberActiveInFiscalMonthAndYear(member, month, settings.fiscalYear);
                          const cellValue =
                            monthsMap && monthsMap[shortMo] !== undefined
                              ? monthsMap[shortMo]
                              : monthsMap && monthsMap[month] !== undefined
                                ? monthsMap[month]
                                : isMemActive
                                  ? member.stockMonthly
                                  : 0;
                          return sum + (mIdx <= currentMonthIdx ? cellValue : 0);
                        }, 0);
                        return (
                          <td key={`total-${month}`} className="border border-black p-2 font-bold text-black font-mono text-[13.5px]">
                            {formatNum(monthTotal, 0)}
                          </td>
                        );
                      })}
                      <td className="border border-black p-2 text-right pr-3 font-bold font-mono text-[13.5px]">
                        {formatNum(shareMembers.reduce((sum, member) => {
                          const currentMonthIdx = fiscalMonths.indexOf(selectedMonth === "ทั้งหมด" ? settings.monthName : selectedMonth);
                          const monthsMap: Record<string, number> | undefined = (member as any).updatedMonthsData || member.stockMonths;
                          let yearStockContributed = 0;
                          fiscalMonths.slice(0, currentMonthIdx + 1).forEach((month) => {
                            const shortMo = getShortMonthName(month);
                            if (monthsMap && monthsMap[shortMo] !== undefined) {
                              yearStockContributed += monthsMap[shortMo];
                            } else if (monthsMap && monthsMap[month] !== undefined) {
                              yearStockContributed += monthsMap[month];
                            } else if (isMemberActiveInFiscalMonthAndYear(member, month, settings.fiscalYear)) {
                              yearStockContributed += member.stockMonthly;
                            }
                          });
                          return sum + member.stockPrevious + yearStockContributed;
                        }, 0), 0)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                
                <div className="flex justify-between items-center mt-12 mb-8 px-24 text-base text-black">
                  <div className="flex flex-col gap-10 w-1/3">
                    <div>(ลงชื่อ)........................................................ประธาน</div>
                    <div>(ลงชื่อ)........................................................ผู้ตรวจ</div>
                  </div>
                  <div className="flex flex-col gap-10 w-1/3">
                    <div>(ลงชื่อ)........................................................เหรัญญิก</div>
                    <div>(ลงชื่อ)........................................................ผู้ตรวจ</div>
                  </div>
                </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Backdrop for closing quick action menu */}
        {(showExtendedFab || showMainFabMenu) && (
          <div
            className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] print:hidden"
            onClick={() => {
              setShowExtendedFab(false);
              setShowMainFabMenu(false);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setShowExtendedFab(false);
              setShowMainFabMenu(false);
            }}
          />
        )}

        {/* Floating Action Button positioned above mobile bottom nav (hidden on read-only print sheets) */}
        {(activeTab === "ledger" || activeTab === "bank_account") && (
        <div
          className="fixed bottom-[76px] right-4 md:bottom-8 md:right-8 z-50 flex flex-col items-end gap-2.5 print:hidden"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setShowExtendedFab(false);
              setShowMainFabMenu(false);
            }
          }}
        >
          {showExtendedFab && (
            <>
              <div className="flex items-center gap-2">
                <span className="bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm border border-zinc-200 dark:border-zinc-700">สมัครสมาชิกใหม่</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowExtendedFab(false);
                    setIsAddMemberModalOpen(true);
                    setNewMemberId(generateNextMemberId());
                  }}
                  className="bg-[#00b074] hover:bg-[#009662] text-white w-11 h-11 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-105"
                  title="สมัครสมาชิกใหม่"
                >
                  <UserPlus size={18} />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm border border-zinc-200 dark:border-zinc-700">สมาชิกลาออก</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowExtendedFab(false);
                    setIsResignMemberModalOpen(true);
                  }}
                  className="bg-rose-500 hover:bg-rose-600 text-white w-11 h-11 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-105"
                  title="แจ้งสมาชิกลาออก"
                >
                  <UserMinus size={18} />
                </button>
              </div>
            </>
          )}

          {showMainFabMenu && activeTab === "ledger" && (
            <div className="w-[calc(100vw-2rem)] max-w-[300px] bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-700 overflow-hidden">
              {/* Compact Header */}
              <div className="px-4 py-3 bg-zinc-50 dark:bg-zinc-800/80 border-b border-zinc-200 dark:border-zinc-700 flex items-center justify-between">
                <span className="text-lg font-bold text-zinc-800 dark:text-zinc-100">เพิ่มรายการบัญชี</span>
                <button
                  type="button"
                  onClick={() => setShowMainFabMenu(false)}
                  aria-label="ปิดเมนูลัด"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-3 grid grid-cols-1 gap-2">
                {/* 1. บันทึกรายการ (ออมเพิ่มรายเดือน / ระบุเอง) */}
                <button
                  type="button"
                  onClick={() => {
                    setModalGroup("record");
                    setTxFormMode("smart");
                    setNewDescCategory("เพิ่มหุ้นรายเดือน");
                    setIsAddModalOpen(true);
                    setShowMainFabMenu(false);
                  }}
                  className="min-h-[54px] px-3.5 py-3 rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100/80 text-left transition-colors flex items-center gap-2.5"
                >
                  <Wallet size={19} className="text-[#00b074] shrink-0" />
                  <span className="text-base font-bold text-zinc-800 dark:text-zinc-100">บันทึกรายการ</span>
                </button>

                {/* 2. ยื่นกู้ (เงินกู้สามัญ / เงินกู้ฉุกเฉิน) */}
                <button
                  type="button"
                  onClick={() => {
                    setModalGroup("borrow");
                    setTxFormMode("smart");
                    setNewDescCategory("ยื่นกู้สามัญ");
                    setIsAddModalOpen(true);
                    setShowMainFabMenu(false);
                  }}
                  className="min-h-[54px] px-3.5 py-3 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-zinc-800/50 hover:border-[#00b074] hover:bg-emerald-50/50 text-left transition-colors flex items-center gap-2.5"
                >
                  <Landmark size={19} className="text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="text-base font-bold text-zinc-800 dark:text-zinc-100">ยื่นกู้</span>
                </button>

                {/* 3. ปิดยอด (เงินกู้สามัญ / เงินกู้ฉุกเฉิน) */}
                <button
                  type="button"
                  onClick={() => {
                    setModalGroup("payoff");
                    setTxFormMode("smart");
                    setNewDescCategory("ปิดยอดกู้สามัญ");
                    setIsAddModalOpen(true);
                    setShowMainFabMenu(false);
                  }}
                  className="min-h-[54px] px-3.5 py-3 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-zinc-800/50 hover:border-[#00b074] hover:bg-emerald-50/50 text-left transition-colors flex items-center gap-2.5"
                >
                  <ShieldCheck size={19} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="text-base font-bold text-zinc-800 dark:text-zinc-100">ปิดยอด</span>
                </button>

                {/* 4. สมาชิก (สมัครสมาชิกใหม่ / ลาออก) */}
                <button
                  type="button"
                  onClick={() => {
                    setShowMainFabMenu(false);
                    setIsAddMemberModalOpen(true);
                    setNewMemberId(generateNextMemberId());
                  }}
                  className="min-h-[54px] px-3.5 py-3 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-50/70 dark:bg-zinc-800/50 hover:border-[#00b074] hover:bg-emerald-50/50 text-left transition-colors flex items-center gap-2.5"
                >
                  <UserPlus size={19} className="text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-base font-bold text-zinc-800 dark:text-zinc-100">สมาชิก</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setShowExtendedFab(false);
              if (activeTab === "bank_account") {
                setShowMainFabMenu(false);
                setIsAddModalOpen(true);
              } else {
                setShowMainFabMenu(!showMainFabMenu);
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setShowMainFabMenu(false);
              setShowExtendedFab(!showExtendedFab);
            }}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-lg hover:scale-105 transition-transform focus:outline-none focus:ring-4 focus:ring-emerald-500/20 bg-[#00b074] hover:bg-[#009662] text-white"
            title={activeTab === "bank_account" ? "เพิ่มรายการบัญชีธนาคาร" : "เพิ่มรายการธุรกรรม"}
            aria-label={activeTab === "bank_account" ? "เพิ่มรายการบัญชีธนาคาร" : "เพิ่มรายการธุรกรรม"}
          >
            <Plus size={22} className={`transition-transform duration-200 ${showExtendedFab || showMainFabMenu ? 'rotate-45' : ''}`} />
          </button>
        </div>
        )}
    </div>
  );
}
