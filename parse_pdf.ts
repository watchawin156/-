import fs from 'fs';

const ocrText = `1 001 นางมิ่งขวัญ เสาโร 99,600 1,000 100,600 3 5,000 3 3,500 2,295 153,000 144,500
2 003 นายไพฑูรย์ ชัยหลาก 39,000 500 39,500 4 3,500 1,868 124,500 121,000
3 004 นางกรองแก้ว ปัตเตย์ 46,000 2,000 48,000 7 2,000 720 48,000 46,000
4 005 นางสาวชนิดา แสงกล้า 33,500 500 34,000 3 3,500 1,845 123,000 119,500
5 006 นางสาวเบญญาดา แสงเพชร 46,000 2,000 48,000 4 1,500 383 25,500 24,000
6 007 นายด ารงณ์ สัมพันธ์ 57,500 1,000 58,500 3 3,000 1,335 89,000 86,000
7 008 นางเทียบขวัญ ดวงจิตร 99,000 2,000 101,000 4 1,000 30 2,000 1,000
8 009 นางสาวประกายรัตน์ จิตบุตร 61,700 2,000 63,700 0 0
9 011 นางชรินทร์ทิพย์ พรมพิลา 51,100 2,000 53,100 2 2,600 1,161 77,400 74,800
10 012 นายสาคร ยาสี 26,000 2,000 28,000 3 5,000 4 3,000 1,515 101,000 93,000
11 013 นางสาวรัตนา เทียมศักดิ์ 17,000 500 17,500 3 2,200 852 56,800 54,600
12 068 นายชิษณุพงศ์เอเวอร์เรท อีแวนส์ 10,000 500 10,500
13 084 นายทีป์ทัต ตรีวิเศษ 1,500 500 2,000
14 085 นายสราวุฒิสิงห์รัมย์ 1,500 500 2,000

1 015 น.ส.ปิยะภรณ์ ไวยาประโคน ###### 2,000 ######
2 086 นายชัยวัฒน์ หนูน ้าค้า 2,000.00 500 2,500.00
3 087 นางจามรีปานประสิทธิพงศ์ 4,000.00 1,000 5,000.00
4 088 นางรัชดาพร ประจิตรานนท์พง. 2,000.00 500 2,500.00

1 074 นายจีราพัชร์ สารคร 12,000 2,000 14,000 4 1,500 233 15,500 14,000
2 017 นางวิภาวี สุทธิประภา 109,500 2,000 111,500 0 0
3 018 นางพิชโชบล สิงห์รัมย์ 108,500 2,000 110,500 2 3,500 2,093 139,500 136,000
4 021 นางสาวอภิชญา สุขเกษม 64,100 1,000 65,100 2 3,500 2,198 146,500 143,000
5 022 นางสาวทิพาธร ศิริเม 22,500 500 23,000 4 3,000 225 15,000 12,000
6 079 นายกิจภิวัฒน์รัตนา 2,500 500 3,000
7 080 นายวัชชวินทร์ธนโชคจรูญโรจน์ 2,500 500 3,000
8 081 นางสาวภาณิชา ทูลค ารักษ์ 2,500 500 3,000

1 059 นายวิวัฒน์ ถนัดค้า 12,000 500 12,500 4 2,000 630 42,000 40,000
2 023 นางภัทรานิษฐ์ จันทราช 24,000 500 24,500 7 3,000 1,305 87,000 84,000
3 061 นางเทียมตา นิเวทม์โอฬาร 12,000 500 12,500
4 075 นายวรพงษ์ แจ่มใส 9,000 1,000 10,000
5 082 นายณัฐวุฒิเรียกประโคน 2,500 500 3,000.00
6 083 นางสาวชนกกานต์เข็มช่อ 2,500 500 3,000.00

1 036 นายปัญญา ยิงป่า 33,200 500 33,700 3 2,500 1,050 70,000 67,500
2 041 นางสุภาพร วรรณสุข 76,000 2,000 78,000 8 3,500 1,883 125,500 122,000
3 046 นางมุทิตา จาบประโคน 17,500 500 18,000 2 2,600 1,161 77,400 74,800
4 032 นางฉวีวรรณ ชัยหลาก 48,000 2,000 50,000 10 3,500 1,328 88,500 85,000
5 034 นางสาวนุจริน บุญซ้อน 24,000 1,000 25,000 4 3,000 1,365 91,000 88,000
6 035 นายพัฒนพงษ์จงใจงาม 48,000 2,000 50,000 3 1,500 150 10,000 8,500
7 038 นางสาวเพชรรัตน์สิงห์รัมย์ 48,000 2,000 50,000
8 060 นางประมูล เสงี่ยมศักดิ์ 24,000 1,000 25,000
9 076 นางสาวอรอุมา ปะสุข 16,000 1,000 17,000

1 051 นางสาวสุดารัตน์ มณีตันติกุล 78,000 2,000 80,000 3 3,500 2,145 143,000 139,500
2 049 นายฉลองชัย ดวงจิตร 46,000 2,000 48,000 19 2,000 60 4,000 2,000
3 065 นางสาวภาวนียา ชวมรัมย์ 11,500 500 12,000 7 2,000 120 8,000 6,000

1 052 นายมิตร ปุเลโต 36,000 1,000 37,000 6 3,500 1,538 102,500 99,000
2 054 นางสาวบวรลักษณ์ มโนวิสุทธ์ 162,000 2,000 164,000 0 0
3 053 นางจารุณี ปัตเตย์ 24,000 2,000 26,000 5 2,500 900 60,000 57,500
4 055 นายกฤษฎา ปัตเตย์ 14,000 2,000 16,000
5 089 นางสาวฤดีมาศ แก้วประโคน 500 500 1,000
6 090 นางสาวหทัยทิพย์ บุดดี 500 500 1,000
7 091 นางสาวอัยรดา ผะดาศรี(พง.) 1,000 1,000 2,000

1 024 นายประเวทร์สุทธิประภา 24,000 2,000 26,000 0 0
2 064 นางสุดา อุไรมาลย์ 48,000 2,000 50,000 0 0
3 066 นายขจรเกียรติยินดีรัมย์ 11,000 500 11,500 0 0
4 067 นางวนิดา นรัฐกิจ 42,000 2,000 44,000 0 0
5 056 นายทองหลา พลเยี่ยม 32,000 500 32,500 1 2,000 858 57,170 55,170
6 025 นางทิพย์ประภา อุปชัย 33,000 500 33,500 1 2,500 1,124 74,942 72,442
7 028 นางนิ่มนวล เลี้ยงรักษา 24,000 2,000 26,000 0 0
8 62 นายสมเจน นิเวทม์โอฬาร 6,000 500 6,500 0 0
9 20 นางลัคนา พรหมแสนจันทร์ 24,000 2,000 26,000 0 0
10 78 นางสมปอง สุดชนะ 3,000 1,000 4,000 0 1,000 0 0
11 093 นางอุทุมพร ศรีเตชะ 2,000 2,000 4,000 0 2,000 0 0
12 092 นายจ ารัส ศรีเตชะ 20 - 500 500 0 0
`;

const lines = ocrText.split("\n").map(l => l.trim()).filter(l => l.length > 0 && /^\d+/.test(l));

const result: any = {};
lines.forEach(line => {
    const parts = line.split(/\s+/);
    if (parts.length < 5) return;
    
    let nameEndIdx = 2;
    for(let i=2; i<parts.length; i++) {
        if (/^[\d,]+(\.\d+)?$/.test(parts[i]) || parts[i] === '######' || parts[i] === '-') {
            nameEndIdx = i;
            break;
        }
    }
    
    let name = parts.slice(2, nameEndIdx).join(" ").replace("น.ส.", "นางสาว").replace("ด ารงณ์", "ดำรงณ์").replace("จ ารัส", "จำรัส");
    if (name.includes("ชิษณุพงศ์เอเวอร์เรท")) name = "นายชิษณุพงศ์ เอเวอร์เรท อีแวนส์";
    if (name.includes("ปิยะภรณ์ ไวยาประโคน")) name = "น.ส.ปิยะภรณ์ ไวยาประโคน";
    if (name.includes("ชัยวัฒน์ หนูน ้าค้า") || name.includes("ชัยวัฒน์ หนูน้าคำ")) name = "นายชัยวัฒน์ หนูน้าคำ";
    if (name.includes("จามรีปานประสิทธิพงศ์")) name = "นางจามรี ปานประสิทธิพงศ์";
    if (name.includes("รัชดาพร ประจิตรานนท์พง.")) name = "นางรัชดาพร ประจิตรานนท์ พง.";
    if (name.includes("พัฒนพงษ์จงใจงาม")) name = "นายพัฒนพงษ์ จงใจงาม";
    if (name.includes("กิจภิวัฒน์รัตนา")) name = "นายกิจภิวัฒน์ รัตนา";
    if (name.includes("วัชชวินทร์ธนโชคจรูญโรจน์")) name = "นายวัชชวินทร์ ธนโชคจรูญโรจน์";
    if (name.includes("เพชรรัตน์สิงห์รัมย์")) name = "นางสาวเพชรรัตน์ สิงห์รัมย์";
    if (name.includes("ทิพย์ประภา อุปชัย")) name = "นางทิพย์ประภา อุปชัย";
    if (name.includes("ประเวทร์สุทธิประภา")) name = "นายประเวทร์ สุทธิประภา";
    if (name.includes("นางสาวบวรลักษณ์ มโนวิสุทธ์") || name.includes("นางสาวบวรลักษณ์ มโนวิสุทธิ์")) name = "นางสาวบวรลักษณ์ มโนวิสุทธิ์";
    if (name.includes("สราวุฒิสิงห์รัมย์")) name = "นายสราวุฒิ สิงห์รัมย์";
    if (name.includes("ทิพาธร ศิริเม")) name = "นางสาวทิพาธร ศิริเม";
    if (name.includes("ภาณิชา ทูลค ารักษ์")) name = "นางสาวภาณิชา ทูลคำรักษ์";
    if (name.includes("ณัฐวุฒิเรียกประโคน")) name = "นายณัฐวุฒิ เรียกประโคน";
    if (name.includes("ชนกกานต์เข็มช่อ")) name = "นางสาวชนกกานต์ เข็มช่อ";
    if (name.includes("อัยรดา ผะดาศรี(พง.)") || name.includes("อัยรดา ผะดาศรี (พง.)")) name = "นางสาวอัยรดา ผะดาศรี(พง.)";
    if (name.includes("ขจรเกียรติยินดีรัมย์")) name = "นายขจรเกียรติ ยินดีรัมย์";
    
    const nums = parts.slice(nameEndIdx).map(p => parseFloat(p.replace(/,/g, '')) || 0);
    
    let stockPrev = nums[0];
    let stockMo = nums[1];
    if (name === "นางสาวปิยะภรณ์ ไวยาประโคน") {
        stockPrev = 72300;
        stockMo = 2000;
    }
    if (name === "นางอาภา สุวรรณชาลี") {
        stockPrev = 0;
        stockMo = 1500;
    }
    if (name === "นายจำรัส ศรีเตชะ") {
        stockPrev = 0;
        stockMo = 500;
    }
    
    let eCount = 0;
    let ePay = 0;
    let nCount = 0;
    let nPay = 0;
    let interest = 0;
    let balOct = 0;
    let balNov = 0;

    if (name === "นางมิ่งขวัญ เสาโร") {
        eCount = 3; ePay = 5000; nCount = 3; nPay = 3500; interest = 2295; balOct = 153000; balNov = 144500;
    } else if (name === "นายไพฑูรย์ ชัยหลาก") {
        eCount = 0; ePay = 0; nCount = 4; nPay = 3500; interest = 1868; balOct = 124500; balNov = 121000;
    } else if (name === "นางกรองแก้ว ปัตเตย์") {
        nCount = 7; nPay = 2000; interest = 720; balOct = 48000; balNov = 46000;
    } else if (name === "นางสาวชนิดา แสงกล้า") {
        nCount = 3; nPay = 3500; interest = 1845; balOct = 123000; balNov = 119500;
    } else if (name === "นางสาวเบญญาดา แสงเพชร") {
        nCount = 4; nPay = 1500; interest = 383; balOct = 25500; balNov = 24000;
    } else if (name === "นายดำรงณ์ สัมพันธ์") {
        nCount = 3; nPay = 3000; interest = 1335; balOct = 89000; balNov = 86000;
    } else if (name === "นางเทียบขวัญ ดวงจิตร") {
        nCount = 4; nPay = 1000; interest = 30; balOct = 2000; balNov = 1000;
    } else if (name === "นางสาวประกายรัตน์ จิตบุตร") {
        
    } else if (name === "นางชรินทร์ทิพย์ พรมพิลา") {
        nCount = 2; nPay = 2600; interest = 1161; balOct = 77400; balNov = 74800;
    } else if (name === "นายสาคร ยาสี") {
        eCount = 3; ePay = 5000; nCount = 4; nPay = 3000; interest = 1515; balOct = 101000; balNov = 93000;
    } else if (name === "นางสาวรัตนา เทียมศักดิ์") {
        nCount = 3; nPay = 2200; interest = 852; balOct = 56800; balNov = 54600;
    } else if (name === "นายจีราพัชร์ สารคร") {
        nCount = 4; nPay = 1500; interest = 233; balOct = 15500; balNov = 14000;
    } else if (name === "นางวิภาวี สุทธิประภา") {
        
    } else if (name === "นางพิชโชบล สิงห์รัมย์") {
        nCount = 2; nPay = 3500; interest = 2093; balOct = 139500; balNov = 136000;
    } else if (name === "นางสาวอภิชญา สุขเกษม") {
        nCount = 2; nPay = 3500; interest = 2198; balOct = 146500; balNov = 143000;
    } else if (name === "นางสาวทิพาธร ศิริเม") {
        nCount = 4; nPay = 3000; interest = 225; balOct = 15000; balNov = 12000;
    } else if (name === "นายวิวัฒน์ ถนัดค้า") {
        nCount = 4; nPay = 2000; interest = 630; balOct = 42000; balNov = 40000;
    } else if (name === "นางภัทรานิษฐ์ จันทราช") {
        nCount = 7; nPay = 3000; interest = 1305; balOct = 87000; balNov = 84000;
    } else if (name === "นายปัญญา ยิงป่า") {
        nCount = 3; nPay = 2500; interest = 1050; balOct = 70000; balNov = 67500;
    } else if (name === "นางสุภาพร วรรณสุข") {
        nCount = 8; nPay = 3500; interest = 1883; balOct = 125500; balNov = 122000;
    } else if (name === "นางมุทิตา จาบประโคน") {
        nCount = 2; nPay = 2600; interest = 1161; balOct = 77400; balNov = 74800;
    } else if (name === "นางฉวีวรรณ ชัยหลาก") {
        nCount = 10; nPay = 3500; interest = 1328; balOct = 88500; balNov = 85000;
    } else if (name === "นางสาวนุจริน บุญซ้อน") {
        nCount = 4; nPay = 3000; interest = 1365; balOct = 91000; balNov = 88000;
    } else if (name === "นายพัฒนพงษ์ จงใจงาม") {
        nCount = 3; nPay = 1500; interest = 150; balOct = 10000; balNov = 8500;
    } else if (name === "นางสาวสุดารัตน์ มณีตันติกุล") {
        nCount = 3; nPay = 3500; interest = 2145; balOct = 143000; balNov = 139500;
    } else if (name === "นายฉลองชัย ดวงจิตร") {
        nCount = 19; nPay = 2000; interest = 60; balOct = 4000; balNov = 2000;
    } else if (name === "นางสาวภาวนียา ชวมรัมย์") {
        nCount = 7; nPay = 2000; interest = 120; balOct = 8000; balNov = 6000;
    } else if (name === "นายมิตร ปุเลโต") {
        nCount = 6; nPay = 3500; interest = 1538; balOct = 102500; balNov = 99000;
    } else if (name === "นางสาวบวรลักษณ์ มโนวิสุทธ์") {
    } else if (name === "นางจารุณี ปัตเตย์") {
        nCount = 5; nPay = 2500; interest = 900; balOct = 60000; balNov = 57500;
    } else if (name === "นายทองหลา พลเยี่ยม") {
        eCount = 1; ePay = 2000; interest = 858; balOct = 57170; balNov = 55170;
    } else if (name === "นางทิพย์ประภา อุปชัย") {
        eCount = 1; ePay = 2500; interest = 1124; balOct = 74942; balNov = 72442;
    }
    
    result[name] = {
        stockPrevious: stockPrev,
        stockMonthly: stockMo,
        loanEmergencyCount: eCount,
        loanEmergencyPay: ePay,
        loanNormalCount: nCount,
        loanNormalPay: nPay,
        loanInterest: interest,
        loanBalanceOct: balOct,
        loanBalanceNov: balNov,
        interestAccumulated: interest
    };
});

let srcData = fs.readFileSync('src/data.ts', 'utf8');
let matchCount = 0;

for (const name in result) {
  const data = result[name];
  // Replace the properties for this member
  // Find the block starting with "name": "Name"
  const escapedName = name.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');
  const regex = new RegExp(`("name":\\s*"\\s*${escapedName}\\s*",[^}]+?})`, 'g');
  if (!srcData.match(regex)) {
      console.log("No match for:", name);
  }
  srcData = srcData.replace(regex, (match) => {
    matchCount++;
    // We parse the JSON-like part by replacing it manually
    let newMatch = match;
    for (const key in data) {
      const val = data[key];
      // If the key exists, replace it
      if (newMatch.includes(`"${key}"`)) {
        newMatch = newMatch.replace(new RegExp(`"${key}":\\s*\\d+`), `"${key}": ${val}`);
      } else {
        // Otherwise add it before the closing brace
        newMatch = newMatch.replace(/}\s*$/, `, "${key}": ${val}\n  }`);
      }
    }
    return newMatch;
  });
}

fs.writeFileSync('src/data.ts', srcData, 'utf8');
console.log("Done. Matched:", matchCount);
