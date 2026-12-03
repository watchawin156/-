import fs from 'fs';
const text = fs.readFileSync('src/components/PDF/PDFDocument3.tsx', 'utf8');
const lines = text.split('\n');
lines.forEach((line, i) => {
  if (line.includes('interestAccumulated')) console.log(`${i+1}: ${line}`);
});
