import React, { useMemo, useRef, useState } from "react";
import {
  AppSettings,
  ExpenseTransaction,
  InitialImportBatch,
  InitialImportRecord,
  Member,
} from "../types";
import { isOpeningTx } from "../accountingEngine";
import { formatNum, formatThaiDateTime, toIsoDateString } from "../utils";
import {
  Building2,
  Calendar,
  CheckCircle,
  Download,
  FileSpreadsheet,
  Trash2,
  Upload,
  Users,
  X,
  AlertTriangle,
} from "lucide-react";

interface ImportInitialDataModalProps {
  members: Member[];
  setMembers: (m: Member[]) => void;
  expenses?: ExpenseTransaction[];
  setExpenses?: (e: ExpenseTransaction[]) => void;
  settings: AppSettings;
  setSettings: (s: AppSettings) => void;
  initialImports: InitialImportBatch[];
  setInitialImports: React.Dispatch<React.SetStateAction<InitialImportBatch[]>>;
  logAction: (action: string, details: string) => void;
  onClose: () => void;
}

const CSV_TEMPLATE_HEADERS = [
  "โรงเรียน",
  "เลขที่สมาชิก",
  "ชื่อ-สกุล",
  "ทุนเรือนหุ้นรวม",
  "ค่าหุ้นรายเดือน",
  "เงินกู้คงเหลือฉุกเฉิน",
  "เงินกู้คงเหลือสามัญ",
  "รวมยอดหนี้",
  "วันเกิด",
];

const CSV_TEMPLATE_ROWS = [
  ["โรงเรียนบ้านปราสาททอง", "001", "ตัวอย่าง สมาชิก 1", "24000", "500", "0", "50000", "50000", "15/05/2525"],
  ["โรงเรียนนิคมสร้างตนเอง 2", "002", "ตัวอย่าง สมาชิก 2", "12000", "300", "5000", "0", "5000", ""],
];

function parseCsvLines(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== "")) rows.push(row);
  }
  return rows;
}

function parseNumberCell(val: string | undefined): number {
  if (!val) return 0;
  const cleaned = val.replace(/[,\sบาท฿]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function calcNormalInstallment(amount: number): number {
  if (amount <= 0) return 0;
  if (amount <= 10000) return 1000;
  if (amount <= 20000) return 1500;
  if (amount <= 30000) return 2000;
  if (amount <= 40000) return 2200;
  if (amount <= 50000) return 2400;
  if (amount <= 60000) return 2600;
  if (amount <= 70000) return 2900;
  if (amount <= 110000) return 3000;
  return 3500;
}

function calcEmergencyInstallment(amount: number): number {
  if (amount <= 0) return 0;
  if (amount <= 5000) return 1250;
  if (amount <= 10000) return 2500;
  return 5000;
}

export default function ImportInitialDataModal({
  members,
  setMembers,
  expenses = [],
  setExpenses,
  settings,
  setSettings,
  initialImports,
  setInitialImports,
  logAction,
  onClose,
}: ImportInitialDataModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingFileName, setPendingFileName] = useState<string>("");
  const [pendingRecords, setPendingRecords] = useState<InitialImportRecord[] | null>(null);
  const [importMode, setImportMode] = useState<"upsert" | "replace">("upsert");
  const [importFiscalYear, setImportFiscalYear] = useState<string>(
    () => settings.fiscalYear || "2567"
  );
  const existingOpeningTx = useMemo(() => expenses.find((t) => isOpeningTx(t)), [expenses]);
  const [openingCashInput, setOpeningCashInput] = useState<string>(() =>
    existingOpeningTx && existingOpeningTx.income > 0 ? String(existingOpeningTx.income) : ""
  );
  const [openingCashSavedNotice, setOpeningCashSavedNotice] = useState<boolean>(false);
  const [applyFiscalYearToSettings, setApplyFiscalYearToSettings] = useState<boolean>(true);
  const [parseError, setParseError] = useState<string>("");
  const [selectedBatchId, setSelectedBatchId] = useState<string>(
    () => initialImports[0]?.id || ""
  );
  const [selectedSchool, setSelectedSchool] = useState<string>("ทั้งหมด");
  const [confirmClearBatches, setConfirmClearBatches] = useState(false);

  const persistOpeningCash = (amount: number, targetFyStr: string, shouldLog = false) => {
    if (!setExpenses) return;
    const prevFy = (parseInt(targetFyStr, 10) || 2567) - 1;
    const openingDesc = `ยอดยกมาจากเดือนกันยายน ปีงบประมาณ ${prevFy}`;
    const existingIdx = expenses.findIndex((t) => isOpeningTx(t));

    if (amount > 0) {
      if (existingIdx >= 0) {
        setExpenses(
          expenses.map((t, idx) =>
            idx === existingIdx
              ? { ...t, date: "ยอดยกมา", description: openingDesc, income: amount, expense: 0 }
              : t
          )
        );
      } else {
        let nextMaxId = Math.max(1, ...expenses.map((t) => t.id || 0));
        const normalizedExpenses = expenses.map((t) =>
          t.id === 1 ? { ...t, id: ++nextMaxId } : t
        );
        setExpenses([
          { id: 1, date: "ยอดยกมา", description: openingDesc, income: amount, expense: 0 },
          ...normalizedExpenses,
        ]);
      }
      if (shouldLog) {
        logAction("ตั้งค่าเริ่มต้น", `บันทึกยอดยกมาจากปีงบประมาณ ${prevFy}: ${formatNum(amount)} บาท`);
      }
    } else if (existingIdx >= 0 && shouldLog) {
      setExpenses(expenses.filter((_, idx) => idx !== existingIdx));
      logAction("ตั้งค่าเริ่มต้น", `ล้างยอดยกมาจากปีงบประมาณ ${prevFy}`);
    }
  };

  const handleSaveOpeningCashOnly = () => {
    const targetFy = activeBatch?.fiscalYear || importFiscalYear;
    const amount = parseNumberCell(openingCashInput);
    persistOpeningCash(amount, targetFy, true);
    setOpeningCashSavedNotice(true);
    setTimeout(() => setOpeningCashSavedNotice(false), 2000);
  };

  const activeBatch = useMemo(() => {
    if (pendingRecords) return null;
    if (initialImports.length === 0) return null;
    return initialImports.find((b) => b.id === selectedBatchId) || initialImports[0];
  }, [pendingRecords, initialImports, selectedBatchId]);

  const displayedRecords = pendingRecords || activeBatch?.records || [];

  const schoolSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        school: string;
        count: number;
        totalStock: number;
        monthlyStock: number;
        emergencyLoan: number;
        normalLoan: number;
        totalDebt: number;
      }
    >();

    for (const r of displayedRecords) {
      const sch = r.school || "ไม่ระบุโรงเรียน";
      const prev = map.get(sch) || {
        school: sch,
        count: 0,
        totalStock: 0,
        monthlyStock: 0,
        emergencyLoan: 0,
        normalLoan: 0,
        totalDebt: 0,
      };
      prev.count += 1;
      prev.totalStock += r.totalStock;
      prev.monthlyStock += r.monthlyStock;
      prev.emergencyLoan += r.emergencyLoan;
      prev.normalLoan += r.normalLoan;
      prev.totalDebt += r.totalDebt ?? r.emergencyLoan + r.normalLoan;
      map.set(sch, prev);
    }

    return Array.from(map.values()).sort((a, b) => a.school.localeCompare(b.school, "th"));
  }, [displayedRecords]);

  const filteredRecords = useMemo(() => {
    if (selectedSchool === "ทั้งหมด") return displayedRecords;
    return displayedRecords.filter((r) => (r.school || "ไม่ระบุโรงเรียน") === selectedSchool);
  }, [displayedRecords, selectedSchool]);

  const totals = useMemo(() => {
    return filteredRecords.reduce(
      (acc, r) => ({
        count: acc.count + 1,
        totalStock: acc.totalStock + r.totalStock,
        monthlyStock: acc.monthlyStock + r.monthlyStock,
        emergencyLoan: acc.emergencyLoan + r.emergencyLoan,
        normalLoan: acc.normalLoan + r.normalLoan,
        totalDebt: acc.totalDebt + (r.totalDebt ?? r.emergencyLoan + r.normalLoan),
      }),
      { count: 0, totalStock: 0, monthlyStock: 0, emergencyLoan: 0, normalLoan: 0, totalDebt: 0 }
    );
  }, [filteredRecords]);

  const handleDownloadTemplate = () => {
    const lines = [
      CSV_TEMPLATE_HEADERS.join(","),
      ...CSV_TEMPLATE_ROWS.map((cols) =>
        cols.map((c) => (c.includes(",") ? `"${c}"` : c)).join(",")
      ),
    ];
    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "template-import-members.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setParseError("");
    try {
      const buffer = await file.arrayBuffer();
      let text = new TextDecoder("utf-8").decode(buffer);
      if (text.includes("\uFFFD")) {
        try {
          text = new TextDecoder("tis-620").decode(buffer);
        } catch {
          // keep utf-8 text if tis-620 is unavailable
        }
      }

      const rows = parseCsvLines(text);
      if (rows.length < 2) {
        setParseError("ไม่พบข้อมูลสมาชิกในไฟล์ CSV (ต้องมีแถวหัวตารางและข้อมูลอย่างน้อย 1 แถว)");
        return;
      }

      const headerRow = rows[0].map((h) => h.replace(/\s+/g, "").toLowerCase());
      const findCol = (keywords: string[], fallbackIdx: number) => {
        const idx = headerRow.findIndex((h) => keywords.some((k) => h.includes(k)));
        return idx >= 0 ? idx : fallbackIdx;
      };

      const hasHeaderKeywords = headerRow.some(
        (h) => h.includes("โรงเรียน") || h.includes("ชื่อ") || h.includes("สมาชิก") || h.includes("สาชิก")
      );

      const colSchool = hasHeaderKeywords ? findCol(["โรงเรียน", "สังกัด"], 0) : 0;
      const colMemberId = hasHeaderKeywords ? findCol(["เลขที่สมาชิก", "เลขที่สาชิก", "รหัส"], 1) : 1;
      const colName = hasHeaderKeywords ? findCol(["ชื่อ-สกุล", "ชื่อสกุล", "ชื่อ"], 2) : 2;
      const colTotalStock = hasHeaderKeywords ? findCol(["ทุนเรือนหุ้น", "หุ้นรวม", "หุ้นยกมา"], 3) : 3;
      const colMonthlyStock = hasHeaderKeywords ? findCol(["ค่าหุ้นรายเดือน", "หุ้นรายเดือน", "รายเดือน"], 4) : 4;
      const colEmergencyLoan = hasHeaderKeywords ? findCol(["ฉุกเฉิน"], 5) : 5;
      const colNormalLoan = hasHeaderKeywords ? findCol(["สามัญ"], 6) : 6;
      const colTotalDebt = hasHeaderKeywords
        ? findCol(["รวมยอดหนี้", "ยอดหนี้รวม", "รวมหนี้", "ยอดหนี้"], 7)
        : 7;
      const colBirthDate = hasHeaderKeywords ? findCol(["วันเกิด", "เกิด"], 8) : 8;

      const dataRows = hasHeaderKeywords ? rows.slice(1) : rows;
      const parsed: InitialImportRecord[] = [];

      for (const cols of dataRows) {
        const name = (cols[colName] || "").trim();
        const memberId = (cols[colMemberId] || "").trim();
        if (!name && !memberId) continue;

        const school = (cols[colSchool] || "").trim() || "ไม่ระบุโรงเรียน";
        const emergencyLoan = parseNumberCell(cols[colEmergencyLoan]);
        const normalLoan = parseNumberCell(cols[colNormalLoan]);

        const isLegacy8ColDate =
          !hasHeaderKeywords &&
          cols.length === 8 &&
          /[\/\-]/.test((cols[7] || "").trim());

        const totalDebtRaw = isLegacy8ColDate ? "" : (cols[colTotalDebt] || "").trim();
        const totalDebt = totalDebtRaw !== "" ? parseNumberCell(totalDebtRaw) : emergencyLoan + normalLoan;

        const birthRaw = isLegacy8ColDate
          ? (cols[7] || "").trim()
          : (cols[colBirthDate] || "").trim();
        const birthNormalized = birthRaw ? toIsoDateString(birthRaw) || birthRaw : "";

        parsed.push({
          school,
          memberId: memberId || String(parsed.length + 1).padStart(3, "0"),
          name: name || `สมาชิก ${memberId}`,
          totalStock: parseNumberCell(cols[colTotalStock]),
          monthlyStock: parseNumberCell(cols[colMonthlyStock]),
          emergencyLoan,
          normalLoan,
          totalDebt,
          birthDate: birthNormalized,
        });
      }

      if (parsed.length === 0) {
        setParseError("ไม่สามารถอ่านข้อมูลสมาชิกได้ กรุณาตรวจสอบหัวตารางหรือรูปแบบไฟล์ CSV");
        return;
      }

      setPendingFileName(file.name);
      setPendingRecords(parsed);
      setSelectedSchool("ทั้งหมด");
    } catch {
      setParseError("เกิดข้อผิดพลาดในการอ่านไฟล์ CSV");
    }
  };

  const handleConfirmImport = () => {
    if (!pendingRecords || pendingRecords.length === 0) return;

    const baseMembers: Member[] = importMode === "replace" ? [] : [...members];
    let nextNumericId = Math.max(0, ...baseMembers.map((m) => m.id || 0)) + 1;
    const batchRecords: InitialImportRecord[] = [];

    for (const rec of pendingRecords) {
      const existingIdx = baseMembers.findIndex(
        (m) =>
          (rec.memberId && m.memberId.trim() === rec.memberId.trim()) ||
          (!rec.memberId && m.name.trim() === rec.name.trim())
      );

      if (existingIdx >= 0) {
        const existing = baseMembers[existingIdx];
        baseMembers[existingIdx] = {
          ...existing,
          memberId: rec.memberId,
          name: rec.name,
          school: rec.school,
          birthDate: rec.birthDate || existing.birthDate || "",
          initialFiscalYear: importFiscalYear,
          stockPrevious: rec.totalStock,
          stockPreviousYear: rec.totalStock,
          stockMonthly: rec.monthlyStock,
          stockMonths:
            existing.initialFiscalYear === importFiscalYear ? existing.stockMonths : undefined,
          loanBalanceOct: rec.normalLoan,
          loanBalanceNov: rec.emergencyLoan,
          loanNormalPay:
            rec.normalLoan > 0 ? existing.loanNormalPay || calcNormalInstallment(rec.normalLoan) : 0,
          loanEmergencyPay:
            rec.emergencyLoan > 0
              ? existing.loanEmergencyPay || calcEmergencyInstallment(rec.emergencyLoan)
              : 0,
        };
        batchRecords.push({ ...rec, status: "updated" });
      } else {
        baseMembers.push({
          id: nextNumericId++,
          memberId: rec.memberId,
          name: rec.name,
          school: rec.school,
          birthDate: rec.birthDate || "",
          initialFiscalYear: importFiscalYear,
          employmentType: "civil_servant",
          fee: 20,
          stockPrevious: rec.totalStock,
          stockPreviousYear: rec.totalStock,
          stockMonthly: rec.monthlyStock,
          loanEmergencyPay: calcEmergencyInstallment(rec.emergencyLoan),
          loanNormalPay: calcNormalInstallment(rec.normalLoan),
          loanInterest: 0,
          loanBalanceOct: rec.normalLoan,
          loanBalanceNov: rec.emergencyLoan,
          interestAccumulated: 0,
        });
        batchRecords.push({ ...rec, status: "added" });
      }
    }

    const newBatch: InitialImportBatch = {
      id: `imp_${Date.now()}`,
      importedAt: new Date().toISOString(),
      fileName: pendingFileName || "import.csv",
      fiscalYear: importFiscalYear,
      totalRows: batchRecords.length,
      records: batchRecords,
    };

    const prevFiscalYear = (parseInt(importFiscalYear, 10) || 2567) - 1;
    const openingCashAmount = parseNumberCell(openingCashInput);

    setMembers(baseMembers);
    if (openingCashAmount > 0 && setExpenses) {
      persistOpeningCash(openingCashAmount, importFiscalYear, false);
    }

    setInitialImports((prev) => [newBatch, ...prev]);
    if (applyFiscalYearToSettings) {
      setSettings({
        ...settings,
        fiscalYear: importFiscalYear,
        monthName: "ตุลาคม",
      });
    }
    setSelectedBatchId(newBatch.id);
    setPendingRecords(null);
    setPendingFileName("");
    setSelectedSchool("ทั้งหมด");

    logAction(
      "นำเข้า CSV",
      `นำเข้าข้อมูลเริ่มต้นปีงบ ${importFiscalYear} (ยกยอดจากปี ${prevFiscalYear}) (${importMode === "replace" ? "แทนที่ทั้งหมด" : "เพิ่ม/อัปเดต"}) จากไฟล์ ${newBatch.fileName} จำนวน ${batchRecords.length} รายการ${openingCashAmount > 0 ? ` · ยอดยกมาจากปีงบประมาณ ${prevFiscalYear} ${formatNum(openingCashAmount)} บาท` : ""}`
    );
  };

  const handleDeleteCurrentBatch = () => {
    if (!activeBatch) return;
    setInitialImports((prev) => prev.filter((b) => b.id !== activeBatch.id));
    setSelectedBatchId("");
    setSelectedSchool("ทั้งหมด");
    setConfirmClearBatches(false);
    logAction("ลบประวัตินำเข้า", `ลบชุดข้อมูลตรวจสอบการนำเข้าไฟล์ ${activeBatch.fileName}`);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#f4f4f5] dark:bg-zinc-950 flex flex-col">
      {/* Unified Top Header Bar */}
      <div className="h-[56px] bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileSpreadsheet size={20} className="text-[#00b074] shrink-0" />
          <h2 className="text-base sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
            นำเข้าข้อมูลเริ่มต้น (CSV)
          </h2>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            title="ดาวน์โหลดไฟล์เทมเพลต CSV ภาษาไทย"
            className="flex items-center gap-1.5 px-3 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:border-[#00b074] transition-colors shrink-0 cursor-pointer"
          >
            <Download size={15} className="text-[#00b074] shrink-0" />
            <span className="hidden sm:inline">ดาวน์โหลดเทมเพลต CSV</span>
            <span className="sm:hidden">เทมเพลต</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            <Upload size={15} className="shrink-0" />
            <span>เลือกไฟล์ CSV</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4 pb-10">
        {parseError && (
          <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-2xl p-3.5 flex items-center gap-2.5 text-xs sm:text-sm font-bold">
            <AlertTriangle size={18} className="shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Pending CSV Preview Banner */}
        {pendingRecords && (
          <div className="bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50">
                  ตรวจสอบข้อมูลก่อนนำเข้า: {pendingFileName}
                </div>
                <div className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 mt-0.5">
                  พบทั้งหมด {pendingRecords.length} รายการ · {schoolSummaries.length} โรงเรียน · ยกยอดจากปี{" "}
                  {(parseInt(importFiscalYear, 10) || 2567) - 1} → นำเข้าปีงบ {importFiscalYear}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 h-10 px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900">
                  <Calendar size={14} className="text-[#00b074] shrink-0" />
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                    ปีงบนำเข้า:
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={importFiscalYear}
                    onChange={(e) => setImportFiscalYear(e.target.value.replace(/\D/g, ""))}
                    placeholder="2567"
                    aria-label="กรอกปีงบนำเข้า"
                    className="w-14 bg-transparent text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <span className="text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 whitespace-nowrap">
                    (ยกยอดจาก {(parseInt(importFiscalYear, 10) || 2567) - 1})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 h-10 px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900">
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                    ยอดยกมาจากปี {(parseInt(importFiscalYear, 10) || 2567) - 1} (บาท):
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    placeholder="เช่น 37324.81"
                    aria-label="ยอดยกมาจากปีงบก่อนหน้า (บาท)"
                    className="w-28 bg-transparent text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                </div>

                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as "upsert" | "replace")}
                  aria-label="รูปแบบการนำเข้า"
                  className="h-10 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]"
                >
                  <option value="upsert">เพิ่มใหม่ / อัปเดตตามเลขที่สมาชิก</option>
                  <option value="replace">แทนที่ข้อมูลสมาชิกเดิมทั้งหมด</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setPendingRecords(null);
                    setPendingFileName("");
                    setSelectedSchool("ทั้งหมด");
                  }}
                  className="px-3.5 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                >
                  ยกเลิก
                </button>

                <button
                  type="button"
                  onClick={handleConfirmImport}
                  className="px-4 min-h-[40px] rounded-xl bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <CheckCircle size={15} />
                  <span>ยืนยันนำเข้าและบันทึกข้อมูล</span>
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={applyFiscalYearToSettings}
                onChange={(e) => setApplyFiscalYearToSettings(e.target.checked)}
                className="w-4 h-4 rounded accent-[#00b074]"
              />
              <span>ตั้งปีงบประมาณระบบเป็นปีงบ {importFiscalYear} (เริ่มเดือนตุลาคม) ทันทีหลังนำเข้า</span>
            </label>
          </div>
        )}

        {/* Saved Batch Selector Banner */}
        {!pendingRecords && activeBatch && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200">
                ชุดข้อมูลนำเข้าที่เก็บไว้ตรวจสอบ:
              </span>
              {initialImports.length > 1 ? (
                <select
                  value={activeBatch.id}
                  onChange={(e) => {
                    setSelectedBatchId(e.target.value);
                    setSelectedSchool("ทั้งหมด");
                  }}
                  aria-label="เลือกชุดข้อมูลนำเข้า"
                  className="h-9 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-bold text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]"
                >
                  {initialImports.map((b, idx) => (
                    <option key={b.id} value={b.id}>
                      {idx === 0 ? "ล่าสุด · " : ""}
                      {b.fiscalYear ? `[ปีงบ ${b.fiscalYear}] ` : ""}
                      {b.fileName} ({b.totalRows} รายการ · {formatThaiDateTime(b.importedAt)})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs sm:text-sm font-semibold text-[#00b074] dark:text-emerald-400">
                  {activeBatch.fiscalYear ? `ปีงบ ${activeBatch.fiscalYear} · ` : ""}
                  {activeBatch.fileName} ({activeBatch.totalRows} รายการ · นำเข้าเมื่อ{" "}
                  {formatThaiDateTime(activeBatch.importedAt)})
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1.5 h-9 px-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60">
                <span className="text-xs font-bold text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                  ยอดยกมาจากปี {(parseInt(activeBatch.fiscalYear || importFiscalYear, 10) || 2567) - 1} (บาท):
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingCashInput}
                  onChange={(e) => setOpeningCashInput(e.target.value)}
                  placeholder="0.00"
                  aria-label="ยอดยกมาจากปีงบก่อนหน้า (บาท)"
                  className="w-28 bg-transparent text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleSaveOpeningCashOnly}
                className="px-3 min-h-[36px] rounded-xl bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {openingCashSavedNotice ? "บันทึกแล้ว" : "บันทึกยอดยกมา"}
              </button>
              {!confirmClearBatches ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearBatches(true)}
                  className="px-3 min-h-[36px] rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Trash2 size={14} />
                  <span>ลบประวัติชุดนี้</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDeleteCurrentBatch}
                    className="px-3 min-h-[36px] rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    ยืนยันลบ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearBatches(false)}
                    className="px-3 min-h-[36px] rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-bold"
                  >
                    ยกเลิก
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Empty State when no data yet */}
        {displayedRecords.length === 0 ? (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 text-center max-w-2xl mx-auto space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[#00b074] flex items-center justify-center mx-auto">
              <FileSpreadsheet size={28} />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50">
                นำเข้าข้อมูลสมาชิกเริ่มต้นด้วยไฟล์ CSV
              </h3>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                หัวข้อตามลำดับ: โรงเรียน / เลขที่สมาชิก / ชื่อ-สกุล / ทุนเรือนหุ้นรวม / ค่าหุ้นรายเดือน /
                เงินกู้คงเหลือฉุกเฉิน / เงินกู้คงเหลือสามัญ / รวมยอดหนี้ / วันเกิด
              </p>
              <p className="text-xs text-zinc-400 dark:text-zinc-500">
                เลือกปีงบนำเข้าก่อนอัปโหลด เช่น ยกยอดมาจากปี 2566 → นำเข้าปีงบ 2567
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60">
                <Calendar size={15} className="text-[#00b074] shrink-0" />
                <label htmlFor="empty-import-fy" className="text-xs font-bold text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                  ปีงบนำเข้า:
                </label>
                <input
                  id="empty-import-fy"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={importFiscalYear}
                  onChange={(e) => setImportFiscalYear(e.target.value.replace(/\D/g, ""))}
                  placeholder="2567"
                  className="w-16 bg-transparent text-xs sm:text-sm font-bold font-mono tabular-nums text-[#00b074] focus:outline-none"
                />
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  (ยกยอดจากปี {(parseInt(importFiscalYear, 10) || 2567) - 1})
                </span>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60">
                <label htmlFor="empty-opening-cash" className="text-xs font-bold text-zinc-700 dark:text-zinc-200 whitespace-nowrap">
                  ยอดยกมาจากปี {(parseInt(importFiscalYear, 10) || 2567) - 1} (บาท):
                </label>
                <input
                  id="empty-opening-cash"
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingCashInput}
                  onChange={(e) => setOpeningCashInput(e.target.value)}
                  placeholder="เช่น 37324.81"
                  className="w-28 bg-transparent text-xs sm:text-sm font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveOpeningCashOnly}
                  className="px-2.5 py-1 rounded-lg bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  {openingCashSavedNotice ? "บันทึกแล้ว" : "บันทึก"}
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:border-[#00b074] cursor-pointer"
              >
                <Download size={16} className="text-[#00b074]" />
                <span>ดาวน์โหลดเทมเพลตภาษาไทย (.csv)</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-5 min-h-[42px] rounded-xl bg-[#00b074] hover:bg-[#009662] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <Upload size={16} />
                <span>อัปโหลดไฟล์ CSV</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* School-by-School Selector Tabs */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-3 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100">
                  <Building2 size={16} className="text-[#00b074] shrink-0" />
                  <span>แยกตรวจสอบรายโรงเรียน ({schoolSummaries.length} แห่ง)</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedSchool("ทั้งหมด")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    selectedSchool === "ทั้งหมด"
                      ? "bg-[#00b074] border-[#00b074] text-white"
                      : "bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-[#00b074]"
                  }`}
                >
                  ทั้งหมด ({displayedRecords.length})
                </button>
                {schoolSummaries.map((sch) => (
                  <button
                    key={sch.school}
                    type="button"
                    onClick={() => setSelectedSchool(sch.school)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      selectedSchool === sch.school
                        ? "bg-[#00b074] border-[#00b074] text-white"
                        : "bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-[#00b074]"
                    }`}
                  >
                    {sch.school} ({sch.count})
                  </button>
                ))}
              </div>

              {/* Quick Totals Strip for Selected School */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60">
                  <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">จำนวนสมาชิก</div>
                  <div className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-zinc-50 tabular-nums mt-0.5 flex items-center gap-1">
                    <Users size={14} className="text-[#00b074]" />
                    <span>{totals.count} คน</span>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">ทุนเรือนหุ้นรวม</div>
                  <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-[#00b074] dark:text-emerald-300 mt-0.5">
                    {formatNum(totals.totalStock, 0, false)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/60">
                  <div className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">ค่าหุ้นรายเดือน</div>
                  <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-zinc-900 dark:text-zinc-50 mt-0.5">
                    {formatNum(totals.monthlyStock, 0, false)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/50">
                  <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400">กู้ฉุกเฉินคงเหลือ</div>
                  <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-0.5">
                    {formatNum(totals.emergencyLoan, 0, false)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/50">
                  <div className="text-[11px] font-bold text-rose-700 dark:text-rose-400">กู้สามัญคงเหลือ</div>
                  <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                    {formatNum(totals.normalLoan, 0, false)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-100/70 dark:bg-rose-950/40 border border-rose-300/70 dark:border-rose-800/60">
                  <div className="text-[11px] font-bold text-rose-800 dark:text-rose-300">รวมยอดหนี้</div>
                  <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-rose-700 dark:text-rose-300 mt-0.5">
                    {formatNum(totals.totalDebt, 0, false)}
                  </div>
                </div>
              </div>
            </div>

            {/* Verification Table */}
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm tabular-nums">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
                      <th className="py-2.5 px-3 font-bold text-center w-12">ที่</th>
                      <th className="py-2.5 px-3 font-bold whitespace-nowrap">เลขที่สมาชิก</th>
                      <th className="py-2.5 px-3 font-bold min-w-[160px]">ชื่อ-สกุล</th>
                      {selectedSchool === "ทั้งหมด" && (
                        <th className="py-2.5 px-3 font-bold min-w-[150px]">โรงเรียน</th>
                      )}
                      <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">ทุนเรือนหุ้นรวม</th>
                      <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">ค่าหุ้นรายเดือน</th>
                      <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">กู้ฉุกเฉินคงเหลือ</th>
                      <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">กู้สามัญคงเหลือ</th>
                      <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">รวมยอดหนี้</th>
                      <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">วันเกิด</th>
                      {!pendingRecords && (
                        <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">ผลนำเข้า</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {filteredRecords.map((rec, idx) => {
                      const expectedDebt = rec.emergencyLoan + rec.normalLoan;
                      const recTotalDebt = rec.totalDebt ?? expectedDebt;
                      const debtMismatch = Math.abs(recTotalDebt - expectedDebt) > 0.01;
                      return (
                        <tr
                          key={`${rec.memberId}-${rec.name}-${idx}`}
                          className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="py-2 px-3 text-center text-zinc-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-mono font-bold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                            {rec.memberId}
                          </td>
                          <td className="py-2 px-3 font-semibold text-zinc-900 dark:text-zinc-100">
                            {rec.name}
                          </td>
                          {selectedSchool === "ทั้งหมด" && (
                            <td className="py-2 px-3 text-zinc-600 dark:text-zinc-300">{rec.school}</td>
                          )}
                          <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatNum(rec.totalStock)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-zinc-800 dark:text-zinc-200">
                            {formatNum(rec.monthlyStock)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-amber-700 dark:text-amber-400">
                            {formatNum(rec.emergencyLoan)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-rose-600 dark:text-rose-400">
                            {formatNum(rec.normalLoan)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-semibold ${
                              debtMismatch
                                ? "text-amber-600 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/20"
                                : "text-rose-700 dark:text-rose-300"
                            }`}
                            title={
                              debtMismatch
                                ? `ผลรวมฉุกเฉิน+สามัญ = ${formatNum(expectedDebt)}`
                                : undefined
                            }
                          >
                            {formatNum(recTotalDebt)}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                            {rec.birthDate || "-"}
                          </td>
                          {!pendingRecords && (
                            <td className="py-2 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                                  rec.status === "updated"
                                    ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400"
                                    : "bg-emerald-50 dark:bg-emerald-950/40 text-[#00b074] dark:text-emerald-400"
                                }`}
                              >
                                {rec.status === "updated" ? "อัปเดต" : "เพิ่มใหม่"}
                              </span>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-zinc-50 dark:bg-zinc-800/80 border-t-2 border-zinc-200 dark:border-zinc-700 font-bold text-zinc-900 dark:text-zinc-50">
                      <td
                        colSpan={selectedSchool === "ทั้งหมด" ? 4 : 3}
                        className="py-2.5 px-3 text-right"
                      >
                        รวม ({totals.count} รายการ)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700 dark:text-emerald-400">
                        {formatNum(totals.totalStock, 0, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatNum(totals.monthlyStock, 0, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-amber-700 dark:text-amber-400">
                        {formatNum(totals.emergencyLoan, 0, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-rose-600 dark:text-rose-400">
                        {formatNum(totals.normalLoan, 0, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-rose-700 dark:text-rose-300">
                        {formatNum(totals.totalDebt, 0, false)}
                      </td>
                      <td colSpan={pendingRecords ? 1 : 2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
