import React, { useEffect, useRef, useState } from "react";
import { AppSettings, AuditLog } from "../types";
import { formatThaiDateTime } from "../utils";
import { History as HistoryIcon, Search, ArrowUpDown, X } from "lucide-react";
import { PdfSheetFrame, usePdfSheetScale } from "./PdfSheetFrame";
import { HoldPrintButton } from "./HoldPrintButton";
import { CustomSelect } from "./CustomSelect";
import { PDFHistoryDocument } from "./PDF";

interface HistoryProps {
  logs: AuditLog[];
  settings?: AppSettings;
  embedded?: boolean;
  onClose?: () => void;
  buildAllMonthPdf?: (monthOverride?: string) => React.ReactElement;
  buildMeetingPackPdf?: (monthOverride?: string) => React.ReactElement;
  buildUpdatedPackPdf?: (monthOverride?: string) => React.ReactElement;
}

export default function History({
  logs,
  settings,
  embedded = false,
  onClose,
  buildAllMonthPdf,
  buildMeetingPackPdf,
  buildUpdatedPackPdf,
}: HistoryProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [timeOrder, setTimeOrder] = useState<"newToOld" | "oldToNew">("newToOld");
  const [showAllLogs, setShowAllLogs] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const openSearch = () => {
    setIsSearchOpen(true);
  };

  const closeSearch = () => {
    setSearchTerm("");
    setIsSearchOpen(false);
  };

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

  const formatActionLabel = (action: string) => {
    if (action === "UPDATE_DIVIDEND_SETTINGS") return "แก้ไขปันผล";
    if (action === "DEDUCT_DIVIDEND") return "ยกยอดปีงบ";
    return action;
  };

  const filteredLogs = React.useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (log) =>
        log.action.toLowerCase().includes(q) ||
        formatActionLabel(log.action).toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        formatThaiDateTime(log.timestamp).toLowerCase().includes(q)
    );
  }, [logs, searchTerm]);

  const sortedLogs = React.useMemo(() => {
    const result = [...filteredLogs];
    result.sort((a, b) => {
      const dateA = new Date(a.timestamp).getTime();
      const dateB = new Date(b.timestamp).getTime();
      const comparison = dateA - dateB;
      return timeOrder === "newToOld" ? -comparison : comparison;
    });
    if (!showAllLogs && !searchTerm.trim()) {
      return result.slice(0, 13);
    }
    return result;
  }, [filteredLogs, timeOrder, showAllLogs, searchTerm]);

  const pdfSheet = usePdfSheetScale([sortedLogs.length, timeOrder, searchTerm, showAllLogs], 794);

  return (
    <div className={embedded ? "flex flex-col h-full" : "space-y-3 sm:space-y-5 pb-16 sm:pb-0"}>
      {/* Unified Top Header Bar */}
      <div
        className={
          embedded
            ? "h-[56px] bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 print:hidden"
            : "flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3 sm:pb-4 print:hidden"
        }
      >
        <div className="flex items-center gap-2 min-w-0">
          <HistoryIcon className="text-[#00b074] shrink-0" size={20} />
          <h1 className="text-base sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
            ประวัติการแก้ไขข้อมูล
          </h1>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!(isSearchOpen || searchTerm) && (
            <button
              type="button"
              onClick={openSearch}
              aria-label="ค้นหาประวัติ"
              title="ค้นหาประวัติ"
              className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-[#00b074] hover:text-[#00b074] transition-colors shrink-0 cursor-pointer"
            >
              <Search size={16} />
            </button>
          )}
          <HoldPrintButton
            getSingleDocument={() => <PDFHistoryDocument logs={sortedLogs} settings={settings} />}
            getMeetingPackDocument={
              buildMeetingPackPdf
                ? () => buildMeetingPackPdf()
                : buildAllMonthPdf
                ? () => buildAllMonthPdf()
                : undefined
            }
            getUpdatedPackDocument={buildUpdatedPackPdf ? () => buildUpdatedPackPdf() : undefined}
            selectedMonthLabel={settings?.monthName}
            singleTitle="ทะเบียนประวัติการแก้ไขข้อมูลระบบ"
            singleFileName={`history-${settings?.fiscalYear || "log"}`}
          />
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างประวัติ"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shrink-0"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className={embedded ? "flex-1 overflow-y-auto p-3 sm:p-6 space-y-3 sm:space-y-4" : "space-y-3 sm:space-y-4"}>
        {/* Single-Row Toolbar — Sort & Count (ล่าสุดก่อน 13 รายการ) */}
        <div className="flex flex-row justify-between items-center gap-1.5 sm:gap-2 print:hidden">
          {isSearchOpen || searchTerm ? (
            <div ref={searchContainerRef} className="relative flex-1 min-w-0 flex items-center">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#00b074] pointer-events-none" size={15} />
              <input
                ref={searchInputRef}
                autoFocus
                type="text"
                placeholder="ค้นหาการกระทำ, รายละเอียด, วันที่..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-10 pl-8 pr-8 rounded-xl text-base border border-[#00b074]/50 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={closeSearch}
                aria-label="ปิดการค้นหา"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X size={15} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <div className="shrink-0">
                <CustomSelect
                  value={timeOrder}
                  onChange={(val) => setTimeOrder(val as "newToOld" | "oldToNew")}
                  ariaLabel="เรียงตามเวลา"
                  leftIcon={<ArrowUpDown size={15} className="text-[#009b77]" />}
                  optionIcon={<ArrowUpDown size={15} />}
                  options={[
                    { value: "newToOld", label: "ล่าสุดก่อน" },
                    { value: "oldToNew", label: "เก่าก่อน" },
                  ]}
                  triggerClassName="bg-white dark:bg-zinc-900 px-3 h-10 rounded-xl border border-zinc-200 dark:border-zinc-700 flex items-center justify-between gap-2 text-base font-bold text-zinc-800 dark:text-zinc-200 hover:border-[#009b77]/60 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 cursor-pointer"
                />
              </div>
              <span className="text-base text-zinc-600 dark:text-zinc-400 font-semibold tabular-nums truncate">
                {sortedLogs.length} รายการ
              </span>
              {filteredLogs.length > 13 && (
                <button
                  type="button"
                  onClick={() => setShowAllLogs((v) => !v)}
                  className="text-base font-bold text-[#00b074] hover:underline cursor-pointer"
                >
                  {showAllLogs ? "ย่อ 13 รายการล่าสุด" : `ดูทั้งหมด (${filteredLogs.length})`}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Live A4 PDF Document Sheet */}
        <PdfSheetFrame
          outerRef={pdfSheet.outerRef}
          innerRef={pdfSheet.innerRef}
          scale={pdfSheet.scale}
          innerHeight={pdfSheet.innerHeight}
          isExpanded={pdfSheet.isExpanded}
        >
          <div className="text-center font-bold mb-5 text-black leading-snug">
            <p className="text-[20px]">ทะเบียนประวัติการแก้ไขข้อมูลระบบ</p>
            <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
            <p className="text-[16px] mt-0.5 font-semibold">
              {settings?.fiscalYear ? `ประจำปีงบประมาณ ${settings.fiscalYear} · ` : ""}
              จำนวน {sortedLogs.length.toLocaleString("th-TH")} รายการ
            </p>
          </div>

          <table className="w-full table-fixed border-collapse border border-black text-[14px] text-black tabular-nums">
            <thead>
              <tr>
                <th className="border border-black py-2 px-1.5 text-center font-bold w-[7%]">ที่</th>
                <th className="border border-black py-2 px-2 text-center font-bold w-[23%]">วัน-เวลา</th>
                <th className="border border-black py-2 px-2 text-center font-bold w-[16%]">การกระทำ</th>
                <th className="border border-black py-2 px-2.5 text-center font-bold w-[54%]">รายละเอียดการทำรายการ</th>
              </tr>
            </thead>
            <tbody>
              {sortedLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="border border-black py-8 text-center">
                    ไม่มีประวัติการทำรายการตามตัวกรอง
                  </td>
                </tr>
              ) : (
                sortedLogs.map((log, idx) => (
                  <tr key={log.id}>
                    <td className="border border-black py-1.5 px-1.5 text-center">{idx + 1}</td>
                    <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap">
                      {formatThaiDateTime(log.timestamp)}
                    </td>
                    <td className="border border-black py-1.5 px-2 text-center font-bold break-words overflow-hidden">
                      {formatActionLabel(log.action)}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-left break-words">
                      {log.details}
                    </td>
                  </tr>
                ))
              )}

              {Array.from({ length: Math.max(0, 12 - sortedLogs.length) }).map((_, idx) => (
                <tr key={`hist-empty-${idx}`}>
                  <td className="border border-black py-1.5 px-1.5 text-transparent select-none">.</td>
                  <td className="border border-black py-1.5 px-2"></td>
                  <td className="border border-black py-1.5 px-2"></td>
                  <td className="border border-black py-1.5 px-2.5"></td>
                </tr>
              ))}

              <tr className="font-bold">
                <td colSpan={3} className="border border-black py-2 px-3 text-center">
                  รวมจำนวนรายการบันทึกทั้งสิ้น
                </td>
                <td className="border border-black py-2 px-3 text-right">
                  {sortedLogs.length.toLocaleString("th-TH")} รายการ
                </td>
              </tr>
            </tbody>
          </table>
        </PdfSheetFrame>
      </div>
    </div>
  );
}
