import { initialMembers } from './src/data';
console.log('Total stockMonthly:', initialMembers.reduce((sum, m) => sum + (m.stockMonthly || 0), 0));
console.log('Total loanEmergencyPay:', initialMembers.reduce((sum, m) => sum + (m.loanEmergencyPay || 0), 0));
console.log('Total loanNormalPay:', initialMembers.reduce((sum, m) => sum + (m.loanNormalPay || 0), 0));
console.log('Total loanInterest:', initialMembers.reduce((sum, m) => sum + (m.loanInterest || 0), 0));
