import React, { useState, useEffect, useCallback, useRef } from "react";
import { Member, ExpenseTransaction, OperatingTransaction, AppSettings, AuditLog, InitialImportBatch } from "./types";
import {
  initialMembers,
  initialIncomeExpenseTransactions,
  initialOperatingTransactions2567,
  initialOperatingTransactions2567Page2,
  initialOperatingTransactions2565,
  defaultSettings,
} from "./data";
import {
  FISCAL_MONTHS,
  FULL_FISCAL_MONTHS,
  getShortMonthName,
  getFullMonthName,
  getMeetingDateKey,
  formatThaiDate,
  toIsoDateString,
  parseDateParts,
} from "./utils";
import {
  computeMonthlyMembers,
  buildMonthlyLedgerSnapshot,
  aggregateMembersBySchool,
} from "./accountingEngine";
import { PDFDocument1 } from "./components/PDF";
import Dashboard from "./components/Dashboard";
import MembersProfile from "./components/MembersProfile";
import IncomeExpense from "./components/IncomeExpense";
import OperatingCapital from "./components/OperatingCapital";
import Settings from "./components/Settings";
import { HoldPrintButton } from "./components/HoldPrintButton";
import { formatSmartThaiDateInput } from "./components/ManualDateInput";
import { dbGet, dbGetAllFromServer, dbSet, dbClearAll, dbClearLocalOnly } from "./localDb";
import {
  LayoutDashboard,
  Users,
  Wallet,
  Coins,
  Settings as SettingsIcon,
  CreditCard,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  FileText,
  Landmark,
} from "lucide-react";

export interface HeaderPrintConfig {
  getSingleDocument: () => React.ReactElement;
  getMeetingPackDocument?: () => React.ReactElement;
  getUpdatedPackDocument?: () => React.ReactElement;
  getAllMonthDocument?: () => React.ReactElement;
  singleTitle?: string;
  singleFileName?: string;
  selectedMonthLabel?: string;
}

export interface HeaderSearchConfig {
  onClick: () => void;
  ariaLabel?: string;
  title?: string;
}

const CLEAN_RESET_KEY = "force_reset_clean_user_v10";

function ensureCleanResetOnce(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (localStorage.getItem(CLEAN_RESET_KEY) !== "true") {
      localStorage.clear();
      localStorage.setItem(CLEAN_RESET_KEY, "true");
      return true;
    }
  } catch {
    // Ignore storage access errors
  }
  return false;
}

export default function App() {
  // Run one-time wipe synchronously before any state or child component reads localStorage
  const [didCleanReset] = useState<boolean>(() => ensureCleanResetOnce());

  // Navigation
  const [activeTab, setActiveTab] = useState<"dashboard" | "members_profile" | "income" | "operating" | "settings">("dashboard");
  const [incomeDocTab, setIncomeDocTab] = useState<"ledger" | "billing" | "monthly_shares" | "bank_account">("ledger");
  const [isIncomeDocMenuOpen, setIsIncomeDocMenuOpen] = useState(false);
  const incomeDocMenuRef = useRef<HTMLDivElement>(null);
  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState(false);
  const monthMenuRef = useRef<HTMLDivElement>(null);
  const [isMeetingPopoverOpen, setIsMeetingPopoverOpen] = useState(false);
  const [meetingDateDraft, setMeetingDateDraft] = useState("");
  const [meetingDateError, setMeetingDateError] = useState("");
  const meetingPopoverRef = useRef<HTMLDivElement>(null);
  const headerPrintRef = useRef<HeaderPrintConfig | null>(null);
  const [headerPrintMeta, setHeaderPrintMeta] = useState<{ singleTitle?: string }>({});
  const registerHeaderPrint = useCallback((config: HeaderPrintConfig | null) => {
    headerPrintRef.current = config;
    setHeaderPrintMeta((prev) =>
      prev.singleTitle === config?.singleTitle ? prev : { singleTitle: config?.singleTitle }
    );
  }, []);
  const [headerSearch, setHeaderSearch] = useState<HeaderSearchConfig | null>(null);
  const registerHeaderSearch = useCallback((config: HeaderSearchConfig | null) => {
    setHeaderSearch(config);
  }, []);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 768px)").matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // States
  const [members, setMembers] = useState<Member[]>(() => {
    const saved = localStorage.getItem("prasat_v3_members");
    return saved ? JSON.parse(saved) : initialMembers;
  });

  const [expenses, setExpenses] = useState<ExpenseTransaction[]>(() => {
    const saved = localStorage.getItem("prasat_v3_expenses");
    return saved ? JSON.parse(saved) : initialIncomeExpenseTransactions;
  });

  const [bankTransactions, setBankTransactions] = useState<ExpenseTransaction[]>(() => {
    const saved = localStorage.getItem("prasat_v3_bank");
    return saved ? JSON.parse(saved) : [];
  });

  const [op2567p1, setOp2567p1] = useState<OperatingTransaction[]>(() => {
    const saved = localStorage.getItem("prasat_v3_op2567p1");
    return saved ? JSON.parse(saved) : initialOperatingTransactions2567;
  });

  const [op2567p2, setOp2567p2] = useState<OperatingTransaction[]>(() => {
    const saved = localStorage.getItem("prasat_v3_op2567p2");
    return saved ? JSON.parse(saved) : initialOperatingTransactions2567Page2;
  });

  const [op2565, setOp2565] = useState<OperatingTransaction[]>(() => {
    const saved = localStorage.getItem("prasat_v3_op2565");
    return saved ? JSON.parse(saved) : initialOperatingTransactions2565;
  });

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem("prasat_v3_settings");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...defaultSettings,
          ...parsed,
          meetingDates: parsed.meetingDates || {},
          loanRules:
            parsed.loanRules && parsed.loanRules.length > 0
              ? parsed.loanRules
              : defaultSettings.loanRules,
        };
      } catch {
        return defaultSettings;
      }
    }
    return defaultSettings;
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem("prasat_v3_darkmode");
    return saved === "true";
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    const saved = localStorage.getItem("prasat_v3_auditlogs");
    return saved ? JSON.parse(saved) : [];
  });

  const [initialImports, setInitialImports] = useState<InitialImportBatch[]>(() => {
    const saved = localStorage.getItem("prasat_v3_initial_imports");
    return saved ? JSON.parse(saved) : [];
  });

  const logAction = (action: string, details: string) => {
    const newLog: AuditLog = {
      id: Date.now().toString() + Math.random().toString(36).substring(7),
      timestamp: new Date().toISOString(),
      action,
      details,
    };
    setAuditLogs((prev) => [...prev, newLog]);
  };

  // Close income document dropdown on outside click
  useEffect(() => {
    if (!isIncomeDocMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (incomeDocMenuRef.current && !incomeDocMenuRef.current.contains(e.target as Node)) {
        setIsIncomeDocMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isIncomeDocMenuOpen]);

  // Close month selector dropdown on outside click
  useEffect(() => {
    if (!isMonthMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (monthMenuRef.current && !monthMenuRef.current.contains(e.target as Node)) {
        setIsMonthMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isMonthMenuOpen]);

  // Close meeting cutoff popover on outside click
  useEffect(() => {
    if (!isMeetingPopoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (meetingPopoverRef.current && !meetingPopoverRef.current.contains(e.target as Node)) {
        setIsMeetingPopoverOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isMeetingPopoverOpen]);

  const handleClearAllData = useCallback(() => {
    localStorage.clear();
    localStorage.setItem(CLEAN_RESET_KEY, "true");
    void dbClearAll();
    setMembers([]);
    setExpenses([]);
    setBankTransactions([]);
    setOp2567p1([]);
    setOp2567p2([]);
    setOp2565([]);
    setSettings(defaultSettings);
    setAuditLogs([]);
    setInitialImports([]);
    setDarkMode(false);
  }, []);

  const handleResetData = useCallback(() => {
    handleClearAllData();
  }, [handleClearAllData]);

  // Hydrate from shared local server DB (local-db.json) or IndexedDB
  const [isDbHydrated, setIsDbHydrated] = useState(false);
  const dbHydratedRef = useRef(false);
  useEffect(() => {
    if (dbHydratedRef.current) return;
    dbHydratedRef.current = true;
    (async () => {
      if (didCleanReset) {
        await dbClearLocalOnly();
      }
      const serverDb = await dbGetAllFromServer();
      if (serverDb && Object.keys(serverDb).length > 0) {
        if (Array.isArray(serverDb.prasat_v3_members)) setMembers(serverDb.prasat_v3_members as Member[]);
        if (Array.isArray(serverDb.prasat_v3_expenses)) setExpenses(serverDb.prasat_v3_expenses as ExpenseTransaction[]);
        if (Array.isArray(serverDb.prasat_v3_bank)) setBankTransactions(serverDb.prasat_v3_bank as ExpenseTransaction[]);
        if (Array.isArray(serverDb.prasat_v3_op2567p1)) setOp2567p1(serverDb.prasat_v3_op2567p1 as OperatingTransaction[]);
        if (Array.isArray(serverDb.prasat_v3_op2567p2)) setOp2567p2(serverDb.prasat_v3_op2567p2 as OperatingTransaction[]);
        if (Array.isArray(serverDb.prasat_v3_op2565)) setOp2565(serverDb.prasat_v3_op2565 as OperatingTransaction[]);
        if (serverDb.prasat_v3_settings && typeof serverDb.prasat_v3_settings === "object") {
          const v = serverDb.prasat_v3_settings as AppSettings;
          setSettings({ ...defaultSettings, ...v, meetingDates: v.meetingDates || {} });
        }
        if (Array.isArray(serverDb.prasat_v3_auditlogs)) setAuditLogs(serverDb.prasat_v3_auditlogs as AuditLog[]);
        if (Array.isArray(serverDb.prasat_v3_initial_imports)) setInitialImports(serverDb.prasat_v3_initial_imports as InitialImportBatch[]);
        setIsDbHydrated(true);
        return;
      }

      if (!localStorage.getItem("prasat_v3_members")) {
        const v = await dbGet<Member[]>("prasat_v3_members");
        if (v && v.length > 0) setMembers(v);
      }
      if (!localStorage.getItem("prasat_v3_expenses")) {
        const v = await dbGet<ExpenseTransaction[]>("prasat_v3_expenses");
        if (v && v.length > 0) setExpenses(v);
      }
      if (!localStorage.getItem("prasat_v3_bank")) {
        const v = await dbGet<ExpenseTransaction[]>("prasat_v3_bank");
        if (v && v.length > 0) setBankTransactions(v);
      }
      if (!localStorage.getItem("prasat_v3_op2567p1")) {
        const v = await dbGet<OperatingTransaction[]>("prasat_v3_op2567p1");
        if (v && v.length > 0) setOp2567p1(v);
      }
      if (!localStorage.getItem("prasat_v3_op2567p2")) {
        const v = await dbGet<OperatingTransaction[]>("prasat_v3_op2567p2");
        if (v && v.length > 0) setOp2567p2(v);
      }
      if (!localStorage.getItem("prasat_v3_op2565")) {
        const v = await dbGet<OperatingTransaction[]>("prasat_v3_op2565");
        if (v && v.length > 0) setOp2565(v);
      }
      if (!localStorage.getItem("prasat_v3_settings")) {
        const v = await dbGet<AppSettings>("prasat_v3_settings");
        if (v) setSettings({ ...defaultSettings, ...v, meetingDates: v.meetingDates || {} });
      }
      if (!localStorage.getItem("prasat_v3_auditlogs")) {
        const v = await dbGet<AuditLog[]>("prasat_v3_auditlogs");
        if (v && v.length > 0) setAuditLogs(v);
      }
      if (!localStorage.getItem("prasat_v3_initial_imports")) {
        const v = await dbGet<InitialImportBatch[]>("prasat_v3_initial_imports");
        if (v && v.length > 0) setInitialImports(v);
      }
      setIsDbHydrated(true);
    })();
  }, []);

  useEffect(() => {
    localStorage.setItem("prasat_v3_members", JSON.stringify(members));
    if (isDbHydrated) void dbSet("prasat_v3_members", members);
  }, [members, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_expenses", JSON.stringify(expenses));
    if (isDbHydrated) void dbSet("prasat_v3_expenses", expenses);
  }, [expenses, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_bank", JSON.stringify(bankTransactions));
    if (isDbHydrated) void dbSet("prasat_v3_bank", bankTransactions);
  }, [bankTransactions, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_op2567p1", JSON.stringify(op2567p1));
    if (isDbHydrated) void dbSet("prasat_v3_op2567p1", op2567p1);
  }, [op2567p1, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_op2567p2", JSON.stringify(op2567p2));
    if (isDbHydrated) void dbSet("prasat_v3_op2567p2", op2567p2);
  }, [op2567p2, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_op2565", JSON.stringify(op2565));
    if (isDbHydrated) void dbSet("prasat_v3_op2565", op2565);
  }, [op2565, isDbHydrated]);

  // Ensure all registration fee income ("รับเงินค่าธรรมเนียมสมัครสมาชิกใหม่") is transferred to Operating Capital (op2567p1)
  useEffect(() => {
    // Normalize legacy descriptions if present
    const hasLegacyExp = expenses.some(
      (tx) => tx.description === "จ่ายค่าธรรมเนียมสมัครสมาชิกใหม่เข้าทุนดำเนินการ"
    );
    if (hasLegacyExp) {
      setExpenses((prev) =>
        prev.map((tx) =>
          tx.description === "จ่ายค่าธรรมเนียมสมัครสมาชิกใหม่เข้าทุนดำเนินการ"
            ? { ...tx, description: "จ่ายค่าธรรมเนียมไปทุนดำเนินการ" }
            : tx
        )
      );
      return;
    }

    const hasLegacyOp = op2567p1.some(
      (tx) => tx.description === "รับค่าธรรมเนียมสมัครสมาชิกใหม่ (โอนเข้าทุนดำเนินการ)"
    );
    if (hasLegacyOp) {
      setOp2567p1((prev) =>
        prev.map((tx) =>
          tx.description === "รับค่าธรรมเนียมสมัครสมาชิกใหม่ (โอนเข้าทุนดำเนินการ)"
            ? { ...tx, description: "รับค่าธรรมเนียมสมัครสมาชิกใหม่" }
            : tx
        )
      );
      return;
    }

    const feeInByMonth = new Map<string, { amount: number; sampleDate: string }>();
    for (const tx of expenses) {
      if (tx.description === "รับเงินค่าธรรมเนียมสมัครสมาชิกใหม่" && (tx.income || 0) > 0) {
        const p = parseDateParts(tx.date);
        const key = p ? `${p.month}-${p.beYear}` : tx.date || "unknown";
        const prev = feeInByMonth.get(key);
        feeInByMonth.set(key, {
          amount: (prev?.amount || 0) + (tx.income || 0),
          sampleDate: prev?.sampleDate || tx.date,
        });
      }
    }
    if (feeInByMonth.size === 0) return;

    const transferOutByMonth = new Map<string, number>();
    for (const tx of expenses) {
      if (
        (tx.description === "จ่ายค่าธรรมเนียมไปทุนดำเนินการ" ||
          tx.description === "จ่ายค่าธรรมเนียมสมัครสมาชิกใหม่เข้าทุนดำเนินการ") &&
        (tx.expense || 0) > 0
      ) {
        const p = parseDateParts(tx.date);
        const key = p ? `${p.month}-${p.beYear}` : tx.date || "unknown";
        transferOutByMonth.set(key, (transferOutByMonth.get(key) || 0) + (tx.expense || 0));
      }
    }

    const missingExpenseTransfers: ExpenseTransaction[] = [];
    let nextExpId = Math.max(0, ...expenses.map((t) => t.id)) + 1;
    feeInByMonth.forEach((info, key) => {
      const alreadyOut = transferOutByMonth.get(key) || 0;
      const diff = info.amount - alreadyOut;
      if (diff > 0) {
        missingExpenseTransfers.push({
          id: nextExpId++,
          date: formatThaiDate(info.sampleDate) || info.sampleDate,
          description: "จ่ายค่าธรรมเนียมไปทุนดำเนินการ",
          income: 0,
          expense: diff,
        });
      }
    });
    if (missingExpenseTransfers.length > 0) {
      setExpenses((prev) => [...prev, ...missingExpenseTransfers]);
    }

    const opInByMonth = new Map<string, number>();
    for (const tx of op2567p1) {
      if (tx.description && tx.description.includes("ค่าธรรมเนียมสมัครสมาชิกใหม่") && (tx.income || 0) > 0) {
        const p = parseDateParts(tx.date || tx.refDate);
        const key = p ? `${p.month}-${p.beYear}` : tx.date || "unknown";
        opInByMonth.set(key, (opInByMonth.get(key) || 0) + (tx.income || 0));
      }
    }

    const missingOpTransfers: OperatingTransaction[] = [];
    let nextOpId = Math.max(0, ...op2567p1.map((t) => t.id)) + 1;
    feeInByMonth.forEach((info, key) => {
      const alreadyOp = opInByMonth.get(key) || 0;
      const diff = info.amount - alreadyOp;
      if (diff > 0) {
        missingOpTransfers.push({
          id: nextOpId++,
          date: formatThaiDate(info.sampleDate) || info.sampleDate,
          description: "รับค่าธรรมเนียมสมัครสมาชิกใหม่",
          income: diff,
          expense: 0,
        });
      }
    });
    if (missingOpTransfers.length > 0) {
      setOp2567p1((prev) => [...prev, ...missingOpTransfers]);
    }
  }, [expenses, op2567p1]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_settings", JSON.stringify(settings));
    if (isDbHydrated) void dbSet("prasat_v3_settings", settings);
  }, [settings, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_auditlogs", JSON.stringify(auditLogs));
    if (isDbHydrated) void dbSet("prasat_v3_auditlogs", auditLogs);
  }, [auditLogs, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_initial_imports", JSON.stringify(initialImports));
    if (isDbHydrated) void dbSet("prasat_v3_initial_imports", initialImports);
  }, [initialImports, isDbHydrated]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_darkmode", String(darkMode));
    if (darkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [darkMode]);

  const navigateTo = (tab: typeof activeTab) => {
    setActiveTab(tab);
  };

  const activeShortMonth = getShortMonthName(settings.monthName);
  const currentMeetingKey = getMeetingDateKey(settings.fiscalYear, settings.monthName);
  const currentMeetingDateStr = settings.meetingDates?.[currentMeetingKey] || "";

  const fyBeNum = parseInt(settings.fiscalYear, 10) || 2569;
  const FISCAL_MONTH_TO_CALENDAR: Record<string, number> = {
    "ต.ค.": 10,
    "พ.ย.": 11,
    "ธ.ค.": 12,
    "ม.ค.": 1,
    "ก.พ.": 2,
    "มี.ค.": 3,
    "เม.ย.": 4,
    "พ.ค.": 5,
    "มิ.ย.": 6,
    "ก.ค.": 7,
    "ส.ค.": 8,
    "ก.ย.": 9,
  };
  const activeCalMonth = FISCAL_MONTH_TO_CALENDAR[activeShortMonth] || 10;
  const activeMonthBeYear = activeCalMonth >= 10 ? fyBeNum - 1 : fyBeNum;
  const activeMonthGregorianYear = activeMonthBeYear - 543;
  const activeMonthDays = new Date(activeMonthGregorianYear, activeCalMonth, 0).getDate();
  const activeMonthMm = String(activeCalMonth).padStart(2, "0");
  const monthStartIso = `${activeMonthGregorianYear}-${activeMonthMm}-01`;
  const monthEndIso = `${activeMonthGregorianYear}-${activeMonthMm}-${String(activeMonthDays).padStart(2, "0")}`;
  const monthRangeLabel = `1/${activeMonthMm}/${activeMonthBeYear} - ${activeMonthDays}/${activeMonthMm}/${activeMonthBeYear}`;

  useEffect(() => {
    setMeetingDateDraft(currentMeetingDateStr);
    setMeetingDateError("");
  }, [currentMeetingKey, currentMeetingDateStr]);

  useEffect(() => {
    if (!(activeTab === "income" && incomeDocTab === "ledger")) {
      setIsMeetingPopoverOpen(false);
      setMeetingDateError("");
    }
  }, [activeTab, incomeDocTab]);

  const handleGlobalMonthChange = (shortMo: string) => {
    const fullMo = getFullMonthName(shortMo);
    setSettings((prev) => ({ ...prev, monthName: fullMo }));
  };

  const handleStepMonth = (delta: -1 | 1) => {
    setSettings((prev) => {
      const currentShort = getShortMonthName(prev.monthName);
      const currentIdx = FISCAL_MONTHS.indexOf(currentShort);
      const idx = currentIdx >= 0 ? currentIdx : 0;
      const nextIdx = idx + delta;
      const currentFy = parseInt(prev.fiscalYear, 10) || 2569;

      if (nextIdx < 0) {
        return {
          ...prev,
          fiscalYear: String(currentFy - 1),
          monthName: FULL_FISCAL_MONTHS[11],
        };
      }
      if (nextIdx > 11) {
        return {
          ...prev,
          fiscalYear: String(currentFy + 1),
          monthName: FULL_FISCAL_MONTHS[0],
        };
      }
      return {
        ...prev,
        monthName: FULL_FISCAL_MONTHS[nextIdx],
      };
    });
  };

  const commitMeetingDate = (rawDate: string): boolean => {
    const trimmed = rawDate.trim();
    if (!trimmed) {
      setSettings((prev) => {
        const nextDates = { ...(prev.meetingDates || {}) };
        delete nextDates[currentMeetingKey];
        return { ...prev, meetingDates: nextDates };
      });
      setMeetingDateDraft("");
      setMeetingDateError("");
      return true;
    }

    // Auto-append active month/year if user typed just day (e.g. "25") or d/m (e.g. "25/12")
    let candidate = trimmed;
    const dayOnly = trimmed.match(/^(\d{1,2})$/);
    const dmOnly = trimmed.match(/^(\d{1,2})\/(\d{1,2})$/);
    if (dayOnly) {
      candidate = `${parseInt(dayOnly[1], 10)}/${activeMonthMm}/${activeMonthBeYear}`;
    } else if (dmOnly) {
      const m = parseInt(dmOnly[2], 10);
      if (m >= 1 && m <= 12) {
        const autoYear = m >= 10 ? fyBeNum - 1 : fyBeNum;
        candidate = `${parseInt(dmOnly[1], 10)}/${String(m).padStart(2, "0")}/${autoYear}`;
      }
    } else {
      candidate = formatSmartThaiDateInput(trimmed) || trimmed;
    }

    const iso = toIsoDateString(candidate);
    if (!iso || iso < monthStartIso || iso > monthEndIso) {
      setMeetingDateError(`เดือน${settings.monthName} กรอกได้เฉพาะ ${monthRangeLabel}`);
      return false;
    }

    const formattedThai = formatThaiDate(iso);
    setSettings((prev) => ({
      ...prev,
      meetingDates: {
        ...(prev.meetingDates || {}),
        [currentMeetingKey]: formattedThai,
      },
    }));
    setMeetingDateDraft(formattedThai);
    setMeetingDateError("");
    logAction(
      "ตั้งค่าวันประชุม",
      `กำหนดวันประชุมตัดรอบเดือน ${settings.monthName} ปีงบ ${settings.fiscalYear}: ${formattedThai}`
    );
    return true;
  };

  const handleClearMeetingDate = () => {
    setSettings((prev) => {
      const nextDates = { ...(prev.meetingDates || {}) };
      delete nextDates[currentMeetingKey];
      return { ...prev, meetingDates: nextDates };
    });
    setMeetingDateDraft("");
    setMeetingDateError("");
    setIsMeetingPopoverOpen(false);
  };

  // Pack 2: Monthly Meeting Notification Pack (Baseline Billing + Baseline Shares + Monthly Ledger)
  const buildMeetingPackPdf = useCallback(
    (monthOverride?: string): React.ReactElement => {
      const targetMonth =
        monthOverride && monthOverride !== "ทั้งหมด"
          ? getFullMonthName(monthOverride)
          : settings.monthName;

      const computed = computeMonthlyMembers(members, expenses, settings, targetMonth);
      const ledgerSnapshot = buildMonthlyLedgerSnapshot(expenses, members, settings, targetMonth, true);
      const baselineAgg = aggregateMembersBySchool(computed.baselineMembers);
      const operatingCapitalTotal = op2567p1.reduce(
        (sum, tx, idx) => (idx === 0 ? tx.income : sum + tx.income - tx.expense),
        0
      );

      return (
        <PDFDocument1
          mode="meeting_pack"
          transactions={ledgerSnapshot.rows}
          bankTransactions={bankTransactions}
          operatingTransactions={op2567p1}
          settings={settings}
          members={computed.baselineMembers}
          billingMembers={baselineAgg}
          shareMembers={baselineAgg}
          billingSchool="กลุ่มโรงเรียนปราสาท"
          shareSchool="กลุ่มโรงเรียนปราสาท"
          selectedMonth={targetMonth}
          operatingCapital={operatingCapitalTotal}
        />
      );
    },
    [expenses, bankTransactions, op2567p1, members, settings]
  );

  // Pack 3: Updated Book Summary Pack (Updated Shares + Updated Billing)
  const buildUpdatedPackPdf = useCallback(
    (monthOverride?: string): React.ReactElement => {
      const targetMonth =
        monthOverride && monthOverride !== "ทั้งหมด"
          ? getFullMonthName(monthOverride)
          : settings.monthName;

      const computed = computeMonthlyMembers(members, expenses, settings, targetMonth);
      const updatedAgg = aggregateMembersBySchool(computed.updatedMembers);
      const hasPostMeetingUpdates = computed.updatedMembers.some((u, idx) => {
        const b = computed.baselineMembers[idx];
        if (!b) return true;
        return (
          u.stockMonthly !== b.stockMonthly ||
          u.loanNormalPay !== b.loanNormalPay ||
          u.loanEmergencyPay !== b.loanEmergencyPay ||
          u.loanInterest !== b.loanInterest ||
          u.updatedTotalStock !== b.updatedTotalStock
        );
      });
      const operatingCapitalTotal = op2567p1.reduce(
        (sum, tx, idx) => (idx === 0 ? tx.income : sum + tx.income - tx.expense),
        0
      );

      return (
        <PDFDocument1
          mode="updated_pack"
          transactions={[]}
          bankTransactions={bankTransactions}
          operatingTransactions={op2567p1}
          settings={settings}
          members={computed.updatedMembers}
          billingMembers={updatedAgg}
          shareMembers={updatedAgg}
          billingSchool="กลุ่มโรงเรียนปราสาท"
          shareSchool="กลุ่มโรงเรียนปราสาท"
          selectedMonth={targetMonth}
          operatingCapital={operatingCapitalTotal}
          isUpdatedPack={hasPostMeetingUpdates}
        />
      );
    },
    [expenses, bankTransactions, op2567p1, members, settings]
  );

  // Backward-compatible alias
  const buildAllMonthPdf = buildMeetingPackPdf;

  const headerSingleTitle =
    activeTab === "income"
      ? incomeDocTab === "billing"
        ? "ใบเรียกเก็บประจำเดือน"
        : incomeDocTab === "monthly_shares"
        ? "บัญชีแสดงรายละเอียดค่าหุ้น"
        : incomeDocTab === "bank_account"
        ? "รายละเอียดบัญชีธนาคาร"
        : "บัญชีรายรับ-รายจ่าย"
      : activeTab === "members_profile"
      ? "ทะเบียนข้อมูลสมาชิก"
      : activeTab === "operating"
      ? `บัญชีทุนดำเนินการ ประจำปีงบประมาณ ${settings.fiscalYear}`
      : `ชุดเอกสารประชุม (${settings.monthName})`;

  const renderGlobalControls = () => (
    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
      {activeTab === "income" && (
        <>
          {/* Previous Month Button */}
          <button
            type="button"
            onClick={() => handleStepMonth(-1)}
            aria-label="เดือนก่อนหน้า"
            title="เดือนก่อนหน้า"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-zinc-100/90 dark:bg-zinc-800/90 border border-zinc-200/90 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 hover:text-[#00b074] active:scale-95 transition-all shrink-0"
          >
            <ChevronLeft size={17} />
          </button>

      {/* Unified Segmented Period Capsule: Month | Fiscal Year | Meeting Cutoff Calendar */}
      <div
        ref={meetingPopoverRef}
        className="relative flex items-center h-9 sm:h-10 rounded-xl bg-zinc-100/90 dark:bg-zinc-800/90 border border-zinc-200/90 dark:border-zinc-700/80 divide-x divide-zinc-200/90 dark:divide-zinc-700/80 shadow-2xs"
      >
        {/* 1. Fiscal Year Input */}
        <label className="flex items-center gap-1.5 h-full px-2 sm:px-3 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40 rounded-l-xl transition-colors">
          <span className="hidden sm:inline text-xs md:text-sm font-bold text-zinc-500 dark:text-zinc-400 select-none whitespace-nowrap">ปีงบ</span>
          <input
            type="text"
            inputMode="numeric"
            value={settings.fiscalYear}
            onChange={(e) => setSettings({ ...settings, fiscalYear: e.target.value })}
            aria-label="ปีงบประมาณ"
            className="w-[44px] sm:w-[52px] bg-transparent text-sm md:text-base font-bold text-zinc-900 dark:text-zinc-100 focus:outline-none text-center tabular-nums"
            placeholder="พ.ศ."
          />
        </label>

        {/* 2. Custom Thai Fiscal Month Selector */}
        <div
          ref={monthMenuRef}
          onMouseEnter={() => setIsMonthMenuOpen(true)}
          onMouseLeave={() => setIsMonthMenuOpen(false)}
          className="relative h-full flex items-center"
        >
          <button
            type="button"
            onClick={() => setIsMonthMenuOpen((v) => !v)}
            aria-label="เลือกเดือนงบประมาณ"
            aria-expanded={isMonthMenuOpen}
            className="h-full inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 text-sm md:text-base font-bold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>
              {isDesktop
                ? FULL_FISCAL_MONTHS[Math.max(0, FISCAL_MONTHS.indexOf(activeShortMonth))]
                : activeShortMonth}
            </span>
            <ChevronDown
              size={15}
              className={`text-zinc-500 dark:text-zinc-400 transition-transform duration-200 ${
                isMonthMenuOpen ? "rotate-180 text-[#00b074]" : ""
              }`}
            />
          </button>

          {isMonthMenuOpen && (
            <div className="fixed sm:absolute right-3 sm:right-0 top-[56px] sm:top-full sm:pt-1.5 z-[90] w-[220px] sm:w-[240px]">
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-700/80 rounded-2xl shadow-2xl p-1.5">
                <div className="px-3 py-2 mb-1 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-sm font-bold text-zinc-500 dark:text-zinc-400">
                    เลือกเดือน (ปีงบ {settings.fiscalYear})
                  </span>
                </div>
                <div className="flex flex-col gap-0.5 max-h-[65vh] overflow-y-auto">
                  {FISCAL_MONTHS.map((m, idx) => {
                    const active = m === activeShortMonth;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          handleGlobalMonthChange(m);
                          setIsMonthMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-base font-semibold transition-colors cursor-pointer text-left flex items-center justify-between ${
                          active
                            ? "bg-[#00b074] text-white font-bold shadow-xs"
                            : "text-zinc-700 dark:text-zinc-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-[#008c5c]"
                        }`}
                      >
                        <span>{FULL_FISCAL_MONTHS[idx]}</span>
                        {active && <span className="w-2 h-2 rounded-full bg-white shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3. Monthly Meeting Cutoff Date Inline Expandable Input (only on บัญชีรายรับ-รายจ่าย) */}
        {activeTab === "income" && incomeDocTab === "ledger" && (
        <div
          className={`relative h-full flex items-center rounded-r-xl transition-colors ${
            currentMeetingDateStr || isMeetingPopoverOpen
              ? "bg-emerald-50/90 dark:bg-emerald-950/50 text-[#00b074] dark:text-emerald-400"
              : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40 hover:text-[#00b074]"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setMeetingDateDraft(currentMeetingDateStr);
              setMeetingDateError("");
              setIsMeetingPopoverOpen((prev) => !prev);
            }}
            aria-label="กำหนดวันประชุมประจำเดือน"
            title={
              currentMeetingDateStr
                ? `วันประชุมตัดรอบ: ${currentMeetingDateStr}`
                : `คลิกเพื่อพิมพ์วันประชุม (${monthRangeLabel})`
            }
            className="h-full px-2.5 sm:px-3 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Calendar size={16} className="shrink-0" />
            {!isMeetingPopoverOpen && currentMeetingDateStr && (
              <span className="hidden md:inline text-sm font-bold font-mono tabular-nums whitespace-nowrap">
                {currentMeetingDateStr}
              </span>
            )}
            {!isMeetingPopoverOpen && currentMeetingDateStr && (
              <span className="md:hidden w-2 h-2 rounded-full bg-[#00b074]" />
            )}
          </button>

          {isMeetingPopoverOpen && (
            <div className="flex items-center pr-1.5 gap-1">
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={meetingDateDraft}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^\d/]/g, "").slice(0, 10);
                  setMeetingDateDraft(cleaned);
                  if (meetingDateError) setMeetingDateError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (commitMeetingDate(meetingDateDraft)) {
                      setIsMeetingPopoverOpen(false);
                    }
                  } else if (e.key === "Escape") {
                    setMeetingDateDraft(currentMeetingDateStr);
                    setMeetingDateError("");
                    setIsMeetingPopoverOpen(false);
                  }
                }}
                onBlur={() => {
                  commitMeetingDate(meetingDateDraft);
                }}
                placeholder={`1/${activeMonthMm}/${activeMonthBeYear}`}
                aria-label="วันประชุมตัดรอบ"
                className={`w-[104px] sm:w-[116px] bg-transparent text-sm md:text-base font-bold font-mono tabular-nums focus:outline-none placeholder:text-zinc-400 placeholder:font-normal ${
                  meetingDateError ? "text-rose-600 dark:text-rose-400" : "text-zinc-900 dark:text-zinc-100"
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  if (currentMeetingDateStr || meetingDateDraft) {
                    handleClearMeetingDate();
                  } else {
                    setIsMeetingPopoverOpen(false);
                  }
                }}
                aria-label={currentMeetingDateStr || meetingDateDraft ? "ล้างวันตัดรอบ" : "ปิด"}
                title={currentMeetingDateStr || meetingDateDraft ? "ล้างวันตัดรอบ" : "ปิด"}
                className="w-6 h-6 flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-white/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {isMeetingPopoverOpen && meetingDateError && (
            <div className="absolute top-full right-0 mt-2 z-50 bg-rose-50 dark:bg-rose-950/90 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-bold px-3.5 py-2 rounded-2xl shadow-xl whitespace-nowrap">
              {meetingDateError}
            </div>
          )}
        </div>
        )}
      </div>

          {/* Next Month Button */}
          <button
            type="button"
            onClick={() => handleStepMonth(1)}
            aria-label="เดือนถัดไป"
            title="เดือนถัดไป"
            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-zinc-100/90 dark:bg-zinc-800/90 border border-zinc-200/90 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 hover:text-[#00b074] active:scale-95 transition-all shrink-0"
          >
            <ChevronRight size={17} />
          </button>
        </>
      )}

      {/* Optional Topbar Search Button */}
      {headerSearch && (
        <button
          type="button"
          onClick={headerSearch.onClick}
          aria-label={headerSearch.ariaLabel || "ค้นหา"}
          title={headerSearch.title || "ค้นหา"}
          className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-zinc-100/90 dark:bg-zinc-800/90 border border-zinc-200/90 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/60 hover:text-[#00b074] active:scale-95 transition-all shrink-0 cursor-pointer"
        >
          <Search size={17} />
        </button>
      )}

      {/* Print Button (replaces Dark Mode Toggle) */}
      <HoldPrintButton
        getSingleDocument={() =>
          headerPrintRef.current ? headerPrintRef.current.getSingleDocument() : buildMeetingPackPdf()
        }
        getMeetingPackDocument={() =>
          headerPrintRef.current?.getMeetingPackDocument
            ? headerPrintRef.current.getMeetingPackDocument()
            : buildMeetingPackPdf()
        }
        getUpdatedPackDocument={() =>
          headerPrintRef.current?.getUpdatedPackDocument
            ? headerPrintRef.current.getUpdatedPackDocument()
            : buildUpdatedPackPdf()
        }
        selectedMonthLabel={settings.monthName}
        singleTitle={headerPrintMeta.singleTitle || headerSingleTitle}
        className="!w-9 !h-9 sm:!w-10 sm:!h-10 !p-0 !rounded-xl flex items-center justify-center"
      />
    </div>
  );

  // Keep parseDateParts referenced cleanly if needed by TS
  void parseDateParts;

  return (
    <div className="min-h-screen bg-[#f4f4f5] dark:bg-zinc-950 flex transition-colors duration-200 overflow-x-hidden" id="application-root">
      {/* 1. Sidebar - Desktop view (always expanded) */}
      <aside className="hidden md:flex flex-col w-64 bg-zinc-100 dark:bg-zinc-900 border-r border-zinc-200/80 dark:border-zinc-800/80 shrink-0 sticky top-0 h-screen z-30 overflow-hidden">
        {/* Sidebar Brand Header */}
        <div className="h-16 flex items-center px-4 border-b border-zinc-200/50 dark:border-zinc-800 gap-3">
          <div className="flex items-center gap-2.5 px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 rounded-2xl w-full shadow-xs">
            <div className="p-1.5 bg-[#00b074] rounded-xl text-white shrink-0">
              <Coins size={16} />
            </div>
            <div className="flex flex-col overflow-hidden">
              <span className="font-bold text-base text-zinc-800 dark:text-zinc-100 tracking-tight leading-5 truncate">
                ออมทรัพย์ปราสาท
              </span>
              <span className="text-sm text-zinc-500 font-medium leading-4 mt-0.5 truncate">
                กลุ่มโรงเรียนปราสาท
              </span>
            </div>
          </div>
        </div>

        {/* Sidebar Nav Items */}
        <nav className="flex-1 px-3 py-6 space-y-1.5">
          <button
            onClick={() => navigateTo("dashboard")}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm md:text-base font-semibold cursor-pointer transition-all duration-200 border whitespace-nowrap ${
              activeTab === "dashboard"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <LayoutDashboard size={20} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap">แดชบอร์ด</span>
          </button>

          <button
            onClick={() => navigateTo("members_profile")}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm md:text-base font-semibold cursor-pointer transition-all duration-200 border whitespace-nowrap ${
              activeTab === "members_profile"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <Users size={20} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap">สมาชิก</span>
          </button>

          <button
            onClick={() => navigateTo("income")}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm md:text-base font-semibold cursor-pointer transition-all duration-200 border whitespace-nowrap ${
              activeTab === "income"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <Wallet size={20} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap">บัญชีรายรับ-รายจ่าย</span>
          </button>

          <button
            onClick={() => navigateTo("operating")}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm md:text-base font-semibold cursor-pointer transition-all duration-200 border whitespace-nowrap ${
              activeTab === "operating"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <CreditCard size={20} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap">ทุนดำเนินการ</span>
          </button>

          <button
            onClick={() => navigateTo("settings")}
            className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm md:text-base font-semibold cursor-pointer transition-all duration-200 border whitespace-nowrap ${
              activeTab === "settings"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <SettingsIcon size={20} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap">ตั้งค่า</span>
          </button>
        </nav>
      </aside>

      {/* 2. Unified Content Column */}
      <div className="flex-1 flex flex-col min-w-0 h-[100dvh] md:h-auto md:min-h-screen overflow-hidden md:overflow-visible">
        {/* Global Top Header (Mobile 52px + Desktop 64px) */}
        <header className="flex h-[52px] md:h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 items-center justify-between gap-2 px-2.5 sm:px-4 md:px-10 shrink-0 sticky top-0 z-40">
          <div className="flex items-center gap-2 min-w-0">
            {activeTab === "income" ? (
              <div
                ref={incomeDocMenuRef}
                onMouseEnter={() => setIsIncomeDocMenuOpen(true)}
                onMouseLeave={() => setIsIncomeDocMenuOpen(false)}
                className="relative inline-flex items-center min-w-0"
              >
                <button
                  type="button"
                  onClick={() => setIsIncomeDocMenuOpen((v) => !v)}
                  aria-label="เลือกประเภทเอกสารบัญชี"
                  aria-expanded={isIncomeDocMenuOpen}
                  className="inline-flex items-center gap-2 min-w-0 cursor-pointer rounded-xl py-1.5 pr-2.5 pl-1.5 hover:bg-zinc-100/90 dark:hover:bg-zinc-800/70 transition-colors"
                >
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-900/50 text-[#00b074] flex items-center justify-center shrink-0">
                    {incomeDocTab === "ledger" && <Wallet size={16} />}
                    {incomeDocTab === "billing" && <FileText size={16} />}
                    {incomeDocTab === "monthly_shares" && <Coins size={16} />}
                    {incomeDocTab === "bank_account" && <Landmark size={16} />}
                  </span>
                  <span className="text-base md:text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                    {incomeDocTab === "ledger" && "บัญชีรายรับ-รายจ่าย"}
                    {incomeDocTab === "billing" && "ใบเรียกเก็บประจำเดือน"}
                    {incomeDocTab === "monthly_shares" && "บัญชีแสดงรายละเอียดค่าหุ้น"}
                    {incomeDocTab === "bank_account" && "รายละเอียดบัญชีธนาคาร"}
                  </span>
                  <ChevronDown
                    size={18}
                    className={`text-zinc-500 dark:text-zinc-400 shrink-0 transition-transform duration-200 ${
                      isIncomeDocMenuOpen ? "rotate-180 text-[#00b074]" : ""
                    }`}
                  />
                </button>

                {isIncomeDocMenuOpen && (
                  <div className="absolute left-0 top-full pt-1.5 z-50 w-72 sm:w-80">
                    <div className="bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-700/80 rounded-2xl shadow-2xl p-1.5 space-y-1">
                      {[
                        { id: "ledger" as const, label: "บัญชีรายรับ-รายจ่าย", icon: Wallet },
                        { id: "billing" as const, label: "ใบเรียกเก็บประจำเดือน", icon: FileText },
                        { id: "monthly_shares" as const, label: "บัญชีแสดงรายละเอียดค่าหุ้น", icon: Coins },
                        { id: "bank_account" as const, label: "รายละเอียดบัญชีธนาคาร", icon: Landmark },
                      ].map((item) => {
                        const Icon = item.icon;
                        const active = incomeDocTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setIncomeDocTab(item.id);
                              setIsIncomeDocMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-base font-semibold transition-colors cursor-pointer ${
                              active
                                ? "bg-emerald-50 dark:bg-emerald-950/50 text-[#008c5c] dark:text-emerald-300 font-bold"
                                : "text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/70"
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                active
                                  ? "bg-[#00b074] text-white"
                                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                              }`}
                            >
                              <Icon size={16} />
                            </span>
                            <span className="flex-1 truncate">{item.label}</span>
                            {active && <span className="w-2 h-2 rounded-full bg-[#00b074] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-900/50 text-[#00b074] flex items-center justify-center shrink-0">
                  {activeTab === "dashboard" && <LayoutDashboard size={16} />}
                  {activeTab === "members_profile" && <Users size={16} />}
                  {activeTab === "operating" && <Coins size={16} />}
                  {activeTab === "settings" && <SettingsIcon size={16} />}
                </span>
                <span className="text-base md:text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                  {activeTab === "dashboard" && "ภาพรวมการเงิน"}
                  {activeTab === "members_profile" && "ข้อมูลสมาชิก"}
                  {activeTab === "operating" && "บัญชีทุนดำเนินการ"}
                  {activeTab === "settings" && "ตั้งค่าและจัดการระบบ"}
                </span>
              </div>
            )}
          </div>

          {renderGlobalControls()}
        </header>

        {/* Principal Workspace */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-3 pt-3 pb-20 md:px-10 md:py-6 w-full max-w-full">
          {activeTab === "dashboard" && (
            <Dashboard members={members} expenses={expenses} operating2567={op2567p1} settings={settings} />
          )}
          {activeTab === "members_profile" && (
            <MembersProfile
              members={members}
              setMembers={setMembers}
              settings={settings}
              logAction={logAction}
              expenses={expenses}
              setExpenses={setExpenses}
              buildMeetingPackPdf={buildMeetingPackPdf}
              buildUpdatedPackPdf={buildUpdatedPackPdf}
              registerHeaderPrint={registerHeaderPrint}
              registerHeaderSearch={registerHeaderSearch}
            />
          )}
          {activeTab === "income" && (
            <IncomeExpense
              expenses={expenses}
              setExpenses={setExpenses}
              bankTransactions={bankTransactions}
              setBankTransactions={setBankTransactions}
              members={members}
              setMembers={setMembers}
              settings={settings}
              setSettings={setSettings}
              logAction={logAction}
              op2567p1={op2567p1}
              setOp2567p1={setOp2567p1}
              buildAllMonthPdf={buildAllMonthPdf}
              buildMeetingPackPdf={buildMeetingPackPdf}
              buildUpdatedPackPdf={buildUpdatedPackPdf}
              activeDocTab={incomeDocTab}
              setActiveDocTab={setIncomeDocTab}
              registerHeaderPrint={registerHeaderPrint}
              registerHeaderSearch={registerHeaderSearch}
            />
          )}
          {activeTab === "operating" && (
            <OperatingCapital
              op2567p1={op2567p1}
              setOp2567p1={setOp2567p1}
              op2567p2={op2567p2}
              setOp2567p2={setOp2567p2}
              op2565={op2565}
              setOp2565={setOp2565}
              settings={settings}
              logAction={logAction}
              buildAllMonthPdf={buildAllMonthPdf}
              buildMeetingPackPdf={buildMeetingPackPdf}
              buildUpdatedPackPdf={buildUpdatedPackPdf}
              registerHeaderPrint={registerHeaderPrint}
            />
          )}
          {activeTab === "settings" && (
            <Settings
              settings={settings}
              setSettings={setSettings}
              darkMode={darkMode}
              setDarkMode={setDarkMode}
              onResetData={handleResetData}
              onClearAllData={handleClearAllData}
              members={members}
              setMembers={setMembers}
              expenses={expenses}
              setExpenses={setExpenses}
              auditLogs={auditLogs}
              logAction={logAction}
              buildAllMonthPdf={buildAllMonthPdf}
              buildMeetingPackPdf={buildMeetingPackPdf}
              buildUpdatedPackPdf={buildUpdatedPackPdf}
              registerHeaderPrint={registerHeaderPrint}
              initialImports={initialImports}
              setInitialImports={setInitialImports}
            />
          )}
        </main>

        {/* Mobile Bottom Icon Tab Bar (60px, 5 primary destinations) */}
        <nav
          aria-label="เมนูหลัก"
          className="fixed bottom-0 left-0 right-0 md:hidden h-[60px] bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center z-50 safe-area-pb px-1"
        >
          {[
            { id: "dashboard" as const, icon: LayoutDashboard, label: "ภาพรวม" },
            { id: "members_profile" as const, icon: Users, label: "สมาชิก" },
            { id: "income" as const, icon: Wallet, label: "รับจ่าย" },
            { id: "operating" as const, icon: CreditCard, label: "ทุนการ" },
            { id: "settings" as const, icon: SettingsIcon, label: "ตั้งค่า" },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] w-full rounded-xl transition-colors ${
                  isActive
                    ? "text-[#00b074] dark:text-emerald-400 font-bold"
                    : "text-zinc-500 dark:text-zinc-400 font-medium hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                <Icon size={20} strokeWidth={isActive ? 2.4 : 1.9} />
                <span className="text-base leading-tight mt-0.5 whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}


