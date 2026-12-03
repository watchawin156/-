import { useMemo } from "react";
import { ExpenseTransaction, Member, AppSettings } from "../types";
import { getMemberStockBreakdown, formatNum, parseDateParts } from "../utils";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from "recharts";
import { TrendingUp, Coins, Receipt } from "lucide-react";

interface SummaryGraphProps {
  members: Member[];
  expenses: ExpenseTransaction[];
  settings: AppSettings;
}

export default function SummaryGraph({ members, expenses, settings }: SummaryGraphProps) {
  const chartData = useMemo(() => {
    const longMonthNames = [
      "ตุลาคม", "พฤศจิกายน", "ธันวาคม", "มกราคม", "กุมภาพันธ์", "มีนาคม",
      "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน"
    ];
    const shortMonthNames = [
      "ต.ค.", "พ.ย.", "ธ.ค.", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย."
    ];

    // Initial values
    const initialStock = members.reduce((sum, m) => sum + (m.stockPreviousYear !== undefined ? m.stockPreviousYear : m.stockPrevious), 0);
    const initialDebt = members.reduce((sum, m) => sum + m.loanBalanceOct, 0);

    let currentStock = initialStock;
    let cumulativeLoansIssued = 0;
    let currentDebt = initialDebt;

    return longMonthNames.map((longName, idx) => {
      const shortName = shortMonthNames[idx];

      // Monthly stock contribution for all members
      const monthlyStock = members.reduce((sum, m) => {
        const breakdown = getMemberStockBreakdown(m, "กันยายน");
        return sum + (breakdown.monthsData[shortName] || breakdown.monthsData[longName] || 0);
      }, 0);
      currentStock += monthlyStock;

      // Extract loans issued and loans repaid in this month from ledger
      const calendarMonth = ((idx + 9) % 12) + 1;
      const monthExpenses = expenses.filter(tx => {
        if (!tx.date) return false;
        const parsed = parseDateParts(tx.date);
        if (parsed) return parsed.month === calendarMonth;
        return tx.date.includes(longName) || tx.date.includes(shortName);
      });
      
      const loansIssued = monthExpenses.reduce((sum, tx) => {
        const desc = tx.description || "";
        if (tx.expense > 0 && (desc.startsWith("เพื่อชีวิต") || desc.startsWith("กู้สามัญ") || desc.startsWith("กู้ฉุกเฉิน") || desc.includes("ให้เงินกู้"))) {
          return sum + tx.expense;
        }
        return sum;
      }, 0);

      const loansRepaid = monthExpenses.reduce((sum, tx) => {
        const desc = tx.description || "";
        if (tx.income > 0 && (desc.includes("ชำระหนี้") || desc.includes("รับชำระ"))) {
          return sum + tx.income;
        }
        return sum;
      }, 0);

      cumulativeLoansIssued += loansIssued;
      currentDebt = currentDebt + loansIssued - loansRepaid;

      return {
        name: shortName,
        "หุ้นทั้งหมด": currentStock,
        "เงินกู้ทั้งหมด": cumulativeLoansIssued,
        "หนี้ทั้งหมด": currentDebt
      };
    });
  }, [members, expenses]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-xl shadow-lg">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-2">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-2 mb-1">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {entry.name}: <span className="font-bold text-slate-900 dark:text-slate-100">{formatNum(entry.value, 0, false)}</span> บาท
              </span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="h-full flex flex-col w-full">
      <div className="mb-3 sm:mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-zinc-800 dark:text-zinc-100 flex items-center gap-2">
            <TrendingUp size={18} className="text-[#00b074]" />
            กราฟสรุปการเงิน
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3">
          <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-900/40 px-2.5 py-1.5 rounded-xl">
            <div className="text-[10px] text-[#00b074] dark:text-emerald-400 font-bold">หุ้นปัจจุบัน</div>
            <div className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {formatNum(chartData[chartData.length - 1]?.["หุ้นทั้งหมด"] || 0, 0, false)}
            </div>
          </div>
          <div className="bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200/50 dark:border-rose-900/40 px-2.5 py-1.5 rounded-xl">
            <div className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">หนี้ปัจจุบัน</div>
            <div className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-rose-700 dark:text-rose-300">
              {formatNum(chartData[chartData.length - 1]?.["หนี้ทั้งหมด"] || 0, 0, false)}
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 h-[220px] sm:min-h-[290px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#64748b" opacity={0.18} />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
              dy={6}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
              tickFormatter={(value) => value >= 1000000 ? `${(value / 1000000).toFixed(1)}M` : value >= 1000 ? `${Math.round(value / 1000)}k` : value.toLocaleString()}
              width={44}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              wrapperStyle={{ paddingTop: '12px', fontSize: '11px' }}
              iconType="circle"
            />
            <Line 
              type="monotone" 
              dataKey="หุ้นทั้งหมด" 
              name="หุ้นทั้งหมด" 
              stroke="#00b074" 
              strokeWidth={3} 
              dot={{ r: 4, strokeWidth: 2 }}
              activeDot={{ r: 6 }} 
            />
            <Line 
              type="monotone" 
              dataKey="เงินกู้ทั้งหมด" 
              name="เงินกู้ทั้งหมด (ปล่อยกู้สะสม)" 
              stroke="#3b82f6" 
              strokeWidth={3} 
              dot={{ r: 4, strokeWidth: 2 }}
              activeDot={{ r: 6 }} 
            />
            <Line 
              type="monotone" 
              dataKey="หนี้ทั้งหมด" 
              name="หนี้ทั้งหมด (ยอดหนี้คงเหลือ)" 
              stroke="#f43f5e" 
              strokeWidth={3} 
              dot={{ r: 4, strokeWidth: 2 }}
              activeDot={{ r: 6 }} 
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
