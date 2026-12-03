import { initialIncomeExpenseTransactions } from './src/data';
const loanTxs = initialIncomeExpenseTransactions.filter(tx => tx.description.includes('กู้'));
console.log('Loan txs:', loanTxs.reduce((sum, tx) => sum + (tx.expense || 0), 0));
