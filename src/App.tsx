import React, { useState, useEffect, useCallback, useRef } from "react";
import { Member, ExpenseTransaction, OperatingTransaction, AppSettings, AuditLog } from "./types";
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
import { ThaiDatePicker } from "thaidatepicker-react";
import {
  LayoutDashboard,
  Users,
  Wallet,
  Coins,
  Settings as SettingsIcon,
  CreditCard,
  Sun,
  Moon,
  Calendar,
  ChevronDown,
  X,
  FileText,
  Landmark,
} from "lucide-react";

const CLEAN_RESET_KEY = "force_reset_clean_user_v9";

function ensureCleanResetOnce() {
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem(CLEAN_RESET_KEY) !== "true") {
      localStorage.clear();
      localStorage.setItem(CLEAN_RESET_KEY, "true");
    }
  } catch {
    // Ignore storage access errors
  }
}

export default function App() {
  // Run one-time wipe synchronously before any state or child component reads localStorage
  ensureCleanResetOnce();

  // Navigation
  const [activeTab, setActiveTab] = useState<"dashboard" | "members_profile" | "income" | "operating" | "settings">("dashboard");
  const [incomeDocTab, setIncomeDocTab] = useState<"ledger" | "billing" | "monthly_shares" | "bank_account">("ledger");
  const [isMeetingPopoverOpen, setIsMeetingPopoverOpen] = useState(false);
  const meetingPopoverRef = useRef<HTMLDivElement>(null);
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

  const logAction = (action: string, details: string) => {
    const newLog: AuditLog = {
      id: Date.now().toString() + Math.random().toString(36).substring(7),
      timestamp: new Date().toISOString(),
      action,
      details,
    };
    setAuditLogs((prev) => [...prev, newLog]);
  };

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
    setMembers([]);
    setExpenses([]);
    setBankTransactions([]);
    setOp2567p1([]);
    setOp2567p2([]);
    setOp2565([]);
    setSettings(defaultSettings);
    setAuditLogs([]);
    setDarkMode(false);
  }, []);

  const handleResetData = useCallback(() => {
    handleClearAllData();
  }, [handleClearAllData]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_members", JSON.stringify(members));
  }, [members]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_expenses", JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_bank", JSON.stringify(bankTransactions));
  }, [bankTransactions]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_op2567p1", JSON.stringify(op2567p1));
  }, [op2567p1]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_op2567p2", JSON.stringify(op2567p2));
  }, [op2567p2]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_op2565", JSON.stringify(op2565));
  }, [op2565]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_settings", JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem("prasat_v3_auditlogs", JSON.stringify(auditLogs));
  }, [auditLogs]);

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

  const handleGlobalMonthChange = (shortMo: string) => {
    const fullMo = getFullMonthName(shortMo);
    setSettings((prev) => ({ ...prev, monthName: fullMo }));
  };

  const handleMeetingDateChange = (christDate: string) => {
    const iso = toIsoDateString(christDate);
    const formatted = iso ? formatThaiDate(iso) : "";
    setSettings((prev) => {
      const nextDates = { ...(prev.meetingDates || {}) };
      if (formatted) {
        nextDates[currentMeetingKey] = formatted;
      } else {
        delete nextDates[currentMeetingKey];
      }
      return { ...prev, meetingDates: nextDates };
    });
    if (formatted) {
      logAction("ตั้งค่าวันประชุม", `กำหนดวันประชุมตัดรอบเดือน ${settings.monthName} ปีงบ ${settings.fiscalYear}: ${formatted}`);
    }
  };

  const handleClearMeetingDate = () => {
    setSettings((prev) => {
      const nextDates = { ...(prev.meetingDates || {}) };
      delete nextDates[currentMeetingKey];
      return { ...prev, meetingDates: nextDates };
    });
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
        />
      );
    },
    [expenses, bankTransactions, op2567p1, members, settings]
  );

  // Backward-compatible alias
  const buildAllMonthPdf = buildMeetingPackPdf;

  const renderGlobalControls = () => (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      {/* Unified Segmented Period Capsule: Month | Fiscal Year | Meeting Cutoff Calendar */}
      <div
        ref={meetingPopoverRef}
        className="relative flex items-center h-8 sm:h-9 rounded-xl bg-zinc-100/90 dark:bg-zinc-800/90 border border-zinc-200/90 dark:border-zinc-700/80 divide-x divide-zinc-200/90 dark:divide-zinc-700/80 shadow-2xs"
      >
        {/* 1. Fiscal Year Input */}
        <label className="flex items-center gap-1 h-full px-1.5 sm:px-2.5 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40 rounded-l-xl transition-colors">
          <span className="hidden sm:inline text-[10px] font-bold text-zinc-500 dark:text-zinc-400 select-none whitespace-nowrap">ปีงบ</span>
          <input
            type="text"
            inputMode="numeric"
            value={settings.fiscalYear}
            onChange={(e) => setSettings({ ...settings, fiscalYear: e.target.value })}
            aria-label="ปีงบประมาณ"
            className="w-[36px] sm:w-[40px] bg-transparent text-[12px] sm:text-xs font-bold text-zinc-900 dark:text-zinc-100 focus:outline-none text-center tabular-nums"
            placeholder="พ.ศ."
          />
        </label>

        {/* 2. Short Thai Month Selector */}
        <label className="relative flex items-center h-full pl-2 pr-4 sm:pl-2.5 sm:pr-5 cursor-pointer hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40 transition-colors">
          <select
            value={activeShortMonth}
            onChange={(e) => handleGlobalMonthChange(e.target.value)}
            aria-label="เลือกเดือนงบประมาณ"
            className="appearance-none bg-transparent text-[12px] sm:text-xs font-bold text-zinc-900 dark:text-zinc-100 focus:outline-none cursor-pointer pr-0.5 leading-none"
          >
            {FISCAL_MONTHS.map((m, idx) => (
              <option key={m} value={m} className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100">
                {isDesktop ? FULL_FISCAL_MONTHS[idx] : m}
              </option>
            ))}
          </select>
          <ChevronDown
            size={12}
            className="pointer-events-none absolute right-1 sm:right-1.5 top-1/2 -translate-y-1/2 text-zinc-500 dark:text-zinc-400"
          />
        </label>

        {/* 3. Monthly Meeting Cutoff Date Trigger */}
        <button
          type="button"
          onClick={() => setIsMeetingPopoverOpen((prev) => !prev)}
          aria-label="กำหนดวันประชุมประจำเดือน (วันตัดรอบยกยอด)"
          title={
            currentMeetingDateStr
              ? `วันประชุมตัดรอบ: ${currentMeetingDateStr}`
              : "กำหนดวันประชุมประจำเดือน (วันตัดรอบยกยอด)"
          }
          className={`relative h-full px-2 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-r-xl transition-colors ${
            currentMeetingDateStr
              ? "bg-emerald-50/90 dark:bg-emerald-950/50 text-[#00b074] dark:text-emerald-400"
              : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/40 hover:text-[#00b074]"
          }`}
        >
          <Calendar size={14} className="shrink-0" />
          {currentMeetingDateStr && (
            <span className="hidden md:inline text-[11px] font-bold font-mono tabular-nums whitespace-nowrap">
              {currentMeetingDateStr}
            </span>
          )}
          {currentMeetingDateStr && (
            <span className="md:hidden absolute top-1 right-1 w-2 h-2 rounded-full bg-[#00b074] ring-2 ring-white dark:ring-zinc-900" />
          )}
        </button>

        {/* Monthly Meeting Cutoff Popover */}
        {isMeetingPopoverOpen && (
          <div className="fixed sm:absolute right-3 sm:right-0 top-[56px] sm:top-full sm:mt-2 z-[90] w-[280px] sm:w-[300px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-2xl shadow-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-1.5 min-w-0">
                <Calendar size={15} className="text-[#00b074] shrink-0" />
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  วันประชุมตัดรอบ ({activeShortMonth} {settings.fiscalYear})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMeetingPopoverOpen(false)}
                aria-label="ปิด"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                วันที่ประชุมประจำเดือน (DD/MM/YYYY)
              </label>
              <ThaiDatePicker
                value={toIsoDateString(currentMeetingDateStr)}
                onChange={(christDate) => handleMeetingDateChange(christDate)}
                inputProps={{
                  className:
                    "w-full px-3 py-2 rounded-xl text-xs font-bold font-mono tabular-nums border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]",
                  displayFormat: "DD/MM/YYYY",
                  placeholder: "เลือกวันที่ประชุม...",
                }}
              />
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                รายการที่บันทึกหลังวันที่ประชุมนี้จะถูกยกยอดไปแสดงในบัญชีเดือนถัดไปอัตโนมัติ
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {currentMeetingDateStr ? (
                <button
                  type="button"
                  onClick={handleClearMeetingDate}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                >
                  ล้างวันตัดรอบ
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setIsMeetingPopoverOpen(false)}
                className="px-3.5 py-1.5 rounded-xl bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold transition-colors"
              >
                เสร็จสิ้น
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Dark Mode Toggle */}
      <button
        onClick={() => setDarkMode(!darkMode)}
        aria-label="สลับโหมดสี"
        className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl bg-zinc-100/90 dark:bg-zinc-800/90 border border-zinc-200/90 dark:border-zinc-700/80 text-zinc-600 dark:text-zinc-300 active:scale-95 transition-transform shrink-0"
      >
        {darkMode ? <Sun size={15} className="text-amber-500" /> : <Moon size={15} className="text-emerald-600" />}
      </button>
    </div>
  );

  // Keep parseDateParts referenced cleanly if needed by TS
  void parseDateParts;

  return (
    <div className="min-h-screen bg-[#f4f4f5] dark:bg-zinc-950 flex transition-colors duration-200 overflow-x-hidden" id="application-root">
      {/* 1. Sidebar - Desktop view */}
      <aside className="hidden md:flex flex-col group w-20 hover:w-64 bg-zinc-100 dark:bg-zinc-900 border-r border-zinc-200/80 dark:border-zinc-800/80 shrink-0 sticky top-0 h-screen transition-all duration-300 z-30 overflow-hidden">
        {/* Sidebar Brand Header */}
        <div className="h-16 flex items-center px-4 border-b border-zinc-200/50 dark:border-zinc-800 gap-3 min-w-[16rem]">
          <div className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700/80 rounded-2xl w-full shadow-xs">
            <div className="p-1.5 bg-[#00b074] rounded-xl text-white shrink-0">
              <Coins size={14} />
            </div>
            <div className="flex flex-col overflow-hidden transition-opacity duration-300 opacity-0 group-hover:opacity-100">
              <span className="font-bold text-[11px] text-zinc-800 dark:text-zinc-100 tracking-tight leading-4 truncate">
                ออมทรัพย์ปราสาท
              </span>
              <span className="text-[9px] text-zinc-400 font-medium leading-3 mt-0.5 truncate">
                กลุ่มโรงเรียนปราสาท
              </span>
            </div>
          </div>
        </div>

        {/* Sidebar Nav Items */}
        <nav className="flex-1 px-3 py-6 space-y-1.5 min-w-[16rem]">
          <button
            onClick={() => navigateTo("dashboard")}
            className={`w-64 md:w-auto md:group-hover:w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs font-semibold cursor-pointer transition-all duration-200 overflow-hidden border whitespace-nowrap ${
              activeTab === "dashboard"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <LayoutDashboard size={18} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap transition-opacity duration-300 opacity-0 group-hover:opacity-100">แดชบอร์ด</span>
          </button>

          <button
            onClick={() => navigateTo("members_profile")}
            className={`w-64 md:w-auto md:group-hover:w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs font-semibold cursor-pointer transition-all duration-200 overflow-hidden border whitespace-nowrap ${
              activeTab === "members_profile"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <Users size={18} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap transition-opacity duration-300 opacity-0 group-hover:opacity-100">สมาชิก</span>
          </button>

          <button
            onClick={() => navigateTo("income")}
            className={`w-64 md:w-auto md:group-hover:w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs font-semibold cursor-pointer transition-all duration-200 overflow-hidden border whitespace-nowrap ${
              activeTab === "income"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <Wallet size={18} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap transition-opacity duration-300 opacity-0 group-hover:opacity-100">บัญชีรายรับ-รายจ่าย</span>
          </button>

          <button
            onClick={() => navigateTo("operating")}
            className={`w-64 md:w-auto md:group-hover:w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs font-semibold cursor-pointer transition-all duration-200 overflow-hidden border whitespace-nowrap ${
              activeTab === "operating"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <CreditCard size={18} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap transition-opacity duration-300 opacity-0 group-hover:opacity-100">ทุนดำเนินการ</span>
          </button>

          <button
            onClick={() => navigateTo("settings")}
            className={`w-64 md:w-auto md:group-hover:w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs font-semibold cursor-pointer transition-all duration-200 overflow-hidden border whitespace-nowrap ${
              activeTab === "settings"
                ? "bg-white dark:bg-zinc-800 text-[#00b074] dark:text-emerald-400 border-zinc-200/60 dark:border-zinc-700/60 shadow-xs font-bold"
                : "text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/40 dark:hover:bg-zinc-800/30 hover:text-zinc-900 dark:hover:text-zinc-200 border-transparent"
            }`}
          >
            <SettingsIcon size={18} className="shrink-0 ml-0.5" />
            <span className="whitespace-nowrap transition-opacity duration-300 opacity-0 group-hover:opacity-100">ตั้งค่า</span>
          </button>
        </nav>
      </aside>

      {/* 2. Unified Content Column */}
      <div className="flex-1 flex flex-col min-w-0 h-[100dvh] md:h-auto md:min-h-screen overflow-hidden md:overflow-visible">
        {/* Global Top Header (Mobile 52px + Desktop 64px) */}
        <header className="flex h-[52px] md:h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 items-center justify-between gap-2 px-2.5 sm:px-4 md:px-10 shrink-0 sticky top-0 z-40">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 sm:w-8 sm:h-8 md:hidden bg-[#00b074] rounded-lg sm:rounded-xl items-center justify-center text-white shrink-0 shadow-2xs ${
                activeTab === "income" ? "hidden sm:flex" : "flex"
              }`}
            >
              <Coins size={15} />
            </div>
            <span
              className={`font-bold text-[13.5px] sm:text-base text-zinc-900 dark:text-zinc-100 tracking-tight whitespace-nowrap shrink-0 ${
                activeTab === "income" ? "hidden sm:inline" : "truncate"
              }`}
            >
              ออมทรัพย์ปราสาท
            </span>

            {activeTab === "income" && (
              <>
                <span className="hidden sm:block h-5 w-px bg-zinc-200 dark:bg-zinc-700 shrink-0" />
                <label className="relative inline-flex items-center gap-1.5 sm:gap-2 min-w-0 group cursor-pointer rounded-xl py-1 pr-6 sm:pr-7 pl-1 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 transition-colors">
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-900/50 text-[#00b074] flex items-center justify-center shrink-0">
                    {incomeDocTab === "ledger" && <Wallet size={15} />}
                    {incomeDocTab === "billing" && <FileText size={15} />}
                    {incomeDocTab === "monthly_shares" && <Coins size={15} />}
                    {incomeDocTab === "bank_account" && <Landmark size={15} />}
                  </span>
                  <select
                    value={incomeDocTab}
                    onChange={(e) =>
                      setIncomeDocTab(
                        e.target.value as "ledger" | "billing" | "monthly_shares" | "bank_account"
                      )
                    }
                    aria-label="เลือกประเภทเอกสารบัญชี"
                    className="appearance-none bg-transparent text-[13.5px] sm:text-[15px] md:text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-50 focus:outline-none cursor-pointer truncate pr-1 min-w-0"
                  >
                    <option value="ledger" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm">
                      บัญชีรายรับ-รายจ่าย
                    </option>
                    <option value="billing" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm">
                      ใบเรียกเก็บประจำเดือน
                    </option>
                    <option value="monthly_shares" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm">
                      บัญชีแสดงรายละเอียดค่าหุ้น
                    </option>
                    <option value="bank_account" className="bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm">
                      รายละเอียดบัญชีธนาคาร
                    </option>
                  </select>
                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute right-1 sm:right-1.5 top-1/2 -translate-y-1/2 text-zinc-400 group-hover:text-[#00b074] transition-colors"
                  />
                </label>
              </>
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
              auditLogs={auditLogs}
              logAction={logAction}
              buildAllMonthPdf={buildAllMonthPdf}
              buildMeetingPackPdf={buildMeetingPackPdf}
              buildUpdatedPackPdf={buildUpdatedPackPdf}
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
                <span className="text-[10px] leading-tight mt-0.5 whitespace-nowrap">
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


