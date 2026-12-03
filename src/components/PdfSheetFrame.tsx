import React, { useEffect, useRef, useState } from "react";
import { AppSettings } from "../types";

export function usePdfSheetScale(deps: unknown[] = [], minWidth: number = 794) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [innerHeight, setInnerHeight] = useState<number | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const updateScale = () => {
      const outer = outerRef.current;
      const inner = innerRef.current;
      if (!outer || !inner) return;
      const availWidth = outer.clientWidth;
      if (!availWidth) return;
      const contentWidth = Math.max(inner.scrollWidth || minWidth, minWidth);
      const nextScale = availWidth < contentWidth ? Math.min(1, availWidth / contentWidth) : 1;
      setScale(nextScale);
      setInnerHeight(inner.offsetHeight || null);
    };

    updateScale();
    const raf = requestAnimationFrame(updateScale);
    const timer = window.setTimeout(updateScale, 120);

    const observer = new ResizeObserver(updateScale);
    if (outerRef.current) observer.observe(outerRef.current);
    if (innerRef.current) observer.observe(innerRef.current);
    window.addEventListener("resize", updateScale);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("resize", updateScale);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minWidth, isExpanded, ...deps]);

  return {
    outerRef,
    innerRef,
    scale,
    innerHeight,
    isExpanded,
    setIsExpanded,
    toggleExpanded: () => setIsExpanded((prev) => !prev),
  };
}

interface PdfSheetFrameProps {
  outerRef: React.RefObject<HTMLDivElement | null>;
  innerRef: React.RefObject<HTMLDivElement | null>;
  scale: number;
  innerHeight: number | null;
  isExpanded: boolean;
  sheetWidthClass?: string;
  children: React.ReactNode;
}

export function PdfSheetFrame({
  outerRef,
  innerRef,
  scale,
  innerHeight,
  isExpanded,
  sheetWidthClass = "w-[794px] min-w-[794px]",
  children,
}: PdfSheetFrameProps) {
  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm overflow-hidden flex flex-col print:border-none print:shadow-none print:rounded-none">
      <div className="p-2.5 sm:p-6 w-full bg-zinc-100/70 dark:bg-zinc-950/50 print:p-0 print:bg-white">
        <div
          ref={outerRef}
          className={`w-full ${isExpanded || scale >= 1 ? "overflow-x-auto" : "overflow-hidden"} print:overflow-visible`}
          style={
            !isExpanded && scale < 1 && innerHeight
              ? { height: `${Math.ceil(innerHeight * scale) + 4}px` }
              : undefined
          }
        >
          <div
            ref={innerRef}
            className={`flex flex-col ${sheetWidthClass} bg-white text-black px-8 py-9 border border-zinc-200/90 shadow-sm print:border-none print:shadow-none print:w-full print:min-w-0 print:px-4 print:py-4 ${
              scale >= 1 ? "mx-auto" : ""
            }`}
            style={
              !isExpanded && scale < 1
                ? {
                    transform: `scale(${scale})`,
                    transformOrigin: "top left",
                  }
                : undefined
            }
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

interface PdfSignatureBlockProps {
  settings?: AppSettings;
  showNames?: boolean;
}

export function PdfSignatureBlock({ settings, showNames = false }: PdfSignatureBlockProps) {
  const presidentLabel = settings?.presidentLabel || "ประธาน";
  const treasurerLabel = settings?.treasurerLabel || "เหรัญญิก";
  const secretaryLabel = settings?.secretaryLabel || "เลขานุการ";
  const auditor1Label = settings?.auditor1Label || "ผู้ตรวจ";
  const auditor2Label = settings?.auditor2Label || "ผู้ตรวจ";

  return (
    <div className="mt-8 mb-4 text-[15px] text-black space-y-6">
      <div className="flex flex-col items-center">
        <span>ลงชื่อ........................................................{presidentLabel}</span>
        {showNames && settings?.presidentName && (
          <span className="mt-0.5 text-[14px]">({settings.presidentName})</span>
        )}
      </div>
      <div className="flex justify-between px-8 gap-4">
        <div className="flex flex-col items-center">
          <span>ลงชื่อ..............................................{treasurerLabel}</span>
          {showNames && settings?.treasurerName && (
            <span className="mt-0.5 text-[14px]">({settings.treasurerName})</span>
          )}
        </div>
        <div className="flex flex-col items-center">
          <span>ลงชื่อ..........................................{secretaryLabel}</span>
          {showNames && settings?.secretaryName && (
            <span className="mt-0.5 text-[14px]">({settings.secretaryName})</span>
          )}
        </div>
      </div>
      <div className="flex justify-between px-8 gap-4">
        <div className="flex flex-col items-center">
          <span>ลงชื่อ................................................{auditor1Label}</span>
          {showNames && settings?.auditor1Name && (
            <span className="mt-0.5 text-[14px]">({settings.auditor1Name})</span>
          )}
        </div>
        <div className="flex flex-col items-center">
          <span>ลงชื่อ................................................{auditor2Label}</span>
          {showNames && settings?.auditor2Name && (
            <span className="mt-0.5 text-[14px]">({settings.auditor2Name})</span>
          )}
        </div>
      </div>
    </div>
  );
}
