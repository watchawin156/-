import fs from 'fs';
const text = fs.readFileSync('src/components/IncomeExpense.tsx', 'utf8');
const lines = text.split('\n');
console.log(lines.slice(705, 715).join('\n'));
