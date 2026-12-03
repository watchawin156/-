import { initialMembers, initialIncomeExpenseTransactions } from './src/data';
import fs from 'fs';

// Fake parts of IncomeExpense.tsx to see what is generated
const members = initialMembers;
const sortedExpensesWithMonth = initialIncomeExpenseTransactions.map(tx => ({...tx, month: "พฤษภาคม"})); // fake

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
console.log("MAY INTEREST ACCUMULATED:", getActiveMembersForSpecificMonth("พฤษภาคม").reduce((sum, aggMember) => sum + (aggMember.interestAccumulated || 0), 0));

console.log("MAY LOAN INTEREST:", getActiveMembersForSpecificMonth("พฤษภาคม").reduce((sum, aggMember) => sum + (aggMember.loanInterest || 0), 0));

console.log("JUNE TOTAL:", getActiveMembersForSpecificMonth("มิถุนายน").reduce((sum, aggMember) => sum + (aggMember.stockMonthly || 0) + (aggMember.loanEmergencyPay || 0) + (aggMember.loanNormalPay || 0) + (aggMember.loanInterest || 0), 0));
