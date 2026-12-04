import React from "react";
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { Member, ExpenseTransaction, OperatingTransaction, AppSettings } from "../../types";
import { formatNum, thaiBahtText, formatThaiDate, parseDateParts, getUniformSchoolRowCount } from "../../utils";
import { styles } from "./pdfStyles";
import { PDFDocument3Page } from "./PDFDocument3";
import { PDFDocument4Page } from "./PDFDocument4";
import { paginateOperatingTransactions } from "./PDFExtraDocuments";

export type PDFDocument1Mode =
  | "all"
  | "meeting_pack"
  | "updated_pack"
  | "ledger_only"
  | "bank_only"
  | "billing_only"
  | "shares_only";

interface PDFDocument1Props {
  transactions: ExpenseTransaction[];
  settings: AppSettings;
  members: Member[];
  billingMembers: Member[];
  shareMembers: Member[];
  billingSchool: string;
  shareSchool: string;
  isGroupExpanded?: boolean;
  selectedMonth?: string;
  title?: string;
  operatingCapital?: number;
  mode?: PDFDocument1Mode;
  bankTransactions?: ExpenseTransaction[];
  operatingTransactions?: OperatingTransaction[];
  isUpdatedPack?: boolean;
}

export const PDFDocument1 = ({
  transactions,
  settings,
  members,
  billingMembers,
  shareMembers,
  billingSchool,
  shareSchool,
  selectedMonth,
  title,
  operatingCapital = 0,
  mode = "all",
  bankTransactions,
  operatingTransactions,
  isUpdatedPack = false,
}: PDFDocument1Props) => {
  function getPreviousThaiMonth(currentMonth: string): string {
    const thMonths = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    const idx = thMonths.indexOf(currentMonth);
    if (idx === -1) {
      const shortMonths = [
        "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
        "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."
      ];
      const sIdx = shortMonths.indexOf(currentMonth);
      if (sIdx !== -1) {
        const prevIdx = (sIdx - 1 + 12) % 12;
        return shortMonths[prevIdx];
      }
      return "ก่อนหน้า";
    }
    const prevIdx = (idx - 1 + 12) % 12;
    return thMonths[prevIdx];
  }

  const isGroupItem = (desc: string) => {
    if (!desc) return false;
    const targets = [
      "รับเงินจากศูนย์วิชาการกลุ่ม",
      "รับเงินจาก ศูนย์วิชาการกลุ่ม",
      "รับเงินจาก รร.นิคมสร้างตนเอง 2",
      "รับเงินจาก โรงเรียนนิคมสร้างตนเอง 2",
      "รับเงินจาก รร.บ้านปราสาททอง",
      "รับเงินจาก โรงเรียนบ้านปราสาททอง",
      "รับเงินจาก รร.บ้านละหอกตะแบง",
      "รับเงินจาก โรงเรียนบ้านละหอกตะแบง",
      "รับเงินจาก รร.นิคมพัฒนาสายตรี 2",
      "รับเงินจาก โรงเรียนบ้านนิคมพัฒนาสายตรี 2",
      "รับเงินจาก โรงเรียนนิคมพัฒนาสายตรี 2",
      "รับเงินจาก รร.นิคมสร้างตนเอง 1",
      "รับเงินจาก โรงเรียนนิคมสร้างตนเอง 1",
      "รับเงินจาก รร.บ้านโคกระเหย",
      "รับเงินจาก โรงเรียนบ้านโคกระเหย",
      "รับเงินจาก รร.บ้านสายโท 1",
      "รับเงินจาก โรงเรียนบ้านสายโท 1",
      "รับเงินจาก สมาชิกสมทบ"
    ];
    return targets.some(target => desc.includes(target));
  };

  const isLoanItem = (desc: string) => {
    if (!desc) return false;
    return desc.startsWith("กู้เพื่อชีวิต") ||
           desc.startsWith("เพื่อชีวิต") ||
           desc.startsWith("กู้สามัญ") ||
           desc.startsWith("กู้ฉุกเฉิน") ||
           desc.startsWith("ยื่นกู้สามัญ") ||
           desc.startsWith("ยื่นกู้ฉุกเฉิน");
  };

  const isNumberedItem = (desc: string) => {
    if (!desc) return false;
    return /^\d+\./.test(desc.trim());
  };

  const parseTxDateToSortValue = (dateStr: string): number => {
    if (!dateStr || dateStr === "-" || dateStr === "สมาชิกใหม่") {
      return 0;
    }
    const parsed = parseDateParts(dateStr);
    if (parsed) {
      return parsed.gregorianYear * 10000 + parsed.month * 100 + parsed.day;
    }
    return 0;
  };

  const areDatesSame = (dateStrA: string, dateStrB: string): boolean => {
    if (!dateStrA || !dateStrB) return false;
    if (dateStrA === dateStrB) return true;
    const valA = parseTxDateToSortValue(dateStrA);
    const valB = parseTxDateToSortValue(dateStrB);
    return valA !== 0 && valB !== 0 && valA === valB;
  };

  let runningBalance = 0;
  const processedTx = transactions.map((tx, idx) => {
    if (idx === 0 || String(tx.id) === "monthly-opening") {
      runningBalance = tx.income;
    } else {
      runningBalance = runningBalance + tx.income - tx.expense;
    }
    return {
      ...tx,
      balance: runningBalance,
    };
  });

  const visualRows: any[] = [];
  let groupHeaderAdded = false;
  let groupLastBalance = 0;
  let groupDate = "";
  const groupChildren: any[] = [];
  let currentLoanType = "";
  let lastTxDate = "";
  let lastWasNewMember = false;
  let lastShownDisplayDate = "";

  const currentMonthName = (() => {
    if (selectedMonth && selectedMonth !== "ทั้งหมด") return selectedMonth;
    return settings.monthName || "ตุลาคม";
  })();
  const prevMonthName = getPreviousThaiMonth(currentMonthName);

  const flushGroupChildren = () => {
    if (groupChildren.length > 0 && !groupHeaderAdded) {
      groupChildren.forEach((childTx, idx) => {
        visualRows.push({
          type: "item",
          id: `child-${childTx.id}`,
          tx: childTx,
          displayDate: idx === 0 ? groupDate : "",
          displayDescription: childTx.description,
        });
      });
      groupHeaderAdded = true;
      if (groupDate) lastTxDate = groupDate;
    }
  };

  processedTx.forEach((tx) => {
    if (isGroupItem(tx.description)) {
      if (!groupDate) groupDate = formatThaiDate(tx.date || "1 พ.ค. 67");
      groupLastBalance = tx.balance;
      groupChildren.push(tx);
    } else {
      flushGroupChildren();

      let displayDate = "";
      let displayDescription = tx.description || "";

      const isNewMember = tx.date === "สมาชิกใหม่" || displayDescription.includes("สมัครสมาชิก") || displayDescription.includes("สมัครใหม่") || displayDescription.includes("สมาชิกใหม่") || displayDescription.includes("จำนวนหุ้น");
      const isResigned = displayDescription.includes("ลาออก");
      const isRepayment = displayDescription.includes("ชำระหนี้");

      if (isNewMember) {
        if (lastWasNewMember) {
          displayDate = "";
        } else {
          displayDate = "สมาชิกใหม่";
          lastWasNewMember = true;
        }
        displayDescription = displayDescription
          .replace(/^(สมัครสมาชิกใหม่|สมัครสมาชิก|สมัครใหม่|สมาชิกใหม่)\s*:?\s*/, "")
          .replace(/\s+/g, " ")
          .trim();
        currentLoanType = "";
      } else {
        lastWasNewMember = false;
        if (isResigned) {
          displayDate = "ลาออก";
          displayDescription = displayDescription
            .replace(/^จำหน่ายสมาชิก\s*\/\s*ลาออก\s*:?\s*/, "")
            .replace(/^ลาออก\s*:?\s*/, "")
            .replace("ลาออก", "")
            .replace(/\s+/g, " ")
            .trim();
          currentLoanType = "";
        } else if (isRepayment) {
          displayDate = "ชำระหนี้";
          displayDescription = displayDescription.replace("ชำระหนี้", "").replace(/\s+/g, " ").trim();
          currentLoanType = "";
        } else if (isLoanItem(tx.description)) {
          let loanType = "";
          let details = tx.description;

          if (tx.description.startsWith("กู้เพื่อชีวิต")) {
            loanType = "กู้เพื่อชีวิต";
            details = tx.description.replace("กู้เพื่อชีวิต", "").trim();
          } else if (tx.description.startsWith("เพื่อชีวิต")) {
            loanType = "กู้เพื่อชีวิต";
            details = tx.description.replace("เพื่อชีวิต", "").trim();
          } else if (tx.description.startsWith("ยื่นกู้สามัญ")) {
            loanType = "กู้สามัญ";
            details = tx.description.replace("ยื่นกู้สามัญ", "").trim();
          } else if (tx.description.startsWith("กู้สามัญ")) {
            loanType = "กู้สามัญ";
            details = tx.description.replace("กู้สามัญ", "").trim();
          } else if (tx.description.startsWith("ยื่นกู้ฉุกเฉิน")) {
            loanType = "กู้ฉุกเฉิน";
            details = tx.description.replace("ยื่นกู้ฉุกเฉิน", "").trim();
          } else if (tx.description.startsWith("กู้ฉุกเฉิน")) {
            loanType = "กู้ฉุกเฉิน";
            details = tx.description.replace("กู้ฉุกเฉิน", "").trim();
          }

          if (currentLoanType !== loanType) {
            displayDate = loanType;
            currentLoanType = loanType;
          } else {
            displayDate = "";
          }
          displayDescription = details;
        } else if (isNumberedItem(tx.description) && currentLoanType !== "") {
          displayDate = "";
          displayDescription = tx.description;
        } else {
          currentLoanType = "";
          const rawDate = tx.date || "";
          if (rawDate !== "" && areDatesSame(rawDate, lastTxDate)) {
            displayDate = "";
          } else {
            displayDate = rawDate;
          }
        }
      }

      // Suppress consecutive identical display dates for major categories
      if (displayDate === "ชำระหนี้" || displayDate === "ลาออก" || displayDate === "กู้เพื่อชีวิต" || displayDate === "กู้สามัญ" || displayDate === "กู้ฉุกเฉิน" || displayDate === "สมาชิกใหม่") {
        if (displayDate === lastShownDisplayDate) {
          displayDate = "";
        } else {
          lastShownDisplayDate = displayDate;
        }
      } else if (displayDate !== "") {
        lastShownDisplayDate = "";
      }

      if (tx.date) {
        lastTxDate = tx.date;
      }

      visualRows.push({
        type: "item",
        id: tx.id,
        tx: tx,
        displayDate,
        displayDescription
      });
    }
  });

  flushGroupChildren();

  const isLedgerOpeningTx = (tx: any) =>
    String(tx.id) === "monthly-opening" ||
    (tx.id === 1 && (tx.date === "ยอดยกมา" || (tx.description && tx.description.includes("ยอดยกมา"))));

  const totalIncome = transactions.reduce((sum, tx) => {
    if (isLedgerOpeningTx(tx)) return sum;
    return sum + tx.income;
  }, 0);

  const totalExpense = transactions.reduce((sum, tx) => {
    if (isLedgerOpeningTx(tx)) return sum;
    return sum + tx.expense;
  }, 0);

  const finalBalance = runningBalance;
  const bahtText = thaiBahtText(finalBalance);

  const totalShares = members.reduce((sum, m) => sum + (m.stockPrevious || 0) + (m.stockMonthly || 0), 0);
  const totalLoan = members.reduce((sum, m) => sum + (m.loanBalanceNov || 0), 0);
  const monthlyIncome = totalIncome;
  const totalDebit = totalLoan + monthlyIncome + finalBalance;
  const totalCredit = totalDebit;
  const totalProfit = totalCredit - totalShares;
  const totalAvailableLoan = finalBalance + monthlyIncome;
  const lateFee = transactions.reduce((sum, tx) => sum + ((tx.description && tx.description.includes("ล่าช้า")) ? tx.expense : 0), 0);
  const totalFinalAccount = finalBalance + operatingCapital - lateFee;

  const showLedgerPage = mode === "all" || mode === "ledger_only" || mode === "meeting_pack";
  const showCreditDebitPage = mode === "all";
  const showBillingPage =
    mode === "all" || mode === "billing_only" || mode === "meeting_pack" || mode === "updated_pack";
  const showSharesPage =
    mode === "all" || mode === "shares_only" || mode === "meeting_pack" || mode === "updated_pack";
  const effectiveBankTxs = mode === "bank_only" ? transactions : (bankTransactions || []);
  const showBankPage = mode === "bank_only" || (mode === "all" && effectiveBankTxs.length > 0);
  const effectiveOperatingTxs = (operatingTransactions || []).filter(
    (tx, idx) => idx === 0 || tx.id === 1 || tx.income !== 0 || tx.expense !== 0
  );
  const showOperatingPage = mode === "all" && effectiveOperatingTxs.length > 0;

  let bankRunning = 0;
  const processedBankTxs = effectiveBankTxs.map((tx, idx) => {
    if (idx === 0 || String(tx.id) === "monthly-opening") {
      bankRunning = tx.income;
    } else {
      bankRunning = bankRunning + tx.income - tx.expense;
    }
    return { ...tx, balance: bankRunning };
  });
  const bankTotalIncome = processedBankTxs.reduce((s, t) => s + (t.income || 0), 0);
  const bankTotalExpense = processedBankTxs.reduce((s, t) => s + (t.expense || 0), 0);
  const bankFinalBalance = bankRunning;

  let opRunning = 0;
  const processedOpTxs = effectiveOperatingTxs.map((tx, idx) => {
    if (idx === 0) opRunning = tx.income;
    else opRunning = opRunning + tx.income - tx.expense;
    return { ...tx, balance: opRunning };
  });
  const opTotalIncome = processedOpTxs.reduce((s, t) => s + (t.income || 0), 0);
  const opTotalExpense = processedOpTxs.reduce((s, t) => s + (t.expense || 0), 0);
  const opFinalBalance = opRunning;

  const uniformSchoolRows = getUniformSchoolRowCount(members, 15);
  const perSchoolNames = Array.from(new Set(members.map((m) => m.school).filter(Boolean))) as string[];
  const weightedLedgerRows = visualRows.reduce((sum, r) => {
    const descLen = (r.displayDescription || "").length;
    return sum + (descLen > 42 ? 1.65 : 1);
  }, 0);
  const ledgerEmptyRowsCount = Math.max(0, Math.floor(22 - weightedLedgerRows));

  return (
    <Document>
      {/* For meeting_pack (ใบแจ้งยอด):
          1) กลุ่มโรงเรียนปราสาท Billing, 2) กลุ่มโรงเรียนปราสาท Shares,
          3) Per-school Billing + Shares (สำหรับแจ้งยอดเรียกเก็บ), 4) Income-Expense Ledger */}
      {mode === "meeting_pack" && showBillingPage && (
        <PDFDocument3Page members={billingMembers} settings={settings} schoolName={billingSchool} selectedMonth={selectedMonth} minRows={uniformSchoolRows} />
      )}
      {mode === "meeting_pack" && showSharesPage && (
        <PDFDocument4Page members={shareMembers} settings={settings} schoolName={shareSchool} selectedMonth={selectedMonth} minRows={uniformSchoolRows} />
      )}
      {mode === "meeting_pack" && perSchoolNames.map((sch) => {
        const schMembers = members.filter((m) => m.school === sch);
        return (
          <React.Fragment key={`meeting-school-${sch}`}>
            <PDFDocument3Page
              members={schMembers}
              settings={settings}
              schoolName={sch}
              selectedMonth={selectedMonth}
              minRows={15}
              subtitleSuffix="(สำหรับแจ้งยอดเรียกเก็บ)"
            />
            <PDFDocument4Page
              members={schMembers}
              settings={settings}
              schoolName={sch}
              selectedMonth={selectedMonth}
              minRows={15}
              isIndividualBilling
            />
          </React.Fragment>
        );
      })}

      {/* For updated_pack (ชุดสรุปเล่ม):
          1) กลุ่มโรงเรียนปราสาท Shares, 2) กลุ่มโรงเรียนปราสาท Billing,
          3) Per-school Billing + Shares (สำหรับแจ้งยอดเรียกเก็บ) */}
      {mode === "updated_pack" && showSharesPage && (
        <PDFDocument4Page members={shareMembers} settings={settings} schoolName={shareSchool} selectedMonth={selectedMonth} minRows={uniformSchoolRows} isUpdated={isUpdatedPack} />
      )}
      {mode === "updated_pack" && showBillingPage && (
        <PDFDocument3Page members={billingMembers} settings={settings} schoolName={billingSchool} selectedMonth={selectedMonth} minRows={uniformSchoolRows} isUpdated={isUpdatedPack} />
      )}
      {mode === "updated_pack" && perSchoolNames.map((sch) => {
        const schMembers = members.filter((m) => m.school === sch);
        return (
          <React.Fragment key={`updated-school-${sch}`}>
            <PDFDocument3Page
              members={schMembers}
              settings={settings}
              schoolName={sch}
              selectedMonth={selectedMonth}
              minRows={15}
              subtitleSuffix="(สำหรับแจ้งยอดเรียกเก็บ)"
              isUpdated={isUpdatedPack}
            />
            <PDFDocument4Page
              members={schMembers}
              settings={settings}
              schoolName={sch}
              selectedMonth={selectedMonth}
              minRows={15}
              isIndividualBilling
              isUpdated={isUpdatedPack}
            />
          </React.Fragment>
        );
      })}

      {showLedgerPage && (
        <Page size="A4" style={styles.page}>
          <View style={styles.header}>
            <Text style={styles.title}>{title || "บัญชีแสดงรายรับ-รายจ่ายเงิน"}</Text>
            <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
            <Text style={styles.title}>
              {selectedMonth === "ทั้งหมด"
                ? `ประจำปีงบประมาณ ${settings.fiscalYear}`
                : `ประจำเดือน ${currentMonthName} (รับเงินจาก ${prevMonthName}) ปีงบประมาณ ${settings.fiscalYear}`}
            </Text>
          </View>

          <View style={[styles.table, { marginBottom: 10 }]}>
            <View style={styles.tableRow}>
              <View style={[styles.tableColHeader, { width: "15%" }]}><Text style={styles.cellTextBoldCenter}>วันที่</Text></View>
              <View style={[styles.tableColHeader, { width: "45%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
              <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายรับ</Text></View>
              <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายจ่าย</Text></View>
              <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือ</Text></View>
            </View>

            {(() => {
              const isFeeTransfer = (r: any) => {
                const d = r?.tx?.description || r?.displayDescription || "";
                return (
                  d === "จ่ายค่าธรรมเนียมไปทุนดำเนินการ" ||
                  d === "จ่ายค่าธรรมเนียมสมัครสมาชิกใหม่เข้าทุนดำเนินการ"
                );
              };
              const mainRows = visualRows.filter((r) => !isFeeTransfer(r));
              const footerFeeRows = visualRows.filter((r) => isFeeTransfer(r));
              const renderPdfRow = (row: any, idx: number, prefix: string) => {
                const tx = row.tx;
                return (
                  <View style={styles.tableRow} key={`${prefix}-${idx}`}>
                    <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextCenter}>{row.displayDate === "-" ? "-" : (formatThaiDate(row.displayDate) || " ")}</Text></View>
                    <View style={[styles.tableCol, { width: "45%" }]}><Text style={styles.cellText}>{row.displayDescription || "-"}</Text></View>
                    <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.income > 0 ? formatNum(tx.income) : "-"}</Text></View>
                    <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.expense > 0 ? formatNum(tx.expense) : "-"}</Text></View>
                    <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(tx.balance)}</Text></View>
                  </View>
                );
              };
              return (
                <>
                  {mainRows.map((row, idx) => renderPdfRow(row, idx, "main"))}
                  {Array.from({ length: ledgerEmptyRowsCount }).map((_, idx) => (
                    <View style={styles.tableRow} key={`ledger-empty-${idx}`}>
                      <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextCenter}>-</Text></View>
                      <View style={[styles.tableCol, { width: "45%" }]}><Text style={styles.cellTextCenter}>-</Text></View>
                      <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>-</Text></View>
                      <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>-</Text></View>
                      <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>-</Text></View>
                    </View>
                  ))}
                  {footerFeeRows.map((row, idx) => renderPdfRow(row, idx, "fee"))}
                </>
              );
            })()}

            <View style={styles.tableRow}>
              <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldCenter}>รวมทั้งสิ้น</Text></View>
              <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum((transactions.find(t => isLedgerOpeningTx(t))?.income || 0) + totalIncome)}</Text></View>
              <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(totalExpense)}</Text></View>
              <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(finalBalance)}</Text></View>
            </View>

            <View style={styles.tableRow}>
              <View style={[styles.tableCol, { width: "30%" }]}><Text style={styles.cellTextBoldCenter}>ยอดยกไป (ตัวอักษร)</Text></View>
              <View style={[styles.tableCol, { width: "70%" }]}><Text style={styles.cellTextBoldCenter}>{bahtText}</Text></View>
            </View>
          </View>

          {/* Signatures */}
          <View wrap={false} style={{ marginTop: 14 }}>
            <View style={{ flexDirection: "row", justifyContent: "center" }}>
              <Text>ลงชื่อ........................................................ประธาน</Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16, paddingHorizontal: 40 }}>
              <Text>ลงชื่อ...................................................เหรัญญิก</Text>
              <Text>ลงชื่อ........................................เลขานุการ</Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16, paddingHorizontal: 40 }}>
              <Text>ลงชื่อ...................................................ผู้ตรวจ</Text>
              <Text>ลงชื่อ...............................................ผู้ตรวจ</Text>
            </View>
          </View>
        </Page>
      )}

      {showCreditDebitPage && (
        <Page size="A4" style={styles.page}>
          <View style={{ flexDirection: "row", justifyContent: "center", marginBottom: 20 }}>
            <Text style={styles.title}>เครดิต-เดบิต ใส่เดือนปัจจุบัน</Text>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "center", marginBottom: 10 }}>
            <Text style={styles.title}>ประจำเดือน {currentMonthName} (รับเงินจาก {prevMonthName}) ปีงบประมาณ {settings.fiscalYear}</Text>
          </View>

          <View style={{ flexDirection: "column", width: "60%", margin: "0 auto", gap: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>หุ้นทั้งหมด</Text>
              <Text>{formatNum(totalShares, 0)}</Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>กำไรทั้งหมด</Text>
              <View style={{ flexDirection: "row", width: 100, justifyContent: "space-between" }}>
                <Text>{formatNum(totalProfit, 0)}</Text>
                <Text>-</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>เครดิต รวม</Text>
              <Text style={{ color: "red", fontWeight: "bold" }}>{formatNum(totalCredit, 0)}</Text>
            </View>

            <View style={{ height: 20 }}></View>

            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>เงินกู้คงเหลือ</Text>
              <Text>{formatNum(totalLoan, 0)}</Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>รายรับต่อเดือน</Text>
              <View style={{ flexDirection: "row", width: 100, justifyContent: "space-between" }}>
                <Text>{formatNum(monthlyIncome, 0)}</Text>
                <Text>-</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: "red", fontWeight: "bold" }}>เงินสดคงเหลือ</Text>
              <Text style={{ color: "red", fontWeight: "bold" }}>{formatNum(finalBalance, 0)}</Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>เดบิต รวม</Text>
              <Text style={{ color: "#0ea5e9", fontWeight: "bold" }}>{formatNum(totalDebit, 0)}</Text>
            </View>

            <View style={{ height: 20 }}></View>

            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>สรุป เงินเครดิต</Text>
              <Text style={{ color: "red", fontWeight: "bold" }}>{formatNum(totalCredit, 0)}</Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text>สรุป เงินเดบิต</Text>
              <Text style={{ color: "#0ea5e9", fontWeight: "bold" }}>{formatNum(totalDebit, 0)}</Text>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
              <Text style={{ borderBottomWidth: 1, borderTopWidth: 1, borderColor: "#000", width: 80, textAlign: "right", backgroundColor: "#bbf7d0", paddingTop: 2, paddingBottom: 2 }}>{formatNum(totalCredit - totalDebit, 0)}</Text>
            </View>

            <View style={{ height: 40 }}></View>

            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "bold" }}>เงินที่กู้ได้</Text>
              <Text style={{ borderBottomWidth: 1, borderBottomColor: "#000", width: 100, textAlign: "right", fontWeight: "bold", paddingBottom: 2 }}>{formatNum(totalAvailableLoan, 0)}</Text>
            </View>

            <View style={{ height: 20 }}></View>

            <View style={{ borderWidth: 1, borderColor: "#000", borderBottomWidth: 0 }}>
              <View style={{ flexDirection: "row", justifyContent: "center", borderBottomWidth: 1, borderColor: "#000", paddingVertical: 4 }}>
                <Text style={{ fontWeight: "bold" }}>เงินในบัญชี</Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderColor: "#000", paddingVertical: 4, paddingHorizontal: 4 }}>
                <Text>รายรับรายจ่าย(เงินสดคงเหลือ)</Text>
                <Text>{formatNum(finalBalance, 0)}</Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderColor: "#000", paddingVertical: 4, paddingHorizontal: 4 }}>
                <Text>ทุนดำเนินการ</Text>
                <Text>{formatNum(operatingCapital, 0)}</Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderColor: "#000", paddingVertical: 4, paddingHorizontal: 4 }}>
                <Text>จ่ายล่าช้า</Text>
                <View style={{ flexDirection: "row" }}>
                  <Text style={{ marginRight: 20 }}>{lateFee > 0 ? "-" : ""}</Text>
                  <Text>{formatNum(lateFee, 0)}</Text>
                </View>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderColor: "#000", paddingVertical: 4, paddingHorizontal: 4 }}>
                <Text>รายรับรายจ่าย + ทุนดำเนินการ</Text>
                <Text>{formatNum(totalFinalAccount, 0)}</Text>
              </View>
            </View>
          </View>
        </Page>
      )}

      {mode !== "meeting_pack" && mode !== "updated_pack" && showBillingPage && (
        <PDFDocument3Page members={billingMembers} settings={settings} schoolName={billingSchool} selectedMonth={selectedMonth} minRows={uniformSchoolRows} />
      )}

      {mode !== "meeting_pack" && mode !== "updated_pack" && showSharesPage && (
        <PDFDocument4Page members={shareMembers} settings={settings} schoolName={shareSchool} selectedMonth={selectedMonth} minRows={uniformSchoolRows} />
      )}

      {showBankPage && (() => {
        let prevBankDate = "";
        const bankVisualRows = processedBankTxs.map((tx) => {
          const rawDate = tx.date || "";
          const showDate = rawDate && areDatesSame(rawDate, prevBankDate) ? "" : rawDate;
          if (rawDate) prevBankDate = rawDate;
          return { tx, displayDate: showDate };
        });
        const weightedBankRows = bankVisualRows.reduce(
          (sum, r) => sum + ((r.tx.description || "").length > 42 ? 1.65 : 1),
          0
        );
        const bankEmptyCount = Math.max(0, Math.floor(22 - weightedBankRows));

        return (
          <Page size="A4" style={styles.page}>
            <View style={styles.header}>
              <Text style={styles.title}>บัญชีแสดงรายละเอียดบัญชีธนาคาร</Text>
              <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
              <Text style={styles.subtitle}>บัญชีธนาคาร ธ.ก.ส. เลขที่ 020-1898-49905 ปีงบประมาณ {settings.fiscalYear}</Text>
            </View>

            <View style={[styles.table, { marginBottom: 10 }]}>
              <View style={styles.tableRow}>
                <View style={[styles.tableColHeader, { width: "15%" }]}><Text style={styles.cellTextBoldCenter}>วันที่</Text></View>
                <View style={[styles.tableColHeader, { width: "45%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
                <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>ฝาก (รายรับ)</Text></View>
                <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>ถอน (รายจ่าย)</Text></View>
                <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือ</Text></View>
              </View>

              {bankVisualRows.map(({ tx, displayDate }, idx) => (
                <View style={styles.tableRow} key={idx}>
                  <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextCenter}>{displayDate === "-" ? "-" : (formatThaiDate(displayDate) || " ")}</Text></View>
                  <View style={[styles.tableCol, { width: "45%" }]}><Text style={styles.cellText}>{tx.description || "-"}</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.income > 0 ? formatNum(tx.income) : "-"}</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.expense > 0 ? formatNum(tx.expense) : "-"}</Text></View>
                  <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(tx.balance)}</Text></View>
                </View>
              ))}

              {Array.from({ length: bankEmptyCount }).map((_, idx) => (
                <View style={styles.tableRow} key={`bank-empty-${idx}`}>
                  <View style={[styles.tableCol, { width: "15%" }]}><Text style={styles.cellTextCenter}>-</Text></View>
                  <View style={[styles.tableCol, { width: "45%" }]}><Text style={styles.cellTextCenter}>-</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>-</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>-</Text></View>
                  <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>-</Text></View>
                </View>
              ))}

              <View style={styles.tableRow}>
                <View style={[styles.tableCol, { width: "60%" }]}><Text style={styles.cellTextBoldCenter}>รวมทั้งสิ้น</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(bankTotalIncome)}</Text></View>
                <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(bankTotalExpense)}</Text></View>
                <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(bankFinalBalance)}</Text></View>
              </View>

              <View style={styles.tableRow}>
                <View style={[styles.tableCol, { width: "30%" }]}><Text style={styles.cellTextBoldCenter}>ยอดคงเหลือ (ตัวอักษร)</Text></View>
                <View style={[styles.tableCol, { width: "70%" }]}><Text style={styles.cellTextBoldCenter}>{thaiBahtText(bankFinalBalance)}</Text></View>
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
        );
      })()}

      {showOperatingPage &&
        paginateOperatingTransactions(processedOpTxs, 20).map((pg) => (
          <Page size="A4" style={styles.page} key={`op-pg-${pg.pageNumber}`}>
            <View style={styles.header}>
              <Text style={styles.title}>บัญชีแสดงรายรับ-รายจ่ายเงินทุนดำเนินการ</Text>
              <Text style={styles.title}>สวัสดิการออมทรัพย์กลุ่มโรงเรียนปราสาท</Text>
              <Text style={styles.subtitle}>
                ประจำเดือน {currentMonthName} ปีงบประมาณ {settings.fiscalYear}
                {pg.totalPages > 1 ? ` (หน้าที่ ${pg.pageNumber}/${pg.totalPages})` : ""}
              </Text>
            </View>

            <View style={styles.table}>
              <View style={styles.tableRow}>
                <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>วันที่</Text></View>
                <View style={[styles.tableColHeader, { width: "46%" }]}><Text style={styles.cellTextBoldCenter}>รายการ</Text></View>
                <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายรับ</Text></View>
                <View style={[styles.tableColHeader, { width: "13%" }]}><Text style={styles.cellTextBoldCenter}>รายจ่าย</Text></View>
                <View style={[styles.tableColHeader, { width: "14%" }]}><Text style={styles.cellTextBoldCenter}>คงเหลือ</Text></View>
              </View>

              {pg.carryInBalance !== null && (
                <View style={styles.tableRow}>
                  <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextCenter}>-</Text></View>
                  <View style={[styles.tableCol, { width: "46%" }]}><Text style={styles.cellTextBold}>ยอดยกมาจากหน้า {pg.pageNumber - 1}</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{pg.carryInIncome > 0 ? formatNum(pg.carryInIncome) : "-"}</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{pg.carryInExpense > 0 ? formatNum(pg.carryInExpense) : "-"}</Text></View>
                  <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextBoldRight}>{formatNum(pg.carryInBalance)}</Text></View>
                </View>
              )}

              {pg.rows.map((tx, idx) => (
                <View style={styles.tableRow} key={idx}>
                  <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextCenter}>{formatThaiDate(tx.date || tx.refDate) || " "}</Text></View>
                  <View style={[styles.tableCol, { width: "46%" }]}><Text style={styles.cellText}>{tx.description || " "}</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.income > 0 ? formatNum(tx.income) : "-"}</Text></View>
                  <View style={[styles.tableCol, { width: "13%" }]}><Text style={styles.cellTextRight}>{tx.expense > 0 ? formatNum(tx.expense) : " "}</Text></View>
                  <View style={[styles.tableCol, { width: "14%" }]}><Text style={styles.cellTextRight}>{formatNum(tx.balance)}</Text></View>
                </View>
              ))}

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

            {pg.isLastPage && (
              <>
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
              </>
            )}
          </Page>
        ))}
    </Document>
  );
};
