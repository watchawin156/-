import { initialMembers, initialIncomeExpenseTransactions } from './src/data';
console.log("FEES:", initialMembers.reduce((sum, m) => sum + (m.fee || 0), 0));
