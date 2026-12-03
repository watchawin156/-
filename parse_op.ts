import fs from 'fs';

const ocrText = fs.readFileSync('pdf_text1.txt', 'utf8');

const lines = ocrText.split('\n').map(l => l.trim()).filter(l => l.length > 0);

const transactions: any[] = [];
let id = 1;
let currentMonth = "ทุนดำเนินการ 2567"; // Since we know these are 2567

let currentDateStr = "";

lines.forEach(line => {
    // try to match transaction lines
    // typical format: <description> <income> <expense> <balance> or just <date> <desc> <inc> <exp> <bal>
    // e.g., "4 ต.ค. 66 ยอดยกมา 37,324.81 37,324.81 29 พ.ย. 66"
    // e.g., "ค่าสถานที่ประชุมสามัญใหญ่ รร.นิคมฯ1 300.00 37,024.81"
    
    // Skip headers
    if (line.includes("รายการ") || line.includes("รายรับ") || line.includes("ยอดยกไป") || line.includes("รวมทั้งสิ้น") || line.includes("ลงชื่อ")) return;
    if (line.match(/^[ \d,\.]+$/)) return; // just numbers

    const parts = line.split(/\s+/);
    
    // Check if starts with a date like "4 ต.ค. 66"
    let descriptionStart = 0;
    if (parts.length >= 4 && parts[0].match(/^\d+$/) && parts[1].match(/^[ก-ฮ\.]+$/)) {
        currentDateStr = `${parts[0]} ${parts[1]} ${parts[2]}`;
        descriptionStart = 3;
    } else if (line.includes("ยอดยกมา") && parts[0] === "ยอดยกมา") {
        descriptionStart = 0;
        if (!currentDateStr) currentDateStr = "ยอดยกมา";
    }

    // Try to extract numbers from the end
    let income = 0;
    let expense = 0;
    
    // Find the last 2-3 tokens that look like numbers
    let numTokens = [];
    for(let i=parts.length-1; i>=0; i--) {
        if (parts[i].match(/^[\d,\.]+$/) || parts[i] === '-') {
            numTokens.unshift(parts[i]);
        } else if (parts[i].match(/^\d+\s*[ก-ฮ\.]+\s*\d+$/)) {
             // trailing date
             continue;
        } else {
            break;
        }
    }
    
    // if we have 3 numbers: income, expense, balance
    // if 2 numbers: expense, balance  OR income, balance depending on context. usually if it's 2 numbers, and first one is not 0, it could be either.
    // Let's rely on standard parsing
    // Actually, maybe we can just do regex or basic logic
    let descEnd = parts.length - numTokens.length;
    // but there might be trailing dates like "29 พ.ย. 66"
    if (parts[parts.length-1] === "66" || parts[parts.length-1] === "67") {
       // Ignore trailing date
    }

    // It's easier:
    // If it contains "ยอดยกมา"
    
});

console.log(transactions);

// I will write a better parser.
