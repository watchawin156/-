const fs = require('fs');
const path = require('path');

const dataPath = path.join(process.cwd(), 'src', 'data.ts');
const dataContent = fs.readFileSync(dataPath, 'utf8');

// Find the start and end of initialIncomeExpenseTransactions
const startIdx = dataContent.indexOf('export const initialIncomeExpenseTransactions: ExpenseTransaction[] = [');
if (startIdx === -1) throw new Error("Could not find initialIncomeExpenseTransactions");
const arrayStart = dataContent.indexOf('[', startIdx);
const arrayEnd = dataContent.indexOf('];', arrayStart) + 1;

const arrayStr = dataContent.slice(arrayStart, arrayEnd);
const txs = eval(`(${arrayStr})`);

const grouped = [];
const feeIncomeMap = new Map(); // date -> tx
const feeExpenseMap = new Map(); // date -> tx

for (const tx of txs) {
  const isFeeIncome = tx.description.startsWith('รับเงินค่าธรรมเนียมสมัครสมาชิกใหม่');
  const isFeeExpense = tx.description.startsWith('ค่าธรรมเนียมสมัครสมาชิกใหม่จ่ายเข้าทุนดำเนินการ');
  
  if (isFeeIncome) {
    if (!feeIncomeMap.has(tx.date)) {
      feeIncomeMap.set(tx.date, { ...tx, description: 'รับเงินค่าธรรมเนียมสมัครสมาชิกใหม่', income: 0 });
      grouped.push(feeIncomeMap.get(tx.date));
    }
    feeIncomeMap.get(tx.date).income += tx.income;
  } else if (isFeeExpense) {
    if (!feeExpenseMap.has(tx.date)) {
      feeExpenseMap.set(tx.date, { ...tx, description: 'ค่าธรรมเนียมสมัครสมาชิกใหม่จ่ายเข้าทุนดำเนินการ', expense: 0 });
      grouped.push(feeExpenseMap.get(tx.date));
    }
    feeExpenseMap.get(tx.date).expense += tx.expense;
  } else {
    grouped.push(tx);
  }
}

// Write back
const newArrayStr = JSON.stringify(grouped, null, 2);
const newContent = dataContent.slice(0, arrayStart) + newArrayStr + dataContent.slice(arrayEnd);
fs.writeFileSync(dataPath, newContent, 'utf8');
console.log('Updated data.ts');
