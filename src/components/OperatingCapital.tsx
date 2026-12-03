import React, { useState, useEffect } from "react";
import { OperatingTransaction, AppSettings } from "../types";
import { formatNum, formatThaiDate, toIsoDateString, thaiBahtText } from "../utils";
import { PDFOperatingSingleDocument } from "./PDF";
import { HoldPrintButton } from "./HoldPrintButton";
import { Plus, X, Coins } from "lucide-react";
import { ThaiDatePicker } from "thaidatepicker-react";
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
}: OperatingCapitalProps) {
  const [isClient, setIsClient] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [lastAddedDesc, setLastAddedDesc] = useState<string | null>(null);

  const [newDate, setNewDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  });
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

  const pdfSheet = usePdfSheetScale([allTransactions.length], 794);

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

  return (
    <div className="space-y-3 sm:space-y-5 pb-20 sm:pb-6" id="operating-capital-ledgers">
      {/* Title & Actions Row */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3 sm:pb-4">
        <h1 className="text-base sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 flex items-center gap-2 min-w-0">
          <Coins className="text-[#00b074] shrink-0" size={20} />
          <span className="truncate">บัญชีทุนดำเนินการ</span>
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          {isClient && (
            <HoldPrintButton
              getSingleDocument={() => (
                <PDFOperatingSingleDocument
                  transactions={allTransactions}
                  settings={settings}
                  selectedMonth="ทั้งหมด"
                />
              )}
              getMeetingPackDocument={
                buildMeetingPackPdf
                  ? () => buildMeetingPackPdf(targetMonthForPack)
                  : buildAllMonthPdf
                  ? () => buildAllMonthPdf(targetMonthForPack)
                  : undefined
              }
              getUpdatedPackDocument={
                buildUpdatedPackPdf ? () => buildUpdatedPackPdf(targetMonthForPack) : undefined
              }
              selectedMonthLabel={targetMonthForPack}
              singleTitle={`บัญชีทุนดำเนินการ ประจำปีงบประมาณ ${settings.fiscalYear}`}
              singleFileName={`operating-capital-${settings.fiscalYear}`}
            />
          )}
        </div>
      </div>

      {/* Live A4 PDF-Style Accounting Sheet */}
      <PdfSheetFrame
        outerRef={pdfSheet.outerRef}
        innerRef={pdfSheet.innerRef}
        scale={pdfSheet.scale}
        innerHeight={pdfSheet.innerHeight}
        isExpanded={pdfSheet.isExpanded}
      >
        <div className="text-center font-bold mb-5 text-black leading-snug">
          <p className="text-[20px]">บัญชีแสดงรายรับ-รายจ่ายเงินทุนดำเนินการ</p>
          <p className="text-[18px] mt-0.5">สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</p>
          <p className="text-[16px] mt-0.5 font-semibold">
            ประจำปีงบประมาณ {settings.fiscalYear}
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
            {allTransactions.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-black py-8 text-center">
                  ไม่มีรายการในบัญชีทุนดำเนินการ
                </td>
              </tr>
            ) : (
              allTransactions.map((tx) => {
                const isNew = lastAddedDesc !== null && `${tx.date}|${tx.description}` === lastAddedDesc;
                return (
                  <tr
                    key={tx.id}
                    className={`transition-colors duration-700 ${isNew ? "bg-emerald-100/80" : ""}`}
                  >
                    <td className="border border-black py-1.5 px-2 text-center whitespace-nowrap">
                      {formatThaiDate(tx.date || tx.refDate) || ""}
                    </td>
                    <td className="border border-black py-1.5 px-2.5 text-left">
                      {tx.description}
                    </td>
                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap">
                      {tx.income > 0 ? formatNum(tx.income) : "-"}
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

            {Array.from({ length: Math.max(0, 14 - allTransactions.length) }).map((_, idx) => (
              <tr key={`op-empty-${idx}`}>
                <td className="border border-black py-1.5 px-2 text-transparent select-none">.</td>
                <td className="border border-black py-1.5 px-2.5"></td>
                <td className="border border-black py-1.5 px-2"></td>
                <td className="border border-black py-1.5 px-2"></td>
                <td className="border border-black py-1.5 px-2"></td>
              </tr>
            ))}

            <tr className="font-bold">
              <td colSpan={2} className="border border-black py-2 px-3 text-center">รวมทั้งสิ้น</td>
              <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                {formatNum(displayedTotalIncome)}
              </td>
              <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                {formatNum(displayedTotalExpense)}
              </td>
              <td className="border border-black py-2 px-2 text-right whitespace-nowrap">
                {formatNum(displayedFinalBalance)}
              </td>
            </tr>

            <tr className="font-bold">
              <td colSpan={2} className="border border-black py-2 px-3 text-center">ยอดยกไป (ตัวอักษร)</td>
              <td colSpan={3} className="border border-black py-2 px-3 text-center">
                {thaiBahtText(displayedFinalBalance)}
              </td>
            </tr>
          </tbody>
        </table>

        <PdfSignatureBlock settings={settings} />
      </PdfSheetFrame>

      {/* Modal for adding operating transaction */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 rounded-2xl shadow-xl w-full max-w-md relative my-auto">
            <button
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 min-w-[36px] min-h-[36px] flex items-center justify-center"
            >
              <X size={20} />
            </button>

            <form onSubmit={handleAddNewRow} className="space-y-4 mt-1">
              <div className="flex items-center gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                <Plus className="text-[#00b074]" size={18} />
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">เพิ่มรายการทุนดำเนินการ</h3>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">วันที่ *</label>
                <ThaiDatePicker
                  value={toIsoDateString(newDate)}
                  onChange={(christDate) => setNewDate(toIsoDateString(christDate))}
                  inputProps={{
                    className: "w-full px-3 py-2 rounded-xl text-xs border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold",
                    required: true,
                    displayFormat: "DD/MM/YYYY",
                  }}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">รายละเอียดรายการ *</label>
                <input
                  type="text"
                  required
                  placeholder="เช่น รับดอกเบี้ย หรือ จ่ายค่าเบี้ยประชุม..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                />

                <div className="mt-2 space-y-1.5 p-2.5 bg-emerald-500/5 rounded-xl border border-emerald-500/15">
                  <span className="block text-[10px] font-bold text-[#00b074] dark:text-emerald-400">รายการด่วน:</span>
                  <div className="flex flex-wrap gap-1.5">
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
                        className={`px-2 py-1 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                          newDesc === preset.text
                            ? "bg-[#00b074] text-white"
                            : "bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-400"
                        }`}
                      >
                        {preset.text}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-[10px] text-zinc-400 mt-1.5">
                  ระบบแยกประเภทรายรับ/รายจ่ายอัตโนมัติจากคำว่า <span className="font-bold text-emerald-600">"รับ"</span> หรือ <span className="font-bold text-rose-600">"จ่าย"</span>
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">จำนวนเงิน (บาท) *</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={newAmount || ""}
                  onChange={(e) => setNewAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl text-xs border border-zinc-200 dark:border-zinc-700 bg-transparent text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 tabular-nums"
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 bg-[#00b074] hover:bg-[#009662] cursor-pointer text-white font-semibold text-xs py-3 rounded-xl transition-colors flex items-center justify-center gap-1.5"
              >
                <Plus size={15} />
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
