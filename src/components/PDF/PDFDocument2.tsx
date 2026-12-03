import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { OperatingTransaction, AppSettings } from "../../types";
import { formatNum, thaiBahtText, formatThaiDate } from "../../utils";
import { styles } from "./pdfStyles";

interface PDFDocument2Props {
  transactions2567Page1: OperatingTransaction[];
  transactions2567Page2: OperatingTransaction[];
  transactions2565: OperatingTransaction[];
  settings: AppSettings;
}

export const PDFDocument2 = ({
  transactions2567Page1,
  transactions2567Page2,
  transactions2565,
  settings,
}: PDFDocument2Props) => {
  const filterZeroTxs = (txs: OperatingTransaction[]) => {
    return txs.filter(tx => {
      if (tx.id === 1) return true;
      if (tx.income !== 0 || tx.expense !== 0) return true;
      return false;
    });
  };

  const validPage1 = filterZeroTxs(transactions2567Page1);
  const validPage2 = filterZeroTxs(transactions2567Page2);
  const validPage3 = filterZeroTxs(transactions2565);

  let b1 = 0;
  const processedPage1 = validPage1.map((tx, idx) => {
    if (idx === 0) b1 = tx.income;
    else b1 = b1 + tx.income - tx.expense;
    return { ...tx, balance: b1 };
  });

  const page1Income = validPage1.reduce((sum, t) => sum + (t.id === 1 ? 0 : t.income), 0);
  const page1Expense = validPage1.reduce((sum, t) => sum + t.expense, 0);
  const page1FinalBalance = b1;

  let b2 = validPage2[0]?.income || 0;
  const processedPage2 = validPage2.map((tx, idx) => {
    if (idx === 0) b2 = tx.income;
    else b2 = b2 + tx.income - tx.expense;
    return { ...tx, balance: b2 };
  });
  const page2Expense = validPage2.reduce((sum, t) => sum + t.expense, 0);
  const page2FinalBalance = b2;

  let b3 = validPage3[0]?.income || 0;
  const processedPage3 = validPage3.map((tx, idx) => {
    if (idx === 0) b3 = tx.income;
    else b3 = b3 + tx.income - tx.expense;
    return { ...tx, balance: b3 };
  });
  const page3Income = validPage3.reduce((sum, t) => sum + (t.id === 1 ? 0 : t.income), 0);
  const page3Expense = validPage3.reduce((sum, t) => sum + t.expense, 0);
  const page3FinalBalance = b3;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>บัญชีแสดงรายรับ-รายจ่ายทุนดำเนินการ</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.title}>ปีงบประมาณ {settings.fiscalYear}</Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "12%" }]}><Text style={styles.cellTextBoldCenter}>วันที่</Text></View>
            <View style={[styles.tableColHeader, { width: "48%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายรับ</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายจ่าย</Text></View>
            <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือ</Text></View>
          </View>

          {processedPage1.map((tx, idx) => {
            const dispBal = tx.balance;
            return (
              <View style={styles.tableRow} key={idx}>
                <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextCenter}>{formatThaiDate(tx.date || tx.refDate) || " "}</Text></View>
                <View style={[styles.tableCol, { width: "48%" }]}><Text style={styles.cellText}>{tx.description || " "}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.income > 0 ? formatNum(tx.income) : " "}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.expense > 0 ? formatNum(tx.expense) : " "}</Text></View>
                <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(dispBal)}</Text></View>
              </View>
            );
          })}

          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldRight}>รวมทั้งสิ้น</Text></View>
            <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{formatNum((validPage1[0]?.income || 0) + page1Income)}</Text></View>
            <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{formatNum(page1Expense)}</Text></View>
            <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(page1FinalBalance)}</Text></View>
          </View>

          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldCenter}>ยอดยกไป (ตัวอักษร)</Text></View>
            <View style={[styles.tableCol, { width: "40%" }]}><Text style={styles.cellTextCenter}>{thaiBahtText(page1FinalBalance)}</Text></View>
          </View>
        </View>

        <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 20 }}>
          <Text>ลงชื่อ........................................................ประธาน</Text>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 20, paddingHorizontal: 40 }}>
          <Text>ลงชื่อ...................................................เหรัญญิก</Text>
          <Text>ลงชื่อ........................................เลขานุการ</Text>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 20, paddingHorizontal: 40 }}>
          <Text>ลงชื่อ...................................................ผู้ตรวจ</Text>
          <Text>ลงชื่อ...............................................ผู้ตรวจ</Text>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>บัญชีแสดงรายรับ-รายจ่ายทุนดำเนินการ</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.title}>ปีงบประมาณ {settings.fiscalYear}</Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "12%" }]}><Text style={styles.cellTextBoldCenter}>วันที่</Text></View>
            <View style={[styles.tableColHeader, { width: "48%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายรับ</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายจ่าย</Text></View>
            <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือ</Text></View>
          </View>

          {processedPage2.map((tx, idx) => {
            const dispBal = tx.balance;
            return (
              <View style={styles.tableRow} key={idx}>
                <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextCenter}>{formatThaiDate(tx.date) || " "}</Text></View>
                <View style={[styles.tableCol, { width: "48%" }]}><Text style={styles.cellText}>{tx.description || " "}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.income > 0 ? formatNum(tx.income) : " "}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.expense > 0 ? formatNum(tx.expense) : " "}</Text></View>
                <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(dispBal)}</Text></View>
              </View>
            );
          })}

          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldRight}>รวมทั้งสิ้น</Text></View>
            <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{formatNum(validPage2[0]?.income || 0)}</Text></View>
            <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{formatNum(page2Expense)}</Text></View>
            <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(page2FinalBalance)}</Text></View>
          </View>

          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldCenter}>ยอดยกไป (ตัวอักษร)</Text></View>
            <View style={[styles.tableCol, { width: "40%" }]}><Text style={styles.cellTextCenter}>{thaiBahtText(page2FinalBalance)}</Text></View>
          </View>
        </View>

        <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 20 }}>
          <Text>ลงชื่อ........................................................ประธาน</Text>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 20, paddingHorizontal: 40 }}>
          <Text>ลงชื่อ...................................................เหรัญญิก</Text>
          <Text>ลงชื่อ........................................เลขานุการ</Text>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 20, paddingHorizontal: 40 }}>
          <Text>ลงชื่อ...................................................ผู้ตรวจ</Text>
          <Text>ลงชื่อ...............................................ผู้ตรวจ</Text>
        </View>
      </Page>

      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.title}>บัญชีแสดงรายรับ-รายจ่ายทุนดำเนินการ</Text>
          <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
          <Text style={styles.title}>ประจำ ปีงบประมาณ 2565</Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableRow}>
            <View style={[styles.tableColHeader, { width: "12%" }]}><Text style={styles.cellTextBoldCenter}>วันที่</Text></View>
            <View style={[styles.tableColHeader, { width: "48%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายรับ</Text></View>
            <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายจ่าย</Text></View>
            <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือ</Text></View>
          </View>

          {processedPage3.map((tx, idx) => {
            const dispBal = tx.balance;
            return (
              <View style={styles.tableRow} key={idx}>
                <View style={[styles.tableCol, { width: "12%" }]}><Text style={styles.cellTextCenter}>{formatThaiDate(tx.date) || " "}</Text></View>
                <View style={[styles.tableCol, { width: "48%" }]}><Text style={styles.cellText}>{tx.description || " "}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.income > 0 ? formatNum(tx.income) : " "}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.expense > 0 ? formatNum(tx.expense) : " "}</Text></View>
                <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(dispBal)}</Text></View>
              </View>
            );
          })}

          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldRight}>รวมทั้งสิ้น</Text></View>
            <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{formatNum((validPage3[0]?.income || 0) + page3Income)}</Text></View>
            <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{formatNum(page3Expense)}</Text></View>
            <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(page3FinalBalance)}</Text></View>
          </View>

          <View style={styles.tableRow}>
            <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldCenter}>ยอดยกไป (ตัวอักษร)</Text></View>
            <View style={[styles.tableCol, { width: "40%" }]}><Text style={styles.cellTextCenter}>{thaiBahtText(page3FinalBalance)}</Text></View>
          </View>
        </View>

        <View style={{ flexDirection: "row", justifyContent: "center", marginTop: 20 }}>
          <Text>ลงชื่อ........................................................ประธาน</Text>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 20, paddingHorizontal: 40 }}>
          <Text>ลงชื่อ...................................................เหรัญญิก</Text>
          <Text>ลงชื่อ........................................เลขานุการ</Text>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 20, paddingHorizontal: 40 }}>
          <Text>ลงชื่อ...................................................ผู้ตรวจ</Text>
          <Text>ลงชื่อ...............................................ผู้ตรวจ</Text>
        </View>
      </Page>
    </Document>
  );
};
