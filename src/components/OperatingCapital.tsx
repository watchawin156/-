import React, { useState, useEffect, useRef } from "react";
import { OperatingTransaction, AppSettings } from "../types";
import { formatNum, formatThaiDate, thaiBahtText } from "../utils";
import { PDFOperatingSingleDocument, paginateOperatingTransactions } from "./PDF";
import { Plus, X, Coins } from "lucide-react";
import { ManualDateInput, getTodayManualThaiDate } from "./ManualDateInput";
import type { HeaderPrintConfig } from "../App";
import { PdfSheetFrame, PdfSignatureBlock, usePdfSheetScale } from "./PdfSheetFrame";

interface OperatingCapitalProps {
  op2567p1: OperatingTransaction[];
  setOp2567p1: (tx: OperatingTransaction[]) => void;
  op2567p2: OperatingTransaction[];
  setOp2567p2: (tx: OperatingTransaction[]) => void;
  op2565: OperatingTransaction[];
  setOp2565: (tx: OperatingTransaction[]) => void;
  settings: AppSettings;
  logAction: (action: string, details: string) => void;
  buildAllMonthPdf?: (monthOverride?: string) => React.ReactElement;
  buildMeetingPackPdf?: (monthOverride?: string) => React.ReactElement;
  buildUpdatedPackPdf?: (monthOverride?: string) => React.ReactElement;
  registerHeaderPrint?: (config: HeaderPrintConfig | null) => void;
}

export default function OperatingCapital({
  op2567p1,
  setOp2567p1,
  op2567p2,
  setOp2567p2,
  op2565,
  setOp2565,
  settings,
  logAction,
  buildAllMonthPdf,
  buildMeetingPackPdf,
  buildUpdatedPackPdf,
  registerHeaderPrint,
}: OperatingCapitalProps) {
  const [isClient, setIsClient] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [lastAddedDesc, setLastAddedDesc] = useState<string | null>(null);

  const [newDate, setNewDate] = useState(() => getTodayManualThaiDate());
  const [newDesc, setNewDesc] = useState("");
  const [newAmount, setNewAmount] = useState<number>(0);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const allTransactions = React.useMemo(() => {
    const filterZeros = (txs: OperatingTransaction[], isFirstPage = false) => {
      return txs.filter(tx => {
        if (isFirstPage && tx.id === 1) return true;
        if (tx.income !== 0 || tx.expense !== 0) return true;
        return false;
      });
    };

    const combined = [
      ...filterZeros(op2567p1, true),
      ...filterZeros(op2567p2, false).filter(t => t.id !== 1 && (!t.description || !t.description.includes("ยอดยกมา"))),
      ...filterZeros(op2565, false).filter(t => t.id !== 1 && (!t.description || !t.description.includes("ยอดยกมา")))
    ];

    let bal = 0;
    return combined.map((tx, idx) => {
      if (idx === 0) bal = tx.income;
      else bal = bal + tx.income - tx.expense;
      return { ...tx, id: idx + 1, balance: bal };
    });
  }, [op2567p1, op2567p2, op2565]);

  const displayedTotalIncome = allTransactions.reduce((sum, t) => sum + t.income, 0);
  const displayedTotalExpense = allTransactions.reduce((sum, t) => sum + t.expense, 0);
  const displayedFinalBalance =
    allTransactions[allTransactions.length - 1]?.balance || 0;

  const paginatedOperatingPages = React.useMemo(
    () => paginateOperatingTransactions(allTransactions, 20),
    [allTransactions]
  );

  const pdfSheet = usePdfSheetScale([allTransactions.length, paginatedOperatingPages.length], 794);

  const handleAddNewRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;

    const amount = Number(newAmount);
    let income = 0;
    let expense = 0;

    if (newDesc && newDesc.includes("รับ")) {
      income = amount;
    } else {
      expense = amount;
    }

    const formattedDate = formatThaiDate(newDate);

    const newTx: OperatingTransaction = {
      id: Math.max(...op2567p1.map((t) => t.id), 0) + 1,
      date: formattedDate || newDate,
      description: newDesc,
      income: income,
      expense: expense,
    };

    setOp2567p1([...op2567p1, newTx]);
    setLastAddedDesc(`${newTx.date}|${newTx.description}`);
    setTimeout(() => setLastAddedDesc(null), 2600);
    logAction("เพิ่ม", `เพิ่มรายการบัญชีทุนดำเนินการ: ${newDesc} (รับ ${income}, จ่าย ${expense})`);

    setNewDate(() => {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, "0");
      const day = String(today.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    });
    setNewDesc("");
    setNewAmount(0);
    setIsAddModalOpen(false);
  };

  const targetMonthForPack = settings.monthName;

  const printRef = useRef({
    allTransactions,
    settings,
    targetMonthForPack,
    buildMeetingPackPdf,
    buildAllMonthPdf,
    buildUpdatedPackPdf,
  });
  printRef.current = {
    allTransactions,
    settings,
    targetMonthForPack,
    buildMeetingPackPdf,
    buildAllMonthPdf,
    buildUpdatedPackPdf,
  };

  useEffect(() => {
    if (!registerHeaderPrint) return;
    registerHeaderPrint({
      getSingleDocument: () => (
        <PDFOperatingSingleDocument
          transactions={printRef.current.allTransactions}
          settings={printRef.current.settings}
          selectedMonth="ทั้งหมด"
        />
      ),
      getMeetingPackDocument: printRef.current.buildMeetingPackPdf
        ? () => printRef.current.buildMeetingPackPdf!(printRef.current.targetMonthForPack)
        : printRef.current.buildAllMonthPdf
        ? () => printRef.current.buildAllMonthPdf!(printRef.current.targetMonthForPack)
        : undefined,
      getUpdatedPackDocument: printRef.current.buildUpdatedPackPdf
        ? () => printRef.current.buildUpdatedPackPdf!(printRef.current.targetMonthForPack)
        : undefined,
      selectedMonthLabel: targetMonthForPack,
      singleTitle: `บัญชีทุนดำเนินการ ประจำปีงบประมาณ ${settings.fiscalYear}`,
      singleFileName: `operating-capital-${settings.fiscalYear}`,
    });
  }, [registerHeaderPrint, targetMonthForPack, settings.fiscalYear]);

  useEffect(() => {
    if (!registerHeaderPrint) return;
    return () => registerHeaderPrint(null);
  }, [registerHeaderPrint]);

  return (
    <div className="space-y-3 sm:space-y-5 pb-20 sm:pb-6" id="operating-capital-ledgers">
      {/* Live A4 PDF-Style Accounting Sheet (Paginated) */}
      <PdfSheetFrame
        outerRef={pdfSheet.outerRef}
        innerRef={pdfSheet.innerRef}
        scale={pdfSheet.scale}
        innerHeight={pdfSheet.innerHeight}
        isExpanded={pdfSheet.isExpanded}
      >
        <div className="space-y-8">
          {paginatedOperatingPages.map((pg) => (
            <div key={pg.pageNumber} className={pg.pageNumber > 1 ? "pt-8 border-t-2 border-dashed border-zinc-300" : ""}>
              <div className="text-center font-bold mb-5 text-black leading-snug">
                <p className="text-[20px]">บัญชีแสดงรายรับ-รายจ่ายเงินทุนดำเนินการ</p>
                <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
                <p className="text-[16px] mt-0.5 font-semibold">
                  ประจำปีงบประมาณ {settings.fiscalYear}
                  {pg.totalPages > 1 ? ` (หน้าที่ ${pg.pageNumber}/${pg.totalPages})` : ""}
                </p>
              </div>

              <table className="w-full table-fixed border-collapse border border-black text-[15px] text-black tabular-nums">
                <thead>
                  <tr>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[15%]">วันที่</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[45%]">รายการ</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[13%]">รายรับ</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[13%]">รายจ่าย</th>
                    <th className="border border-black py-2 px-2 text-center font-bold w-[14%]">คงเหลือ</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.carryInBalance !== null && (
                    <tr className="font-bold bg-zinc-50/70">
                      <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap">-</td>
                      <td className="border border-black py-1.5 px-2.5 text-left">
                        ยอดยกมาจากหน้า {pg.pageNumber - 1}
                      </td>
                      <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                        {pg.carryInIncome > 0 ? formatNum(pg.carryInIncome) : "-"}
                      </td>
                      <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                        {pg.carryInExpense > 0 ? formatNum(pg.carryInExpense) : "-"}
                      </td>
                      <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                        {formatNum(pg.carryInBalance)}
                      </td>
                    </tr>
                  )}

                  {pg.rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="border border-black py-8 text-center">
                        ไม่มีรายการในบัญชีทุนดำเนินการ
                      </td>
                    </tr>
                  ) : (
                    pg.rows.map((tx) => {
                      if (tx.isSeparator) {
                        return (
                          <tr key={tx.id} className="bg-zinc-50/40">
                            <td className="border border-black py-1.5 px-2 text-center text-transparent select-none">.</td>
                            <td className="border border-black py-1.5 px-2.5"></td>
                            <td className="border border-black py-1.5 px-2"></td>
                            <td className="border border-black py-1.5 px-2"></td>
                            <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                              {formatNum(tx.balance)}
                            </td>
                          </tr>
                        );
                      }
                      const isNew = lastAddedDesc !== null && `${tx.date}|${tx.description}` === lastAddedDesc;
                      return (
                        <tr
                          key={tx.id}
                          className={`transition-colors duration-700 ${isNew ? "bg-emerald-100/80" : ""}`}
                        >
                          <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap">
                            {tx.displayDate || ""}
                          </td>
                          <td className="border border-black py-1.5 px-2.5 text-left">
                            {tx.description}
                          </td>
                          <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                            {tx.income > 0 ? formatNum(tx.income) : ""}
                          </td>
                          <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                            {tx.expense > 0 ? formatNum(tx.expense) : ""}
                          </td>
                          <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                            {formatNum(tx.balance)}
                          </td>
                        </tr>
                      );
                    })
                  )}

                  {pg.isLastPage &&
                    Array.from({ length: Math.max(0, 14 - pg.rows.length - (pg.carryInBalance !== null ? 1 : 0)) }).map((_, idx) => (
                      <tr key={`op-empty-${pg.pageNumber}-${idx}`}>
                        <td className="border border-black py-1.5 px-2 text-transparent select-none">.</td>
                        <td className="border border-black py-1.5 px-2.5"></td>
                        <td className="border border-black py-1.5 px-2"></td>
                        <td className="border border-black py-1.5 px-2"></td>
                        <td className="border border-black py-1.5 px-2"></td>
                      </tr>
                    ))}

                  {pg.isLastPage ? (
                    <>
                      <tr className="font-bold">
                        <td colSpan={2} className="border border-black py-2 px-3 text-center">รวมทั้งสิ้น</td>
                        <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                          {formatNum(pg.pageCumIncome)}
                        </td>
                        <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                          {formatNum(pg.pageCumExpense)}
                        </td>
                        <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                          {formatNum(pg.pageEndBalance)}
                        </td>
                      </tr>

                      <tr className="font-bold">
                        <td colSpan={2} className="border border-black py-2 px-3 text-center">ยอดยกไป (ตัวอักษร)</td>
                        <td colSpan={3} className="border border-black py-2 px-3 text-center">
                          {thaiBahtText(pg.pageEndBalance)}
                        </td>
                      </tr>
                    </>
                  ) : (
                    <tr className="font-bold bg-zinc-50/70">
                      <td colSpan={2} className="border border-black py-2 px-3 text-center">
                        ยอดยกไปหน้า {pg.pageNumber + 1}
                      </td>
                      <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                        {formatNum(pg.pageCumIncome)}
                      </td>
                      <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                        {formatNum(pg.pageCumExpense)}
                      </td>
                      <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                        {formatNum(pg.pageEndBalance)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {pg.isLastPage && <PdfSignatureBlock settings={settings} />}
            </div>
          ))}
        </div>
      </PdfSheetFrame>

      {/* Modal for adding operating transaction */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
            <button
              onClick={() => setIsAddModalOpen(false)}
              aria-label="ปิด"
              className="absolute top-5 right-5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              <X size={20} />
            </button>

            <form onSubmit={handleAddNewRow} className="space-y-4">
              <div className="flex items-center gap-3 pb-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#00b074] flex items-center justify-center shrink-0">
                  <Plus size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-xl">เพิ่มรายการทุนดำเนินการ</h3>
                  <p className="text-base text-zinc-500 dark:text-zinc-400">กรอกข้อมูลรายรับหรือรายจ่ายทุนดำเนินการ</p>
                </div>
              </div>

              <div>
                <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">วันที่</label>
                <ManualDateInput
                  value={newDate}
                  onChange={(val) => setNewDate(val)}
                  required
                  placeholder="d/mm/yyyy"
                  ariaLabel="วันที่"
                  className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]/40 focus:border-[#00b074] font-bold"
                />
              </div>

              <div>
                <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">รายละเอียดรายการ</label>
                <input
                  type="text"
                  required
                  placeholder="เช่น รับดอกเบี้ย หรือ จ่ายค่าเบี้ยประชุม..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]/40 focus:border-[#00b074] font-medium"
                />

                <div className="mt-2.5 space-y-2 p-3.5 bg-zinc-50 dark:bg-zinc-800/40 rounded-2xl border border-zinc-200/70 dark:border-zinc-800">
                  <span className="block text-base font-bold text-[#00b074] dark:text-emerald-400">รายการด่วน</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { text: "รับเศษสตางค์ปัดขึ้น" },
                      { text: "จ่ายเศษสตางค์ปัดขึ้น" },
                      { text: "รับดอกเบี้ยเงินฝากธนาคาร" },
                      { text: "จ่ายค่าเบี้ยประชุมคณะกรรมการ" }
                    ].map((preset) => (
                      <button
                        key={preset.text}
                        type="button"
                        onClick={() => setNewDesc(preset.text)}
                        className={`px-3 py-1.5 rounded-xl text-base font-medium transition-colors cursor-pointer ${
                          newDesc === preset.text
                            ? "bg-[#009b77] text-white"
                            : "bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 border border-zinc-200/80 dark:border-zinc-700 hover:border-[#00b074]"
                        }`}
                      >
                        {preset.text}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-1.5">จำนวนเงิน (บาท)</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder="0"
                  value={newAmount || ""}
                  onChange={(e) => setNewAmount(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#00b074]/40 focus:border-[#00b074] tabular-nums font-bold"
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 bg-[#009b77] hover:bg-[#008565] cursor-pointer text-white font-bold text-base py-3.5 rounded-2xl shadow-sm transition-colors flex items-center justify-center gap-2"
              >
                <Plus size={18} />
                <span>บันทึกรายการทุน</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Floating Action Button positioned above mobile bottom nav */}
      <button
        onClick={() => setIsAddModalOpen(true)}
        className="fixed bottom-[76px] right-4 md:bottom-8 md:right-8 bg-[#00b074] hover:bg-[#009662] text-white w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-lg hover:scale-105 transition-transform z-40 focus:outline-none focus:ring-4 focus:ring-emerald-500/20 print:hidden"
        title="เพิ่มรายการทุนดำเนินการ"
      >
        <Plus size={22} />
      </button>
    </div>
  );
}
