import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { AppSettings, AuditLog, LoanRule, OperatingTransaction } from "../../types";
import { formatNum, formatThaiDate, formatThaiDateTime, parseDateParts, thaiBahtText } from "../../utils";
import { styles } from "./pdfStyles";

const PDFSignatureSection = ({ settings, showNames = false }: { settings?: AppSettings; showNames?: boolean }) => (
  <View style={{ marginTop: 18 }}>
    <View style={{ flexDirection: "row", justifyContent: "center" }}>
      <View style={{ alignItems: "center" }}>
        <Text>ลงชื่อ........................................................{settings?.presidentLabel || "ประธาน"}</Text>
        {showNames && settings?.presidentName ? <Text style={{ marginTop: 2 }}>({settings.presidentName})</Text> : null}
      </View>
    </View>
    <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16, paddingHorizontal: 36 }}>
      <View style={{ alignItems: "center" }}>
        <Text>ลงชื่อ...................................................{settings?.treasurerLabel || "เหรัญญิก"}</Text>
        {showNames && settings?.treasurerName ? <Text style={{ marginTop: 2 }}>({settings.treasurerName})</Text> : null}
      </View>
      <View style={{ alignItems: "center" }}>
        <Text>ลงชื่อ........................................{settings?.secretaryLabel || "เลขานุการ"}</Text>
        {showNames && settings?.secretaryName ? <Text style={{ marginTop: 2 }}>({settings.secretaryName})</Text> : null}
      </View>
    </View>
    <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16, paddingHorizontal: 36 }}>
      <View style={{ alignItems: "center" }}>
        <Text>ลงชื่อ...................................................{settings?.auditor1Label || "ผู้ตรวจ"}</Text>
        {showNames && settings?.auditor1Name ? <Text style={{ marginTop: 2 }}>({settings.auditor1Name})</Text> : null}
      </View>
      <View style={{ alignItems: "center" }}>
        <Text>ลงชื่อ...............................................{settings?.auditor2Label || "ผู้ตรวจ"}</Text>
        {showNames && settings?.auditor2Name ? <Text style={{ marginTop: 2 }}>({settings.auditor2Name})</Text> : null}
      </View>
    </View>
  </View>
);

// 1. Single-View Operating Capital PDF (matches currently filtered OperatingCapital sheet)
export interface PDFOperatingSingleProps {
  transactions: Array<OperatingTransaction & { balance: number }>;
  settings: AppSettings;
  selectedMonth: string;
}

export type OperatingVisualRow = OperatingTransaction & {
  balance: number;
  displayDate?: string;
  isSeparator?: boolean;
};

export interface OperatingPageChunk {
  pageNumber: number;
  totalPages: number;
  carryInBalance: number | null;
  carryInIncome: number;
  carryInExpense: number;
  rows: OperatingVisualRow[];
  isLastPage: boolean;
  pageEndBalance: number;
  pageCumIncome: number;
  pageCumExpense: number;
}

export function buildOperatingVisualRows(
  transactions: Array<OperatingTransaction & { balance: number }>
): OperatingVisualRow[] {
  const result: OperatingVisualRow[] = [];
  let prevMonthKey = "";
  let prevDisplayDate = "";

  transactions.forEach((tx, idx) => {
    const rawDate = tx.date || tx.refDate || "";
    const formattedDate = formatThaiDate(rawDate) || rawDate;
    const parts = parseDateParts(rawDate);
    const monthKey = parts ? `${parts.beYear}-${parts.month}` : "";

    if (idx > 0 && monthKey && prevMonthKey && monthKey !== prevMonthKey) {
      result.push({
        id: -1000 - idx,
        date: "",
        description: "",
        income: 0,
        expense: 0,
        balance: transactions[idx - 1].balance,
        displayDate: "",
        isSeparator: true,
      });
      prevDisplayDate = "";
    }

    const showDate = formattedDate && formattedDate !== prevDisplayDate ? formattedDate : "";
    if (formattedDate) prevDisplayDate = formattedDate;
    if (monthKey) prevMonthKey = monthKey;

    result.push({
      ...tx,
      displayDate: showDate,
      isSeparator: false,
    });
  });

  return result;
}

export function paginateOperatingTransactions(
  transactions: Array<OperatingTransaction & { balance: number }>,
  rowsPerPage: number = 20
): OperatingPageChunk[] {
  const visualRows = buildOperatingVisualRows(transactions);
  if (visualRows.length <= rowsPerPage) {
    const totalInc = transactions.reduce((s, t) => s + (t.income || 0), 0);
    const totalExp = transactions.reduce((s, t) => s + (t.expense || 0), 0);
    const endBal = transactions[transactions.length - 1]?.balance || 0;
    return [
      {
        pageNumber: 1,
        totalPages: 1,
        carryInBalance: null,
        carryInIncome: 0,
        carryInExpense: 0,
        rows: visualRows,
        isLastPage: true,
        pageEndBalance: endBal,
        pageCumIncome: totalInc,
        pageCumExpense: totalExp,
      },
    ];
  }

  const chunks: Array<{
    carryInBalance: number | null;
    carryInIncome: number;
    carryInExpense: number;
    rows: OperatingVisualRow[];
  }> = [];

  let cursor = 0;
  let cumIncome = 0;
  let cumExpense = 0;
  let prevBal = 0;

  while (cursor < visualRows.length) {
    const isFirst = chunks.length === 0;
    const capacity = isFirst ? rowsPerPage : Math.max(1, rowsPerPage - 1);
    const slice = visualRows.slice(cursor, cursor + capacity);

    chunks.push({
      carryInBalance: isFirst ? null : prevBal,
      carryInIncome: cumIncome,
      carryInExpense: cumExpense,
      rows: slice,
    });

    for (const r of slice) {
      if (!r.isSeparator) {
        cumIncome += r.income || 0;
        cumExpense += r.expense || 0;
      }
      prevBal = r.balance;
    }
    cursor += capacity;
  }

  const totalPages = chunks.length;
  return chunks.map((ch, idx) => {
    const pageCumIncome =
      ch.carryInIncome + ch.rows.reduce((s, r) => s + (r.isSeparator ? 0 : r.income || 0), 0);
    const pageCumExpense =
      ch.carryInExpense + ch.rows.reduce((s, r) => s + (r.isSeparator ? 0 : r.expense || 0), 0);
    const pageEndBalance =
      ch.rows[ch.rows.length - 1]?.balance ?? ch.carryInBalance ?? 0;

    return {
      pageNumber: idx + 1,
      totalPages,
      carryInBalance: ch.carryInBalance,
      carryInIncome: ch.carryInIncome,
      carryInExpense: ch.carryInExpense,
      rows: ch.rows,
      isLastPage: idx === totalPages - 1,
      pageEndBalance,
      pageCumIncome,
      pageCumExpense,
    };
  });
}

export const PDFOperatingSingleDocument = ({
  transactions,
  settings,
  selectedMonth,
}: PDFOperatingSingleProps) => {
  const pages = paginateOperatingTransactions(transactions, 20);

  return (
    <Document>
      {pages.map((pg) => (
        <Page size="A4" style={styles.page} key={pg.pageNumber}>
          <View style={styles.header}>
            <Text style={styles.title}>บัญชีแสดงรายรับ-รายจ่ายเงินทุนดำเนินการ</Text>
            <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
            <Text style={styles.subtitle}>
              {selectedMonth === "ทั้งหมด"
                ? `ประจำปีงบประมาณ ${settings.fiscalYear}`
                : `ประจำเดือน ${selectedMonth} ปีงบประมาณ ${settings.fiscalYear}`}
              {pg.totalPages > 1 ? ` (หน้าที่ ${pg.pageNumber}/${pg.totalPages})` : ""}
            </Text>
          </View>

          <View style={styles.table}>
            <View style={styles.tableRow}>
              <View style={[styles.tableColHeader, { width: "15%" }]}><Text style={styles.cellTextBoldCenter}>วันที่</Text></View>
              <View style={[styles.tableColHeader, { width: "45%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
              <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายรับ</Text></View>
              <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายจ่าย</Text></View>
              <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือ</Text></View>
            </View>

            {pg.carryInBalance !== null && (
              <View style={styles.tableRow}>
                <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextCenter}>-</Text></View>
                <View style={[styles.tableCol, { width: "45%" }]}><Text style={styles.cellTextBold}>ยอดยกมาจากหน้า {pg.pageNumber - 1}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{pg.carryInIncome > 0 ? formatNum(pg.carryInIncome) : "-"}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{pg.carryInExpense > 0 ? formatNum(pg.carryInExpense) : "-"}</Text></View>
                <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.carryInBalance)}</Text></View>
              </View>
            )}

            {pg.rows.length === 0 ? (
              <View style={styles.tableRow}>
                <View style={[styles.tableCol, { width: "100%", paddingVertical: 10 }]}>
                  <Text style={styles.cellTextCenter}>ไม่มีรายการในบัญชีทุนดำเนินการ</Text>
                </View>
              </View>
            ) : (
              pg.rows.map((tx, idx) =>
                tx.isSeparator ? (
                  <View style={styles.tableRow} key={`sep-${idx}`}>
                    <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextCenter}> </Text></View>
                    <View style={[styles.tableCol, { width: "45%" }]}><Text style={styles.cellText}> </Text></View>
                    <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}> </Text></View>
                    <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}> </Text></View>
                    <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(tx.balance)}</Text></View>
                  </View>
                ) : (
                  <View style={styles.tableRow} key={idx}>
                    <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextCenter}>{tx.displayDate || " "}</Text></View>
                    <View style={[styles.tableCol, { width: "45%" }]}><Text style={styles.cellText}>{tx.description || " "}</Text></View>
                    <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.income > 0 ? formatNum(tx.income) : " "}</Text></View>
                    <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.expense > 0 ? formatNum(tx.expense) : " "}</Text></View>
                    <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(tx.balance)}</Text></View>
                  </View>
                )
              )
            )}

            {pg.isLastPage ? (
              <>
                <View style={styles.tableRow}>
                  <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldCenter}>รวมทั้งสิ้น</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.pageCumIncome)}</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.pageCumExpense)}</Text></View>
                  <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.pageEndBalance)}</Text></View>
                </View>

                <View style={styles.tableRow}>
                  <View style={[styles.tableCol, { width: "30%" }]}><Text style={styles.cellTextBoldCenter}>ยอดยกไป (ตัวอักษร)</Text></View>
                  <View style={[styles.tableCol, { width: "70%" }]}><Text style={styles.cellTextBoldCenter}>{thaiBahtText(pg.pageEndBalance)}</Text></View>
                </View>
              </>
            ) : (
              <View style={styles.tableRow}>
                <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldCenter}>ยอดยกไปหน้า {pg.pageNumber + 1}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.pageCumIncome)}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.pageCumExpense)}</Text></View>
                <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.pageEndBalance)}</Text></View>
              </View>
            )}
          </View>

          {pg.isLastPage && <PDFSignatureSection settings={settings} />}
        </Page>
      ))}
    </Document>
  );
};

// 2. Dividends PDF (School summary or selected school members)
export interface DividendSchoolRow {
  school: string;
  count: number;
  totalStock: number;
  totalDividend: number;
  totalRebate: number;
  totalNet: number;
}

export interface DividendMemberRow {
  memberId: string;
  name: string;
  totalStock: number;
  dividend: number;
  interestAccumulated: number;
  rebate: number;
  net: number;
}

export interface PDFDividendsProps {
  settings: AppSettings;
  selectedSchool: string;
  dividendRate: number;
  rebateRate: number;
  activeNetProfit: number;
  schoolRows: DividendSchoolRow[];
  memberRows: DividendMemberRow[];
}

export const PDFDividendsDocument = ({
  settings,
  selectedSchool,
  dividendRate,
  rebateRate,
  activeNetProfit,
  schoolRows,
  memberRows,
}: PDFDividendsProps) => {
  const isAllSchools = selectedSchool === "ทั้งหมด";
  const fmtInt = (n: number) => Math.round(n).toLocaleString("th-TH", { maximumFractionDigits: 0 });
  const totalNet = isAllSchools
    ? schoolRows.reduce((s, r) => s + r.totalNet, 0)
    : memberRows.reduce((s, r) => s + r.net, 0);

  return (
    <Document>
      <Page size="A4" orientation={isAllSchools ? "portrait" : "landscape"} style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>บัญชีแสดงรายการจัดสรรเงินปันผลและเฉลี่ยคืน</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.subtitle}>
            {isAllSchools ? "สรุปแยกตามโรงเรียน/หน่วยงาน" : selectedSchool} · ประจำปีงบประมาณ {settings.fiscalYear}
          </Text>
          <Text style={{ fontSize: 12, marginTop: 2 }}>
            อัตราเงินปันผล {dividendRate}% · อัตราเงินเฉลี่ยคืน {rebateRate}% · กำไรสุทธิจัดสรร {fmtInt(activeNetProfit)} บาท
          </Text>
        </View>

        {isAllSchools ? (
          <View style={styles.table}>
            <View style={styles.tableRow}>
              <View style={[styles.tableColHeader, { width: "6%" }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
              <View style={[styles.tableColHeader, { width: "31%" }]}><Text style={styles.cellTextBoldCenter}>โรงเรียน / หน่วยงาน</Text></View>
              <View style={[styles.tableColHeader, { width: "9%" }]}><Text style={styles.cellTextBoldCenter}>สมาชิก</Text></View>
              <View style={[styles.tableColHeader, { width: "15%" }]}><Text style={styles.cellTextBoldCenter}>ทุนเรือนหุ้นรวม</Text></View>
              <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>ปันผลตามหุ้น</Text></View>
              <View style={[styles.tableColHeader, { width: "12%" }]}><Text style={styles.cellTextBoldCenter}>เฉลี่ยคืน</Text></View>
              <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>รวมรับสุทธิ</Text></View>
            </View>

            {schoolRows.map((row, idx) => (
              <View style={styles.tableRow} key={row.school}>
                <View style={[styles.tableCol, { width: "6%" }]}><Text style={styles.cellTextCenter}>{idx + 1}</Text></View>
                <View style={[styles.tableCol, { width: "31%" }]}><Text style={styles.cellText}>{row.school}</Text></View>
                <View style={[styles.tableCol, { width: "9%" }]}><Text style={styles.cellTextCenter}>{row.count}</Text></View>
                <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextRight}>{fmtInt(row.totalStock)}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{fmtInt(row.totalDividend)}</Text></View>
                <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextRight}>{fmtInt(row.totalRebate)}</Text></View>
                <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(row.totalNet)}</Text></View>
              </View>
            ))}

            <View style={styles.tableRow}>
              <View style={[styles.tableCol, { width: "37%" }]}><Text style={styles.cellTextBoldCenter}>รวมทั้งสิ้น</Text></View>
              <View style={[styles.tableCol, { width: "9%" }]}><Text style={styles.cellTextBoldCenter}>{schoolRows.reduce((s, r) => s + r.count, 0)}</Text></View>
              <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(schoolRows.reduce((s, r) => s + r.totalStock, 0))}</Text></View>
              <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(schoolRows.reduce((s, r) => s + r.totalDividend, 0))}</Text></View>
              <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(schoolRows.reduce((s, r) => s + r.totalRebate, 0))}</Text></View>
              <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(totalNet)}</Text></View>
            </View>

            <View style={styles.tableRow}>
              <View style={[styles.tableCol, { width: "37%" }]}><Text style={styles.cellTextBoldCenter}>รวมรับสุทธิ (ตัวอักษร)</Text></View>
              <View style={[styles.tableCol, { width: "63%" }]}><Text style={styles.cellTextBoldCenter}>{thaiBahtText(totalNet)}</Text></View>
            </View>
          </View>
        ) : (
          <View style={styles.table}>
            <View style={styles.tableRow}>
              <View style={[styles.tableColHeader, { width: "5%" }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
              <View style={[styles.tableColHeader, { width: "7%" }]}><Text style={styles.cellTextBoldCenter}>รหัส</Text></View>
              <View style={[styles.tableColHeader, { width: "24%" }]}><Text style={styles.cellTextBoldCenter}>ชื่อ - สกุล</Text></View>
              <View style={[styles.tableColHeader, { width: "12%" }]}><Text style={styles.cellTextBoldCenter}>ทุนเรือนหุ้น</Text></View>
              <View style={[styles.tableColHeader, { width: "10%" }]}><Text style={styles.cellTextBoldCenter}>ปันผล</Text></View>
              <View style={[styles.tableColHeader, { width: "11%" }]}><Text style={styles.cellTextBoldCenter}>ดอกเบี้ยสะสม</Text></View>
              <View style={[styles.tableColHeader, { width: "9%" }]}><Text style={styles.cellTextBoldCenter}>เฉลี่ยคืน</Text></View>
              <View style={[styles.tableColHeader, { width: "10%" }]}><Text style={styles.cellTextBoldCenter}>รวมรับสุทธิ</Text></View>
              <View style={[styles.tableColHeader, { width: "12%" }]}><Text style={styles.cellTextBoldCenter}>หุ้นยกมาปีหน้า</Text></View>
            </View>

            {memberRows.map((m, idx) => (
              <View style={styles.tableRow} key={`${m.memberId}-${idx}`}>
                <View style={[styles.tableCol, { width: "5%" }]}><Text style={styles.cellTextCenter}>{idx + 1}</Text></View>
                <View style={[styles.tableCol, { width: "7%" }]}><Text style={styles.cellTextCenter}>{m.memberId}</Text></View>
                <View style={[styles.tableCol, { width: "24%" }]}><Text style={styles.cellText}>{m.name}</Text></View>
                <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextRight}>{fmtInt(m.totalStock)}</Text></View>
                <View style={[styles.tableCol, { width: "10%" }]}><Text style={styles.cellTextRight}>{fmtInt(m.dividend)}</Text></View>
                <View style={[styles.tableCol, { width: "11%" }]}><Text style={styles.cellTextRight}>{fmtInt(m.interestAccumulated)}</Text></View>
                <View style={[styles.tableCol, { width: "9%" }]}><Text style={styles.cellTextRight}>{fmtInt(m.rebate)}</Text></View>
                <View style={[styles.tableCol, { width: "10%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(m.net)}</Text></View>
                <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(m.totalStock + m.net)}</Text></View>
              </View>
            ))}

            <View style={styles.tableRow}>
              <View style={[styles.tableCol, { width: "36%" }]}><Text style={styles.cellTextBoldCenter}>รวมของโรงเรียนนี้</Text></View>
              <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(memberRows.reduce((s, r) => s + r.totalStock, 0))}</Text></View>
              <View style={[styles.tableCol, { width: "10%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(memberRows.reduce((s, r) => s + r.dividend, 0))}</Text></View>
              <View style={[styles.tableCol, { width: "11%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(memberRows.reduce((s, r) => s + r.interestAccumulated, 0))}</Text></View>
              <View style={[styles.tableCol, { width: "9%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(memberRows.reduce((s, r) => s + r.rebate, 0))}</Text></View>
              <View style={[styles.tableCol, { width: "10%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(totalNet)}</Text></View>
              <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(memberRows.reduce((s, r) => s + r.totalStock + r.net, 0))}</Text></View>
            </View>

            <View style={styles.tableRow}>
              <View style={[styles.tableCol, { width: "36%" }]}><Text style={styles.cellTextBoldCenter}>รวมรับสุทธิ (ตัวอักษร)</Text></View>
              <View style={[styles.tableCol, { width: "64%" }]}><Text style={styles.cellTextBoldCenter}>{thaiBahtText(totalNet)}</Text></View>
            </View>
          </View>
        )}

        <PDFSignatureSection settings={settings} />
      </Page>
    </Document>
  );
};

// 3. History PDF (Filtered & Sorted Audit Logs)
export interface PDFHistoryProps {
  logs: AuditLog[];
  settings?: AppSettings;
}

export const PDFHistoryDocument = ({ logs, settings }: PDFHistoryProps) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <View style={styles.header}>
        <Text style={styles.title}>ทะเบียนประวัติการแก้ไขข้อมูลระบบ</Text>
        <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
        <Text style={styles.subtitle}>
          {settings?.fiscalYear ? `ประจำปีงบประมาณ ${settings.fiscalYear} · ` : ""}
          จำนวน {logs.length.toLocaleString("th-TH")} รายการ
        </Text>
      </View>

      <View style={styles.table}>
        <View style={styles.tableRow}>
          <View style={[styles.tableColHeader, { width: "7%" }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
          <View style={[styles.tableColHeader, { width: "23%" }]}><Text style={styles.cellTextBoldCenter}>วัน-เวลา</Text></View>
          <View style={[styles.tableColHeader, { width: "16%" }]}><Text style={styles.cellTextBoldCenter}>การกระทำ</Text></View>
          <View style={[styles.tableColHeader, { width: "54%" }]}><Text style={styles.cellTextBoldCenter}>รายละเอียดการทำรายการ</Text></View>
        </View>

        {logs.length === 0 ? (
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "100%", paddingVertical: 10 }]}>
              <Text style={styles.cellTextCenter}>ไม่มีประวัติการทำรายการตามตัวกรอง</Text>
            </View>
          </View>
        ) : (
          logs.map((log, idx) => (
            <View style={styles.tableRow} key={log.id || idx}>
              <View style={[styles.tableCol, { width: "7%" }]}><Text style={styles.cellTextCenter}>{idx + 1}</Text></View>
              <View style={[styles.tableCol, { width: "23%" }]}><Text style={styles.cellTextCenter}>{formatThaiDateTime(log.timestamp)}</Text></View>
              <View style={[styles.tableCol, { width: "16%" }]}>
                <Text style={styles.cellTextBoldCenter}>
                  {log.action === "UPDATE_DIVIDEND_SETTINGS"
                    ? "แก้ไขปันผล"
                    : log.action === "DEDUCT_DIVIDEND"
                    ? "ยกยอดปีงบ"
                    : log.action}
                </Text>
              </View>
              <View style={[styles.tableCol, { width: "54%" }]}><Text style={styles.cellText}>{log.details}</Text></View>
            </View>
          ))
        )}

        <View style={styles.tableRow}>
          <View style={[styles.tableCol, { width: "46%" }]}><Text style={styles.cellTextBoldCenter}>รวมจำนวนรายการบันทึกทั้งสิ้น</Text></View>
          <View style={[styles.tableCol, { width: "54%" }]}><Text style={styles.cellTextBoldRight}>{logs.length.toLocaleString("th-TH")} รายการ</Text></View>
        </View>
      </View>
    </Page>
  </Document>
);

// 4. Signatories & Fiscal Year PDF
export interface PDFSignatoriesProps {
  settings: AppSettings;
}

export const PDFSignatoriesDocument = ({ settings }: PDFSignatoriesProps) => {
  const signatoryRows = [
    { label: settings.presidentLabel || "ประธาน", name: settings.presidentName },
    { label: settings.treasurerLabel || "เหรัญญิก", name: settings.treasurerName },
    { label: settings.secretaryLabel || "เลขานุการ", name: settings.secretaryName },
    { label: `${settings.auditor1Label || "ผู้ตรวจ"} (ลำดับที่ 1)`, name: settings.auditor1Name },
    { label: `${settings.auditor2Label || "ผู้ตรวจ"} (ลำดับที่ 2)`, name: settings.auditor2Name },
  ];

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>ประกาศกำหนดรอบปีงบประมาณและคณะกรรมการผู้มีอำนาจลงนาม</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.subtitle}>ประจำปีงบประมาณ {settings.fiscalYear}</Text>
        </View>

        <Text style={[styles.subtitle, { marginBottom: 4 }]}>1. ข้อมูลรอบปีงบประมาณและเกณฑ์การเกษียณอายุราชการ</Text>
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "36%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
            <View style={[styles.tableColHeader, { width: "64%" }]}><Text style={styles.cellTextBoldCenter}>รายละเอียดที่กำหนด</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "36%" }]}><Text style={styles.cellTextBold}>ปีงบประมาณ (พ.ศ.)</Text></View>
            <View style={[styles.tableCol, { width: "64%" }]}><Text style={styles.cellText}>{settings.fiscalYear}</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "36%" }]}><Text style={styles.cellTextBold}>รอบเดือนดำเนินการปัจจุบัน</Text></View>
            <View style={[styles.tableCol, { width: "64%" }]}><Text style={styles.cellText}>เดือน {settings.monthName}</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "36%" }]}><Text style={styles.cellTextBold}>เกณฑ์อายุเกษียณข้าราชการ</Text></View>
            <View style={[styles.tableCol, { width: "64%" }]}><Text style={styles.cellText}>{settings.civilServantRetirementAge || 60} ปีบริบูรณ์</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "36%" }]}><Text style={styles.cellTextBold}>บัญชีเงินฝากธนาคารสวัสดิการ</Text></View>
            <View style={[styles.tableCol, { width: "64%" }]}><Text style={styles.cellText}>ธนาคาร ธ.ก.ส. เลขที่บัญชี 020-1898-49905 (กลุ่มสวัสดิการครูปราสาท)</Text></View>
          </View>
        </View>

        <Text style={[styles.subtitle, { marginBottom: 4 }]}>2. รายนามคณะกรรมการผู้มีอำนาจลงนามรับรองเอกสารทางการเงิน</Text>
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "8%" }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
            <View style={[styles.tableColHeader, { width: "28%" }]}><Text style={styles.cellTextBoldCenter}>ตำแหน่ง</Text></View>
            <View style={[styles.tableColHeader, { width: "40%" }]}><Text style={styles.cellTextBoldCenter}>ชื่อ - นามสกุล</Text></View>
            <View style={[styles.tableColHeader, { width: "24%" }]}><Text style={styles.cellTextBoldCenter}>ลายมือชื่อ</Text></View>
          </View>
          {signatoryRows.map((sig, idx) => (
            <View style={styles.tableRow} key={idx}>
              <View style={[styles.tableCol, { width: "8%" }]}><Text style={styles.cellTextCenter}>{idx + 1}</Text></View>
              <View style={[styles.tableCol, { width: "28%" }]}><Text style={styles.cellTextBold}>{sig.label}</Text></View>
              <View style={[styles.tableCol, { width: "40%" }]}><Text style={styles.cellText}>{sig.name || "-"}</Text></View>
              <View style={[styles.tableCol, { width: "24%" }]}><Text style={styles.cellTextCenter}>........................</Text></View>
            </View>
          ))}
        </View>
      </Page>
    </Document>
  );
};

// 5. Loan Rules PDF
export interface PDFLoanRulesProps {
  settings: AppSettings;
  rules: LoanRule[];
  filterType: "all" | "normal" | "emergency";
}

export const PDFLoanRulesDocument = ({ settings, rules, filterType }: PDFLoanRulesProps) => {
  const normalRules = rules.filter((r) => r.type === "normal");
  const emergencyRules = rules.filter((r) => r.type === "emergency");

  const renderSection = (list: LoanRule[], title: string) => (
    <View style={{ marginBottom: 10 }}>
      <Text style={[styles.subtitle, { marginBottom: 4 }]}>{title}</Text>
      <View style={styles.table}>
        <View style={styles.tableRow}>
          <View style={[styles.tableColHeader, { width: "6%" }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
          <View style={[styles.tableColHeader, { width: "22%" }]}><Text style={styles.cellTextBoldCenter}>หุ้นสะสม (บาท)</Text></View>
          <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>อายุสมาชิก</Text></View>
          <View style={[styles.tableColHeader, { width: "18%" }]}><Text style={styles.cellTextBoldCenter}>วงเงินกู้สูงสุด</Text></View>
          <View style={[styles.tableColHeader, { width: "15%" }]}><Text style={styles.cellTextBoldCenter}>ชำระต้น/เดือน</Text></View>
          <View style={[styles.tableColHeader, { width: "26%" }]}><Text style={styles.cellTextBoldCenter}>หมายเหตุ / เงื่อนไข</Text></View>
        </View>

        {list.length === 0 ? (
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "100%", paddingVertical: 8 }]}>
              <Text style={styles.cellTextCenter}>ไม่มีข้อมูลอัตราการกู้</Text>
            </View>
          </View>
        ) : (
          list.map((rule, idx) => (
            <View style={styles.tableRow} key={rule.id || idx}>
              <View style={[styles.tableCol, { width: "6%" }]}><Text style={styles.cellTextCenter}>{idx + 1}</Text></View>
              <View style={[styles.tableCol, { width: "22%" }]}>
                <Text style={styles.cellTextCenter}>
                  {rule.minStock.toLocaleString("th-TH")} - {rule.maxStock !== null ? rule.maxStock.toLocaleString("th-TH") : "ขึ้นไป"}
                </Text>
              </View>
              <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextCenter}>{rule.minDurationMonths} เดือน</Text></View>
              <View style={[styles.tableCol, { width: "18%" }]}>
                <Text style={styles.cellTextRight}>
                  {rule.maxLoanAmount === 0 ? "เท่ากับมูลค่าหุ้น" : `${rule.maxLoanAmount.toLocaleString("th-TH")} บาท`}
                </Text>
              </View>
              <View style={[styles.tableCol, { width: "15%" }]}>
                <Text style={styles.cellTextRight}>
                  {rule.monthlyInstallment > 0 ? `${rule.monthlyInstallment.toLocaleString("th-TH")} บาท` : "-"}
                </Text>
              </View>
              <View style={[styles.tableCol, { width: "26%" }]}><Text style={styles.cellText}>{rule.condition || "-"}</Text></View>
            </View>
          ))
        )}
      </View>
    </View>
  );

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>ระเบียบและตารางอัตราวงเงินกู้และงวดการชำระคืน</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.subtitle}>ประจำปีงบประมาณ {settings.fiscalYear}</Text>
        </View>

        {(filterType === "all" || filterType === "normal") && renderSection(normalRules, "1. อัตราวงเงินกู้สามัญ")}
        {(filterType === "all" || filterType === "emergency") &&
          renderSection(emergencyRules, filterType === "all" ? "2. อัตราวงเงินกู้ฉุกเฉิน" : "อัตราวงเงินกู้ฉุกเฉิน")}

        <View style={{ marginTop: 4 }}>
          <Text style={styles.cellTextBold}>หมายเหตุ:</Text>
          <Text style={styles.cellText}>1. ช่วงหุ้นสะสมที่ระบุว่า "ขึ้นไป" หมายถึงตั้งแต่ยอดหุ้นขั้นต่ำดังกล่าวเป็นต้นไป</Text>
          <Text style={styles.cellText}>2. วงเงินกู้ที่ระบุว่า "เท่ากับมูลค่าหุ้น" ให้คำนวณสูงสุดไม่เกินยอดทุนเรือนหุ้นสะสมปัจจุบันของสมาชิก</Text>
        </View>
      </Page>
    </Document>
  );
};

// 6. Dividend Allocation Rate Settings PDF (ตั้งค่าอัตราจัดสรรปันผล)
export interface DividendRateItem {
  label: string;
  percent: number;
  amount: number;
}

export interface PDFDividendRatesProps {
  settings: AppSettings;
  calculatedNetProfit: number;
  activeNetProfit: number;
  useManualNetProfit: boolean;
  dividendRate: number;
  rebateRate: number;
  totalStockBase: number;
  totalInterestBase: number;
  rateItems: DividendRateItem[];
  remainingForAllocation: number;
}

export const PDFDividendRatesDocument = ({
  settings,
  calculatedNetProfit,
  activeNetProfit,
  useManualNetProfit,
  dividendRate,
  rebateRate,
  totalStockBase,
  totalInterestBase,
  rateItems,
  remainingForAllocation,
}: PDFDividendRatesProps) => {
  const fmtInt = (n: number) => Math.round(n).toLocaleString("th-TH", { maximumFractionDigits: 0 });
  const totalPercent = rateItems.reduce((s, r) => s + r.percent, 0);
  const totalAllocatedDeduction = rateItems.reduce((s, r) => s + r.amount, 0);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>ประกาศกำหนดอัตราการจัดสรรกำไรสุทธิและเงินปันผลประจำปี</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.subtitle}>ประจำปีงบประมาณ {settings.fiscalYear}</Text>
        </View>

        <Text style={[styles.subtitle, { marginBottom: 4 }]}>1. ข้อมูลฐานกำไรสุทธิและอัตราปันผล-เฉลี่ยคืน</Text>
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "42%" }]}><Text style={styles.cellTextBoldCenter}>รายการฐานคำนวณ</Text></View>
            <View style={[styles.tableColHeader, { width: "28%" }]}><Text style={styles.cellTextBoldCenter}>ประเภท / อัตรา</Text></View>
            <View style={[styles.tableColHeader, { width: "30%" }]}><Text style={styles.cellTextBoldCenter}>จำนวนเงิน (บาท)</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "42%" }]}><Text style={styles.cellTextBold}>กำไรสุทธิจากระบบ (ดอกเบี้ยสะสม)</Text></View>
            <View style={[styles.tableCol, { width: "28%" }]}><Text style={styles.cellTextCenter}>คำนวณจากบัญชี</Text></View>
            <View style={[styles.tableCol, { width: "30%" }]}><Text style={styles.cellTextRight}>{fmtInt(calculatedNetProfit)}</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "42%" }]}><Text style={styles.cellTextBold}>กำไรสุทธิที่ใช้จัดสรรจริง</Text></View>
            <View style={[styles.tableCol, { width: "28%" }]}><Text style={styles.cellTextCenter}>{useManualNetProfit ? "กำหนดยอดเอง" : "ตามระบบ"}</Text></View>
            <View style={[styles.tableCol, { width: "30%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(activeNetProfit)}</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "42%" }]}><Text style={styles.cellTextBold}>ฐานทุนเรือนหุ้นสะสมรวม</Text></View>
            <View style={[styles.tableCol, { width: "28%" }]}><Text style={styles.cellTextCenter}>อัตราปันผล {dividendRate}%</Text></View>
            <View style={[styles.tableCol, { width: "30%" }]}><Text style={styles.cellTextRight}>{fmtInt(totalStockBase)}</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "42%" }]}><Text style={styles.cellTextBold}>ฐานดอกเบี้ยสะสมรวม</Text></View>
            <View style={[styles.tableCol, { width: "28%" }]}><Text style={styles.cellTextCenter}>อัตราเฉลี่ยคืน {rebateRate}%</Text></View>
            <View style={[styles.tableCol, { width: "30%" }]}><Text style={styles.cellTextRight}>{fmtInt(totalInterestBase)}</Text></View>
          </View>
        </View>

        <Text style={[styles.subtitle, { marginBottom: 4 }]}>2. ตารางอัตราหักจัดสรรกำไรสุทธิประจำปี (%)</Text>
        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "10%" }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
            <View style={[styles.tableColHeader, { width: "46%" }]}><Text style={styles.cellTextBoldCenter}>รายการหักจัดสรร</Text></View>
            <View style={[styles.tableColHeader, { width: "18%" }]}><Text style={styles.cellTextBoldCenter}>อัตรา (%)</Text></View>
            <View style={[styles.tableColHeader, { width: "26%" }]}><Text style={styles.cellTextBoldCenter}>จำนวนเงิน (บาท)</Text></View>
          </View>
          {rateItems.map((item, idx) => (
            <View style={styles.tableRow} key={idx}>
              <View style={[styles.tableCol, { width: "10%" }]}><Text style={styles.cellTextCenter}>{idx + 1}</Text></View>
              <View style={[styles.tableCol, { width: "46%" }]}><Text style={styles.cellTextBold}>{item.label}</Text></View>
              <View style={[styles.tableCol, { width: "18%" }]}><Text style={styles.cellTextCenter}>{item.percent}%</Text></View>
              <View style={[styles.tableCol, { width: "26%" }]}><Text style={styles.cellTextRight}>{fmtInt(item.amount)}</Text></View>
            </View>
          ))}
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "56%" }]}><Text style={styles.cellTextBoldCenter}>รวมหักจัดสรรทั้งหมด</Text></View>
            <View style={[styles.tableCol, { width: "18%" }]}><Text style={styles.cellTextBoldCenter}>{totalPercent.toFixed(2).replace(/\.00$/, "")}%</Text></View>
            <View style={[styles.tableCol, { width: "26%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(totalAllocatedDeduction)}</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "56%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือเพื่อจัดสรรปันผลตามหุ้น</Text></View>
            <View style={[styles.tableCol, { width: "18%" }]}><Text style={styles.cellTextBoldCenter}>{Math.max(0, 100 - totalPercent).toFixed(2).replace(/\.00$/, "")}%</Text></View>
            <View style={[styles.tableCol, { width: "26%" }]}><Text style={styles.cellTextBoldRight}>{fmtInt(remainingForAllocation)}</Text></View>
          </View>
          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "36%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือจัดสรรปันผล (ตัวอักษร)</Text></View>
            <View style={[styles.tableCol, { width: "64%" }]}><Text style={styles.cellTextBoldCenter}>{thaiBahtText(Math.max(0, remainingForAllocation))}</Text></View>
          </View>
        </View>

        <PDFSignatureSection settings={settings} showNames />
      </Page>
    </Document>
  );
};

// 7. Members Profile & Retirement / Resigned PDF
export interface PDFMemberProfileRow {
  memberId: string;
  name: string;
  school: string;
  employmentLabel: string;
  statusLabel: string;
  stockTotal: number;
  loanTotal: number;
}

export interface PDFMembersProps {
  settings: AppSettings;
  title: string;
  rows: PDFMemberProfileRow[];
}

export const PDFMembersDocument = ({ settings, title, rows }: PDFMembersProps) => {
  const fmtInt = (n: number) => Math.round(n).toLocaleString("th-TH", { maximumFractionDigits: 0 });
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.subtitle}>
            ประจำปีงบประมาณ {settings.fiscalYear} · จำนวน {rows.length} รายการ
          </Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "6%" }]}><Text style={styles.cellTextBoldCenter}>ที่</Text></View>
            <View style={[styles.tableColHeader, { width: "9%" }]}><Text style={styles.cellTextBoldCenter}>รหัส</Text></View>
            <View style={[styles.tableColHeader, { width: "25%" }]}><Text style={styles.cellTextBoldCenter}>ชื่อ - สกุล</Text></View>
            <View style={[styles.tableColHeader, { width: "22%" }]}><Text style={styles.cellTextBoldCenter}>โรงเรียน / สังกัด</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>ประเภท</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>หุ้นรวม</Text></View>
            <View style={[styles.tableColHeader, { width: "12%" }]}><Text style={styles.cellTextBoldCenter}>ปีเกษียณ (เหลือ)</Text></View>
          </View>
          {rows.length === 0 ? (
            <View style={styles.tableRow}>
              <View style={[styles.tableCol, { width: "100%", paddingVertical: 10 }]}>
                <Text style={styles.cellTextCenter}>ไม่มีข้อมูลสมาชิกในหมวดหมู่นี้</Text>
              </View>
            </View>
          ) : (
            rows.map((r, idx) => (
              <View style={styles.tableRow} key={`${r.memberId}-${idx}`}>
                <View style={[styles.tableCol, { width: "6%" }]}><Text style={styles.cellTextCenter}>{idx + 1}</Text></View>
                <View style={[styles.tableCol, { width: "9%" }]}><Text style={styles.cellTextCenter}>{r.memberId}</Text></View>
                <View style={[styles.tableCol, { width: "25%" }]}><Text style={styles.cellText}>{r.name}</Text></View>
                <View style={[styles.tableCol, { width: "22%" }]}><Text style={styles.cellText}>{r.school || "-"}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextCenter}>{r.employmentLabel}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{fmtInt(r.stockTotal)}</Text></View>
                <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextCenter}>{r.statusLabel}</Text></View>
              </View>
            ))
          )}
        </View>

        <PDFSignatureSection settings={settings} />
      </Page>
    </Document>
  );
};

