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

        runningNormalBalance = Math.max(0, runningNormalBalance - actualDeductedNormal);
        runningEmergencyBalance = Math.max(0, runningEmergencyBalance - actualDeductedEmergency);

        if (idx === safeCurIdx) {
          loanNormalPayVal = payNormal;
          loanEmergencyPayVal = payEmergency;
          loanInterestVal = monthInterest;
        }
      }

      return {
        ...m,
        loanNormalPay: loanNormalPayVal,
        loanEmergencyPay: loanEmergencyPayVal,
        loanInterest: loanInterestVal,
      };
    });
  };

const prevActiveMembers = getActiveMembersForSpecificMonth("พฤษภาคม");
console.log('May members total stockMonthly:', prevActiveMembers.reduce((sum, m) => sum + (m.stockMonthly || 0), 0));
console.log('May members total loanNormalPay:', prevActiveMembers.reduce((sum, m) => sum + (m.loanNormalPay || 0), 0));

const allSchools = Array.from(new Set([
    "กลุ่มโรงเรียนปราสาท",
    "โรงเรียนนิคมสร้างตนเอง 1",
    "โรงเรียนนิคมสร้างตนเอง 2",
    "โรงเรียนบ้านปราสาททอง",
    "โรงเรียนบ้านละหอกตะแบง",
    "โรงเรียนบ้านนิคมพัฒนาสายตรี 2",
    "โรงเรียนบ้านโคกระเหย",
    "โรงเรียนบ้านสายโท 1",
    "สมาชิกสมทบ",
    ...members.map(m => m.school).filter(Boolean)
  ]));

  const aggregatedBySchool = (membersToAggregate: any[]) => {
    return allSchools.filter(s => s !== "กลุ่มโรงเรียนปราสาท").map(school => {
      const schoolMembers = membersToAggregate.filter(m => m.school === school);
      if (schoolMembers.length === 0) return null;
      
      return {
        id: school,
        school: school,
        stockMonthly: schoolMembers.reduce((sum, m) => sum + (m.stockMonthly || 0), 0),
        loanEmergencyPay: schoolMembers.reduce((sum, m) => sum + (m.loanEmergencyPay || 0), 0),
        loanNormalPay: schoolMembers.reduce((sum, m) => sum + (m.loanNormalPay || 0), 0),
        loanInterest: schoolMembers.reduce((sum, m) => sum + (m.loanInterest || 0), 0),
      };
    }).filter(Boolean);
  };

const prevAggregated = aggregatedBySchool(prevActiveMembers);
let totalReceipt = 0;
prevAggregated.forEach((aggMember) => {
    if (!aggMember) return;
    const billingTotal = (aggMember.stockMonthly || 0) + (aggMember.loanEmergencyPay || 0) + (aggMember.loanNormalPay || 0) + (aggMember.loanInterest || 0);
    totalReceipt += billingTotal;
    console.log(aggMember.school, billingTotal);
});
console.log('Total receipt from May:', totalReceipt);
