import { StyleSheet, Font } from "@react-pdf/renderer";

// Register Sarabun Font (Supports Thai glyphs)
Font.register({
  family: "Sarabun",
  fonts: [
    {
      src: "https://raw.githubusercontent.com/watchawin156/font/main/THSarabunNew.ttf",
      fontWeight: "normal",
    },
    {
      src: "https://raw.githubusercontent.com/watchawin156/font/main/THSarabunNewBold.ttf",
      fontWeight: "bold",
    },
  ],
});

// Common Styles for PDFs
export const styles = StyleSheet.create({
  page: {
    fontFamily: "Sarabun",
    padding: 15,
    fontSize: 16,
    lineHeight: 1.2,
    color: "#000000",
  },
  header: {
    textAlign: "center",
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
  },
  subtitle: {
    fontSize: 16,
    fontWeight: "bold",
  },
  meta: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 5,
  },
  table: {
    display: "flex",
    width: "100%",
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: "#000",
    borderBottomWidth: 0,
    borderRightWidth: 0,
    marginBottom: 15,
  },
  tableRow: {
    margin: "auto",
    flexDirection: "row",
    width: "100%",
    minHeight: 24,
  },
  tableColHeader: {
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: "#000",
    borderTopWidth: 0,
    borderLeftWidth: 0,
    padding: 2,
    textAlign: "center",
    justifyContent: "center",
    alignItems: "center",
    display: "flex",
  },
  tableCol: {
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: "#000",
    borderTopWidth: 0,
    borderLeftWidth: 0,
    padding: 2,
    justifyContent: "center",
  },
  textRight: {
    textAlign: "right",
  },
  textCenter: {
    textAlign: "center",
  },
  bold: {
    fontWeight: "bold",
  },
  cellText: {
    fontSize: 16,
  },
  cellTextRight: {
    fontSize: 16,
    textAlign: "right",
  },
  cellTextCenter: {
    fontSize: 16,
    textAlign: "center",
  },
  cellTextBold: {
    fontSize: 16,
    fontWeight: "bold",
  },
  cellTextBoldRight: {
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "right",
  },
  cellTextBoldCenter: {
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center",
  },
  verticalTextContainer: {
    width: 18,
  },
  verticalText: {
    transform: "rotate(-90deg)",
    fontSize: 16,
    textAlign: "center",
  },
  footerSection: {
    marginTop: 20,
    flexDirection: "row",
    justifyContent: "center",
    fontSize: 12,
  },
  signatureCol: {
    flexDirection: "column",
    alignItems: "center",
    width: "45%",
    marginTop: 10,
  },
});

// Helper to fill grid lines up to target height
export function padArray<T>(arr: T[], length: number, defaultValue: T): T[] {
  if (arr.length >= length) return arr;
  const padding: T[] = Array(length - arr.length).fill(defaultValue);
  return [...arr, ...padding];
}
