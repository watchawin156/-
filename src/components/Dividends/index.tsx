import React, { useState, useMemo, useRef, useEffect } from "react";
import { Member, AppSettings, ExpenseTransaction } from "../../types";
import { formatThaiDate, getRegisterMonthIndex, thaiBahtText } from "../../utils";
import { PdfSheetFrame, PdfSignatureBlock, usePdfSheetScale } from "../PdfSheetFrame";
import { HoldPrintButton } from "../HoldPrintButton";
import { PDFDividendsDocument, PDFDividendRatesDocument } from "../PDF";
import { 
  Calculator, 
  Settings, 
  PieChart, 
  RefreshCcw, 
  Wallet, 
  Building2, 
  CheckCircle,
  TrendingUp,
  Edit3,
  ChevronDown,
  Search,
  X,
  Coins,
  Crown,
  UserCheck,
  FileText,
  Landmark,
  ShieldCheck,
  Users,
  Percent
} from "lucide-react";

interface DividendSettings {
  manualNetProfit: number;
  useManualNetProfit: boolean;
  rebatePercent: number; // เฉลี่ยคืน 15%
  operatingPercent: number; // ทุนดำเนินการ 6%
  presidentPercent: number; // ประธาน 1%
  vicePresidentPercent: number; // รองประธาน 1%
  secretaryPercent: number; // เลขานุการ 2%
  treasurerPercent: number; // เหรัญญิก 4%
  inspectorPercent: number; // ผู้ตรวจ 2 คน คนละ 1% -> 2% total
  financeOfficerPercent: number; // เจ้าหน้าที่การเงิน 7 คน คนละ 1% -> 7% total
  dividendRate?: number;
  rebateRate?: number;
}

interface DividendsProps {
  members: Member[];
  setMembers?: (members: Member[]) => void;
  settings: AppSettings;
  expenses?: ExpenseTransaction[];
  logAction?: (action: string, details: string) => void;
  embedded?: boolean;
  onClose?: () => void;
  buildAllMonthPdf?: (monthOverride?: string) => React.ReactElement;
  buildMeetingPackPdf?: (monthOverride?: string) => React.ReactElement;
  buildUpdatedPackPdf?: (monthOverride?: string) => React.ReactElement;
}

export default function Dividends({
  members,
  setMembers,
  settings,
  expenses = [],
  logAction,
  embedded = false,
  onClose,
  buildAllMonthPdf,
  buildMeetingPackPdf,
  buildUpdatedPackPdf,
}: DividendsProps) {
  const [selectedSchool, setSelectedSchool] = useState<string>("ทั้งหมด");
  const [activeView, setActiveView] = useState<"report" | "rates">("report");
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [isProfitModalOpen, setIsProfitModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  useEffect(() => {
    if (!isSearchOpen) return;
    searchInputRef.current?.focus();
    const handleDocClick = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchTerm("");
        setIsSearchOpen(false);
      }
    };
    const timer = setTimeout(() => {
      document.addEventListener("click", handleDocClick);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", handleDocClick);
    };
  }, [isSearchOpen]);

  const [divSettings, setDivSettings] = useState<DividendSettings>(() => {
    const saved = localStorage.getItem("prasat_v3_divsettings");
    return saved ? JSON.parse(saved) : {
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
      dividendRate: 6.00,
      rebateRate: 15.00
    };
  });

  const [savedMessage, setSavedMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [editingCell, setEditingCell] = useState<{ memberId: number, field: string } | null>(null);
  const [tempValue, setTempValue] = useState<string>("");
  const settingsBeforeEditRef = useRef<DividendSettings | null>(null);

  const openSettingsModal = () => {
    settingsBeforeEditRef.current = { ...divSettings };
    setIsSettingsModalOpen(true);
  };

  const closeSettingsModal = () => {
    setIsSettingsModalOpen(false);
    const prev = settingsBeforeEditRef.current;
    settingsBeforeEditRef.current = null;
    if (!prev || !logAction) return;

    const changes: string[] = [];
    if (prev.useManualNetProfit !== divSettings.useManualNetProfit) {
      changes.push(
        `วิธีคำนวณกำไรสุทธิ: จาก ${prev.useManualNetProfit ? "กำหนดเอง" : "จากระบบ"} เป็น ${divSettings.useManualNetProfit ? "กำหนดเอง" : "จากระบบ"}`
      );
    }
    if (prev.manualNetProfit !== divSettings.manualNetProfit) {
      changes.push(
        `ยอดกำไรสุทธิ (กำหนดเอง): จาก ${prev.manualNetProfit.toLocaleString("th-TH")} บาท เป็น ${divSettings.manualNetProfit.toLocaleString("th-TH")} บาท`
      );
    }

    const rateFields: Array<{ key: keyof DividendSettings; label: string }> = [
      { key: "dividendRate", label: "อัตราปันผลหุ้น" },
      { key: "rebateRate", label: "อัตราเฉลี่ยคืน" },
      { key: "rebatePercent", label: "จัดสรรเฉลี่ยคืน" },
      { key: "operatingPercent", label: "จัดสรรทุนดำเนินการ" },
      { key: "presidentPercent", label: "ค่าตอบแทนประธาน" },
      { key: "vicePresidentPercent", label: "ค่าตอบแทนรองประธาน" },
      { key: "secretaryPercent", label: "ค่าตอบแทนเลขานุการ" },
      { key: "treasurerPercent", label: "ค่าตอบแทนเหรัญญิก" },
      { key: "inspectorPercent", label: "ค่าตอบแทนผู้ตรวจ (2 คน)" },
      { key: "financeOfficerPercent", label: "ค่าตอบแทนจนท.การเงิน (7 คน)" },
    ];

    rateFields.forEach(({ key, label }) => {
      const oldVal = Number(prev[key] ?? 0);
      const newVal = Number(divSettings[key] ?? 0);
      if (oldVal !== newVal) {
        changes.push(`${label}: จาก ${oldVal}% เป็น ${newVal}%`);
      }
    });

    if (changes.length > 0) {
      logAction("แก้ไขปันผล", changes.join(", "));
    }
  };

  const saveSettings = (newSettings: DividendSettings) => {
    setDivSettings(newSettings);
    localStorage.setItem("prasat_v3_divsettings", JSON.stringify(newSettings));
    setSavedMessage("บันทึกการตั้งค่าแล้ว");
    setTimeout(() => setSavedMessage(""), 3000);
  };

  // Calculations
  const calculatedTotalIncome = useMemo(() => expenses.reduce((sum, tx) => sum + (tx.id === 1 ? 0 : tx.income), 0), [expenses]);
  const calculatedTotalExpense = useMemo(() => expenses.reduce((sum, tx) => sum + tx.expense, 0), [expenses]);
  const calculatedNetProfit = useMemo(() => members.reduce((sum, m) => sum + (m.interestAccumulated || 0), 0), [members]);

  const activeNetProfit = Math.round(divSettings.useManualNetProfit ? divSettings.manualNetProfit : Math.max(0, calculatedNetProfit));

  const rebateAmount = Math.round(activeNetProfit * (divSettings.rebatePercent / 100));
  const operatingAmount = Math.round(activeNetProfit * (divSettings.operatingPercent / 100));
  const presidentAmount = Math.round(activeNetProfit * (divSettings.presidentPercent / 100));
  const vicePresidentAmount = Math.round(activeNetProfit * (divSettings.vicePresidentPercent / 100));
  const secretaryAmount = Math.round(activeNetProfit * (divSettings.secretaryPercent / 100));
  const treasurerAmount = Math.round(activeNetProfit * (divSettings.treasurerPercent / 100));
  const inspectorAmount = Math.round(activeNetProfit * (divSettings.inspectorPercent / 100));
  const financeOfficerAmount = Math.round(activeNetProfit * (divSettings.financeOfficerPercent / 100));
  
  const remainingForAllocation = activeNetProfit - rebateAmount - operatingAmount - presidentAmount - vicePresidentAmount - secretaryAmount - treasurerAmount - inspectorAmount - financeOfficerAmount;

  const FISCAL_MONTHS = useMemo(() => [
    "ต.ค.", "พ.ย.", "ธ.ค.", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย."
  ], []);

  const getShortMonthName = (longName: string): string => {
    if (!longName) return "ต.ค.";
    const mapping: Record<string, string> = {
      "ตุลาคม": "ต.ค.", "พฤศจิกายน": "พ.ย.", "ธันวาคม": "ธ.ค.",
      "มกราคม": "ม.ค.", "กุมภาพันธ์": "ก.พ.", "มีนาคม": "มี.ค.",
      "เมษายน": "เม.ย.", "พฤษภาคม": "พ.ค.", "มิถุนายน": "มิ.ย.",
      "กรกฎาคม": "ก.ค.", "สิงหาคม": "ส.ค.", "กันยายน": "ก.ย.",
      "ต.ค.": "ต.ค.", "พ.ย.": "พ.ย.", "ธ.ค.": "ธ.ค.",
      "ม.ค.": "ม.ค.", "ก.พ.": "ก.พ.", "มี.ค.": "มี.ค.",
      "เม.ย.": "เม.ย.", "พ.ค.": "พ.ค.", "มิ.ย.": "มิ.ย.",
      "ก.ค.": "ก.ค.", "ส.ค.": "ส.ค.", "ก.ย.": "ก.ย."
    };
    for (const [long, short] of Object.entries(mapping)) {
      if (longName.includes(long)) return short;
    }
    return "ต.ค."; // fallback
  };

  const [isDeductConfirmOpen, setIsDeductConfirmOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<string>("");

  const getMemberStockBreakdown = (m: Member) => {
    const regMonthIdx = m.registerDate ? getRegisterMonthIndex(m.registerDate) : -1;
    
    let stockPreviousYear = m.stockPreviousYear !== undefined ? m.stockPreviousYear : m.stockPrevious;
    if (regMonthIdx > 0) {
      stockPreviousYear = 0;
    }

    const stockMonths = m.stockMonths || {};
    
    const monthsData: Record<string, number> = {};
    let sumMonths = 0;
    
    FISCAL_MONTHS.forEach((mo, idx) => {
      if (regMonthIdx !== -1 && idx < regMonthIdx) {
        monthsData[mo] = 0; // Before joined
      } else {
        const defaultMonthly = m.stockMonthly || 0;
        const monthVal = stockMonths[mo] !== undefined ? stockMonths[mo] : defaultMonthly;
        monthsData[mo] = monthVal;
        sumMonths += monthVal;
      }
    });

    const isCustomSet = m.stockPreviousYear !== undefined || Object.keys(stockMonths).length > 0;
    
    const totalStock = stockPreviousYear + sumMonths;

    return {
      stockPreviousYear,
      monthsData,
      sumMonths,
      totalStock,
      isCustomSet
    };
  };

  const totalStockBase = useMemo(() => {
    return members.reduce((sum, m) => {
      const breakdown = getMemberStockBreakdown(m);
      return sum + breakdown.totalStock;
    }, 0);
  }, [members, settings.monthName]);

  const totalInterestBase = useMemo(() => members.reduce((sum, m) => sum + m.interestAccumulated, 0), [members]);

  const estimatedDividendAmount = Math.round(totalStockBase * ((divSettings.dividendRate ?? 6) / 100));
  const estimatedRebateAmount = Math.round(totalInterestBase * ((divSettings.rebateRate ?? 15) / 100));
  const totalAllocated = estimatedDividendAmount + estimatedRebateAmount;
  
  const allocationDiff = Math.round(remainingForAllocation) - totalAllocated;

  // Member Calculations
  const memberDividends = useMemo(() => {
    return members.map(m => {
      const breakdown = getMemberStockBreakdown(m);
      const totalStock = breakdown.totalStock;
      const dividend = Math.floor(totalStock * ((divSettings.dividendRate ?? 6) / 100));
      const rebate = Math.floor(m.interestAccumulated * ((divSettings.rebateRate ?? 15) / 100));
      const net = dividend + rebate;
      return { ...m, totalStock, dividend, rebate, net, breakdown };
    }).sort((a, b) => a.memberId.localeCompare(b.memberId));
  }, [members, divSettings, settings.monthName]);

  const schoolSummary = useMemo(() => {
    const summary: Record<string, { count: number; totalStock: number; totalDividend: number; totalRebate: number; totalNet: number }> = {};
    memberDividends.forEach(m => {
      const school = m.school || "ไม่ระบุ";
      if (!summary[school]) {
        summary[school] = { count: 0, totalStock: 0, totalDividend: 0, totalRebate: 0, totalNet: 0 };
      }
      summary[school].count += 1;
      summary[school].totalStock += m.totalStock;
      summary[school].totalDividend += m.dividend;
      summary[school].totalRebate += m.rebate;
      summary[school].totalNet += m.net;
    });
    return Object.entries(summary).sort((a, b) => a[0].localeCompare(b[0]));
  }, [memberDividends]);

  const uniqueSchools = useMemo(() => ["ทั้งหมด", ...Array.from(new Set(members.map(m => m.school).filter(Boolean))).sort()], [members]);

  const filteredSchoolSummary = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return schoolSummary;
    return schoolSummary.filter(([school]) => school.toLowerCase().includes(q));
  }, [schoolSummary, searchTerm]);

  const filteredMembers = useMemo(() => {
    const bySchool = selectedSchool === "ทั้งหมด" ? memberDividends : memberDividends.filter(m => m.school === selectedSchool);
    const q = searchTerm.trim().toLowerCase();
    if (!q) return bySchool;
    return bySchool.filter(
      m => m.name.toLowerCase().includes(q) || m.memberId.toLowerCase().includes(q) || (m.school || "").toLowerCase().includes(q)
    );
  }, [memberDividends, selectedSchool, searchTerm]);

  const formatNum = (num: number) => Math.round(num).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  const rateAllocationItems = useMemo(
    () => [
      { label: "1. เงินเฉลี่ยคืนให้ผู้กู้ตามดอกเบี้ยสะสม", percent: divSettings.rebatePercent, amount: rebateAmount },
      { label: "2. ทุนดำเนินการและสวัสดิการกลุ่ม", percent: divSettings.operatingPercent, amount: operatingAmount },
      { label: "3. ค่าตอบแทนประธานคณะกรรมการ", percent: divSettings.presidentPercent, amount: presidentAmount },
      { label: "4. ค่าตอบแทนรองประธานคณะกรรมการ", percent: divSettings.vicePresidentPercent, amount: vicePresidentAmount },
      { label: "5. ค่าตอบแทนเลขานุการ", percent: divSettings.secretaryPercent, amount: secretaryAmount },
      { label: "6. ค่าตอบแทนเหรัญญิก", percent: divSettings.treasurerPercent, amount: treasurerAmount },
      { label: "7. ค่าตอบแทนผู้ตรวจสอบบัญชี (2 คน)", percent: divSettings.inspectorPercent, amount: inspectorAmount },
      { label: "8. ค่าตอบแทนเจ้าหน้าที่การเงินประจำโรงเรียน (7 คน)", percent: divSettings.financeOfficerPercent, amount: financeOfficerAmount },
    ],
    [
      divSettings.rebatePercent,
      divSettings.operatingPercent,
      divSettings.presidentPercent,
      divSettings.vicePresidentPercent,
      divSettings.secretaryPercent,
      divSettings.treasurerPercent,
      divSettings.inspectorPercent,
      divSettings.financeOfficerPercent,
      rebateAmount,
      operatingAmount,
      presidentAmount,
      vicePresidentAmount,
      secretaryAmount,
      treasurerAmount,
      inspectorAmount,
      financeOfficerAmount,
    ]
  );

  const totalAllocationPercent =
    divSettings.rebatePercent +
    divSettings.operatingPercent +
    divSettings.presidentPercent +
    divSettings.vicePresidentPercent +
    divSettings.secretaryPercent +
    divSettings.treasurerPercent +
    divSettings.inspectorPercent +
    divSettings.financeOfficerPercent;

  const buildSingleDividendsPdf = () => {
    if (activeView === "rates") {
      return (
        <PDFDividendRatesDocument
          settings={settings}
          calculatedNetProfit={calculatedNetProfit}
          activeNetProfit={activeNetProfit}
          useManualNetProfit={divSettings.useManualNetProfit}
          dividendRate={divSettings.dividendRate ?? 6}
          rebateRate={divSettings.rebateRate ?? 15}
          totalStockBase={totalStockBase}
          totalInterestBase={totalInterestBase}
          rateItems={rateAllocationItems}
          remainingForAllocation={remainingForAllocation}
        />
      );
    }
    return (
      <PDFDividendsDocument
        settings={settings}
        selectedSchool={selectedSchool}
        dividendRate={divSettings.dividendRate ?? 6}
        rebateRate={divSettings.rebateRate ?? 15}
        activeNetProfit={activeNetProfit}
        schoolRows={filteredSchoolSummary.map(([school, stats]) => ({
          school,
          count: stats.count,
          totalStock: stats.totalStock,
          totalDividend: stats.totalDividend,
          totalRebate: stats.totalRebate,
          totalNet: stats.totalNet,
        }))}
        memberRows={filteredMembers.map((m) => ({
          memberId: m.memberId,
          name: m.name,
          totalStock: m.totalStock,
          dividend: m.dividend,
          interestAccumulated: m.interestAccumulated,
          rebate: m.rebate,
          net: m.net,
        }))}
      />
    );
  };

  const handleCellSave = (memberId: number, field: string, valueStr: string) => {
    const value = Math.max(0, Math.round(parseFloat(valueStr) || 0));
    
    const updatedMembers = members.map(m => {
      if (m.id !== memberId) return m;
      
      const breakdown = getMemberStockBreakdown(m);
      const stockPreviousYear = field === "stockPreviousYear" ? value : breakdown.stockPreviousYear;
      
      const newStockMonths = { ...breakdown.monthsData };
      if (field !== "stockPreviousYear") {
        newStockMonths[field] = value;
      }
      
      return {
        ...m,
        stockPreviousYear,
        stockMonths: newStockMonths
      };
    });
    
    if (setMembers) {
      setMembers(updatedMembers);
      localStorage.setItem("prasat_v3_members", JSON.stringify(updatedMembers));
    }
    setEditingCell(null);
  };

  const executeDeductToStock = () => {
    if (!setMembers) return;
    setIsDeductConfirmOpen(true);
  };

  const confirmDeductToStock = () => {
    if (!setMembers) return;
    setIsDeductConfirmOpen(false);
    setIsProcessing(true);
    setTimeout(() => {
      const updatedMembers = members.map(m => {
        const breakdown = getMemberStockBreakdown(m);
        const totalStock = breakdown.totalStock;
        const dividend = Math.floor(totalStock * ((divSettings.dividendRate ?? 6) / 100));
        const rebate = Math.floor(m.interestAccumulated * ((divSettings.rebateRate ?? 15) / 100));
        const net = dividend + rebate;
        
        return {
          ...m,
          stockPrevious: totalStock + net,
          stockMonthly: 0,
          stockPreviousYear: undefined,
          stockMonths: undefined,
          loanEmergencyPay: 0,
          loanNormalPay: 0,
          loanInterest: 0,
          interestAccumulated: 0
        };
      });
      
      setMembers(updatedMembers);
      localStorage.setItem("prasat_v3_members", JSON.stringify(updatedMembers));
      if (logAction) logAction("ยกยอดปีงบ", "ยกยอดปันผลและเฉลี่ยคืนไปปีงบประมาณหน้า");
      
      setIsProcessing(false);
      setActionNotice("ยกยอดไปปีงบประมาณหน้าเรียบร้อยแล้ว");
      setTimeout(() => setActionNotice(""), 4000);
    }, 600);
  };

  
  const isAllSchools = selectedSchool === "ทั้งหมด";
  const isSeptember =
    settings.monthName?.trim() === "กันยายน" || settings.monthName?.trim() === "ก.ย.";
  const pdfSheet = usePdfSheetScale(
    [
      activeView,
      selectedSchool,
      filteredSchoolSummary.length,
      filteredMembers.length,
      divSettings.dividendRate,
      divSettings.rebateRate,
      divSettings.rebatePercent,
      divSettings.operatingPercent,
      activeNetProfit,
    ],
    activeView === "rates" || isAllSchools ? 794 : 960
  );

  const totalDisplayedNet = isAllSchools
    ? filteredSchoolSummary.reduce((s, [, stat]) => s + stat.totalNet, 0)
    : filteredMembers.reduce((s, m) => s + m.net, 0);

  return (
    <div className={embedded ? "flex flex-col h-full" : "space-y-3 sm:space-y-4 pb-4"}>
      {/* Unified Single Top Header Row */}
      <header
        className={
          embedded
            ? "h-[56px] bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 print:hidden"
            : "flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3 sm:pb-4 print:hidden"
        }
      >
        <div className="flex items-center gap-2 min-w-0">
          <PieChart size={20} className="text-[#00b074] shrink-0" />
          <h1 className="text-base sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
            ระบบปันผลและเฉลี่ยคืน
          </h1>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างปันผล"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        )}
      </header>

      <div className={embedded ? "flex-1 overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-4" : "space-y-3 sm:space-y-4"}>
        {actionNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2 print:hidden">
            <span className="inline-flex items-center gap-2"><CheckCircle size={16} /> {actionNotice}</span>
            <button type="button" onClick={() => setActionNotice("")} aria-label="ปิดการแจ้งเตือน" className="text-emerald-600 hover:text-emerald-800">
              <X size={15} />
            </button>
          </div>
        )}

        {/* Ergonomic Toolbar — Clean Controls with September-Only Carryover */}
        <div className="space-y-2 print:hidden">
          {activeView === "report" ? (
            <>
              {/* Row 1: School Filter (ทั้งหมด) + อัตราจัดสรร + Search + Print */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                {isSearchOpen || searchTerm ? (
                  <div ref={searchContainerRef} className="relative flex-1 min-w-0 flex items-center">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#00b074] pointer-events-none" size={16} />
                    <input
                      ref={searchInputRef}
                      autoFocus
                      type="text"
                      placeholder={isAllSchools ? "ค้นหาชื่อโรงเรียน..." : "ค้นหาชื่อสมาชิกหรือรหัส..."}
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full h-10 pl-9 pr-9 rounded-xl text-xs sm:text-sm border border-[#00b074]/60 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]"
                    />
                    <button
                      type="button"
                      onClick={() => { setSearchTerm(""); setIsSearchOpen(false); }}
                      aria-label="ปิดการค้นหา"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative flex-1 min-w-0 sm:max-w-xs">
                      <Building2 className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-[#00b074] pointer-events-none" size={15} />
                      <select
                        value={selectedSchool}
                        onChange={(e) => setSelectedSchool(e.target.value)}
                        aria-label="เลือกโรงเรียน"
                        className="w-full appearance-none bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 h-10 pl-8 sm:pl-9 pr-7 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#00b074] font-semibold truncate"
                      >
                        {uniqueSchools.map((s, i) => <option key={i} value={s}>{s}</option>)}
                      </select>
                      <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" size={14} />
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveView("rates")}
                      className="h-10 px-2.5 sm:px-3.5 inline-flex items-center justify-center gap-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 hover:border-[#00b074] hover:text-[#00b074] rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Settings size={14} className="text-zinc-500 dark:text-zinc-400 shrink-0" />
                      <span>อัตราจัดสรร</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsSearchOpen(true)}
                      aria-label="ค้นหา"
                      title="ค้นหา"
                      className="w-10 h-10 flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-[#00b074] hover:text-[#00b074] transition-colors shrink-0 sm:ml-auto"
                    >
                      <Search size={17} />
                    </button>
                  </>
                )}

                <HoldPrintButton
                  getSingleDocument={buildSingleDividendsPdf}
                  getMeetingPackDocument={() =>
                    buildMeetingPackPdf ? buildMeetingPackPdf(settings.monthName) : buildSingleDividendsPdf()
                  }
                  getUpdatedPackDocument={() =>
                    buildUpdatedPackPdf ? buildUpdatedPackPdf(settings.monthName) : buildSingleDividendsPdf()
                  }
                  getAllMonthDocument={() => (buildAllMonthPdf ? buildAllMonthPdf() : buildSingleDividendsPdf())}
                  selectedMonthLabel={settings.monthName}
                  singleTitle={
                    isAllSchools
                      ? "รายงานปันผลและเฉลี่ยคืน (สรุปโรงเรียน)"
                      : `รายงานปันผล (${selectedSchool})`
                  }
                  allMonthTitle={`รายงานรวมทั้งหมด ประจำเดือน ${settings.monthName}`}
                  singleFileName={`dividends-${settings.fiscalYear}`}
                  allMonthFileName={`all-reports-${settings.monthName}-${settings.fiscalYear}`}
                />
              </div>

              {/* Row 2: September-only Year-End Carryover Action */}
              {isSeptember && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={executeDeductToStock}
                    disabled={isProcessing}
                    className="h-10 px-3.5 inline-flex items-center justify-center gap-1.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 disabled:opacity-50 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                  >
                    {isProcessing ? (
                      <RefreshCcw className="animate-spin shrink-0" size={15} />
                    ) : (
                      <CheckCircle size={15} className="shrink-0" />
                    )}
                    <span>ยกยอดไปปีงบหน้า</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Rates View: Single clean row with รายงานปันผล (+ ยกยอดไปปีงบหน้า in September) + Print */
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveView("report")}
                  className="h-10 px-3.5 inline-flex items-center justify-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-[#00b074] text-[#00b074] dark:text-emerald-300 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <FileText size={15} className="shrink-0" />
                  <span>รายงานปันผล</span>
                </button>

                {isSeptember && (
                  <button
                    type="button"
                    onClick={executeDeductToStock}
                    disabled={isProcessing}
                    className="h-10 px-3.5 inline-flex items-center justify-center gap-1.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 disabled:opacity-50 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                  >
                    {isProcessing ? (
                      <RefreshCcw className="animate-spin shrink-0" size={15} />
                    ) : (
                      <CheckCircle size={15} className="shrink-0" />
                    )}
                    <span>ยกยอดไปปีงบหน้า</span>
                  </button>
                )}
              </div>

              <HoldPrintButton
                getSingleDocument={buildSingleDividendsPdf}
                getMeetingPackDocument={() =>
                  buildMeetingPackPdf ? buildMeetingPackPdf(settings.monthName) : buildSingleDividendsPdf()
                }
                getUpdatedPackDocument={() =>
                  buildUpdatedPackPdf ? buildUpdatedPackPdf(settings.monthName) : buildSingleDividendsPdf()
                }
                getAllMonthDocument={() => (buildAllMonthPdf ? buildAllMonthPdf() : buildSingleDividendsPdf())}
                selectedMonthLabel={settings.monthName}
                singleTitle="ประกาศอัตราจัดสรรกำไรสุทธิและเงินปันผล"
                allMonthTitle={`รายงานรวมทั้งหมด ประจำเดือน ${settings.monthName}`}
                singleFileName={`dividend-rates-${settings.fiscalYear}`}
                allMonthFileName={`all-reports-${settings.monthName}-${settings.fiscalYear}`}
              />
            </div>
          )}
        </div>

        {/* Live A4 PDF-Style Accounting Sheet */}
        <PdfSheetFrame
          outerRef={pdfSheet.outerRef}
          innerRef={pdfSheet.innerRef}
          scale={pdfSheet.scale}
          innerHeight={pdfSheet.innerHeight}
          isExpanded={pdfSheet.isExpanded}
          sheetWidthClass={activeView === "rates" || isAllSchools ? "w-[794px] min-w-[794px]" : "w-[960px] min-w-[960px]"}
        >
          {activeView === "rates" ? (
            <>
              <div className="text-center font-bold mb-5 text-black leading-snug">
                <p className="text-[20px]">ประกาศกำหนดอัตราการจัดสรรกำไรสุทธิและเงินปันผลประจำปี</p>
                <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
                <p className="text-[16px] mt-0.5 font-semibold">
                  ประจำปีงบประมาณ {settings.fiscalYear} · เดือน {settings.monthName}
                </p>
                <p className="text-[14px] mt-0.5 font-normal">
                  ฐานทุนเรือนหุ้นรวม {formatNum(totalStockBase)} บาท · ดอกเบี้ยสะสมรวม {formatNum(totalInterestBase)} บาท · กำไรสุทธิจัดสรร {formatNum(activeNetProfit)} บาท
                  {divSettings.useManualNetProfit ? " (กำหนดเอง)" : " (คำนวณจากระบบ)"}
                </p>
              </div>

              {/* Rate Summary Table — clickable to edit in real time */}
              <table className="w-full table-fixed border-collapse border border-black text-[14px] text-black tabular-nums mb-4">
                <thead>
                  <tr>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[46%]">รายการฐานคำนวณและอัตราจ่ายสมาชิก</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[22%]">อัตราที่กำหนด</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[32%]">ฐานคำนวณ / ประมาณการ (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    onClick={openSettingsModal}
                    className="cursor-pointer hover:bg-emerald-50/40 transition-colors"
                    title="คลิกเพื่อแก้ไขอัตราจัดสรรปันผล"
                  >
                    <td className="border border-black py-1.5 px-2.5 text-left">กำไรสุทธิประจำปีที่ใช้จัดสรร</td>
                    <td className="border border-black py-1.5 px-2 text-center">
                      {divSettings.useManualNetProfit ? "กำหนดเอง" : "อัตโนมัติ"}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-right font-bold whitespace-nowrap">
                      {formatNum(activeNetProfit)}
                    </td>
                  </tr>
                  <tr
                    onClick={openSettingsModal}
                    className="cursor-pointer hover:bg-emerald-50/40 transition-colors"
                    title="คลิกเพื่อแก้ไขอัตราจัดสรรปันผล"
                  >
                    <td className="border border-black py-1.5 px-2.5 text-left">อัตราเงินปันผลตามทุนเรือนหุ้น (ประมาณการ)</td>
                    <td className="border border-black py-1.5 px-2 text-center font-bold">
                      {(divSettings.dividendRate ?? 6).toFixed(2)}%
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-right whitespace-nowrap">
                      {formatNum(estimatedDividendAmount)}
                    </td>
                  </tr>
                  <tr
                    onClick={openSettingsModal}
                    className="cursor-pointer hover:bg-emerald-50/40 transition-colors"
                    title="คลิกเพื่อแก้ไขอัตราจัดสรรปันผล"
                  >
                    <td className="border border-black py-1.5 px-2.5 text-left">อัตราเงินเฉลี่ยคืนตามดอกเบี้ยจ่าย (ประมาณการ)</td>
                    <td className="border border-black py-1.5 px-2 text-center font-bold">
                      {(divSettings.rebateRate ?? 15).toFixed(2)}%
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-right whitespace-nowrap">
                      {formatNum(estimatedRebateAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <table className="w-full table-fixed border-collapse border border-black text-[14px] text-black tabular-nums">
                <thead>
                  <tr>
                    <th className="border border-black py-2 px-1.5 text-center font-bold w-[8%]">ที่</th>
                    <th className="border border-black py-2 px-2.5 text-center font-bold w-[54%]">รายการจัดสรรกำไรสุทธิประจำปี</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[16%]">อัตราร้อยละ (%)</th>
                    <th className="border border-black py-2 px-2.5 text-center font-bold w-[22%]">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {rateAllocationItems.map((item, idx) => (
                    <tr
                      key={item.label}
                      onClick={openSettingsModal}
                      className="cursor-pointer hover:bg-emerald-50/40 transition-colors"
                      title="คลิกเพื่อแก้ไขอัตราจัดสรรปันผล"
                    >
                      <td className="border border-black py-1.5 px-1.5 text-center">{idx + 1}</td>
                      <td className="border border-black py-1.5 px-2.5 text-left">{item.label.replace(/^\d+\.\s*/, "")}</td>
                      <td className="border border-black py-1.5 px-2 text-center font-bold whitespace-nowrap">
                        {item.percent.toFixed(2).replace(/\.00$/, "")}%
                      </td>
                      <td className="border border-black py-1.5 px-2.5 text-right whitespace-nowrap">
                        {formatNum(item.amount)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td colSpan={2} className="border border-black py-2 px-2.5 text-center">
                      รวมหักจัดสรรตามข้อบังคับ
                    </td>
                    <td className="border border-black py-2 px-2 text-center whitespace-nowrap">
                      {totalAllocationPercent.toFixed(2).replace(/\.00$/, "")}%
                    </td>
                    <td className="border border-black py-2 px-2.5 text-right whitespace-nowrap">
                      {formatNum(activeNetProfit - remainingForAllocation)}
                    </td>
                  </tr>
                  <tr className="font-bold">
                    <td colSpan={2} className="border border-black py-2 px-2.5 text-center">
                      คงเหลือเพื่อจัดสรรเป็นเงินปันผลตามหุ้น
                    </td>
                    <td className="border border-black py-2 px-2 text-center whitespace-nowrap">
                      {Math.max(0, 100 - totalAllocationPercent).toFixed(2).replace(/\.00$/, "")}%
                    </td>
                    <td className="border border-black py-2 px-2.5 text-right whitespace-nowrap">
                      {formatNum(remainingForAllocation)}
                    </td>
                  </tr>
                  <tr className="font-bold">
                    <td colSpan={2} className="border border-black py-2 px-2.5 text-center">
                      ยอดคงเหลือจัดสรรปันผล (ตัวอักษร)
                    </td>
                    <td colSpan={2} className="border border-black py-2 px-3 text-center">
                      {thaiBahtText(Math.max(0, remainingForAllocation))}
                    </td>
                  </tr>
                </tbody>
              </table>

              <PdfSignatureBlock settings={settings} />
            </>
          ) : (
            <>
          <div className="text-center font-bold mb-5 text-black leading-snug">
            <p className="text-[20px]">บัญชีแสดงรายการจัดสรรเงินปันผลและเฉลี่ยคืน</p>
            <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
            <p className="text-[16px] mt-0.5 font-semibold">
              {isAllSchools ? "สรุปแยกตามโรงเรียน/หน่วยงาน" : selectedSchool} · ประจำปีงบประมาณ {settings.fiscalYear}
            </p>
            <p className="text-[14px] mt-0.5 font-normal">
              อัตราเงินปันผล {divSettings.dividendRate ?? 6}% · อัตราเงินเฉลี่ยคืน {divSettings.rebateRate ?? 15}% · กำไรสุทธิจัดสรร {formatNum(activeNetProfit)} บาท
            </p>
          </div>

          {isAllSchools ? (
            <table className="w-full table-fixed border-collapse border border-black text-[14px] text-black tabular-nums">
              <thead>
                <tr>
                  <th className="border border-black py-2 px-1.5 text-center font-bold w-[6%]">ที่</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[31%]">โรงเรียน / หน่วยงาน</th>
                  <th className="border border-black py-2 px-1.5 text-center font-bold w-[9%]">สมาชิก</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[15%]">ทุนเรือนหุ้นรวม</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[13%]">ปันผลตามหุ้น</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[12%]">เฉลี่ยคืน</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[14%]">รวมรับสุทธิ</th>
                </tr>
              </thead>
              <tbody>
                {filteredSchoolSummary.map(([school, stats], index) => (
                  <tr
                    key={school}
                    onClick={() => setSelectedSchool(school)}
                    className="cursor-pointer hover:bg-emerald-50/40 transition-colors"
                    title="คลิกเพื่อดูรายละเอียดรายบุคคลของโรงเรียนนี้"
                  >
                    <td className="border border-black py-1.5 px-1.5 text-center">{index + 1}</td>
                    <td className="border border-black py-1.5 px-2 text-left">{school}</td>
                    <td className="border border-black py-1.5 px-1.5 text-center">{stats.count}</td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">{formatNum(stats.totalStock)}</td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">{formatNum(stats.totalDividend)}</td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">{formatNum(stats.totalRebate)}</td>
                    <td className="border border-black py-1.5 px-2 text-right font-bold whitespace-nowrap">{formatNum(stats.totalNet)}</td>
                  </tr>
                ))}

                {Array.from({ length: Math.max(0, 12 - filteredSchoolSummary.length) }).map((_, idx) => (
                  <tr key={`div-s-empty-${idx}`}>
                    <td className="border border-black py-1.5 px-1.5 text-transparent select-none">.</td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-1.5"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                  </tr>
                ))}

                <tr className="font-bold">
                  <td colSpan={2} className="border border-black py-2 px-2 text-center">รวมทั้งสิ้น</td>
                  <td className="border border-black py-2 px-1.5 text-center">
                    {filteredSchoolSummary.reduce((s, [, stat]) => s + stat.count, 0)}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredSchoolSummary.reduce((s, [, stat]) => s + stat.totalStock, 0))}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredSchoolSummary.reduce((s, [, stat]) => s + stat.totalDividend, 0))}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredSchoolSummary.reduce((s, [, stat]) => s + stat.totalRebate, 0))}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(totalDisplayedNet)}
                  </td>
                </tr>
                <tr className="font-bold">
                  <td colSpan={2} className="border border-black py-2 px-2 text-center">รวมรับสุทธิ (ตัวอักษร)</td>
                  <td colSpan={5} className="border border-black py-2 px-3 text-center">
                    {thaiBahtText(totalDisplayedNet)}
                  </td>
                </tr>
              </tbody>
            </table>
          ) : (
            <table className="w-full table-fixed border-collapse border border-black text-[14px] text-black tabular-nums">
              <thead>
                <tr>
                  <th className="border border-black py-2 px-1 text-center font-bold w-[5%]">ที่</th>
                  <th className="border border-black py-2 px-1.5 text-center font-bold w-[7%]">รหัส</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[24%]">ชื่อ - สกุล</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[12%]">ทุนเรือนหุ้น</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[10%]">ปันผล</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[11%]">ดอกเบี้ยสะสม</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[9%]">เฉลี่ยคืน</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[10%]">รวมรับสุทธิ</th>
                  <th className="border border-black py-2 px-2 text-center font-bold w-[12%]">หุ้นยกมาปีหน้า</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((m, idx) => (
                  <tr key={m.id}>
                    <td className="border border-black py-1.5 px-1 text-center">{idx + 1}</td>
                    <td className="border border-black py-1.5 px-1.5 text-center font-mono">{m.memberId}</td>
                    <td className="border border-black py-1.5 px-2 text-left">{m.name}</td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">{formatNum(m.totalStock)}</td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">{formatNum(m.dividend)}</td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">{formatNum(m.interestAccumulated)}</td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">{formatNum(m.rebate)}</td>
                    <td className="border border-black py-1.5 px-2 text-right font-bold whitespace-nowrap">{formatNum(m.net)}</td>
                    <td className="border border-black py-1.5 px-2 text-right font-bold whitespace-nowrap">{formatNum(m.totalStock + m.net)}</td>
                  </tr>
                ))}

                {Array.from({ length: Math.max(0, 12 - filteredMembers.length) }).map((_, idx) => (
                  <tr key={`div-m-empty-${idx}`}>
                    <td className="border border-black py-1.5 px-1 text-transparent select-none">.</td>
                    <td className="border border-black py-1.5 px-1.5"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                    <td className="border border-black py-1.5 px-2"></td>
                  </tr>
                ))}

                <tr className="font-bold">
                  <td colSpan={3} className="border border-black py-2 px-2 text-center">รวมของโรงเรียนนี้</td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredMembers.reduce((s, m) => s + m.totalStock, 0))}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredMembers.reduce((s, m) => s + m.dividend, 0))}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredMembers.reduce((s, m) => s + m.interestAccumulated, 0))}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredMembers.reduce((s, m) => s + m.rebate, 0))}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(totalDisplayedNet)}
                  </td>
                  <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                    {formatNum(filteredMembers.reduce((s, m) => s + m.totalStock + m.net, 0))}
                  </td>
                </tr>
                <tr className="font-bold">
                  <td colSpan={3} className="border border-black py-2 px-2 text-center">รวมรับสุทธิ (ตัวอักษร)</td>
                  <td colSpan={6} className="border border-black py-2 px-3 text-center">
                    {thaiBahtText(totalDisplayedNet)}
                  </td>
                </tr>
              </tbody>
            </table>
          )}

              <PdfSignatureBlock settings={settings} />
            </>
          )}
        </PdfSheetFrame>
      </div>

      {isDeductConfirmOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
              <h3 className="font-bold text-zinc-900 dark:text-zinc-50 text-sm sm:text-base flex items-center gap-2">
                <CheckCircle size={18} className="text-rose-600 shrink-0" />
                <span>ยืนยันยกยอดไปปีงบหน้า</span>
              </h3>
              <button type="button" onClick={() => setIsDeductConfirmOpen(false)} aria-label="ปิด" className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              คุณแน่ใจหรือไม่ที่จะยกยอดเงินปันผลและเฉลี่ยคืนเข้าสู่ทุนเรือนหุ้นยกมาของสมาชิกทั้งหมดเพื่อขึ้นปีงบประมาณหน้า? การดำเนินการนี้จะปรับยอดทุนเรือนหุ้นของสมาชิกทุกคนทันที
            </p>
            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setIsDeductConfirmOpen(false)}
                className="px-4 min-h-[40px] rounded-xl text-xs font-bold border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={confirmDeductToStock}
                className="px-4 min-h-[40px] rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white inline-flex items-center gap-1.5"
              >
                <CheckCircle size={15} />
                <span>ยืนยันยกยอดไปปีงบหน้า</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isProfitModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-zinc-950/55 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-5 max-w-xl w-full shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#00b074] flex items-center justify-center shrink-0">
                  <PieChart size={17} />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                  สรุปกำไรประจำปีและจัดสรร
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsProfitModalOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 tabular-nums">
              <div className="bg-emerald-50/70 dark:bg-emerald-950/20 p-3 rounded-xl border border-emerald-200/70 dark:border-emerald-900/40 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-zinc-700 dark:text-zinc-200">
                    <Wallet size={14} className="text-[#00b074] shrink-0" />
                    <span>ดอกเบี้ยสะสมทั้งหมด (กำไรประจำปี)</span>
                  </span>
                  <span className="font-mono text-sm sm:text-base font-extrabold text-[#00b074] dark:text-emerald-400">
                    {formatNum(calculatedNetProfit)} บ.
                  </span>
                </div>
                {divSettings.useManualNetProfit && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-emerald-200/60 dark:border-emerald-900/40 font-bold text-teal-700 dark:text-teal-400">
                    <span>กำไรสุทธิที่ใช้จัดสรร (กำหนดเอง)</span>
                    <span className="font-mono">{formatNum(divSettings.manualNetProfit)} บ.</span>
                  </div>
                )}
              </div>

              <div className="bg-zinc-50 dark:bg-zinc-800/40 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-zinc-700 dark:text-zinc-200 pb-1.5 border-b border-zinc-200 dark:border-zinc-700">
                  <span>รายการจัดสรรกำไรสุทธิ</span>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100">{formatNum(activeNetProfit)} บาท</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {[
                    { label: `เฉลี่ยคืน (${divSettings.rebatePercent}%)`, amount: rebateAmount, icon: RefreshCcw, color: "text-sky-600 dark:text-sky-400" },
                    { label: `ทุนดำเนินการ (${divSettings.operatingPercent}%)`, amount: operatingAmount, icon: Coins, color: "text-amber-600 dark:text-amber-400" },
                    { label: `ประธาน (${divSettings.presidentPercent}%)`, amount: presidentAmount, icon: Crown, color: "text-[#00b074] dark:text-emerald-400" },
                    { label: `รองประธาน (${divSettings.vicePresidentPercent}%)`, amount: vicePresidentAmount, icon: UserCheck, color: "text-[#00b074] dark:text-emerald-400" },
                    { label: `เลขานุการ (${divSettings.secretaryPercent}%)`, amount: secretaryAmount, icon: FileText, color: "text-teal-600 dark:text-teal-400" },
                    { label: `เหรัญญิก (${divSettings.treasurerPercent}%)`, amount: treasurerAmount, icon: Landmark, color: "text-teal-600 dark:text-teal-400" },
                    { label: `ผู้ตรวจ 2 คน (${divSettings.inspectorPercent}%)`, amount: inspectorAmount, icon: ShieldCheck, color: "text-blue-600 dark:text-blue-400" },
                    { label: `จนท.การเงิน 7 คน (${divSettings.financeOfficerPercent}%)`, amount: financeOfficerAmount, icon: Users, color: "text-blue-600 dark:text-blue-400" },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.label} className="flex items-center justify-between gap-1.5 p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Icon size={13} className={`${item.color} shrink-0`} />
                          <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 leading-tight whitespace-normal break-words">{item.label}</span>
                        </span>
                        <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100 shrink-0">{formatNum(item.amount)}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 pt-2 border-t border-zinc-200 dark:border-zinc-700">
                  <span>คงเหลือเพื่อจัดสรรปันผลตามหุ้น</span>
                  <span className="font-mono text-[#00b074] dark:text-emerald-400">{formatNum(remainingForAllocation)} บ.</span>
                </div>
              </div>
            </div>

            <div className="mt-3.5 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={() => setIsProfitModalOpen(false)}
                className="w-full sm:w-auto bg-[#00b074] hover:bg-[#009662] text-white px-6 min-h-[40px] rounded-xl text-xs font-bold transition-colors"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {isSettingsModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-zinc-950/55 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-2xl w-full max-h-[92dvh] shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3.5 sm:px-5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#00b074] flex items-center justify-center shrink-0">
                  <Settings size={18} />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50 whitespace-nowrap">
                  ตั้งค่าอัตราจัดสรรปันผล
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {savedMessage && (
                  <span className="inline-flex items-center gap-1 text-[#00b074] dark:text-emerald-400 text-[11px] font-bold whitespace-nowrap">
                    <CheckCircle size={13} />
                    {savedMessage}
                  </span>
                )}
                <button
                  type="button"
                  onClick={closeSettingsModal}
                  aria-label="ปิดหน้าต่าง"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {/* 1. Net Profit & Member Payout Rates */}
              <div className="bg-zinc-50/70 dark:bg-zinc-800/35 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="inline-flex items-center gap-1.5 font-bold text-zinc-700 dark:text-zinc-200 min-w-0">
                    <TrendingUp size={15} className="text-[#00b074] shrink-0" />
                    <span className="whitespace-nowrap">กำไรสุทธิจากระบบ</span>
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#00b074] dark:text-emerald-400 whitespace-nowrap shrink-0">
                    {formatNum(calculatedNetProfit)} บาท
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-700/60">
                  <label className="flex items-center gap-2 cursor-pointer flex-1 min-h-[32px]">
                    <input
                      type="checkbox"
                      className="w-4 h-4 accent-[#00b074] rounded border-zinc-300 shrink-0"
                      checked={divSettings.useManualNetProfit}
                      onChange={e => saveSettings({ ...divSettings, useManualNetProfit: e.target.checked })}
                    />
                    <span className="text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                      กำหนดยอดกำไรสุทธิเอง
                    </span>
                  </label>

                  {divSettings.useManualNetProfit && (
                    <div className="flex items-center gap-2 sm:w-48">
                      <Wallet size={15} className="text-[#00b074] shrink-0" />
                      <input
                        type="number"
                        value={divSettings.manualNetProfit}
                        onChange={e => saveSettings({ ...divSettings, manualNetProfit: Number(e.target.value) })}
                        className="w-full h-9 bg-white dark:bg-zinc-900 border border-[#00b074]/50 rounded-lg px-2.5 text-sm font-mono tabular-nums font-bold text-right text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]"
                        placeholder="ระบุยอด (บาท)"
                      />
                    </div>
                  )}
                </div>

                {/* Member Dividend & Rebate Payout Rates — Labels stacked above inputs */}
                <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-700/60">
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-200 whitespace-nowrap mb-1.5">
                      อัตราปันผลหุ้น
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        step="0.05"
                        aria-label="อัตราปันผลหุ้น"
                        value={divSettings.dividendRate ?? 6}
                        onChange={(e) => saveSettings({ ...divSettings, dividendRate: Number(e.target.value) })}
                        className="w-full h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl pl-3 pr-8 text-sm font-mono tabular-nums font-bold text-right text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]"
                      />
                      <span className="absolute right-3 text-xs font-bold text-zinc-400 pointer-events-none">%</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-200 whitespace-nowrap mb-1.5">
                      อัตราเฉลี่ยคืน
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        step="0.05"
                        aria-label="อัตราเฉลี่ยคืน"
                        value={divSettings.rebateRate ?? 15}
                        onChange={(e) => saveSettings({ ...divSettings, rebateRate: Number(e.target.value) })}
                        className="w-full h-10 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl pl-3 pr-8 text-sm font-mono tabular-nums font-bold text-right text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]"
                      />
                      <span className="absolute right-3 text-xs font-bold text-zinc-400 pointer-events-none">%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. All 8 Allocation Rates — Single-column on mobile, 2-column on desktop (Zero word-wrapping) */}
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 whitespace-nowrap">
                    <Percent size={14} className="text-[#00b074] shrink-0" />
                    <span>อัตราหักจัดสรรทั้งหมด (%)</span>
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 font-semibold tabular-nums whitespace-nowrap">
                    รวมจัดสรร {(
                      divSettings.rebatePercent +
                      divSettings.operatingPercent +
                      divSettings.presidentPercent +
                      divSettings.vicePresidentPercent +
                      divSettings.secretaryPercent +
                      divSettings.treasurerPercent +
                      divSettings.inspectorPercent +
                      divSettings.financeOfficerPercent
                    ).toFixed(2).replace(/\.00$/, "")}% · เหลือปันผล {formatNum(remainingForAllocation)} บาท
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { key: "rebatePercent" as const, label: "เฉลี่ยคืน", sub: `${formatNum(rebateAmount)} บาท`, icon: RefreshCcw, color: "text-sky-600 dark:text-sky-400" },
                    { key: "operatingPercent" as const, label: "ทุนดำเนินการ", sub: `${formatNum(operatingAmount)} บาท`, icon: Coins, color: "text-amber-600 dark:text-amber-400" },
                    { key: "presidentPercent" as const, label: "ประธาน", sub: `${formatNum(presidentAmount)} บาท`, icon: Crown, color: "text-[#00b074] dark:text-emerald-400" },
                    { key: "vicePresidentPercent" as const, label: "รองประธาน", sub: `${formatNum(vicePresidentAmount)} บาท`, icon: UserCheck, color: "text-[#00b074] dark:text-emerald-400" },
                    { key: "secretaryPercent" as const, label: "เลขานุการ", sub: `${formatNum(secretaryAmount)} บาท`, icon: FileText, color: "text-teal-600 dark:text-teal-400" },
                    { key: "treasurerPercent" as const, label: "เหรัญญิก", sub: `${formatNum(treasurerAmount)} บาท`, icon: Landmark, color: "text-teal-600 dark:text-teal-400" },
                    { key: "inspectorPercent" as const, label: "ผู้ตรวจ (2 คน)", sub: `${formatNum(inspectorAmount)} บาท`, icon: ShieldCheck, color: "text-blue-600 dark:text-blue-400" },
                    { key: "financeOfficerPercent" as const, label: "จนท.การเงิน (7 คน)", sub: `${formatNum(financeOfficerAmount)} บาท`, icon: Users, color: "text-blue-600 dark:text-blue-400" },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 min-h-[52px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon size={16} className={`${item.color} shrink-0`} />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-[13px] font-bold text-zinc-800 dark:text-zinc-100 whitespace-nowrap leading-snug">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap leading-snug">
                              {item.sub}
                            </div>
                          </div>
                        </div>
                        <div className="relative flex items-center shrink-0">
                          <input
                            type="number"
                            step="0.01"
                            aria-label={item.label}
                            value={divSettings[item.key]}
                            onChange={e => saveSettings({ ...divSettings, [item.key]: Number(e.target.value) })}
                            className="w-20 h-9 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg pl-2.5 pr-6 text-sm font-mono tabular-nums font-bold text-right text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]"
                          />
                          <span className="absolute right-2 text-xs font-bold text-zinc-400 pointer-events-none">%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="px-4 py-3 sm:px-5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex justify-end shrink-0">
              <button
                type="button"
                onClick={closeSettingsModal}
                className="w-full sm:w-auto bg-[#00b074] hover:bg-[#009662] text-white px-6 min-h-[44px] rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <CheckCircle size={16} />
                <span>เสร็จสิ้น</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="hidden print:block absolute inset-0 bg-white z-[9999] p-8 text-black w-full overflow-visible">
        <h1 className="text-2xl font-bold text-center mb-2">รายงานเงินปันผลและเฉลี่ยคืน</h1>
        <h2 className="text-lg text-center mb-6">ประจำปีงบประมาณ {settings.fiscalYear}</h2>
        
        <div className="mb-6 flex justify-between text-sm">
          <div>อัตราปันผล: {divSettings.dividendRate}% | อัตราเฉลี่ยคืน: {divSettings.rebateRate}%</div>
          <div>ข้อมูล ณ วันที่: {formatThaiDate(new Date())}</div>
        </div>
        
        <table className="w-full text-left border-collapse text-[10px] sm:text-xs">
          <thead>
            <tr className="border-y-2 border-black">
              <th className="py-2 px-1 text-center">ที่</th>
              <th className="py-2 px-1">รหัส</th>
              <th className="py-2 px-2">ชื่อ-สกุล</th>
              <th className="py-2 px-2">โรงเรียน</th>
              <th className="py-2 px-2 text-right">ทุนเรือนหุ้น</th>
              <th className="py-2 px-2 text-right">ดอกเบี้ยสะสม</th>
              <th className="py-2 px-2 text-right">เงินปันผล</th>
              <th className="py-2 px-2 text-right">เงินเฉลี่ยคืน</th>
              <th className="py-2 px-2 text-right">รวมรับสุทธิ</th>
              <th className="py-2 px-2 text-center w-24">ลายมือชื่อผู้รับเงิน</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-300">
            {memberDividends.map((m, index) => (
              <tr key={m.id} className="h-10">
                <td className="py-1 px-1 text-center">{index + 1}</td>
                <td className="py-1 px-1 font-mono">{m.memberId}</td>
                <td className="py-1 px-2">{m.name}</td>
                <td className="py-1 px-2 truncate max-w-[120px]">{m.school}</td>
                <td className="py-1 px-2 text-right font-mono">{formatNum(m.totalStock)}</td>
                <td className="py-1 px-2 text-right font-mono">{formatNum(m.interestAccumulated)}</td>
                <td className="py-1 px-2 text-right font-mono">{formatNum(m.dividend)}</td>
                <td className="py-1 px-2 text-right font-mono">{formatNum(m.rebate)}</td>
                <td className="py-1 px-2 text-right font-mono font-bold">{formatNum(m.net)}</td>
                <td className="py-1 px-2 border-l border-r border-dotted border-gray-400"></td>
              </tr>
            ))}
            <tr className="font-bold border-y-2 border-black">
              <td colSpan={4} className="py-2 px-2 text-center">รวมทั้งสิ้น</td>
              <td className="py-2 px-2 text-right font-mono">{formatNum(totalStockBase)}</td>
              <td className="py-2 px-2 text-right font-mono">{formatNum(totalInterestBase)}</td>
              <td className="py-2 px-2 text-right font-mono">{formatNum(memberDividends.reduce((s, m) => s + m.dividend, 0))}</td>
              <td className="py-2 px-2 text-right font-mono">{formatNum(memberDividends.reduce((s, m) => s + m.rebate, 0))}</td>
              <td className="py-2 px-2 text-right font-mono">{formatNum(memberDividends.reduce((s, m) => s + m.net, 0))}</td>
              <td className="py-2 px-2"></td>
            </tr>
          </tbody>
        </table>
        
        <div className="mt-16 flex justify-around">
          <div className="text-center">
            <div className="mb-8">(ลงชื่อ)........................................................</div>
            <div>({settings.treasurerName})</div>
            <div>{settings.treasurerLabel}</div>
          </div>
          <div className="text-center">
            <div className="mb-8">(ลงชื่อ)........................................................</div>
            <div>({settings.presidentName})</div>
            <div>{settings.presidentLabel}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
