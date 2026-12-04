import React, { useState } from "react";
import { AppSettings, AuditLog, ExpenseTransaction, Member } from "../types";
import {
  Sun,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sliders,
  FileText,
  Eye,
  Banknote,
  History as HistoryIcon,
  PenTool,
  X,
  CheckCircle,
  Calendar,
  UserCheck,
  Edit3,
  ChevronRight,
  MonitorSmartphone,
  FileSpreadsheet,
} from "lucide-react";
import { LoanRatesModal } from "./LoanRatesModal";
import Dividends from "./Dividends";
import History from "./History";
import ImportInitialDataModal from "./ImportInitialDataModal";
import { PdfSheetFrame, usePdfSheetScale } from "./PdfSheetFrame";
import { HoldPrintButton } from "./HoldPrintButton";
import { PDFSignatoriesDocument } from "./PDF";
import type { HeaderPrintConfig } from "../App";
import type { InitialImportBatch } from "../types";

interface SettingsProps {
  settings: AppSettings;
  setSettings: (s: AppSettings) => void;
  darkMode: boolean;
  setDarkMode: (d: boolean) => void;
  onResetData: () => void;
  onClearAllData: () => void;
  members: Member[];
  setMembers: (m: Member[]) => void;
  expenses: ExpenseTransaction[];
  setExpenses?: (e: ExpenseTransaction[]) => void;
  auditLogs: AuditLog[];
  logAction: (action: string, details: string) => void;
  buildAllMonthPdf?: (monthOverride?: string) => React.ReactElement;
  buildMeetingPackPdf?: (monthOverride?: string) => React.ReactElement;
  buildUpdatedPackPdf?: (monthOverride?: string) => React.ReactElement;
  registerHeaderPrint?: (config: HeaderPrintConfig | null) => void;
  initialImports: InitialImportBatch[];
  setInitialImports: React.Dispatch<React.SetStateAction<InitialImportBatch[]>>;
}

type ActiveSettingsModal = null | "dividends" | "history" | "signatories" | "import_csv" | "system";

export default function Settings({
  settings,
  setSettings,
  darkMode,
  setDarkMode,
  onResetData,
  onClearAllData,
  members,
  setMembers,
  expenses,
  setExpenses,
  auditLogs,
  logAction,
  buildAllMonthPdf,
  buildMeetingPackPdf,
  buildUpdatedPackPdf,
  registerHeaderPrint,
  initialImports,
  setInitialImports,
}: SettingsProps) {
  void registerHeaderPrint;
  const [activeModal, setActiveModal] = useState<ActiveSettingsModal>(null);
  const [isSignatoriesEditorOpen, setIsSignatoriesEditorOpen] = useState(false);
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [showConfirmClear, setShowConfirmClear] = useState(false);
  const [showLoanRatesModal, setShowLoanRatesModal] = useState(false);
  const [modalReadOnly, setModalReadOnly] = useState(false);

  const signatoriesPdf = usePdfSheetScale(
    [
      activeModal === "signatories",
      settings.fiscalYear,
      settings.monthName,
      settings.presidentName,
      settings.treasurerName,
      settings.secretaryName,
      settings.auditor1Name,
      settings.auditor2Name,
    ],
    794
  );

  const handleSettingsChange = (
    field: keyof AppSettings,
    value: string | number,
  ) => {
    setSettings({
      ...settings,
      [field]: value,
    });
  };

  const settingCards = [
    {
      id: "dividends" as const,
      title: "ปันผลและเฉลี่ยคืน",
      subtitle: `คำนวณปันผลประจำปี · อัตราจัดสรร · พิมพ์รายงาน`,
      icon: Banknote,
      iconBg: "bg-emerald-50 dark:bg-emerald-950/40 text-[#00b074] dark:text-emerald-400",
      onClick: () => setActiveModal("dividends"),
    },
    {
      id: "history" as const,
      title: "ประวัติการแก้ไขข้อมูล",
      subtitle: `${auditLogs.length} รายการบันทึก · ตรวจสอบย้อนหลัง`,
      icon: HistoryIcon,
      iconBg: "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400",
      onClick: () => setActiveModal("history"),
    },
    {
      id: "signatories" as const,
      title: "ผู้มีอำนาจลงนามและปีงบ",
      subtitle: `ปีงบ ${settings.fiscalYear} · รอบ${settings.monthName} · เกษียณ ${settings.civilServantRetirementAge || 60} ปี`,
      icon: PenTool,
      iconBg: "bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400",
      onClick: () => {
        setIsSignatoriesEditorOpen(false);
        setActiveModal("signatories");
      },
    },
    {
      id: "loan_rates_edit" as const,
      title: "ระเบียบและอัตราการกู้เงิน",
      subtitle: "ตารางวงเงินกู้สามัญ-ฉุกเฉิน และงวดชำระ",
      icon: FileText,
      iconBg: "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400",
      onClick: () => {
        setModalReadOnly(false);
        setShowLoanRatesModal(true);
      },
    },
    {
      id: "import_csv" as const,
      title: "นำเข้าข้อมูลเริ่มต้น (CSV)",
      subtitle:
        initialImports.length > 0
          ? `บันทึกแล้ว ${initialImports[0].totalRows} รายการ${initialImports[0].fiscalYear ? ` (ปีงบ ${initialImports[0].fiscalYear})` : ""} · ตรวจสอบแยกแต่ละโรงเรียน`
          : "ดาวน์โหลดเทมเพลตภาษาไทย และนำเข้าสมาชิกตั้งต้น",
      icon: FileSpreadsheet,
      iconBg: "bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-400",
      onClick: () => setActiveModal("import_csv"),
    },
    {
      id: "system" as const,
      title: "โหมดแสดงผลและล้างข้อมูล",
      subtitle: `${darkMode ? "โหมดมืด (Dark)" : "โหมดสว่าง (Light)"} · รีเซ็ตระบบ`,
      icon: MonitorSmartphone,
      iconBg: "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300",
      onClick: () => setActiveModal("system"),
    },
  ];

  const signatoryRows = [
    { key: "presidentName" as const, label: settings.presidentLabel || "ประธาน", name: settings.presidentName },
    { key: "treasurerName" as const, label: settings.treasurerLabel || "เหรัญญิก", name: settings.treasurerName },
    { key: "secretaryName" as const, label: settings.secretaryLabel || "เลขานุการ", name: settings.secretaryName },
    { key: "auditor1Name" as const, label: `${settings.auditor1Label || "ผู้ตรวจ"} (ลำดับที่ 1)`, name: settings.auditor1Name },
    { key: "auditor2Name" as const, label: `${settings.auditor2Label || "ผู้ตรวจ"} (ลำดับที่ 2)`, name: settings.auditor2Name },
  ];

  return (
    <div className="space-y-4 sm:space-y-6" id="settings-management-container">
      {/* Header Actions */}
      <div className="flex items-center justify-between gap-2">
        <p className="hidden sm:block text-sm md:text-base leading-relaxed text-zinc-600 dark:text-zinc-400 font-medium">
          เลือกหมวดหมู่เพื่อเปิดหน้าต่างตั้งค่า ปันผล และประวัติรายการ
        </p>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            aria-label="สลับโหมดมืด/สว่าง"
            title={darkMode ? "สลับเป็นโหมดสว่าง" : "สลับเป็นโหมดมืด"}
            className="flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm md:text-base font-bold text-zinc-700 dark:text-zinc-200 hover:border-[#00b074] active:scale-95 transition-all shrink-0"
          >
            {darkMode ? (
              <Sun size={16} className="text-amber-500" />
            ) : (
              <Moon size={16} className="text-emerald-600" />
            )}
            <span>{darkMode ? "โหมดสว่าง" : "โหมดมืด"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalReadOnly(true);
              setShowLoanRatesModal(true);
            }}
            title="ดูตารางระเบียบการกู้"
            className="flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm md:text-base font-bold text-zinc-700 dark:text-zinc-200 hover:border-[#00b074] transition-colors shrink-0"
          >
            <Eye size={16} className="text-[#00b074]" />
            <span className="hidden sm:inline">ดูระเบียบการกู้</span>
          </button>
        </div>
      </div>

      {/* Icon Card Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
        {settingCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className="group text-left bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-[#00b074]/60 dark:hover:border-emerald-500/50 p-4 rounded-2xl transition-all flex items-center gap-3.5 min-h-[76px] active:scale-[0.99]"
            >
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${card.iconBg}`}>
                <Icon size={22} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-base md:text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                  {card.title}
                </div>
                <div className="text-sm md:text-base text-zinc-500 dark:text-zinc-400 font-medium mt-0.5 leading-relaxed">
                  {card.subtitle}
                </div>
              </div>
              <ChevronRight size={18} className="text-zinc-400 group-hover:text-[#00b074] shrink-0 transition-colors" />
            </button>
          );
        })}
      </div>

      {/* Full-Screen Modal: Dividends (Unified Single Top Header + Live PDF Sheet) */}
      {activeModal === "dividends" && (
        <div className="fixed inset-0 z-[70] bg-[#f4f4f5] dark:bg-zinc-950 flex flex-col">
          <Dividends
            members={members}
            setMembers={setMembers}
            settings={settings}
            expenses={expenses}
            logAction={logAction}
            embedded
            onClose={() => setActiveModal(null)}
            buildAllMonthPdf={buildAllMonthPdf}
            buildMeetingPackPdf={buildMeetingPackPdf}
            buildUpdatedPackPdf={buildUpdatedPackPdf}
          />
        </div>
      )}

      {/* Full-Screen Modal: History (Unified Single Top Header + Live PDF Sheet) */}
      {activeModal === "history" && (
        <div className="fixed inset-0 z-[70] bg-[#f4f4f5] dark:bg-zinc-950 flex flex-col">
          <History
            logs={auditLogs}
            settings={settings}
            embedded
            onClose={() => setActiveModal(null)}
            buildAllMonthPdf={buildAllMonthPdf}
            buildMeetingPackPdf={buildMeetingPackPdf}
            buildUpdatedPackPdf={buildUpdatedPackPdf}
          />
        </div>
      )}

      {/* Full-Screen Modal: Signatories & Fiscal Year — Live A4 PDF Sheet matching IncomeExpense */}
      {activeModal === "signatories" && (
        <div className="fixed inset-0 z-[70] bg-[#f4f4f5] dark:bg-zinc-950 flex flex-col">
          {/* Unified Top Header Bar */}
          <div className="h-[56px] bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 print:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <PenTool size={20} className="text-[#00b074] shrink-0" />
              <h2 className="text-base sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                ผู้มีอำนาจลงนามและรอบปีงบประมาณ
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsSignatoriesEditorOpen(true)}
                aria-label="แก้ไขผู้มีอำนาจลงนามและรอบปีงบประมาณ"
                title="แก้ไขผู้มีอำนาจลงนามและรอบปีงบประมาณ"
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-[#00b074] hover:bg-[#009662] text-white transition-colors shrink-0 cursor-pointer"
              >
                <Edit3 size={16} />
              </button>
              <HoldPrintButton
                getSingleDocument={() => <PDFSignatoriesDocument settings={settings} />}
                getMeetingPackDocument={buildMeetingPackPdf ? () => buildMeetingPackPdf() : undefined}
                getUpdatedPackDocument={buildUpdatedPackPdf ? () => buildUpdatedPackPdf() : undefined}
                selectedMonthLabel={settings.monthName}
                singleTitle="ประกาศกำหนดรอบปีงบประมาณและคณะกรรมการผู้มีอำนาจลงนาม"
                singleFileName={`signatories-${settings.fiscalYear}`}
              />
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="ปิดหน้าต่าง"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-4 pb-8">
            {/* Fiscal Year Info Row */}
            <div className="flex items-center justify-between gap-2 print:hidden">
              <div className="text-xs font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5 min-w-0">
                <Calendar size={14} className="text-[#00b074] shrink-0" />
                <span className="truncate">ปีงบประมาณ {settings.fiscalYear}</span>
              </div>
            </div>

            {/* Live A4 PDF Document Sheet */}
            <PdfSheetFrame
              outerRef={signatoriesPdf.outerRef}
              innerRef={signatoriesPdf.innerRef}
              scale={signatoriesPdf.scale}
              innerHeight={signatoriesPdf.innerHeight}
              isExpanded={signatoriesPdf.isExpanded}
            >
              <div className="text-center font-bold mb-6 text-black leading-snug">
                <p className="text-[20px]">ประกาศกำหนดรอบปีงบประมาณและคณะกรรมการผู้มีอำนาจลงนาม</p>
                <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
                <p className="text-[16px] mt-0.5 font-semibold">ประจำปีงบประมาณ {settings.fiscalYear}</p>
              </div>

              <p className="text-[16px] font-bold text-black mb-2">1. ข้อมูลรอบปีงบประมาณและเกณฑ์การเกษียณอายุราชการ</p>
              <table className="w-full table-fixed border-collapse border border-black text-[15px] text-black mb-6 tabular-nums">
                <thead>
                  <tr>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[34%]">รายการ</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[66%]">รายละเอียดที่กำหนด</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    onClick={() => setIsSignatoriesEditorOpen(true)}
                    className="cursor-pointer hover:bg-emerald-50/40"
                    title="คลิกเพื่อแก้ไขข้อมูล"
                  >
                    <td className="border border-black py-2 px-3 font-bold">ปีงบประมาณ (พ.ศ.)</td>
                    <td className="border border-black py-2 px-3">{settings.fiscalYear}</td>
                  </tr>
                  <tr
                    onClick={() => setIsSignatoriesEditorOpen(true)}
                    className="cursor-pointer hover:bg-emerald-50/40"
                    title="คลิกเพื่อแก้ไขข้อมูล"
                  >
                    <td className="border border-black py-2 px-3 font-bold">รอบเดือนดำเนินการปัจจุบัน</td>
                    <td className="border border-black py-2 px-3">เดือน {settings.monthName}</td>
                  </tr>
                  <tr
                    onClick={() => setIsSignatoriesEditorOpen(true)}
                    className="cursor-pointer hover:bg-emerald-50/40"
                    title="คลิกเพื่อแก้ไขข้อมูล"
                  >
                    <td className="border border-black py-2 px-3 font-bold">เกณฑ์อายุเกษียณข้าราชการ</td>
                    <td className="border border-black py-2 px-3">{settings.civilServantRetirementAge || 60} ปีบริบูรณ์</td>
                  </tr>
                  <tr>
                    <td className="border border-black py-2 px-3 font-bold">บัญชีเงินฝากธนาคารสวัสดิการ</td>
                    <td className="border border-black py-2 px-3">ธนาคาร ธ.ก.ส. เลขที่บัญชี 020-1898-49905 (กลุ่มสวัสดิการครูปราสาท)</td>
                  </tr>
                </tbody>
              </table>

              <p className="text-[16px] font-bold text-black mb-2">2. รายนามคณะกรรมการผู้มีอำนาจลงนามรับรองเอกสารทางการเงิน</p>
              <table className="w-full table-fixed border-collapse border border-black text-[15px] text-black mb-6 tabular-nums">
                <thead>
                  <tr>
                    <th className="border border-black py-2 px-1.5 text-center font-bold w-[8%]">ที่</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[28%]">ตำแหน่ง</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[40%]">ชื่อ - นามสกุล</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[24%]">ลายมือชื่อ</th>
                  </tr>
                </thead>
                <tbody>
                  {signatoryRows.map((sig, idx) => (
                    <tr
                      key={sig.key}
                      onClick={() => setIsSignatoriesEditorOpen(true)}
                      className="cursor-pointer hover:bg-emerald-50/40"
                      title="คลิกเพื่อแก้ไขชื่อผู้มีอำนาจลงนาม"
                    >
                      <td className="border border-black py-2.5 px-1.5 text-center">{idx + 1}</td>
                      <td className="border border-black py-2.5 px-2.5 font-bold">{sig.label}</td>
                      <td className="border border-black py-2.5 px-2.5">{sig.name || "-"}</td>
                      <td className="border border-black py-2.5 px-2.5 text-center text-zinc-400">........................</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </PdfSheetFrame>
          </div>

          {/* Compact Single-Page Editor Modal (updates live PDF immediately) */}
          {isSignatoriesEditorOpen && (
            <div className="fixed inset-0 z-[80] bg-zinc-950/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
              <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
                <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[#00b074] flex items-center justify-center">
                      <PenTool size={20} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                        แก้ไขผู้มีอำนาจลงนามและรอบปีงบประมาณ
                      </h3>
                      <p className="text-base text-zinc-500 dark:text-zinc-400">อัปเดตข้อมูลบนหน้าเอกสาร PDF ทันที</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSignatoriesEditorOpen(false)}
                    aria-label="ปิดหน้าต่างแก้ไข"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="flex items-center gap-1 text-base font-bold text-zinc-600 dark:text-zinc-300">
                        <Calendar size={12} className="text-[#00b074] shrink-0" />
                        <span>ปีงบ (พ.ศ.)</span>
                      </label>
                      <input
                        type="text"
                        value={settings.fiscalYear}
                        onChange={(e) => handleSettingsChange("fiscalYear", e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-[#00b074] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="flex items-center gap-1 text-base font-bold text-zinc-600 dark:text-zinc-300">
                        <Calendar size={12} className="text-[#00b074] shrink-0" />
                        <span>รอบเดือน</span>
                      </label>
                      <input
                        type="text"
                        value={settings.monthName}
                        onChange={(e) => handleSettingsChange("monthName", e.target.value)}
                        className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-bold text-zinc-900 dark:text-zinc-100 focus:border-[#00b074] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="flex items-center gap-1 text-base font-bold text-zinc-600 dark:text-zinc-300">
                        <UserCheck size={12} className="text-[#00b074] shrink-0" />
                        <span>เกษียณ (ปี)</span>
                      </label>
                      <input
                        type="number"
                        value={settings.civilServantRetirementAge || 60}
                        onChange={(e) => handleSettingsChange("civilServantRetirementAge", Number(e.target.value))}
                        className="w-full px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-bold font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:border-[#00b074] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    {signatoryRows.map((sig) => (
                      <div key={sig.key} className="space-y-1">
                        <label className="flex items-center gap-1.5 text-base font-bold text-zinc-600 dark:text-zinc-300">
                          <Edit3 size={12} className="text-[#00b074] shrink-0" />
                          <span>{sig.label}</span>
                        </label>
                        <input
                          type="text"
                          value={settings[sig.key]}
                          onChange={(e) => handleSettingsChange(sig.key, e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs font-semibold text-zinc-900 dark:text-zinc-100 focus:border-[#00b074] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsSignatoriesEditorOpen(false)}
                    className="w-full sm:w-auto px-6 min-h-[40px] rounded-xl bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <CheckCircle size={15} />
                    <span>บันทึกและปิด</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full-Screen / Single-Page Modal: Display & Data Reset */}
      {activeModal === "system" && (
        <div className="fixed inset-0 z-[70] bg-zinc-950/45 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center">
                  <MonitorSmartphone size={20} />
                </div>
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                  โหมดแสดงผลและจัดการข้อมูล
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  setShowConfirmReset(false);
                  setShowConfirmClear(false);
                }}
                aria-label="ปิดหน้าต่าง"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Theme Switch */}
              <div className="flex items-center justify-between p-3.5 bg-zinc-50 dark:bg-zinc-800/40 rounded-2xl border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  {darkMode ? <Moon size={18} className="text-amber-500" /> : <Sun size={18} className="text-[#00b074]" />}
                  <div>
                    <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      โหมดแสดงผลหน้าจอ
                    </div>
                    <div className="text-base text-zinc-500 dark:text-zinc-400 font-medium">
                      {darkMode ? "โหมดมืด (Dark Mode)" : "โหมดสว่าง (Light Mode)"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDarkMode(!darkMode)}
                  className="px-3.5 min-h-[40px] rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:border-[#00b074] transition-colors"
                >
                  สลับโหมด
                </button>
              </div>

              {/* Reset & Clear */}
              <div className="border border-rose-200 dark:border-rose-900/60 p-4 rounded-2xl bg-rose-50/40 dark:bg-rose-950/20 space-y-3">
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                  <ShieldAlert size={17} />
                  <h3 className="text-xs font-bold">จัดการข้อมูลในเครื่อง</h3>
                </div>

                {/* Reset to default */}
                <div className="space-y-1.5">
                  <p className="text-base text-zinc-700 dark:text-zinc-300 font-semibold">
                    รีเซ็ตกลับเป็นข้อมูลตั้งต้น
                  </p>
                  {!showConfirmReset ? (
                    <button
                      type="button"
                      onClick={() => setShowConfirmReset(true)}
                      className="w-full bg-zinc-700 hover:bg-zinc-800 text-white font-bold text-xs min-h-[40px] rounded-xl transition-colors flex items-center justify-center gap-1.5"
                    >
                      <RefreshCw size={14} />
                      <span>รีเซ็ตค่าเริ่มต้น</span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onResetData();
                          setShowConfirmReset(false);
                          setActiveModal(null);
                        }}
                        className="w-full bg-zinc-800 text-white font-bold text-xs min-h-[40px] rounded-xl"
                      >
                        ยืนยันรีเซ็ต
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowConfirmReset(false)}
                        className="w-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs min-h-[40px] rounded-xl"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  )}
                </div>

                {/* Clear all */}
                <div className="space-y-1.5 pt-2 border-t border-rose-200/60 dark:border-rose-900/50">
                  <p className="text-base text-rose-700 dark:text-rose-400 font-bold">
                    ล้างข้อมูลทั้งหมดเป็นค่าว่าง (ถาวร)
                  </p>
                  {!showConfirmClear ? (
                    <button
                      type="button"
                      onClick={() => setShowConfirmClear(true)}
                      className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs min-h-[40px] rounded-xl transition-colors flex items-center justify-center gap-1.5"
                    >
                      <ShieldAlert size={14} />
                      <span>ล้างข้อมูลทั้งหมด</span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearAllData();
                          setShowConfirmClear(false);
                          setActiveModal(null);
                        }}
                        className="w-full bg-rose-600 text-white font-bold text-xs min-h-[40px] rounded-xl"
                      >
                        ยืนยันการล้าง
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowConfirmClear(false)}
                        className="w-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs min-h-[40px] rounded-xl"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <LoanRatesModal
        isOpen={showLoanRatesModal}
        onClose={() => setShowLoanRatesModal(false)}
        settings={settings}
        setSettings={setSettings}
        isReadOnly={modalReadOnly}
        buildAllMonthPdf={buildAllMonthPdf}
        buildMeetingPackPdf={buildMeetingPackPdf}
        buildUpdatedPackPdf={buildUpdatedPackPdf}
      />

      {activeModal === "import_csv" && (
        <ImportInitialDataModal
          members={members}
          setMembers={setMembers}
          expenses={expenses}
          setExpenses={setExpenses}
          settings={settings}
          setSettings={setSettings}
          initialImports={initialImports}
          setInitialImports={setInitialImports}
          logAction={logAction}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}
