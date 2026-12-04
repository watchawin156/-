import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { Member, AppSettings } from "../../types";
import { formatNum, FISCAL_MONTHS, FULL_FISCAL_MONTHS, getShortMonthName } from "../../utils";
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

const isMemberActiveInFiscalMonthAndYear = (
  member: Member,
  targetMonthStr: string,
  targetFiscalYearStr: string
): boolean => {
  if (targetMonthStr === "ทั้งหมด") return true;
  if (!member.registerDate) return true;

  let regYearGregorian = 0;
  let regMonth = 0;

  if (member.registerDate.includes("-")) {
    const parts = member.registerDate.split("-");
    if (parts.length === 3) {
      regYearGregorian = parseInt(parts[0], 10);
      regMonth = parseInt(parts[1], 10);
    }
  } else if (member.registerDate.includes("/")) {
    const parts = member.registerDate.split("/");
    if (parts.length === 3) {
      regYearGregorian = parseInt(parts[2], 10);
      if (regYearGregorian > 2500) regYearGregorian -= 543;
      regMonth = parseInt(parts[1], 10);
    }
  }

  if (!regYearGregorian || !regMonth || isNaN(regYearGregorian) || isNaN(regMonth)) return true;

  const thYear = regYearGregorian + 543;
  let regFiscalYear = thYear;
  let regFiscalMonthIndex = 0;

  if (regMonth >= 10) {
    regFiscalYear = thYear + 1;
    regFiscalMonthIndex = regMonth - 10;
  } else {
    regFiscalYear = thYear;
    regFiscalMonthIndex = regMonth + 2;
  }

  const targetFiscalYear = parseInt(targetFiscalYearStr, 10);
  const targetFiscalMonthIndex = FULL_FISCAL_MONTHS.indexOf(targetMonthStr);

  if (isNaN(targetFiscalYear) || targetFiscalMonthIndex === -1) return true;

  if (regFiscalYear < targetFiscalYear) return true;
  if (regFiscalYear === targetFiscalYear) {
    return regFiscalMonthIndex <= targetFiscalMonthIndex;
  }
  return false;
};

const localStyles = {
  headerText: {
    fontSize: 15,
    fontWeight: "bold" as const,
    textAlign: "center" as const,
    lineHeight: 1.02,
  },
  cellText: {
    fontSize: 16,
    lineHeight: 1.05,
  },
  cellTextCenter: {
    fontSize: 16,
    textAlign: "center" as const,
    lineHeight: 1.05,
  },
  cellTextRight: {
    fontSize: 16,
    textAlign: "right" as const,
    lineHeight: 1.05,
  },
  cellTextBoldCenter: {
    fontSize: 16,
    fontWeight: "bold" as const,
    textAlign: "center" as const,
    lineHeight: 1.05,
  },
  cellTextBoldRight: {
    fontSize: 16,
    fontWeight: "bold" as const,
    textAlign: "right" as const,
    lineHeight: 1.05,
  },
  dataRow: {
    margin: "auto" as const,
    flexDirection: "row" as const,
    width: "100%",
    minHeight: 18.5,
    height: 19.5,
  },
  summaryRow: {
    margin: "auto" as const,
    flexDirection: "row" as const,
    width: "100%",
    minHeight: 20,
    height: 21,
  },
  dataCol: {
    borderStyle: "solid" as const,
    borderWidth: 1,
    borderColor: "#000",
    borderTopWidth: 0,
    borderLeftWidth: 0,
    paddingVertical: 0.5,
    paddingHorizontal: 2,
    justifyContent: "center" as const,
  },
};

export const PDFDocument4Page = ({
  members,
  settings,
  schoolName,
  selectedMonth,
  minRows = 15,
  isIndividualBilling,
  isUpdated,
}: PDFDocument4Props) => {
  const baseMonth = selectedMonth && selectedMonth !== "ทั้งหมด" ? selectedMonth : settings.monthName;
  const activeMonthName = baseMonth || "ตุลาคม";
  const shortActive = getShortMonthName(activeMonthName);
  const currentMonthIdx = Math.max(0, FISCAL_MONTHS.indexOf(shortActive));
  const fiscalYearNum = parseInt(settings.fiscalYear, 10) || 2569;
  const prevFiscalYearNum = fiscalYearNum - 1;

  const firstQuarterMonths = FISCAL_MONTHS.slice(0, 3); // ต.ค., พ.ย., ธ.ค.
  const restMonths = FISCAL_MONTHS.slice(3); // ม.ค. - ก.ย.

  const memberDetails = members.map((m) => {
    const monthsMap: Record<string, number> | undefined = (m as any).updatedMonthsData || m.stockMonths;
    const monthsData: Record<string, number> = {};
    let yearStockContributed = 0;

    FISCAL_MONTHS.forEach((shortMo, mIdx) => {
      const longMo = FULL_FISCAL_MONTHS[mIdx];
      const val =
        monthsMap && monthsMap[shortMo] !== undefined
          ? monthsMap[shortMo]
          : monthsMap && monthsMap[longMo] !== undefined
            ? monthsMap[longMo]
            : isMemberActiveInFiscalMonthAndYear(m, longMo, settings.fiscalYear)
              ? m.stockMonthly || 0
              : 0;
      monthsData[shortMo] = val;
      if (mIdx <= currentMonthIdx) {
        yearStockContributed += val;
      }
    });

    const totalStock = (m.stockPrevious || 0) + yearStockContributed;

    return {
      ...m,
      bd: {
        stockPreviousYear: m.stockPrevious || 0,
        monthsData,
        totalStock,
      },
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
      totalStock: 0,
    },
  } as any);

  const totalPrevious = memberDetails.reduce((sum, m) => sum + m.bd.stockPreviousYear, 0);
  const totalSummed = memberDetails.reduce((sum, m) => sum + m.bd.totalStock, 0);

  return (
    <Page size="A4" orientation="landscape" style={[styles.page, { paddingVertical: 12 }]}>
      <View style={[styles.header, { marginBottom: 6 }]}>
        <Text style={styles.title}>
          บัญชีแสดงรายละเอียดเงินค่าหุ้นปีงบประมาณ {settings.fiscalYear} {schoolName}
          {isUpdated ? " (อัพเดท)" : ""}
        </Text>
        <Text style={[styles.subtitle, { marginTop: 2 }]}>
          สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท{isIndividualBilling ? " (สำหรับแจ้งยอดเรียกเก็บ)" : ""}
        </Text>
      </View>

      <View style={[styles.table, { marginBottom: 10 }]}>
        <View style={styles.tableRow}>
          <View style={[styles.tableColHeader, { width: "3.5%", height: 52, padding: 1 }]}>
            <Text style={localStyles.headerText}>ที่</Text>
          </View>
          <View style={[styles.tableColHeader, { width: "5.5%", height: 52, padding: 1 }]}>
            <Text style={localStyles.headerText}>สมาชิก{"\n"}เลขที่</Text>
          </View>
          <View style={[styles.tableColHeader, { width: "19%", height: 52, padding: 1 }]}>
            <Text style={localStyles.headerText}>ชื่อ-สกุล</Text>
          </View>
          <View style={[styles.tableColHeader, { width: "6.5%", height: 52, padding: 1 }]}>
            <Text style={[localStyles.headerText, { lineHeight: 0.95 }]}>ยกมา{"\n"}จาก{"\n"}ต้นปี</Text>
          </View>

          {/* หุ้น ปี พ.ศ. ก่อนหน้า (ต.ค.-ธ.ค.) */}
          <View style={[styles.tableColHeader, { width: "13.5%", height: 52, padding: 0, flexDirection: "column" }]}>
            <View style={{ borderBottomWidth: 1, borderColor: "#000", width: "100%", height: 24, justifyContent: "center" }}>
              <Text style={localStyles.headerText}>หุ้น ปี พ.ศ. {prevFiscalYearNum}</Text>
            </View>
            <View style={{ flexDirection: "row", width: "100%", height: 28 }}>
              {firstQuarterMonths.map((mo, i) => (
                <View
                  key={mo}
                  style={{
                    width: "33.3333%",
                    borderRightWidth: i < firstQuarterMonths.length - 1 ? 1 : 0,
                    borderColor: "#000",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Text style={localStyles.headerText}>{mo}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* หุ้น ปี พ.ศ. ปัจจุบัน (ม.ค.-ก.ย.) */}
          <View style={[styles.tableColHeader, { width: "40.5%", height: 52, padding: 0, flexDirection: "column" }]}>
            <View style={{ borderBottomWidth: 1, borderColor: "#000", width: "100%", height: 24, justifyContent: "center" }}>
              <Text style={localStyles.headerText}>หุ้น ปี พ.ศ. {settings.fiscalYear}</Text>
            </View>
            <View style={{ flexDirection: "row", width: "100%", height: 28 }}>
              {restMonths.map((mo, i) => (
                <View
                  key={mo}
                  style={{
                    width: "11.1111%",
                    borderRightWidth: i < restMonths.length - 1 ? 1 : 0,
                    borderColor: "#000",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Text style={localStyles.headerText}>{mo}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={[styles.tableColHeader, { width: "11.5%", height: 52, padding: 1 }]}>
            <Text style={localStyles.headerText}>รวม</Text>
          </View>
        </View>

        {paddedDetails.map((m: any, idx) => {
          const isFilled = m.id !== -1;
          return (
            <View style={localStyles.dataRow} key={idx}>
              <View style={[localStyles.dataCol, { width: "3.5%" }]}>
                <Text style={localStyles.cellTextCenter}>{isFilled ? idx + 1 : " "}</Text>
              </View>
              <View style={[localStyles.dataCol, { width: "5.5%" }]}>
                <Text style={localStyles.cellTextCenter}>
                  {isFilled ? (m.memberId ? String(m.memberId).padStart(3, "0") : "-") : " "}
                </Text>
              </View>
              <View style={[localStyles.dataCol, { width: "19%" }]}>
                <Text style={[localStyles.cellText, { paddingLeft: 4 }]} wrap={false}>
                  {isFilled ? m.name : " "}
                </Text>
              </View>
              <View style={[localStyles.dataCol, { width: "6.5%" }]}>
                <Text style={[localStyles.cellTextRight, { paddingRight: 4 }]}>
                  {isFilled && m.bd.stockPreviousYear > 0 ? formatNum(m.bd.stockPreviousYear, 0) : " "}
                </Text>
              </View>

              {FISCAL_MONTHS.map((mo, mIdx) => {
                const monthVal = m.bd?.monthsData?.[mo] || 0;
                return (
                  <View key={mo} style={[localStyles.dataCol, { width: "4.5%" }]}>
                    <Text style={localStyles.cellTextCenter}>
                      {isFilled && mIdx <= currentMonthIdx && monthVal > 0 ? formatNum(monthVal, 0) : " "}
                    </Text>
                  </View>
                );
              })}

              <View style={[localStyles.dataCol, { width: "11.5%" }]}>
                <Text style={[localStyles.cellTextBoldRight, { paddingRight: 4 }]}>
                  {isFilled ? formatNum(m.bd.totalStock, 0) : " "}
                </Text>
              </View>
            </View>
          );
        })}

        {/* Footer row */}
        <View style={localStyles.summaryRow}>
          <View style={[localStyles.dataCol, { width: "28%" }]}>
            <Text style={localStyles.cellTextBoldCenter}>รวมทั้งสิ้น</Text>
          </View>
          <View style={[localStyles.dataCol, { width: "6.5%" }]}>
            <Text style={[localStyles.cellTextBoldRight, { paddingRight: 4 }]}>{formatNum(totalPrevious, 0)}</Text>
          </View>

          {FISCAL_MONTHS.map((mo, mIdx) => {
            const mTotal =
              mIdx <= currentMonthIdx
                ? memberDetails.reduce((sum, m) => sum + (m.bd.monthsData[mo] || 0), 0)
                : 0;
            return (
              <View key={mo} style={[localStyles.dataCol, { width: "4.5%" }]}>
                <Text style={localStyles.cellTextBoldCenter}>{formatNum(mTotal, 0)}</Text>
              </View>
            );
          })}

          <View style={[localStyles.dataCol, { width: "11.5%" }]}>
            <Text style={[localStyles.cellTextBoldRight, { paddingRight: 4 }]}>{formatNum(totalSummed, 0)}</Text>
          </View>
        </View>
      </View>

      <View wrap={false} style={{ marginTop: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text style={{ fontSize: 16, lineHeight: 1.1 }}>(ลงชื่อ)........................................................ประธาน</Text>
          </View>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text style={{ fontSize: 16, lineHeight: 1.1 }}>(ลงชื่อ)........................................................เหรัญญิก</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-around", marginTop: 14 }}>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text style={{ fontSize: 16, lineHeight: 1.1 }}>(ลงชื่อ)........................................................ผู้ตรวจ</Text>
          </View>
          <View style={{ width: "40%", alignItems: "center" }}>
            <Text style={{ fontSize: 16, lineHeight: 1.1 }}>(ลงชื่อ)........................................................ผู้ตรวจ</Text>
          </View>
        </View>
      </View>
    </Page>
  );
};

export const PDFDocument4 = ({ members, settings, schoolName, selectedMonth, minRows }: PDFDocument4Props) => {
  return (
    <Document>
      <PDFDocument4Page
        members={members}
        settings={settings}
        schoolName={schoolName}
        selectedMonth={selectedMonth}
        minRows={minRows}
      />
    </Document>
  );
};
