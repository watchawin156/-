import { initialMembers, initialIncomeExpenseTransactions } from './src/data';
import fs from 'fs';

const members = initialMembers;
const sortedExpenses = initialIncomeExpenseTransactions.sort((a, b) => {
    return (a.id || 0) - (b.id || 0); // simplified sort
});

const fiscalMonths = [
    "ตุลาคม", "พฤศจิกายน", "ธันวาคม", "มกราคม", "กุมภาพันธ์", "มีนาคม",
    "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน"
  ];
const FISCAL_MONTHS = ["ต.ค.", "พ.ย.", "ธ.ค.", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย."];
const settings = { fiscalYear: "2567", monthName: "พฤษภาคม" };

function getShortMonthName(monthName: string): string {
    const idx = fiscalMonths.indexOf(monthName);
    return idx !== -1 ? FISCAL_MONTHS[idx] : "";
}

let lastKnownMonth = "ตุลาคม";
const sortedExpensesWithMonth = sortedExpenses.map((tx) => {
    let txMonth = lastKnownMonth;
    if (tx.date) {
      const thMonthsShort = [
        "ต.ค.", "พ.ย.", "ธ.ค.", "ม.ค.", "ก.พ.", "มี.ค.",
        "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย."
      ];
      const standardMonths = [
        "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
        "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
      ];
      const txDate = tx.date || "";
      const foundFullMonth = fiscalMonths.find(m => txDate.includes(m));
      
      if (foundFullMonth) {
        txMonth = foundFullMonth;
        lastKnownMonth = foundFullMonth;
      } else {
        const foundShortMonthIdx = thMonthsShort.findIndex(m => txDate.includes(m));
        if (foundShortMonthIdx !== -1) {
          txMonth = fiscalMonths[foundShortMonthIdx];
          lastKnownMonth = fiscalMonths[foundShortMonthIdx];
        }
      }
    }
    return { ...tx, month: txMonth };
});

const getActiveMembersForSpecificMonth = (targetMonth: string) => {
    return members.map(m => {
      const curMonthText = targetMonth;
      const shortCurMonth = getShortMonthName(curMonthText);
      const curIdx = FISCAL_MONTHS.indexOf(shortCurMonth);
      
      let runningNormalBalance = 0;
      let runningEmergencyBalance = 0;
      let runningNormalPayRate = 0;
      let runningEmergencyPayRate = 0;

      let loanNormalPayVal = 0;
      let loanEmergencyPayVal = 0;
      let loanInterestVal = 0;
      let interestAccumulatedVal = 0;
      let runningInterestAccumulated = 0;

      const safeCurIdx = curIdx === -1 ? 0 : curIdx;

      for (let idx = 0; idx <= safeCurIdx; idx++) {
        const longName = fiscalMonths[idx];
        if (idx === 0) {
          if ((m as any).loanBalanceOct > 0 && runningNormalBalance === 0 && runningEmergencyBalance === 0) {
              runningNormalBalance = (m as any).loanBalanceOct;
              runningNormalPayRate = 1000;
          }
        }

        const monthTxs = sortedExpensesWithMonth.filter(tx => tx.month === longName);
        const memberMonthTxs = monthTxs.filter(tx => tx.description && tx.description.includes(m.name));
        const loanTx = memberMonthTxs.find(tx => tx.description && (tx.description.includes("กู้") || tx.description.includes("ขอกู้")));
        
        if (loanTx) {
            const loanAmt = loanTx.expense;
            const isEmergency = loanTx.description.includes("ฉุกเฉิน");
            const isLifeLoan = loanTx.description.includes("เพื่อชีวิต");
            if (isLifeLoan) {
              runningNormalBalance += loanAmt;
            } else if (isEmergency) {
              runningEmergencyBalance = loanAmt;
              runningEmergencyPayRate = loanAmt <= 5000 ? 1250 : loanAmt <= 10000 ? 2500 : 5000;
            } else {
              runningNormalBalance = loanAmt;
              runningNormalPayRate = loanAmt <= 10000 ? 1000 : loanAmt <= 20000 ? 1500 : loanAmt <= 30000 ? 2000 : loanAmt <= 40000 ? 2200 : loanAmt <= 50000 ? 2400 : loanAmt <= 60000 ? 2600 : loanAmt <= 70000 ? 2900 : loanAmt <= 110000 ? 3000 : 3500;
            }
          }

        const startNormal = runningNormalBalance;
        const startEmergency = runningEmergencyBalance;
        const startingTotal = startNormal + startEmergency;

        let payNormal = Math.min(runningNormalBalance, runningNormalPayRate);
        let payEmergency = Math.min(runningEmergencyBalance, runningEmergencyPayRate);

        let monthInterest = Math.round(startingTotal * 0.015 * 100) / 100;
        let actualDeductedNormal = payNormal;
        let actualDeductedEmergency = payEmergency;

        runningInterestAccumulated += monthInterest;
        runningNormalBalance = Math.max(0, runningNormalBalance - actualDeductedNormal);
        runningEmergencyBalance = Math.max(0, runningEmergencyBalance - actualDeductedEmergency);

        if (idx === safeCurIdx) {
          loanNormalPayVal = payNormal;
          loanEmergencyPayVal = payEmergency;
          loanInterestVal = monthInterest;
          interestAccumulatedVal = runningInterestAccumulated;
        }
      }

      return {
        ...m,
        loanNormalPay: loanNormalPayVal,
        loanEmergencyPay: loanEmergencyPayVal,
        loanInterest: loanInterestVal,
        interestAccumulated: interestAccumulatedVal,
      };
    });
  };

console.log("MAY TOTAL:", getActiveMembersForSpecificMonth("พฤษภาคม").reduce((sum, aggMember) => sum + (aggMember.stockMonthly || 0) + (aggMember.loanEmergencyPay || 0) + (aggMember.loanNormalPay || 0) + (aggMember.loanInterest || 0), 0));
console.log("JUNE TOTAL:", getActiveMembersForSpecificMonth("มิถุนายน").reduce((sum, aggMember) => sum + (aggMember.stockMonthly || 0) + (aggMember.loanEmergencyPay || 0) + (aggMember.loanNormalPay || 0) + (aggMember.loanInterest || 0), 0));

