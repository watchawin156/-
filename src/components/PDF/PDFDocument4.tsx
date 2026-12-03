import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { Member, AppSettings } from "../../types";
import { formatNum, getMemberStockBreakdown, FISCAL_MONTHS } from "../../utils";
import { styles, padArray } from "./pdfStyles";

interface PDFDocument4Props {
  members: Member[];
  settings: AppSettings;
  schoolName: string;
  selectedMonth?: string;
  minRows?: number;
  isIndividualBilling?: boolean;
  isUpdated?: boolean;
}

export const PDFDocument4Page = ({ members, settings, schoolName, selectedMonth, minRows = 15, isIndividualBilling, isUpdated }: PDFDocument4Props) => {
  const baseMonth = selectedMonth && selectedMonth !== "ทั้งหมด" ? selectedMonth : settings.monthName;
  const activeMonthName = baseMonth || "ตุลาคม";

  // Calculate detailed values for existing members
  const memberDetails = members.map(m => {
    const bd = getMemberStockBreakdown(m, activeMonthName);
    return {
      ...m,
      bd
    };
  });

  const targetRows = Math.max(minRows, memberDetails.length);
  const paddedDetails = padArray(memberDetails, targetRows, {
    id: -1,
    memberId: "",
    name: "",
    bd: {
      stockPreviousYear: 0,
      monthsData: FISCAL_MONTHS.reduce((acc, mo) => ({ ...acc, [mo]: 0 }), {}),
      sumMonths: 0,
      totalStock: 0
    }
  } as any);

  const totalPrevious = memberDetails.reduce((sum, m) => sum + m.bd.stockPreviousYear, 0);
  const totalSummed = memberDetails.reduce((sum, m) => sum + m.bd.totalStock, 0);

  return (
    <Page size="A4" orientation="landscape" style={styles.page}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {isIndividualBilling
            ? `บัญชีแสดงรายละเอียดเงินค่าหุ้นปีงบประมาณ ${settings.fiscalYear} ${schoolName}${isUpdated ? " (อัพเดท)" : ""}`
            : `บัญชีแสดงรายละเอียดเงินค่าหุ้น รายเดือนและยกมา ปีงบประมาณ ${settings.fiscalYear} ${schoolName}${isUpdated ? " (อัพเดท)" : ""}`}
        </Text>
        <Text style={styles.subtitle}>
          สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท{isIndividualBilling ? " (สำหรับแจ้งยอดเรียกเก็บ)" : ""}
        </Text>
      </View>

      <View style={styles.table}>
        <View style={styles.tableRow}>
          <View style={[styles.tableColHeader, { width: "3%", height: 30 }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
          <View style={[styles.tableColHeader, { width: "5%", height: 30 }]}><Text style={styles.cellTextBoldCenter}>สมาชิกเลขที่</Text></View>
          <View style={[styles.tableColHeader, { width: "18%", height: 30 }]}><Text style={styles.cellTextBoldCenter}>ชื่อ - สกุล</Text></View>
          
          <View style={[styles.tableColHeader, { width: "6%", height: 30 }]}><Text style={styles.cellTextBoldCenter}>ยกมาต้นปี</Text></View>
          {FISCAL_MONTHS.map(mo => (
            <View key={mo} style={[styles.tableColHeader, { width: "4.5%", height: 30 }]}><Text style={styles.cellTextBoldCenter}>{mo}</Text></View>
          ))}

          <View style={[styles.tableColHeader, { width: "14%", height: 30 }]}><Text style={styles.cellTextBoldCenter}>รวมทุนเรือนหุ้น</Text></View>
        </View>

        {paddedDetails.map((m: any, idx) => {
          const isFilled = m.id !== -1;
          return (
            <View style={styles.tableRow} key={idx}>
              <View style={[styles.tableCol, { width: "3%" }]}><Text style={styles.cellTextCenter}>{isFilled ? idx + 1 : " "}</Text></View>
              <View style={[styles.tableCol, { width: "5%" }]}><Text style={styles.cellTextCenter}>{isFilled ? m.memberId : " "}</Text></View>
              <View style={[styles.tableCol, { width: "18%" }]}><Text style={styles.cellText} wrap={false}>{isFilled ? m.name : " "}</Text></View>
              <View style={[styles.tableCol, { width: "6%" }]}><Text style={styles.cellTextRight}>{isFilled && m.bd.stockPreviousYear > 0 ? formatNum(m.bd.stockPreviousYear, 0) : " "}</Text></View>
              
              {FISCAL_MONTHS.map(mo => {
                const monthVal = m.bd?.monthsData?.[mo] || 0;
                return (
                  <View key={mo} style={[styles.tableCol, { width: "4.5%" }]}>
                    <Text style={styles.cellTextCenter}>{isFilled && monthVal > 0 ? formatNum(monthVal, 0) : " "}</Text>
                  </View>
                );
              })}

              <View style={[styles.tableCol, { width: "14%" }]}><Text style={[styles.cellTextBoldRight, { paddingRight: 4 }]}>{isFilled ? formatNum(m.bd.totalStock, 0) : " "}</Text></View>
            </View>
          );
        })}

        {/* Footer row */}
        <View style={styles.tableRow}>
          <View style={[styles.tableCol, { width: "26%" }]}><Text style={[styles.cellTextBoldCenter]}>รวมทั้งสิ้น</Text></View>
          <View style={[styles.tableCol, { width: "6%" }]}><Text style={[styles.cellTextBoldCenter]}>{totalPrevious > 0 ? formatNum(totalPrevious, 0) : "0"}</Text></View>
          
          {FISCAL_MONTHS.map(mo => {
            const mTotal = memberDetails.reduce((sum, m) => sum + (m.bd.monthsData[mo] || 0), 0);
            return (
              <View key={mo} style={[styles.tableCol, { width: "4.5%" }]}>
                <Text style={styles.cellTextBoldCenter}>{mTotal > 0 ? formatNum(mTotal, 0) : "0"}</Text>
              </View>
            );
          })}
          
          <View style={[styles.tableCol, { width: "14%" }]}><Text style={[styles.cellTextBoldRight, { paddingRight: 4 }]}>{totalSummed > 0 ? formatNum(totalSummed, 0) : "0"}</Text></View>
        </View>
      </View>

      <View wrap={false} style={{ marginTop: 18 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text>(ลงชื่อ)........................................................ประธาน</Text>
          </View>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text>(ลงชื่อ)........................................................เหรัญญิก</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-around", marginTop: 18 }}>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text>(ลงชื่อ)........................................................ผู้ตรวจ</Text>
          </View>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text>(ลงชื่อ)........................................................ผู้ตรวจ</Text>
          </View>
        </View>
      </View>
    </Page>
  );
};

export const PDFDocument4 = ({ members, settings, schoolName, selectedMonth, minRows }: PDFDocument4Props) => {
  return (
    <Document>
      <PDFDocument4Page members={members} settings={settings} schoolName={schoolName} selectedMonth={selectedMonth} minRows={minRows} />
    </Document>
  );
};
