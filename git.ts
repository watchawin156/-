import fs from 'fs';
import { execSync } from 'child_process';
const out = execSync('git log -p -1 -- src/components/IncomeExpense.tsx').toString();
console.log(out.substring(0, 1500));
