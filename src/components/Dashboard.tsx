import { useState, useMemo } from "react";
import { Member, ExpenseTransaction, OperatingTransaction, AppSettings } from "../types";
import { formatNum } from "../utils";
import { computeMonthlyMembers, buildMonthlyLedgerSnapshot } from "../accountingEngine";
import { Users, Landmark, TrendingUp, Receipt, Coins, ChevronDown, ChevronUp } from "lucide-react";
import SummaryGraph from "./SummaryGraph";

interface DashboardProps {
  members: Member[];
  expenses: ExpenseTransaction[];
  operating2567: OperatingTransaction[];
  settings: AppSettings;
}

export default function Dashboard({ members, expenses, operating2567: _operating2567, settings }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<"top_shares" | "top_loans">("top_shares");
  const [showAllShares, setShowAllShares] = useState(false);
  const [showAllLoans, setShowAllLoans] = useState(false);

  const monthlyData = useMemo(
    () => computeMonthlyMembers(members, expenses, settings, settings.monthName),
    [members, expenses, settings]
  );

  const ledgerSnapshot = useMemo(
    () => buildMonthlyLedgerSnapshot(expenses, members, settings, settings.monthName, true),
    [expenses, members, settings]
  );

  const activeComputed = monthlyData.updatedMembers;

  // Aggregate Stats synced with selected month
  const totalMembers = members.length;

  // Total Accum Stock (Previous + Monthly)
  const totalStock = activeComputed.reduce(
    (sum, m) => sum + (m.calculatedStockPrevious || m.stockPrevious) + m.stockMonthly,
    0
  );

  // Total Remaining Loans
  const totalLoanBefore = activeComputed.reduce(
    (sum, m) => sum + m.loanBalanceOct + m.loanBalanceNov + m.loanNormalPay + m.loanEmergencyPay,
    0
  );
  const totalLoanAfter = activeComputed.reduce(
    (sum, m) => sum + m.loanBalanceOct + m.loanBalanceNov,
    0
  );

  // Total General Funds Cash
  const finalGeneralCash = ledgerSnapshot.finalBalance;

  const sortedSharesMembers = [...activeComputed].sort(
    (a, b) =>
      ((b.calculatedStockPrevious || b.stockPrevious) + b.stockMonthly) -
      ((a.calculatedStockPrevious || a.stockPrevious) + a.stockMonthly)
  );
  const displayedSharesMembers = showAllShares ? sortedSharesMembers : sortedSharesMembers.slice(0, 5);

  const sortedLoansMembers = activeComputed
    .filter((m) => m.loanBalanceOct + m.loanBalanceNov > 0)
    .sort((a, b) => b.loanBalanceOct + b.loanBalanceNov - (a.loanBalanceOct + a.loanBalanceNov));
  const displayedLoansMembers = showAllLoans ? sortedLoansMembers : sortedLoansMembers.slice(0, 5);

  return (
    <div className="space-y-4 sm:space-y-6" id="dashboard-container">
      {/* Subtitle */}
      <div className="text-base leading-relaxed text-zinc-600 dark:text-zinc-400 font-medium">
        สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท
      </div>

      {/* Stats Grid: 2x2 on mobile, 4-col on desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {/* Card 1: Members */}
        <div id="stat-card-members" className="@container bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-5 rounded-2xl min-w-0">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[clamp(0.75rem,8cqi,1rem)] leading-snug font-bold text-zinc-600 dark:text-zinc-400 break-words">สมาชิกทั้งหมด</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 rounded-xl flex items-center justify-center shrink-0">
              <Users size={16} />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-4">
            <h3 className="text-[clamp(1.0625rem,11.5cqi,1.5rem)] leading-tight font-bold text-zinc-900 dark:text-zinc-50 tabular-nums font-mono">
              {totalMembers} <span className="text-[clamp(0.75rem,7.5cqi,1rem)] font-sans font-semibold text-zinc-500">คน</span>
            </h3>
          </div>
        </div>

        {/* Card 2: Total Savings */}
        <div id="stat-card-savings" className="@container bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-5 rounded-2xl min-w-0">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[clamp(0.75rem,8cqi,1rem)] leading-snug font-bold text-zinc-600 dark:text-zinc-400 break-words">ทุนเรือนหุ้นรวม</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 bg-emerald-50 dark:bg-emerald-950/30 text-[#00b074] dark:text-emerald-400 rounded-xl flex items-center justify-center shrink-0">
              <Landmark size={16} />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-4">
            <h3 className="text-[clamp(1rem,11cqi,1.5rem)] leading-tight font-bold text-zinc-900 dark:text-zinc-50 tabular-nums font-mono">
              {formatNum(totalStock, 0, false)}
            </h3>
          </div>
        </div>

        {/* Card 3: Outstanding Loans */}
        <div id="stat-card-loans" className="@container bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-5 rounded-2xl min-w-0">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[clamp(0.75rem,8cqi,1rem)] leading-snug font-bold text-zinc-600 dark:text-zinc-400 break-words">เงินกู้คงเหลือ</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 rounded-xl flex items-center justify-center shrink-0">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-4">
            <h3 className="text-[clamp(1rem,11cqi,1.5rem)] leading-tight font-bold text-zinc-900 dark:text-zinc-50 tabular-nums font-mono">
              {formatNum(totalLoanAfter, 0, false)}
            </h3>
            <p className="text-[clamp(0.75rem,7.2cqi,0.9375rem)] leading-snug text-rose-600 dark:text-rose-400 font-semibold mt-1 tabular-nums">
              ลดลง {formatNum(Math.max(0, totalLoanBefore - totalLoanAfter), 0, false)}
            </p>
          </div>
        </div>

        {/* Card 4: Cash Balance */}
        <div id="stat-card-capital" className="@container bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-3 sm:p-5 rounded-2xl min-w-0">
          <div className="flex items-center justify-between gap-1.5 sm:gap-2">
            <span className="text-[clamp(0.75rem,8cqi,1rem)] leading-snug font-bold text-zinc-600 dark:text-zinc-400 break-words">เงินสดคงเหลือ</span>
            <div className="w-7 h-7 sm:w-8 sm:h-8 bg-teal-50 dark:bg-teal-950/30 text-teal-600 dark:text-teal-400 rounded-xl flex items-center justify-center shrink-0">
              <Receipt size={16} />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-4">
            <h3 className="text-[clamp(1rem,11cqi,1.5rem)] leading-tight font-bold text-zinc-900 dark:text-zinc-50 tabular-nums font-mono">
              {formatNum(finalGeneralCash, 0, false)}
            </h3>
          </div>
        </div>
      </div>

      {/* Main Analysis Chart and Ranking Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Left Side: Savings Visualization */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-6">
          <SummaryGraph members={members} expenses={expenses} settings={settings} />
        </div>

        {/* Right Side: Tabbed Ranking (Top Shares / Top Loans) */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-6 flex flex-col">
          <div className="grid grid-cols-2 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl mb-3 text-base font-bold gap-1">
            <button
              onClick={() => setActiveTab("top_shares")}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 min-h-[42px] rounded-lg transition-colors whitespace-nowrap ${
                activeTab === "top_shares"
                  ? "bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
              }`}
            >
              <Coins size={16} className={activeTab === "top_shares" ? "text-[#00b074]" : ""} />
              <span>หุ้นสูงสุด</span>
            </button>
            <button
              onClick={() => setActiveTab("top_loans")}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 min-h-[42px] rounded-lg transition-colors whitespace-nowrap ${
                activeTab === "top_loans"
                  ? "bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-50 shadow-xs"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"
              }`}
            >
              <Landmark size={16} className={activeTab === "top_loans" ? "text-blue-500" : ""} />
              <span>ยอดกู้สูงสุด</span>
            </button>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            {activeTab === "top_shares" && (
              <div className="flex flex-col h-full">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-base text-zinc-600 dark:text-zinc-400 font-medium">
                    {showAllShares ? `ทั้งหมด (${sortedSharesMembers.length})` : "5 อันดับแรก"} · ยอดหุ้นสะสมปัจจุบัน
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAllShares(!showAllShares)}
                    className="inline-flex items-center gap-1 text-base font-bold text-[#00b074] dark:text-emerald-400 hover:underline shrink-0 py-1 px-1.5 rounded-lg cursor-pointer"
                  >
                    <span>{showAllShares ? "ย่อ 5 อันดับ" : `ทั้งหมด (${sortedSharesMembers.length})`}</span>
                    {showAllShares ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                </div>

                <div className={`divide-y divide-zinc-100 dark:divide-zinc-800 flex-1 overflow-y-auto ${showAllShares ? "max-h-[360px] pr-1" : ""}`}>
                  {displayedSharesMembers.length === 0 ? (
                    <div className="py-8 text-center text-base text-zinc-400">ยังไม่มีข้อมูลสมาชิก</div>
                  ) : (
                    displayedSharesMembers.map((m, idx) => (
                      <div key={m.id} className="flex items-center gap-2.5 py-2.5">
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center text-base font-bold text-[#00b074] tabular-nums shrink-0">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-base font-bold text-zinc-800 dark:text-zinc-100 truncate">{m.name}</div>
                          <div className="text-sm text-zinc-500 dark:text-zinc-400 truncate">{m.school || "-"}</div>
                        </div>
                        <span className="text-base font-bold font-mono tabular-nums text-[#00b074] dark:text-emerald-400 shrink-0">
                          {formatNum((m.calculatedStockPrevious || m.stockPrevious) + m.stockMonthly, 0, false)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === "top_loans" && (
              <div className="flex flex-col h-full">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-base text-zinc-600 dark:text-zinc-400 font-medium">
                    {showAllLoans ? `ทั้งหมด (${sortedLoansMembers.length})` : "5 อันดับแรก"} · เงินกู้คงเหลือปัจจุบัน
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAllLoans(!showAllLoans)}
                    className="inline-flex items-center gap-1 text-base font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0 py-1 px-1.5 rounded-lg cursor-pointer"
                  >
                    <span>{showAllLoans ? "ย่อ 5 อันดับ" : `ทั้งหมด (${sortedLoansMembers.length})`}</span>
                    {showAllLoans ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                </div>

                <div className={`divide-y divide-zinc-100 dark:divide-zinc-800 flex-1 overflow-y-auto ${showAllLoans ? "max-h-[360px] pr-1" : ""}`}>
                  {displayedLoansMembers.length === 0 ? (
                    <div className="py-8 text-center text-base text-zinc-400">ไม่มียอดเงินกู้คงเหลือ</div>
                  ) : (
                    displayedLoansMembers.map((m, idx) => (
                      <div key={m.id} className="flex items-center gap-2.5 py-2.5">
                        <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/30 flex items-center justify-center text-base font-bold text-blue-600 tabular-nums shrink-0">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-base font-bold text-zinc-800 dark:text-zinc-100 truncate">{m.name}</div>
                          <div className="text-sm text-zinc-500 dark:text-zinc-400 truncate">{m.school || "-"}</div>
                        </div>
                        <span className="text-base font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                          {formatNum(m.loanBalanceOct + m.loanBalanceNov, 0, false)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
