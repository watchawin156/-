import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pdf } from "@react-pdf/renderer";
import { Printer, Loader2, FileText, Layers, CheckCircle2 } from "lucide-react";

export type PrintPackMode = "single" | "meeting" | "updated";

export interface HoldPrintButtonProps {
  getSingleDocument: () => React.ReactElement;
  getMeetingPackDocument?: () => React.ReactElement;
  getUpdatedPackDocument?: () => React.ReactElement;
  /** Legacy compatibility fallback */
  getAllMonthDocument?: () => React.ReactElement;
  singleTitle?: string;
  allMonthTitle?: string;
  singleFileName?: string;
  allMonthFileName?: string;
  selectedMonthLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function HoldPrintButton({
  getSingleDocument,
  getMeetingPackDocument,
  getUpdatedPackDocument,
  getAllMonthDocument,
  singleTitle = "เอกสารหน้านี้",
  selectedMonthLabel = "",
  disabled = false,
  className = "",
}: HoldPrintButtonProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingMode, setGeneratingMode] = useState<PrintPackMode | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 56, right: 12 });

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const isGeneratingRef = useRef(false);

  const updateMenuPosition = () => {
    if (!buttonRef.current || typeof window === "undefined") return;
    const rect = buttonRef.current.getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - rect.right);
    const top = Math.min(window.innerHeight - 240, rect.bottom + 8);
    setMenuPos({ top: Math.max(8, top), right });
  };

  useEffect(() => {
    if (!isMenuOpen) return;
    updateMenuPosition();
    const handleResizeOrScroll = () => updateMenuPosition();
    window.addEventListener("resize", handleResizeOrScroll);
    window.addEventListener("scroll", handleResizeOrScroll, true);
    return () => {
      window.removeEventListener("resize", handleResizeOrScroll);
      window.removeEventListener("scroll", handleResizeOrScroll, true);
    };
  }, [isMenuOpen]);

  const generateAndOpenBlobPdf = async (mode: PrintPackMode) => {
    if (isGeneratingRef.current) return;
    isGeneratingRef.current = true;
    setIsMenuOpen(false);

    // Open the tab synchronously during user click so browsers never block or blank the async blob PDF
    let preOpenedTab: Window | null = null;
    try {
      preOpenedTab = window.open("", "_blank");
      if (preOpenedTab && preOpenedTab.document) {
        preOpenedTab.document.open();
        preOpenedTab.document.write(
          `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>กำลังสร้างเอกสาร PDF...</title><style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;background:#f4f4f5;color:#18181b;}div{text-align:center;font-size:15px;font-weight:600;}</style></head><body><div>กำลังสร้างไฟล์ PDF กรุณารอสักครู่...</div></body></html>`
        );
        preOpenedTab.document.close();
      }
    } catch {
      preOpenedTab = null;
    }

    try {
      setErrorMsg(null);
      setIsGenerating(true);
      setGeneratingMode(mode);

      let docElement: React.ReactElement;
      if (mode === "single") {
        docElement = getSingleDocument();
      } else if (mode === "meeting") {
        if (getMeetingPackDocument) {
          docElement = getMeetingPackDocument();
        } else if (getAllMonthDocument) {
          docElement = getAllMonthDocument();
        } else {
          docElement = getSingleDocument();
        }
      } else {
        if (getUpdatedPackDocument) {
          docElement = getUpdatedPackDocument();
        } else if (getAllMonthDocument) {
          docElement = getAllMonthDocument();
        } else {
          docElement = getSingleDocument();
        }
      }

      const blob = await pdf(docElement as React.ReactElement<any>).toBlob();
      const pdfBlob = new Blob([blob], { type: "application/pdf" });
      const url = URL.createObjectURL(pdfBlob);

      if (preOpenedTab && !preOpenedTab.closed) {
        preOpenedTab.location.replace(url);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke errors
        }
      }, 10 * 60 * 1000);
    } catch (err) {
      console.error("Failed to generate Blob PDF:", err);
      if (preOpenedTab && !preOpenedTab.closed) {
        try {
          preOpenedTab.close();
        } catch {
          // ignore
        }
      }
      setErrorMsg("ไม่สามารถสร้างไฟล์ PDF ได้ กรุณาลองใหม่");
      setTimeout(() => setErrorMsg(null), 4000);
    } finally {
      isGeneratingRef.current = false;
      setIsGenerating(false);
      setGeneratingMode(null);
    }
  };

  const monthBadge = selectedMonthLabel ? ` (${selectedMonthLabel})` : "";

  return (
    <div className="relative inline-flex items-center shrink-0 print:hidden">
      {errorMsg && (
        <div className="pointer-events-none absolute bottom-full right-0 mb-2 z-[120] whitespace-nowrap rounded-xl bg-rose-600 text-white px-2.5 py-1.5 text-base font-bold shadow-lg">
          {errorMsg}
        </div>
      )}

      <button
        ref={buttonRef}
        type="button"
        disabled={disabled || isGenerating}
        onClick={() => {
          if (disabled || isGeneratingRef.current) return;
          setIsMenuOpen((prev) => !prev);
        }}
        aria-label="เปิดเมนูพิมพ์เอกสาร PDF 3 ชุด"
        title="เลือกพิมพ์เอกสาร PDF (เฉพาะหน้านี้ / ชุดประชุมแจ้งยอด / ชุดสรุปเล่มอัพเดท)"
        className={`relative select-none flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-white transition-colors rounded-xl shrink-0 disabled:opacity-60 active:scale-95 ${className}`}
      >
        {isGenerating ? (
          <Loader2 size={16} className="animate-spin text-emerald-300" />
        ) : (
          <Printer size={16} />
        )}
      </button>

      {isMenuOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[130] bg-black/20 backdrop-blur-[1px]"
              onClick={() => setIsMenuOpen(false)}
            />
            <div
              style={{ top: `${menuPos.top}px`, right: `${menuPos.right}px` }}
              className="fixed z-[135] w-80 sm:w-[400px] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-2.5 space-y-1.5 animate-in fade-in zoom-in-95 duration-150"
            >
              <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-base font-bold text-zinc-600 dark:text-zinc-300">
                  เลือกชุดเอกสาร PDF ที่ต้องการพิมพ์{monthBadge}
                </span>
              </div>

              {/* Option 1: Print Single Page */}
              <button
                type="button"
                onClick={() => void generateAndOpenBlobPdf("single")}
                className="w-full text-left flex items-start gap-3 p-3 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors group"
              >
                <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-zinc-700 flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                  <FileText size={17} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    1. พิมพ์เฉพาะหน้านี้
                  </div>
                  <div className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {singleTitle}
                  </div>
                </div>
              </button>

              {/* Option 2: Print Monthly Meeting Notification Pack */}
              <button
                type="button"
                onClick={() => void generateAndOpenBlobPdf("meeting")}
                className="w-full text-left flex items-start gap-3 p-3 rounded-xl hover:bg-emerald-50/80 dark:hover:bg-emerald-950/30 transition-colors group"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00b074] dark:text-emerald-400 group-hover:bg-[#00b074] group-hover:text-white flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                  <Layers size={17} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    2. พิมพ์ชุดประชุมแจ้งยอด{monthBadge}
                  </div>
                  <div className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
                    รวม 3 ใบ: ใบเรียกเก็บตั้งต้น + ใบสรุปหุ้นตั้งต้น + ใบรายรับ-รายจ่าย
                  </div>
                </div>
              </button>

              {/* Option 3: Print Updated Final Book Summary Pack */}
              <button
                type="button"
                onClick={() => void generateAndOpenBlobPdf("updated")}
                className="w-full text-left flex items-start gap-3 p-3 rounded-xl hover:bg-blue-50/80 dark:hover:bg-blue-950/30 transition-colors group"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                  <CheckCircle2 size={17} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    3. พิมพ์ชุดสรุปเล่ม (อัพเดท){monthBadge}
                  </div>
                  <div className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
                    รวม 2 ใบ: ใบสรุปหุ้น (อัพเดทจ่ายจริง) + ใบเรียกเก็บ (อัพเดทจ่ายจริง)
                  </div>
                </div>
              </button>
            </div>
          </>,
          document.body
        )}

      {isGenerating &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[140] bg-zinc-900/95 text-white px-4 py-2.5 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-center gap-2 text-xs font-bold whitespace-nowrap">
            <Loader2 size={15} className="animate-spin text-emerald-400" />
            <span>
              {generatingMode === "meeting"
                ? "กำลังสร้าง PDF ชุดประชุมแจ้งยอด (3 ใบ)..."
                : generatingMode === "updated"
                  ? "กำลังสร้าง PDF ชุดสรุปเล่มอัพเดท (2 ใบ)..."
                  : "กำลังสร้างไฟล์ PDF หน้านี้..."}
            </span>
          </div>,
          document.body
        )}
    </div>
  );
}
