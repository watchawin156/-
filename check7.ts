import { initialMembers } from './src/data';
console.log("loanBalanceOct total:", initialMembers.reduce((sum, m) => sum + (m.loanBalanceOct || 0), 0));
