import React, { useState } from "react";
import { X, Plus, Trash2, Save, FileText, Edit3 } from "lucide-react";
import { AppSettings, LoanRule } from "../types";
import { PdfSheetFrame, usePdfSheetScale } from "./PdfSheetFrame";
import { HoldPrintButton } from "./HoldPrintButton";
import { PDFLoanRulesDocument } from "./PDF";

interface LoanRatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  setSettings: (s: AppSettings) => void;
  isReadOnly?: boolean;
  buildAllMonthPdf?: (monthOverride?: string) => React.ReactElement;
  buildMeetingPackPdf?: (monthOverride?: string) => React.ReactElement;
  buildUpdatedPackPdf?: (monthOverride?: string) => React.ReactElement;
}

export function LoanRatesModal({
  isOpen,
  onClose,
  settings,
  setSettings,
  isReadOnly = false,
  buildAllMonthPdf,
  buildMeetingPackPdf,
  buildUpdatedPackPdf,
}: LoanRatesModalProps) {
  const [rules, setRules] = useState<LoanRule[]>(settings.loanRules || []);
  const [filterType, setFilterType] = useState<"all" | "normal" | "emergency">("all");
  const [isEditorOpen, setIsEditorOpen] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setRules(settings.loanRules || []);
      setIsEditorOpen(false);
    }
  }, [isOpen, settings.loanRules]);

  const pdfSheet = usePdfSheetScale([isOpen, rules.length, filterType], 794);

  if (!isOpen) return null;

  const normalRules = rules.filter((r) => r.type === "normal");
  const emergencyRules = rules.filter((r) => r.type === "emergency");

  const persistRules = (nextRules: LoanRule[]) => {
    setRules(nextRules);
    setSettings({ ...settings, loanRules: nextRules });
  };

  const handleAddRule = (type: "normal" | "emergency") => {
    const newRule: LoanRule = {
      id: Math.random().toString(36).slice(2, 11),
      type,
      minStock: 0,
      maxStock: null,
      minDurationMonths: 12,
      maxLoanAmount: 0,
      monthlyInstallment: 0,
      condition: "",
    };
    persistRules([...rules, newRule]);
  };

  const handleRemoveRule = (id: string) => {
    persistRules(rules.filter((r) => r.id !== id));
  };

  const handleChange = (id: string, field: keyof LoanRule, value: string | number | null) => {
    persistRules(
      rules.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  const renderPdfTable = (list: LoanRule[], sectionTitle: string) => (
    <div className="mb-6 last:mb-0">
      <p className="text-[16px] font-bold text-black mb-2">{sectionTitle}</p>
      <table className="w-full table-fixed border-collapse border border-black text-[14px] text-black tabular-nums">
        <thead>
          <tr>
            <th className="border border-black py-2 px-1.5 text-center font-bold w-[6%]">ที่</th>
            <th className="border border-black py-2 px-2 text-center font-bold w-[22%]">หุ้นสะสม (บาท)</th>
            <th className="border border-black py-2 px-1.5 text-center font-bold w-[13%]">อายุสมาชิก</th>
            <th className="border border-black py-2 px-2 text-center font-bold w-[18%]">วงเงินกู้สูงสุด</th>
            <th className="border border-black py-2 px-2 text-center font-bold w-[15%]">ชำระต้น/เดือน</th>
            <th className="border border-black py-2 px-2 text-center font-bold w-[26%]">หมายเหตุ / เงื่อนไข</th>
          </tr>
        </thead>
        <tbody>
          {list.length === 0 ? (
            <tr>
              <td colSpan={6} className="border border-black py-6 text-center">
                ไม่มีข้อมูลอัตราการกู้
              </td>
            </tr>
          ) : (
            list.map((rule, idx) => (
              <tr
                key={rule.id}
                onClick={!isReadOnly ? () => setIsEditorOpen(true) : undefined}
                className={!isReadOnly ? "cursor-pointer hover:bg-emerald-50/40 transition-colors" : ""}
                title={!isReadOnly ? "คลิกเพื่อแก้ไขระเบียบอัตราการกู้เงิน" : undefined}
              >
                <td className="border border-black py-1.5 px-1.5 text-center">{idx + 1}</td>
                <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap">
                  {rule.minStock.toLocaleString("th-TH")} - {rule.maxStock !== null ? rule.maxStock.toLocaleString("th-TH") : "ขึ้นไป"}
                </td>
                <td className="border border-black py-1.5 px-1.5 text-center whitespace-nowrap">
                  {rule.minDurationMonths} เดือน
                </td>
                <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                  {rule.maxLoanAmount === 0 ? "เท่ากับมูลค่าหุ้น" : `${rule.maxLoanAmount.toLocaleString("th-TH")} บาท`}
                </td>
                <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                  {rule.monthlyInstallment > 0 ? `${rule.monthlyInstallment.toLocaleString("th-TH")} บาท` : "-"}
                </td>
                <td className="border border-black py-1.5 px-2 text-left break-words">
                  {rule.condition || "-"}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  const renderEditSection = (type: "normal" | "emergency", title: string) => {
    const list = rules.filter((r) => r.type === type);
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{title}</h4>
          <button
            type="button"
            onClick={() => handleAddRule(type)}
            className="flex items-center gap-1 px-3 min-h-[36px] bg-emerald-50 dark:bg-emerald-950/40 text-[#00b074] dark:text-emerald-300 hover:bg-emerald-100 rounded-xl text-xs font-bold transition-colors"
          >
            <Plus size={14} />
            <span>เพิ่มอัตรา</span>
          </button>
        </div>

        <div className="space-y-2">
          {list.length === 0 ? (
            <div className="p-4 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 dark:border-zinc-700 rounded-xl">
              ยังไม่มีรายการ
            </div>
          ) : (
            list.map((rule, idx) => (
              <div
                key={rule.id}
                className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#00b074]">ลำดับที่ {idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveRule(rule.id)}
                    aria-label="ลบรายการ"
                    className="min-w-[32px] min-h-[32px] flex items-center justify-center text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-500 mb-0.5">หุ้นขั้นต่ำ</label>
                    <input
                      type="number"
                      value={rule.minStock}
                      onChange={(e) => handleChange(rule.id, "minStock", Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-500 mb-0.5">หุ้นสูงสุด (ว่าง=ขึ้นไป)</label>
                    <input
                      type="number"
                      value={rule.maxStock ?? ""}
                      placeholder="ขึ้นไป"
                      onChange={(e) => handleChange(rule.id, "maxStock", e.target.value ? Number(e.target.value) : null)}
                      className="w-full px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-500 mb-0.5">อายุสมาชิก (เดือน)</label>
                    <input
                      type="number"
                      value={rule.minDurationMonths}
                      onChange={(e) => handleChange(rule.id, "minDurationMonths", Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-500 mb-0.5">วงเงินกู้ (0=เท่าหุ้น)</label>
                    <input
                      type="number"
                      value={rule.maxLoanAmount}
                      onChange={(e) => handleChange(rule.id, "maxLoanAmount", Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[10px] font-bold text-zinc-500 mb-0.5">ชำระต้น/เดือน</label>
                    <input
                      type="number"
                      value={rule.monthlyInstallment}
                      onChange={(e) => handleChange(rule.id, "monthlyInstallment", Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 mb-0.5">หมายเหตุ / เงื่อนไข</label>
                  <input
                    type="text"
                    value={rule.condition || ""}
                    onChange={(e) => handleChange(rule.id, "condition", e.target.value)}
                    placeholder="ระบุเงื่อนไขเพิ่มเติม..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#f4f4f5] dark:bg-zinc-950 flex flex-col">
      {/* Unified Top Header Bar */}
      <div className="h-[56px] bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 print:hidden">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="text-[#00b074] shrink-0" size={20} />
          <h2 className="text-base sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
            {isReadOnly ? "ระเบียบอัตราการกู้เงิน" : "กำหนดระเบียบอัตราการกู้เงิน"}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิดหน้าต่าง"
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
        >
          <X size={20} />
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-4 pb-24">
        {/* Single-Row Segmented Control & Icon Actions (Rightmost HoldPrintButton) */}
        <div className="flex items-center justify-between gap-1.5 sm:gap-2 print:hidden">
          <div className="grid grid-cols-3 sm:inline-flex bg-zinc-200/70 dark:bg-zinc-800 p-1 rounded-xl gap-0.5 flex-1 sm:flex-initial min-w-0">
            {[
              { id: "all" as const, shortLabel: "ทั้งหมด", label: "ทั้งหมด" },
              { id: "normal" as const, shortLabel: `สามัญ (${normalRules.length})`, label: `กู้สามัญ (${normalRules.length})` },
              { id: "emergency" as const, shortLabel: `ฉุกเฉิน (${emergencyRules.length})`, label: `กู้ฉุกเฉิน (${emergencyRules.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-1.5 sm:px-3 min-h-[34px] sm:min-h-[36px] text-[11px] sm:text-xs font-bold rounded-lg transition-all whitespace-nowrap truncate ${
                  filterType === tab.id
                    ? "bg-white dark:bg-zinc-900 text-[#00b074] dark:text-emerald-400 shadow-xs"
                    : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setIsEditorOpen(true)}
                aria-label="แก้ไขหรือเพิ่มอัตราการกู้"
                title="แก้ไข / เพิ่มอัตรา"
                className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl bg-[#00b074] hover:bg-[#009662] text-white transition-colors shrink-0"
              >
                <Edit3 size={16} />
              </button>
            )}
            <HoldPrintButton
              getSingleDocument={() => (
                <PDFLoanRulesDocument settings={settings} rules={rules} filterType={filterType} />
              )}
              getMeetingPackDocument={
                buildMeetingPackPdf
                  ? () => buildMeetingPackPdf()
                  : buildAllMonthPdf
                  ? () => buildAllMonthPdf()
                  : undefined
              }
              getUpdatedPackDocument={buildUpdatedPackPdf ? () => buildUpdatedPackPdf() : undefined}
              selectedMonthLabel={settings.monthName}
              singleTitle="ระเบียบและตารางอัตราวงเงินกู้และงวดการชำระคืน"
              singleFileName={`loan-rules-${settings.fiscalYear}`}
            />
          </div>
        </div>

        {/* Live A4 PDF-Style Official Loan Regulation Sheet */}
        <PdfSheetFrame
          outerRef={pdfSheet.outerRef}
          innerRef={pdfSheet.innerRef}
          scale={pdfSheet.scale}
          innerHeight={pdfSheet.innerHeight}
          isExpanded={pdfSheet.isExpanded}
        >
          <div className="text-center font-bold mb-5 text-black leading-snug">
            <p className="text-[20px]">ระเบียบและตารางอัตราวงเงินกู้และงวดการชำระคืน</p>
            <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
            <p className="text-[16px] mt-0.5 font-semibold">ประจำปีงบประมาณ {settings.fiscalYear}</p>
          </div>

          {(filterType === "all" || filterType === "normal") &&
            renderPdfTable(normalRules, "1. อัตราวงเงินกู้สามัญ")}
          {(filterType === "all" || filterType === "emergency") &&
            renderPdfTable(emergencyRules, filterType === "all" ? "2. อัตราวงเงินกู้ฉุกเฉิน" : "อัตราวงเงินกู้ฉุกเฉิน")}

          <div className="mt-4 pt-3 border-t border-black/30 text-[13px] text-black leading-relaxed">
            <p className="font-bold">หมายเหตุ:</p>
            <p>1. ช่วงหุ้นสะสมที่ระบุว่า "ขึ้นไป" หมายถึงตั้งแต่ยอดหุ้นขั้นต่ำดังกล่าวเป็นต้นไป</p>
            <p>2. วงเงินกู้ที่ระบุว่า "เท่ากับมูลค่าหุ้น" ให้คำนวณสูงสุดไม่เกินยอดทุนเรือนหุ้นสะสมปัจจุบันของสมาชิก</p>
          </div>
        </PdfSheetFrame>
      </div>

      {/* Floating Edit FAB matching IncomeExpense */}
      {!isReadOnly && (
        <button
          type="button"
          onClick={() => setIsEditorOpen(true)}
          title="แก้ไขหรือเพิ่มอัตราการกู้เงิน"
          className="fixed bottom-6 right-5 md:bottom-8 md:right-8 bg-[#00b074] hover:bg-[#009662] text-white w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-lg hover:scale-105 transition-transform z-[75] print:hidden"
        >
          <Plus size={22} />
        </button>
      )}

      {/* Real-time Editor Modal */}
      {isEditorOpen && !isReadOnly && (
        <div className="fixed inset-0 z-[80] bg-zinc-950/55 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-3xl max-h-[92dvh] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Edit3 size={17} className="text-[#00b074]" />
                <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50">
                  แก้ไขระเบียบอัตราการกู้เงิน (อัปเดตทันที)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                aria-label="ปิดหน้าต่างแก้ไข"
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-5">
              {renderEditSection("normal", "1. อัตราเงินกู้สามัญ")}
              <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4">
                {renderEditSection("emergency", "2. อัตราเงินกู้ฉุกเฉิน")}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="w-full sm:w-auto px-6 min-h-[40px] rounded-xl bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Save size={15} />
                <span>เสร็จสิ้น</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
