import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { Member, AppSettings } from "../../types";
import { formatNum, thaiBahtText, getMemberStockBreakdown, FISCAL_MONTHS, getShortMonthName } from "../../utils";
import { styles, padArray } from "./pdfStyles";

interface PDFDocument3Props {
  members: Member[];
  settings: AppSettings;
  schoolName: string;
  selectedMonth?: string;
  minRows?: number;
  subtitleSuffix?: string;
  isUpdated?: boolean;
}

const monthNames = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
];

const formatBaht = (amount: number) => {
  if (!amount) return { baht: "", satang: "" };
  const str = amount.toFixed(2);
  const [b, s] = str.split(".");
  return {
    baht: formatNum(parseFloat(b), 0),
    satang: s === "00" ? "" : s
  };
};

const localStyles = {
  headerText: {
    fontSize: 16,
    fontWeight: "bold" as const,
    textAlign: "center" as const,
  },
  cellText: {
    fontSize: 16,
  },
  cellTextCenter: {
    fontSize: 16,
    textAlign: "center" as const,
  },
  cellTextBoldCenter: {
    fontSize: 16,
    fontWeight: "bold" as const,
    textAlign: "center" as const,
  },
};

const VerticalText = ({ text, height = 80 }: { text: string, height?: number }) => (
  <View style={{ width: '100%', height: height, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
    <Text style={{ transform: "rotate(-90deg)", width: height, textAlign: "center", fontSize: 16, fontWeight: "bold" }}>{text}</Text>
  </View>
);

export const PDFDocument3Page = ({ members, settings, schoolName, selectedMonth, minRows = 15, subtitleSuffix, isUpdated }: PDFDocument3Props) => {
  const baseMonth = selectedMonth && selectedMonth !== "ทั้งหมด" ? selectedMonth : settings.monthName;
  const curMonthText = baseMonth || "ตุลาคม";
  const shortCurMonth = getShortMonthName(curMonthText);
  const curIdx = FISCAL_MONTHS.indexOf(shortCurMonth);
  
  const curMonthIdx = monthNames.indexOf(curMonthText);
  const prevMonthIdx = curMonthIdx - 1 < 0 ? 11 : curMonthIdx - 1;
  const prevMonthText = monthNames[prevMonthIdx];
  const nextMonthIdx = (curMonthIdx + 1) % 12;
  const nextMonthText = monthNames[nextMonthIdx];

  const memberDetails = members.map(m => {
    let stockPrev = (m as any).calculatedStockPrevious !== undefined
      ? (m as any).calculatedStockPrevious
      : m.stockPrevious;
      
    if ((m as any).calculatedStockPrevious === undefined) {
      if (curIdx > 0) {
        const prevBreakdown = getMemberStockBreakdown(m, FISCAL_MONTHS[curIdx - 1]);
        stockPrev = prevBreakdown.totalStock;
      } else if (curIdx === 0) {
        const curBreakdown = getMemberStockBreakdown(m, FISCAL_MONTHS[0]);
        stockPrev = curBreakdown.stockPreviousYear;
      }
    }

    return {
      ...m,
      calculatedStockPrevious: stockPrev,
    };
  });

  const targetRows = Math.max(minRows, memberDetails.length);
  const paddedMembers = padArray(memberDetails, targetRows, {
    id: -1,
    memberId: "",
    name: "",
    fee: 0,
    stockPrevious: 0,
    calculatedStockPrevious: 0,
    stockMonthly: 0,
    loanEmergencyPay: 0,
    loanNormalPay: 0,
    loanInterest: 0,
    loanBalanceOct: 0,
    loanBalanceNov: 0,
    interestAccumulated: 0,
  } as any);

  const totalFee = memberDetails.reduce((sum, m) => sum + (m.fee || 0), 0);
  const totalStockPrev = memberDetails.reduce((sum, m) => sum + m.calculatedStockPrevious, 0);
  const totalStockMonth = memberDetails.reduce((sum, m) => sum + (m.stockMonthly || 0), 0);
  const totalStockSum = memberDetails.reduce((sum, m) => sum + (m.calculatedStockPrevious + (m.stockMonthly || 0)), 0);
  const totalLoanEmergency = memberDetails.reduce((sum, m) => sum + (m.loanEmergencyPay || 0), 0);
  const totalLoanNormal = memberDetails.reduce((sum, m) => sum + (m.loanNormalPay || 0), 0);
  const totalLoanInterest = memberDetails.reduce((sum, m) => sum + (m.loanInterest || 0), 0);
  const totalBalanceBoth = memberDetails.reduce((sum, m) => sum + ((m.stockMonthly || 0) + (m.loanEmergencyPay || 0) + (m.loanNormalPay || 0) + (m.loanInterest || 0)), 0);
  const totalBalanceOct = memberDetails.reduce((sum, m) => sum + (m.loanBalanceJun !== undefined && curMonthText === "มิถุนายน" ? m.loanBalanceJun : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0) + (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0))), 0);
  const totalBalanceNov = memberDetails.reduce((sum, m) => sum + (m.loanBalanceJul !== undefined && curMonthText === "มิถุนายน" ? m.loanBalanceJul : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0))), 0);
  const totalInterestAccum = memberDetails.reduce((sum, m) => sum + (m.interestAccumulated || 0), 0);

  return (
    <Page size="A4" orientation="landscape" style={styles.page}>
      <View style={styles.header}>
        <Text style={[styles.title, { fontWeight: "bold" }]}>บัญชีแสดงรายละเอียดเงินสวัสดิการออมทรัพย์กลุ่มครูปราสาท</Text>
        <Text style={[styles.subtitle, { fontWeight: "bold", marginTop: 4 }]}>
          {schoolName}  ประจำเดือน {curMonthText} พ.ศ. {settings.fiscalYear}
          {subtitleSuffix ? ` ${subtitleSuffix}` : ""}
          {isUpdated ? " (อัพเดท)" : ""}
        </Text>
      </View>

      <View style={styles.table}>
        <View style={styles.tableRow}>
          <View style={[styles.tableColHeader, { width: "3%", height: 80, padding: 0 }]}><VerticalText text="ที่" height={80} /></View>
          <View style={[styles.tableColHeader, { width: "5%", height: 80, padding: 0 }]}><VerticalText text="สมาชิกเลขที่" height={80} /></View>
          <View style={[styles.tableColHeader, { width: "20%", height: 80, justifyContent: 'center' }]}><Text style={[localStyles.headerText]}>ชื่อ - สกุล</Text></View>
          <View style={[styles.tableColHeader, { width: "3%", height: 80, padding: 0 }]}><VerticalText text="ค่าธรรมเนียม" height={80} /></View>
          
          {/* หุ้นสะสม */}
          <View style={[styles.tableColHeader, { width: "18%", padding: 0, flexDirection: "column" }]}>
            <View style={{ borderBottomWidth: 1, borderColor: "#000", width: "100%", height: 25, justifyContent: "center" }}><Text style={[localStyles.headerText]}>หุ้นสะสม (บาท)</Text></View>
            <View style={{ flexDirection: "row", width: "100%", height: 55 }}>
              <View style={{ width: "33.33%", borderRightWidth: 1, borderColor: "#000", justifyContent: "center" }}><Text style={[localStyles.headerText]}>หุ้นสะสม{"\n"}เดือน{"\n"}{prevMonthText}</Text></View>
              <View style={{ width: "33.33%", borderRightWidth: 1, borderColor: "#000", justifyContent: "center" }}><Text style={[localStyles.headerText]}>ค่าหุ้น{"\n"}รายเดือน</Text></View>
              <View style={{ width: "33.33%", justifyContent: "center" }}><Text style={[localStyles.headerText]}>ทุนเรือนหุ้น{"\n"}รวม</Text></View>
            </View>
          </View>

          {/* ยอดหักเงินกู้ */}
          <View style={[styles.tableColHeader, { width: "22%", padding: 0, flexDirection: "column" }]}>
            <View style={{ borderBottomWidth: 1, borderColor: "#000", width: "100%", height: 25, justifyContent: "center" }}><Text style={[localStyles.headerText]}>ยอดหักเงินกู้</Text></View>
            <View style={{ flexDirection: "row", width: "100%", height: 55 }}>
              <View style={{ width: "75%", borderRightWidth: 1, borderColor: "#000", flexDirection: "column" }}>
                <View style={{ borderBottomWidth: 1, borderColor: "#000", width: "100%", height: 25, justifyContent: "center" }}><Text style={[localStyles.headerText]}>เงินกู้</Text></View>
                <View style={{ flexDirection: "row", width: "100%", height: 30 }}>
                  <View style={{ width: "50%", borderRightWidth: 1, borderColor: "#000", justifyContent: "center" }}><Text style={[localStyles.headerText]}>ฉุกเฉิน</Text></View>
                  <View style={{ width: "50%", justifyContent: "center" }}><Text style={[localStyles.headerText]}>สามัญ</Text></View>
                </View>
              </View>
              <View style={{ width: "25%", justifyContent: "center" }}><Text style={[localStyles.headerText]}>ดอกเบี้ย</Text></View>
            </View>
          </View>

          {/* รวมเงินทั้งสิ้น */}
          <View style={[styles.tableColHeader, { width: "9%", justifyContent: "center" }]}>
            <Text style={[localStyles.headerText]}>รวมเงิน{"\n"}ทั้งสิ้น</Text>
          </View>

          {/* เงินกู้คงเหลือ */}
          <View style={[styles.tableColHeader, { width: "14%", padding: 0, flexDirection: "column" }]}>
            <View style={{ borderBottomWidth: 1, borderColor: "#000", width: "100%", height: 25, justifyContent: "center" }}><Text style={[localStyles.headerText]}>เงินกู้คงเหลือ</Text></View>
            <View style={{ flexDirection: "row", width: "100%", height: 55 }}>
              <View style={{ width: "50%", borderRightWidth: 1, borderColor: "#000", justifyContent: "center" }}><Text style={[localStyles.headerText]}>เดือน{"\n"}{curMonthText}</Text></View>
              <View style={{ width: "50%", justifyContent: "center" }}><Text style={[localStyles.headerText]}>เดือน{"\n"}{nextMonthText}</Text></View>
            </View>
          </View>

          {/* ดอกเบี้ยสะสม */}
          <View style={[styles.tableColHeader, { width: "6%", justifyContent: "center" }]}>
            <Text style={[localStyles.headerText]}>ดอกเบี้ย{"\n"}สะสม</Text>
          </View>
        </View>

        {paddedMembers.map((m, idx) => {
          const isFilled = m.id !== -1;
          const rowTotal = isFilled ? m.stockMonthly + m.loanEmergencyPay + m.loanNormalPay + m.loanInterest : 0;
          const totalBahtSatang = formatBaht(rowTotal);
          const interestBahtSatang = formatBaht(m.interestAccumulated);

          return (
            <View style={styles.tableRow} key={idx}>
              <View style={[styles.tableCol, { width: "3%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? idx + 1 : " "}</Text></View>
              <View style={[styles.tableCol, { width: "5%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? m.memberId : " "}</Text></View>
              <View style={[styles.tableCol, { width: "20%" }]}><Text style={[localStyles.cellText, { paddingLeft: 4 }]} wrap={false}>{isFilled ? m.name : " "}</Text></View>
              <View style={[styles.tableCol, { width: "3%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? (m.fee > 0 ? formatNum(m.fee) : "-") : " "}</Text></View>
              
              <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? (m.calculatedStockPrevious > 0 ? formatNum(m.calculatedStockPrevious, 0) : "-") : " "}</Text></View>
              <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? (m.stockMonthly > 0 ? formatNum(m.stockMonthly, 0) : "-") : " "}</Text></View>
              <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? (m.calculatedStockPrevious + m.stockMonthly > 0 ? formatNum(m.calculatedStockPrevious + m.stockMonthly, 0) : "-") : " "}</Text></View>

              <View style={[styles.tableCol, { width: "8.25%", padding: 0, flexDirection: 'row' }]}>
                {isFilled && m.loanEmergencyPay > 0 ? (
                  <>
                    <View style={{ width: '33%', borderRightWidth: 1, borderColor: '#000', borderStyle: 'dashed', justifyContent: 'center', height: '100%' }}>
                      <Text style={localStyles.cellTextCenter}>{m.loanEmergencyCount || 3}</Text>
                    </View>
                    <View style={{ width: '67%', justifyContent: 'center', height: '100%' }}>
                      <Text style={localStyles.cellTextCenter}>{formatNum(m.loanEmergencyPay, 0)}</Text>
                    </View>
                  </>
                ) : <View style={{ flex: 1, justifyContent: 'center' }}><Text style={localStyles.cellTextCenter}>{isFilled ? "-" : " "}</Text></View>}
              </View>
              
              <View style={[styles.tableCol, { width: "8.25%", padding: 0, flexDirection: 'row' }]}>
                {isFilled && m.loanNormalPay > 0 ? (
                  <>
                    <View style={{ width: '33%', borderRightWidth: 1, borderColor: '#000', borderStyle: 'dashed', justifyContent: 'center', height: '100%' }}>
                      <Text style={localStyles.cellTextCenter}>{m.loanNormalCount || 4}</Text>
                    </View>
                    <View style={{ width: '67%', justifyContent: 'center', height: '100%' }}>
                      <Text style={localStyles.cellTextCenter}>{formatNum(m.loanNormalPay, 0)}</Text>
                    </View>
                  </>
                ) : <View style={{ flex: 1, justifyContent: 'center' }}><Text style={localStyles.cellTextCenter}>{isFilled ? "-" : " "}</Text></View>}
              </View>

              <View style={[styles.tableCol, { width: "5.5%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? (m.loanInterest > 0 ? formatNum(m.loanInterest, 0) : "-") : " "}</Text></View>

              <View style={[styles.tableCol, { width: "9%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? (rowTotal > 0 ? formatNum(rowTotal, 2) : "-") : " "}</Text></View>

              <View style={[styles.tableCol, { width: "7%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? ((m.loanBalanceJun !== undefined && curMonthText === "มิถุนายน" ? m.loanBalanceJun : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0) + (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0))) > 0 ? formatNum(m.loanBalanceJun !== undefined && curMonthText === "มิถุนายน" ? m.loanBalanceJun : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0) + (m.loanNormalPay || 0) + (m.loanEmergencyPay || 0)), 0) : "-") : " "}</Text></View>
              <View style={[styles.tableCol, { width: "7%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? ((m.loanBalanceJul !== undefined && curMonthText === "มิถุนายน" ? m.loanBalanceJul : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0))) > 0 ? formatNum(m.loanBalanceJul !== undefined && curMonthText === "มิถุนายน" ? m.loanBalanceJul : ((m.loanBalanceOct || 0) + (m.loanBalanceNov || 0)), 0) : "-") : " "}</Text></View>

              <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextCenter}>{isFilled ? (m.interestAccumulated > 0 ? formatNum(m.interestAccumulated, 0) : "-") : " "}</Text></View>
            </View>
          );
        })}

        <View style={styles.tableRow}>
          <View style={[styles.tableCol, { width: "28%" }]}><Text style={localStyles.cellTextBoldCenter}>รวมทั้งสิ้น</Text></View>
          <View style={[styles.tableCol, { width: "3%" }]}><Text style={localStyles.cellTextBoldCenter}>{totalFee > 0 ? formatNum(totalFee, 0) : "0"}</Text></View>
          <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalStockPrev, 0)}</Text></View>
          <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalStockMonth, 0)}</Text></View>
          <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalStockSum, 0)}</Text></View>

          <View style={[styles.tableCol, { width: "8.25%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalLoanEmergency, 0)}</Text></View>
          <View style={[styles.tableCol, { width: "8.25%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalLoanNormal, 0)}</Text></View>
          <View style={[styles.tableCol, { width: "5.5%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalLoanInterest, 0)}</Text></View>

          <View style={[styles.tableCol, { width: "9%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalBalanceBoth, 2)}</Text></View>

          <View style={[styles.tableCol, { width: "7%" }]}><Text style={localStyles.cellTextBoldCenter}>{totalBalanceOct > 0 ? formatNum(totalBalanceOct, 0) : ""}</Text></View>
          <View style={[styles.tableCol, { width: "7%" }]}><Text style={localStyles.cellTextBoldCenter}>{totalBalanceNov > 0 ? formatNum(totalBalanceNov, 0) : ""}</Text></View>

          <View style={[styles.tableCol, { width: "6%" }]}><Text style={localStyles.cellTextBoldCenter}>{formatNum(totalInterestAccum, 0)}</Text></View>
        </View>

        <View style={styles.tableRow}>
          <View style={[styles.tableCol, { width: "31%" }]}><Text style={localStyles.cellTextBoldCenter}>รวมเงิน (ตัวอักษร)</Text></View>
          <View style={[styles.tableCol, { width: "69%" }]}><Text style={localStyles.cellTextBoldCenter}>{thaiBahtText(totalBalanceBoth)}</Text></View>
        </View>
      </View>

      <View wrap={false} style={{ flexDirection: "row", marginTop: 10 }}>
        <View style={{ width: "30%" }}>
          <Text style={[styles.bold, { fontSize: 16 }]}>โอนเงิน บัญชีกลุ่มสวัสดิการครูปราสาท</Text>
          <Text style={[styles.bold, { fontSize: 16, marginTop: 4, marginLeft: 20 }]}>020-1898-49905</Text>
          <Text style={[styles.bold, { fontSize: 16, marginTop: 4, marginLeft: 30 }]}>ธนาคาร ธกส.</Text>
        </View>
        <View style={{ width: "70%", flexDirection: "column", gap: 15, marginTop: 5 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
            <Text style={{ fontSize: 16 }}>(ลงชื่อ)................................................ประธาน</Text>
            <Text style={{ fontSize: 16 }}>(ลงชื่อ)........................................................เหรัญญิก</Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
            <Text style={{ fontSize: 16 }}>(ลงชื่อ)................................................ผู้ตรวจ</Text>
            <Text style={{ fontSize: 16 }}>(ลงชื่อ)........................................................ผู้ตรวจ</Text>
          </View>
        </View>
      </View>
    </Page>
  );
};

export const PDFDocument3 = ({ members, settings, schoolName, selectedMonth, minRows }: PDFDocument3Props) => {
  return (
    <Document>
      <PDFDocument3Page members={members} settings={settings} schoolName={schoolName} selectedMonth={selectedMonth} minRows={minRows} />
    </Document>
  );
};
