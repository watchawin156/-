import { Member, AppSettings, ExpenseTransaction } from "./types";

export function formatNum(value: number, decimals: number = 0, showDashForZero: boolean = true): string {
  const rounded = Math.round(value);
  if (rounded === 0 && showDashForZero) return "-";
  return rounded.toLocaleString("th-TH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export const FISCAL_MONTHS = [
  "ต.ค.", "พ.ย.", "ธ.ค.", "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย."
];

export const FULL_FISCAL_MONTHS = [
  "ตุลาคม", "พฤศจิกายน", "ธันวาคม", "มกราคม", "กุมภาพันธ์", "มีนาคม",
  "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน"
];

export function getCurrentThaiFiscalYear(date: Date = new Date()): string {
  const month = date.getMonth() + 1; // 1-12
  const gYear = date.getFullYear();
  return String(month >= 10 ? gYear + 544 : gYear + 543);
}

export function getCurrentThaiMonthFull(date: Date = new Date()): string {
  const calendarFull = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
  ];
  return calendarFull[date.getMonth()] || "ตุลาคม";
}

export function getCurrentThaiMonthShort(date: Date = new Date()): string {
  return getShortMonthName(getCurrentThaiMonthFull(date));
}

export const getShortMonthName = (longName: string): string => {
  if (!longName) return getCurrentThaiMonthShort();
  const mapping: Record<string, string> = {
    "ตุลาคม": "ต.ค.", "พฤศจิกายน": "พ.ย.", "ธันวาคม": "ธ.ค.",
    "มกราคม": "ม.ค.", "กุมภาพันธ์": "ก.พ.", "มีนาคม": "มี.ค.",
    "เมษายน": "เม.ย.", "พฤษภาคม": "พ.ค.", "มิถุนายน": "มิ.ย.",
    "กรกฎาคม": "ก.ค.", "สิงหาคม": "ส.ค.", "กันยายน": "ก.ย.",
    "ต.ค.": "ต.ค.", "พ.ย.": "พ.ย.", "ธ.ค.": "ธ.ค.",
    "ม.ค.": "ม.ค.", "ก.พ.": "ก.พ.", "มี.ค.": "มี.ค.",
    "เม.ย.": "เม.ย.", "พ.ค.": "พ.ค.", "มิ.ย.": "มิ.ย.",
    "ก.ค.": "ก.ค.", "ส.ค.": "ส.ค.", "ก.ย.": "ก.ย."
  };
  for (const [long, short] of Object.entries(mapping)) {
    if (longName.includes(long)) return short;
  }
  return "ต.ค.";
};

export const getFullMonthName = (monthInput: string): string => {
  if (!monthInput) return getCurrentThaiMonthFull();
  const short = getShortMonthName(monthInput);
  const idx = FISCAL_MONTHS.indexOf(short);
  return idx >= 0 ? FULL_FISCAL_MONTHS[idx] : "ตุลาคม";
};

export const getPreviousThaiMonth = (monthFullOrShort: string): string => {
  const full = getFullMonthName(monthFullOrShort);
  const idx = FULL_FISCAL_MONTHS.indexOf(full);
  if (idx <= 0) return "กันยายน";
  return FULL_FISCAL_MONTHS[idx - 1];
};

export const getNextThaiMonth = (monthFullOrShort: string): string => {
  const full = getFullMonthName(monthFullOrShort);
  const idx = FULL_FISCAL_MONTHS.indexOf(full);
  if (idx < 0 || idx >= 11) return "ตุลาคม";
  return FULL_FISCAL_MONTHS[idx + 1];
};

export const getMeetingDateKey = (fiscalYear: string, monthFullOrShort: string): string => {
  const short = getShortMonthName(monthFullOrShort);
  return `${fiscalYear || getCurrentThaiFiscalYear()}-${short}`;
};

export const getMeetingCutoffIso = (
  settings: Pick<AppSettings, "fiscalYear" | "meetingDates">,
  monthFullOrShort: string
): string => {
  const key = getMeetingDateKey(settings.fiscalYear, monthFullOrShort);
  return settings.meetingDates?.[key] || "";
};

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
];

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

export interface ParsedDateParts {
  day: number;
  month: number; // 1-12
  gregorianYear: number;
  beYear: number;
  hours?: number;
  minutes?: number;
}

export function parseDateParts(dateInput?: string | Date | null): ParsedDateParts | null {
  if (!dateInput) return null;

  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return null;
    const gYear = dateInput.getFullYear();
    return {
      day: dateInput.getDate(),
      month: dateInput.getMonth() + 1,
      gregorianYear: gYear,
      beYear: gYear + 543,
      hours: dateInput.getHours(),
      minutes: dateInput.getMinutes(),
    };
  }

  const trimmed = String(dateInput).trim();
  if (!trimmed) return null;

  // ISO timestamp e.g. 2024-10-01T14:30:00.000Z
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const dt = new Date(trimmed);
    if (!isNaN(dt.getTime())) {
      const gYear = dt.getFullYear();
      return {
        day: dt.getDate(),
        month: dt.getMonth() + 1,
        gregorianYear: gYear,
        beYear: gYear + 543,
        hours: dt.getHours(),
        minutes: dt.getMinutes(),
      };
    }
  }

  // YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    let year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const beYear = year >= 2400 ? year : year + 543;
      const gregorianYear = year >= 2400 ? year - 543 : year;
      return { day, month, gregorianYear, beYear };
    }
  }

  // DD/MM/YYYY or D/M/YY
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const month = parseInt(slashMatch[2], 10);
    let year = parseInt(slashMatch[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      if (year < 100) {
        year = 2500 + year;
      }
      const beYear = year >= 2400 ? year : year + 543;
      const gregorianYear = year >= 2400 ? year - 543 : year;
      return { day, month, gregorianYear, beYear };
    }
  }

  // Thai format e.g. "1 ต.ค. 67", "1 ต.ค. 2568", "17 มิถุนายน 2567"
  const spaceParts = trimmed.split(/\s+/);
  if (spaceParts.length === 3) {
    const day = parseInt(spaceParts[0], 10);
    const monthToken = spaceParts[1];
    const yearToken = parseInt(spaceParts[2], 10);

    let monthIdx = THAI_MONTHS_SHORT.indexOf(monthToken);
    if (monthIdx === -1) {
      monthIdx = THAI_MONTHS_FULL.indexOf(monthToken);
    }

    if (!isNaN(day) && day >= 1 && day <= 31 && monthIdx !== -1 && !isNaN(yearToken)) {
      let year = yearToken;
      if (year < 100) {
        year = 2500 + year;
      }
      const beYear = year >= 2400 ? year : year + 543;
      const gregorianYear = year >= 2400 ? year - 543 : year;
      return { day, month: monthIdx + 1, gregorianYear, beYear };
    }
  }

  return null;
}

export function parseAnyDateToDate(dateInput?: string | Date | null): Date | null {
  const parts = parseDateParts(dateInput);
  if (!parts) return null;
  return new Date(parts.gregorianYear, parts.month - 1, parts.day, parts.hours || 0, parts.minutes || 0);
}

/**
 * Converts any recognized date string or Date object into a strictly valid
 * Gregorian ISO date string ("YYYY-MM-DD") for safe use in ThaiDatePicker.
 * Returns "" if empty or invalid so date-fns never throws RangeError: Invalid time value.
 */
export function toIsoDateString(dateInput?: string | Date | null): string {
  const parts = parseDateParts(dateInput);
  if (!parts) return "";
  const { gregorianYear, month, day } = parts;
  if (gregorianYear < 1900 || gregorianYear > 2200) return "";
  const dt = new Date(gregorianYear, month - 1, day);
  if (
    isNaN(dt.getTime()) ||
    dt.getFullYear() !== gregorianYear ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return "";
  }
  const yyyy = String(gregorianYear).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats any recognized date into DD/MM/YYYY (4-digit Thai Buddhist Era, e.g. 01/10/2567).
 * Non-date strings (such as category labels like "สมาชิกใหม่", "กู้สามัญ", "-") are returned unchanged.
 */
export function formatThaiDate(dateInput?: string | Date | null): string {
  if (dateInput === null || dateInput === undefined) return "";
  if (typeof dateInput === "string" && !dateInput.trim()) return "";
  const parts = parseDateParts(dateInput);
  if (!parts) {
    return typeof dateInput === "string" ? dateInput : "";
  }
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  const yyyy = String(parts.beYear).padStart(4, "0");
  return `${dd}/${mm}/${yyyy}`;
}

export function formatThaiDateTime(dateInput?: string | Date | null): string {
  const parts = parseDateParts(dateInput);
  if (!parts) {
    return typeof dateInput === "string" ? dateInput : "";
  }
  const dd = String(parts.day).padStart(2, "0");
  const mm = String(parts.month).padStart(2, "0");
  const yyyy = String(parts.beYear).padStart(4, "0");
  const hh = String(parts.hours ?? 0).padStart(2, "0");
  const min = String(parts.minutes ?? 0).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export const getRegisterMonthIndex = (registerDate?: string): number => {
  if (!registerDate) return -1;
  const parsed = parseDateParts(registerDate);
  let monthNum = parsed ? parsed.month : -1;

  if (monthNum === -1) {
    if (registerDate.includes("-")) {
      const parts = registerDate.split("-");
      if (parts.length >= 2) monthNum = parseInt(parts[1], 10);
    } else if (registerDate.includes("/")) {
      const parts = registerDate.split("/");
      if (parts.length >= 2) monthNum = parseInt(parts[1], 10);
    }
  }

  if (monthNum === -1 || isNaN(monthNum)) return -1;

  if (monthNum >= 10) {
    return monthNum - 10;
  } else {
    return monthNum + 2;
  }
};

export const getMemberStockBreakdown = (m: Member, activeMonthName: string) => {
  const shortActive = getShortMonthName(activeMonthName);
  const activeIdx = FISCAL_MONTHS.indexOf(shortActive);
  
  const regMonthIdx = m.registerDate ? getRegisterMonthIndex(m.registerDate) : -1;
  
  let stockPreviousYear = m.stockPreviousYear !== undefined ? m.stockPreviousYear : m.stockPrevious;
  if (regMonthIdx > 0) {
    stockPreviousYear = 0;
  }

  const stockMonths = m.stockMonths || {};
  
  const monthsData: Record<string, number> = {};
  let sumMonths = 0;
  
  const longMonthNames = [
    "ตุลาคม", "พฤศจิกายน", "ธันวาคม", "มกราคม", "กุมภาพันธ์", "มีนาคม",
    "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน"
  ];

  FISCAL_MONTHS.forEach((mo, idx) => {
    if (idx > activeIdx) {
      monthsData[mo] = 0; // Not reached yet
    } else if (regMonthIdx !== -1 && idx < regMonthIdx) {
      monthsData[mo] = 0; // Before joined
    } else {
      const defaultMonthly = m.stockMonthly || 0;
      const longName = longMonthNames[idx];
      const monthVal = stockMonths[longName] !== undefined
        ? stockMonths[longName]
        : stockMonths[mo] !== undefined
          ? stockMonths[mo]
          : defaultMonthly;
      monthsData[mo] = monthVal;
      sumMonths += monthVal;
    }
  });

  const totalStock = stockPreviousYear + sumMonths;

  return {
    stockPreviousYear,
    monthsData,
    sumMonths,
    totalStock
  };
};

export function calculateRetirement(member: Member, settings: AppSettings) {
  if (!member.birthDate) return { age: 0, type: member.employmentType || "unknown" };
  const birth = parseAnyDateToDate(member.birthDate) || new Date(member.birthDate);
  if (isNaN(birth.getTime())) return { age: 0, type: member.employmentType || "unknown" };

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) {
    age--;
  }

  const empType = member.employmentType || "civil_servant";
  const isGovEmployee = empType === "gov_employee" || empType === "พนักงานราชการ";

  if (isGovEmployee && member.contractEndDate) {
    const contractEnd = parseAnyDateToDate(member.contractEndDate) || new Date(member.contractEndDate);
    if (!isNaN(contractEnd.getTime())) {
      const monthsLeft = (contractEnd.getFullYear() - today.getFullYear()) * 12 + (contractEnd.getMonth() - today.getMonth());
      const yearsLeft = Math.floor(monthsLeft / 12);
      const remainingMonths = monthsLeft % 12;
      return { age, yearsLeft, remainingMonths, type: "gov_employee", contractEnd: contractEnd.getFullYear() };
    }
  }

  // Standard retirement at 60 (or configured age): born Oct 1–Dec 31 retires Sep 30 of next year
  const retireAge = settings.civilServantRetirementAge || 60;
  let retireYear = birth.getFullYear() + retireAge;
  if (birth.getMonth() > 8) retireYear++;
  const retireDate = new Date(retireYear, 8, 30);
  const monthsLeft = (retireDate.getFullYear() - today.getFullYear()) * 12 + (retireDate.getMonth() - today.getMonth());
  const yearsLeft = Math.floor(monthsLeft / 12);
  const remainingMonths = monthsLeft % 12;
  return {
    age,
    retireYear,
    retireDateStr: `30/09/${retireYear + 543}`,
    yearsLeft,
    remainingMonths,
    type: "civil_servant",
  };
}

// Convert a number into Thai Baht text (e.g. 149226.00 -> หนึ่งแสนสี่หมื่นเก้าพันสองร้อยยี่สิบหกบาทถ้วน)
export function thaiBahtText(num: number): string {
  if (!Number.isFinite(num) || isNaN(num)) return "ศูนย์บาทถ้วน";
  const rounded = Math.round(num * 100) / 100;
  if (rounded === 0) return "ศูนย์บาทถ้วน";

  const isNegative = rounded < 0;
  const absNum = Math.abs(rounded);

  // Split into Baht and Satang
  const parts = absNum.toFixed(2).split(".");
  const bahtVal = parseInt(parts[0], 10);
  const satangVal = parseInt(parts[1], 10);

  let result = isNegative ? "ลบ" : "";

  if (bahtVal > 0) {
    result += convertSection(bahtVal) + "บาท";
  }

  if (satangVal > 0) {
    result += convertSection(satangVal) + "สตางค์";
  } else {
    if (bahtVal > 0) {
      result += "ถ้วน";
    }
  }

  return result || "ศูนย์บาทถ้วน";
}

function convertSection(num: number): string {
  const thaiNums = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  const thaiUnits = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"];

  let text = "";
  const numStr = num.toString();
  const len = numStr.length;

  for (let i = 0; i < len; i++) {
    const d = parseInt(numStr.charAt(i), 10);
    const pos = len - 1 - i;

    if (d !== 0) {
      if (pos % 6 === 1 && d === 1) {
        text += "";
      } else if (pos % 6 === 1 && d === 2) {
        text += "ยี่";
      } else if (pos % 6 === 0 && d === 1 && i > 0 && len > 1) {
        text += "เอ็ด";
        continue;
      } else {
        text += thaiNums[d];
      }

      text += thaiUnits[pos % 6];
    }

    if (pos > 0 && pos % 6 === 0) {
      text += "ล้าน";
    }
  }

  return text;
}

export function getUniformSchoolRowCount(members: Member[], minRows = 15): number {
  const countsBySchool = new Map<string, number>();
  members.forEach((m) => {
    const key = m.school || "ไม่ระบุ";
    countsBySchool.set(key, (countsBySchool.get(key) || 0) + 1);
  });
  let maxInSchool = 0;
  countsBySchool.forEach((count) => {
    if (count > maxInSchool) maxInSchool = count;
  });
  return Math.max(minRows, maxInSchool, countsBySchool.size);
}

