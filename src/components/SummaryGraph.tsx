import { useMemo } from "react";
import { ExpenseTransaction, Member, AppSettings } from "../types";
import { formatNum, getFullMonthName } from "../utils";
import { computeMonthlyMembers } from "../accountingEngine";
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
import { TrendingUp } from "lucide-react";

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

    const activeMonthFull = getFullMonthName(settings.monthName || "กันยายน");
    const activeMonthIdx = Math.max(0, longMonthNames.indexOf(activeMonthFull));

    return longMonthNames.slice(0, activeMonthIdx + 1).map((longName, idx) => {
      const shortName = shortMonthNames[idx];
      const { updatedMembers } = computeMonthlyMembers(members, expenses, settings, longName);

      const totalStock = updatedMembers.reduce(
        (sum, m) => sum + (m.calculatedStockPrevious || m.stockPrevious) + m.stockMonthly,
        0
      );
      const totalLoanBalance = updatedMembers.reduce(
        (sum, m) => sum + m.loanBalanceOct + m.loanBalanceNov,
        0
      );

      return {
        name: shortName,
        "หุ้นทั้งหมด": totalStock,
        "เงินกู้คงเหลือ": totalLoanBalance,
      };
    });
  }, [members, expenses, settings]);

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
          <h2 className="text-lg sm:text-xl leading-snug font-bold text-zinc-800 dark:text-zinc-100 flex items-center gap-2">
            <TrendingUp size={18} className="text-[#00b074]" />
            กราฟสรุปการเงิน
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-base font-bold">
          <span className="text-[#00b074] dark:text-emerald-400">
            หุ้นปัจจุบัน{" "}
            <span className="font-extrabold font-mono tabular-nums">
              {formatNum(chartData[chartData.length - 1]?.["หุ้นทั้งหมด"] || 0, 0, false)}
            </span>
          </span>
          <span className="text-rose-600 dark:text-rose-400">
            เงินกู้คงเหลือ{" "}
            <span className="font-extrabold font-mono tabular-nums">
              {formatNum(chartData[chartData.length - 1]?.["เงินกู้คงเหลือ"] || 0, 0, false)}
            </span>
          </span>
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
              tick={{ fontSize: 13, fill: '#64748b', fontWeight: 600 }}
              dy={6}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 13, fill: '#64748b', fontWeight: 600 }}
              tickFormatter={(value) => value >= 1000000 ? `${(value / 1000000).toFixed(1)}M` : value >= 1000 ? `${Math.round(value / 1000)}k` : value.toLocaleString()}
              width={50}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              wrapperStyle={{ paddingTop: '12px', fontSize: '14px' }}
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
              dataKey="เงินกู้คงเหลือ"
              name="เงินกู้คงเหลือ"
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
