import React, { useState, useMemo, useEffect, useRef } from "react";
import { Member, AppSettings, ExpenseTransaction } from "../types";
import { Users, AlertTriangle, Search, UserPlus, Clock, Edit, X, Save, ArrowUpDown, User, UserMinus, Eye, Trash2, Calendar, Building2, Briefcase, Hash, Coins, Landmark, TrendingUp } from "lucide-react";
import { calculateRetirement, formatThaiDate, formatThaiDateTime, toIsoDateString } from "../utils";
import { ManualDateInput } from "./ManualDateInput";
import { CustomSelect } from "./CustomSelect";
import type { HeaderPrintConfig, HeaderSearchConfig } from "../App";
import { PDFMembersDocument } from "./PDF";

interface ResignedRecord {
  id: string;
  memberId: string;
  name: string;
  school?: string;
  employmentType?: string;
  resignDate: string;
  totalStock: number;
  totalLoan: number;
  dividendPercent: number;
  dividendAmount: number;
  otherExpenses?: number;
  netAmount: number;
  calculatedAt: string;
}

interface MembersProfileProps {
  members: Member[];
  setMembers: (m: Member[]) => void;
  settings: AppSettings;
  logAction: (action: string, details: string) => void;
  expenses?: ExpenseTransaction[];
  setExpenses?: (e: ExpenseTransaction[]) => void;
  buildMeetingPackPdf?: (monthOverride?: string) => React.ReactElement;
  buildUpdatedPackPdf?: (monthOverride?: string) => React.ReactElement;
  registerHeaderPrint?: (config: HeaderPrintConfig | null) => void;
  registerHeaderSearch?: (config: HeaderSearchConfig | null) => void;
}

export default function MembersProfile({
  members,
  setMembers,
  settings,
  logAction,
  expenses,
  setExpenses,
  buildMeetingPackPdf,
  buildUpdatedPackPdf,
  registerHeaderPrint,
  registerHeaderSearch,
}: MembersProfileProps) {
  const [activeTab, setActiveTab] = useState<"active" | "resigned">("active");
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortBy, setSortBy] = useState("memberId");
  const [timeOrder, setTimeOrder] = useState<"newToOld" | "oldToNew">("oldToNew");

  useEffect(() => {
    if (!isSearchOpen) return;
    searchInputRef.current?.focus();
    const handleDocClick = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setSearchTerm("");
        setIsSearchOpen(false);
      }
    };
    const timer = setTimeout(() => {
      document.addEventListener("click", handleDocClick);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", handleDocClick);
    };
  }, [isSearchOpen, activeTab]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  // New member registration and initial stock savings states
  const fiscalStartYear = settings?.fiscalYear ? parseInt(settings.fiscalYear) - 544 : new Date().getFullYear();
  const minFiscalDate = `${fiscalStartYear}-10-01`;
  const maxFiscalDate = `${fiscalStartYear + 1}-09-30`;

  const [regDate, setRegDate] = useState(() => {
    const today = new Date();
    const current = today.toISOString().split("T")[0];
    if (current >= minFiscalDate && current <= maxFiscalDate) {
      return current;
    }
    return minFiscalDate;
  });

  useEffect(() => {
    if (regDate < minFiscalDate || regDate > maxFiscalDate) {
      setRegDate(minFiscalDate);
    }
  }, [settings?.fiscalYear, minFiscalDate, maxFiscalDate]);
  const [initialStock, setInitialStock] = useState<number>(500);

  // Resignation States
  const [isResignModalOpen, setIsResignModalOpen] = useState(false);
  const [memberToResign, setMemberToResign] = useState<Member | null>(null);
  const [resignDate, setResignDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  });
  const [dividendPercent, setDividendPercent] = useState<number>(5);

  // Selected member for detail view modal
  const [selectedMemberForView, setSelectedMemberForView] = useState<Member | null>(null);
  const [resignConfirmInput, setResignConfirmInput] = useState("");
  const [resignOtherExpenses, setResignOtherExpenses] = useState<number>(0);

  const [selectedResignedRecord, setSelectedResignedRecord] = useState<ResignedRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [resignError, setResignError] = useState("");

  // Resigned records state loaded from localStorage
  const [resignedRecords, setResignedRecords] = useState<ResignedRecord[]>(() => {
    const saved = localStorage.getItem("prasat_v3_resigned_records");
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem("prasat_v3_resigned_records", JSON.stringify(resignedRecords));
  }, [resignedRecords]);

  const uniqueSchools = useMemo(() => {
    const schools = members.map(m => m.school).filter(Boolean) as string[];
    return Array.from(new Set(schools)).sort();
  }, [members]);

  const compareMemberIds = (aId: string, bId: string) => {
    const numA = parseInt(aId, 10);
    const numB = parseInt(bId, 10);
    if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
      return numA - numB;
    }
    return aId.localeCompare(bId, undefined, { numeric: true });
  };

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    let result = members.filter((m) => {
      const name = (m.name || "").toLowerCase();
      const memberId = (m.memberId || "").toLowerCase();
      const matchSearch =
        !q ||
        name.includes(q) ||
        memberId.includes(q) ||
        (m.school || "").toLowerCase().includes(q);
      const matchSchool = schoolFilter === "all" || m.school === schoolFilter;
      const matchType = typeFilter === "all" || m.employmentType === typeFilter;
      return matchSearch && matchSchool && matchType;
    });

    result.sort((a, b) => {
      let comparison = 0;
      if (sortBy === "memberId") {
        comparison = compareMemberIds(a.memberId || "", b.memberId || "");
      } else if (sortBy === "name") {
        comparison = a.name.localeCompare(b.name, "th");
      } else if (sortBy === "school") {
        comparison = (a.school || "").localeCompare(b.school || "", "th");
      } else if (sortBy === "employmentType") {
        comparison = (a.employmentType || "").localeCompare(b.employmentType || "");
      } else if (sortBy === "yearsLeft") {
        const retA = calculateRetirement(a, settings);
        const retB = calculateRetirement(b, settings);
        const valA = retA.yearsLeft !== undefined ? retA.yearsLeft + (retA.remainingMonths || 0)/12 : 99;
        const valB = retB.yearsLeft !== undefined ? retB.yearsLeft + (retB.remainingMonths || 0)/12 : 99;
        comparison = valA - valB;
      } else if (sortBy === "id") {
        comparison = a.id - b.id;
      }

      return timeOrder === "newToOld" ? -comparison : comparison;
    });

    return result;
  }, [members, searchTerm, schoolFilter, typeFilter, sortBy, timeOrder, settings]);

  const filteredResigned = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    let result = resignedRecords.filter((r) => {
      if (!q) return true;
      const name = (r.name || "").toLowerCase();
      const memberId = (r.memberId || "").toLowerCase();
      return (
        name.includes(q) ||
        memberId.includes(q) ||
        (r.school || "").toLowerCase().includes(q)
      );
    });

    result.sort((a, b) => {
      let comparison = 0;
      if (sortBy === "name") {
        comparison = (a.name || "").localeCompare(b.name || "", "th");
      } else if (sortBy === "school") {
        comparison = (a.school || "").localeCompare(b.school || "", "th");
      } else if (sortBy === "resignDate") {
        const dateA = new Date(toIsoDateString(a.resignDate) || 0).getTime();
        const dateB = new Date(toIsoDateString(b.resignDate) || 0).getTime();
        comparison = dateA - dateB;
      } else {
        comparison = compareMemberIds(a.memberId || "", b.memberId || "");
      }
      return timeOrder === "newToOld" ? -comparison : comparison;
    });

    return result;
  }, [resignedRecords, searchTerm, sortBy, timeOrder]);

  const handleHeaderClick = (field: string) => {
    if (sortBy === field) {
      setTimeOrder(timeOrder === "newToOld" ? "oldToNew" : "newToOld");
    } else {
      setSortBy(field);
      setTimeOrder("oldToNew");
    }
  };

  const getSortIcon = (field: string) => {
    if (sortBy !== field) return <ArrowUpDown size={11} className="inline-block text-slate-400 ml-1" />;
    return <span className="inline-block text-[#00b074] dark:text-emerald-400 font-extrabold ml-1">{timeOrder === "newToOld" ? "↓" : "↑"}</span>;
  };

  const generateNextMemberId = (): string => {
    const activeIds = members.map(m => parseInt(m.memberId, 10)).filter(id => !isNaN(id));
    const resignedIds = resignedRecords.map(r => parseInt(r.memberId, 10)).filter(id => !isNaN(id));
    
    // Find resigned IDs that are not currently active
    const availableResignedIds = resignedIds.filter(id => !activeIds.includes(id));
    
    if (availableResignedIds.length > 0) {
      // Reuse the smallest available resigned ID
      const minResignedId = Math.min(...availableResignedIds);
      return minResignedId.toString().padStart(3, '0');
    }
    
    // Otherwise, generate the next sequential ID
    const maxActiveId = activeIds.length > 0 ? Math.max(...activeIds) : 0;
    return (maxActiveId + 1).toString().padStart(3, '0');
  };

  const handleOpenModal = (member: Member) => {
    setEditingMember({
      ...member,
      birthDate: toIsoDateString(member.birthDate),
      contractEndDate: toIsoDateString(member.contractEndDate),
    });
    setIsModalOpen(true);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    if (
      !editingMember.memberId.trim() ||
      !editingMember.name.trim() ||
      !(editingMember.school || "").trim() ||
      !(editingMember.employmentType || "").trim() ||
      !(editingMember.birthDate || "").trim()
    ) {
      return;
    }

    if (members.some(m => m.id === editingMember.id)) {
      setMembers(members.map(m => m.id === editingMember.id ? editingMember : m));
      logAction("แก้ไข", `แก้ไขข้อมูลสมาชิก: ${editingMember.name} (${editingMember.memberId})`);
    }
    setIsModalOpen(false);
  };

  // Resign Confirmation Action
  const handleConfirmResign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberToResign) return;

    if (resignConfirmInput.trim() !== "ยืนยัน") {
      setResignError("กรุณาพิมพ์คำว่า ยืนยัน ให้ถูกต้อง");
      return;
    }
    setResignError("");

    const totalStock = (memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0);
    const totalLoan = memberToResign.loanBalanceNov || 0;
    const isSept30 = toIsoDateString(resignDate).endsWith("-09-30");
    const actualDividendPercent = isSept30 ? dividendPercent : 0;
    const dividendAmount = Math.round(totalStock * (actualDividendPercent / 100));
    const netAmount = totalStock - totalLoan + dividendAmount - resignOtherExpenses;

    const newRecord: ResignedRecord = {
      id: Date.now().toString(),
      memberId: memberToResign.memberId,
      name: memberToResign.name,
      school: memberToResign.school,
      employmentType: memberToResign.employmentType,
      resignDate: resignDate,
      totalStock,
      totalLoan,
      dividendPercent: actualDividendPercent,
      dividendAmount,
      otherExpenses: resignOtherExpenses,
      netAmount,
      calculatedAt: new Date().toISOString(),
    };

    setResignedRecords([newRecord, ...resignedRecords]);
    setMembers(members.filter((m) => m.id !== memberToResign.id));
    
    // Create expense transaction
    if (setExpenses && expenses) {
      const detailParts = [
        `คืนหุ้น ${totalStock.toLocaleString("th-TH")}`,
        totalLoan > 0 ? `หักหนี้ ${totalLoan.toLocaleString("th-TH")}` : null,
        dividendAmount > 0 ? `บวกปันผล ${dividendAmount.toLocaleString("th-TH")}` : null,
        resignOtherExpenses > 0 ? `หักค่าใช้จ่ายอื่นๆ ${resignOtherExpenses.toLocaleString("th-TH")}` : null,
        netAmount >= 0
          ? `รับจริง ${netAmount.toLocaleString("th-TH")} บ.`
          : `ต้องชำระเพิ่ม ${Math.abs(netAmount).toLocaleString("th-TH")} บ.`,
      ]
        .filter(Boolean)
        .join(" ");

      const newTx: ExpenseTransaction = {
        id: Math.max(0, ...expenses.map((t) => t.id)) + 1,
        date: formatThaiDate(resignDate) || resignDate,
        description: `ลาออก: ${memberToResign.name} (${detailParts})`,
        income: netAmount < 0 ? Math.abs(netAmount) : 0,
        expense: netAmount > 0 ? netAmount : 0,
      };
      setExpenses([...expenses, newTx]);
    }
    
    logAction(
      "จำหน่าย",
      `จำหน่ายสมาชิก/ลาออก: ${memberToResign.name} (${memberToResign.memberId}) มีผลวันที่: ${formatThaiDate(resignDate)}, คืนหุ้น: ${totalStock}, หักหนี้: ${totalLoan}, ปันผล: ${dividendAmount}, หักอื่นๆ: ${resignOtherExpenses}, ยอดรับสุทธิ: ${netAmount}`
    );

    setIsResignModalOpen(false);
    setMemberToResign(null);
    setResignConfirmInput("");
    setResignOtherExpenses(0);
  };

  const handleDeleteResignedRecord = (id: string, name: string) => {
    setResignedRecords(resignedRecords.filter((r) => r.id !== id));
    logAction("ลบประวัติ", `ลบประวัติการจำหน่ายสมาชิก: ${name}`);
    setConfirmDeleteId(null);
  };

  const buildMembersPdf = () => {
    if (activeTab === "active") {
      return (
        <PDFMembersDocument
          settings={settings}
          title="ทะเบียนข้อมูลสมาชิกและประมาณการเกษียณอายุราชการ"
          rows={filteredMembers.map((m) => {
            const retInfo = calculateRetirement(m, settings);
            const statusLabel =
              retInfo?.type === "civil_servant" && retInfo.yearsLeft !== undefined
                ? retInfo.yearsLeft > 0 || (retInfo.remainingMonths ?? 0) > 0
                  ? `${retInfo.yearsLeft} ป. ${retInfo.remainingMonths} ด.`
                  : "เกษียณแล้ว"
                : retInfo?.type === "gov_employee" && retInfo.yearsLeft !== undefined
                ? retInfo.yearsLeft > 0 || (retInfo.remainingMonths ?? 0) > 0
                  ? `${retInfo.yearsLeft} ป. ${retInfo.remainingMonths} ด.`
                  : "หมดสัญญา"
                : "-";
            return {
              memberId: m.memberId,
              name: m.name,
              school: m.school || "-",
              employmentLabel:
                m.employmentType === "civil_servant"
                  ? "ข้าราชการ"
                  : m.employmentType === "gov_employee"
                  ? "พนักงานราชการ"
                  : m.employmentType || "-",
              statusLabel,
              stockTotal: (m.stockPrevious || 0) + (m.stockMonthly || 0),
              loanTotal: (m.loanBalanceOct || 0) + (m.loanBalanceNov || 0),
            };
          })}
        />
      );
    }

    return (
      <PDFMembersDocument
        settings={settings}
        title="ทะเบียนประวัติสมาชิกลาออก / พ้นสภาพ"
        rows={filteredResigned.map((r) => ({
          memberId: r.memberId,
          name: r.name,
          school: r.school || "-",
          employmentLabel: formatThaiDate(r.resignDate),
          statusLabel: `สุทธิ ${Math.round(r.netAmount).toLocaleString("th-TH")}`,
          stockTotal: r.totalStock,
          loanTotal: r.totalLoan,
        }))}
      />
    );
  };

  const printFnsRef = useRef({
    buildMembersPdf,
    buildMeetingPackPdf,
    buildUpdatedPackPdf,
  });
  printFnsRef.current = {
    buildMembersPdf,
    buildMeetingPackPdf,
    buildUpdatedPackPdf,
  };

  useEffect(() => {
    if (!registerHeaderPrint) return;
    registerHeaderPrint({
      getSingleDocument: () => printFnsRef.current.buildMembersPdf(),
      getMeetingPackDocument: printFnsRef.current.buildMeetingPackPdf
        ? () => printFnsRef.current.buildMeetingPackPdf!()
        : undefined,
      getUpdatedPackDocument: printFnsRef.current.buildUpdatedPackPdf
        ? () => printFnsRef.current.buildUpdatedPackPdf!()
        : undefined,
      selectedMonthLabel: settings.monthName,
      singleTitle: activeTab === "active" ? "ทะเบียนข้อมูลสมาชิกและเกษียณ" : "ทะเบียนประวัติสมาชิกลาออก",
      singleFileName: `members-${activeTab}-${settings.fiscalYear}`,
    });
  }, [registerHeaderPrint, activeTab, settings.monthName, settings.fiscalYear]);

  useEffect(() => {
    if (!registerHeaderPrint) return;
    return () => registerHeaderPrint(null);
  }, [registerHeaderPrint]);

  useEffect(() => {
    if (!registerHeaderSearch) return;
    registerHeaderSearch({
      onClick: () => setIsSearchOpen((prev) => !prev),
      ariaLabel: "ค้นหาสมาชิก",
      title: "ค้นหาสมาชิก",
    });
    return () => registerHeaderSearch(null);
  }, [registerHeaderSearch]);

  return (
    <div className="space-y-3 sm:space-y-5" id="members-profile-container">
      <div className="bg-white dark:bg-zinc-900 p-2.5 sm:p-5 rounded-2xl">
        <div className="flex flex-col gap-2.5 mb-3 sm:mb-5">
          <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-2.5">
            {activeTab === "active" ? (
              <div className="flex flex-wrap items-center gap-2 flex-1 w-full lg:w-auto">
                {/* Inline Active/Resigned Tabs */}
                <div className="inline-flex bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab("active")}
                    className="flex items-center gap-1.5 px-3 h-9 text-base font-bold rounded-lg transition-all whitespace-nowrap bg-white dark:bg-zinc-900 text-[#00b074] dark:text-emerald-400 shadow-xs"
                  >
                    <Users size={16} className="shrink-0 hidden sm:inline" />
                    <span>สมาชิก</span>
                    <span className="tabular-nums opacity-80">({members.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("resigned")}
                    className="flex items-center gap-1.5 px-3 h-9 text-base font-bold rounded-lg transition-all whitespace-nowrap text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  >
                    <UserMinus size={16} className="shrink-0 hidden sm:inline" />
                    <span>ลาออก</span>
                    <span className="tabular-nums opacity-80">({resignedRecords.length})</span>
                  </button>
                </div>
                {isSearchOpen || searchTerm ? (
                  <div ref={searchContainerRef} className="relative flex-1 min-w-0 flex items-center">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#00b074] pointer-events-none" size={14} />
                    <input
                      ref={searchInputRef}
                      autoFocus
                      type="text"
                      placeholder="ค้นหาชื่อ/รหัส..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full h-11 pl-8 pr-8 rounded-xl text-base border border-[#00b074]/50 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => { setSearchTerm(""); setIsSearchOpen(false); }}
                      aria-label="ปิดการค้นหา"
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-zinc-400 hover:text-zinc-700"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    {/* 1. ตัวกรองโรงเรียน */}
                    <div className="flex-1 min-w-0 sm:max-w-[240px]">
                      <CustomSelect
                        value={schoolFilter}
                        onChange={setSchoolFilter}
                        ariaLabel="กรองตามโรงเรียน"
                        leftIcon={<Building2 className="text-[#009b77] hidden sm:block" size={16} />}
                        optionIcon={<Building2 size={16} />}
                        options={[
                          { value: "all", label: "ทุกสังกัด" },
                          ...uniqueSchools.map((s) => ({ value: s, label: s })),
                        ]}
                        triggerClassName="w-full h-11 px-3 rounded-xl text-base border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 hover:border-[#009b77]/60 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 font-bold flex items-center justify-between gap-2 cursor-pointer"
                      />
                    </div>

                    {/* 2. ตัวกรองประเภท */}
                    <div className="w-[110px] sm:w-44 shrink-0">
                      <CustomSelect
                        value={typeFilter}
                        onChange={setTypeFilter}
                        ariaLabel="กรองตามประเภทบุคลากร"
                        leftIcon={<Briefcase className="text-[#009b77] hidden sm:block" size={16} />}
                        optionIcon={<Briefcase size={16} />}
                        align="right"
                        options={[
                          { value: "all", label: "ทั้งหมด" },
                          { value: "civil_servant", label: "ข.ร." },
                          { value: "gov_employee", label: "พ.ร." },
                        ]}
                        triggerClassName="w-full h-11 px-3 rounded-xl text-base border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 hover:border-[#009b77]/60 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 font-bold flex items-center justify-between gap-2 cursor-pointer"
                      />
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 w-full">
                {isSearchOpen || searchTerm ? (
                  <div ref={searchContainerRef} className="relative flex-1 flex items-center">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#00b074] pointer-events-none" size={15} />
                    <input
                      ref={searchInputRef}
                      autoFocus
                      type="text"
                      placeholder="ค้นหาในประวัติลาออก..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full h-10 pl-9 pr-9 rounded-xl text-base border border-[#00b074]/50 bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => { setSearchTerm(""); setIsSearchOpen(false); }}
                      aria-label="ปิดการค้นหา"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-zinc-400 hover:text-zinc-700"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="inline-flex bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveTab("active")}
                        className="flex items-center gap-1.5 px-3 h-9 text-base font-bold rounded-lg transition-all whitespace-nowrap text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Users size={16} className="shrink-0 hidden sm:inline" />
                        <span>สมาชิก</span>
                        <span className="tabular-nums opacity-80">({members.length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("resigned")}
                        className="flex items-center gap-1.5 px-3 h-9 text-base font-bold rounded-lg transition-all whitespace-nowrap bg-white dark:bg-zinc-900 text-[#00b074] dark:text-emerald-400 shadow-xs"
                      >
                        <UserMinus size={16} className="shrink-0 hidden sm:inline" />
                        <span>ลาออก</span>
                        <span className="tabular-nums opacity-80">({resignedRecords.length})</span>
                      </button>
                    </div>
                    <span className="hidden sm:inline text-base font-bold text-zinc-500 dark:text-zinc-400 tabular-nums">
                      ประวัติสมาชิกที่ลาออก ({resignedRecords.length} รายการ)
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {activeTab === "active" ? (
          <div className="w-full max-h-[calc(100dvh-275px)] sm:max-h-[calc(100dvh-295px)] overflow-y-auto overflow-x-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left border-collapse table-fixed">
              <thead className="sticky top-0 z-10 bg-zinc-50 dark:bg-zinc-800 shadow-[0_1px_0_0_rgba(228,228,231,1)] dark:shadow-[0_1px_0_0_rgba(63,63,70,1)]">
                <tr className="text-sm md:text-base font-bold text-zinc-600 dark:text-zinc-300">
                  <th
                    onClick={() => handleHeaderClick("memberId")}
                    className="py-2.5 px-2 sm:px-4 w-[50px] sm:w-[78px] cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      รหัส {getSortIcon("memberId")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleHeaderClick("name")}
                    className="py-2.5 px-2 sm:px-4 w-auto cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      ชื่อ-สกุล {getSortIcon("name")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleHeaderClick("school")}
                    className="hidden sm:table-cell py-2.5 px-4 sm:w-[25%] cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      โรงเรียน / สังกัด {getSortIcon("school")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleHeaderClick("employmentType")}
                    className="hidden sm:table-cell py-2.5 px-4 sm:w-[16%] cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      ประเภท {getSortIcon("employmentType")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleHeaderClick("yearsLeft")}
                    className="py-2.5 px-2 sm:px-4 w-[96px] sm:w-[22%] text-right sm:text-left cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end sm:justify-start gap-0.5">
                      <span className="sm:hidden">เกษียณ</span>
                      <span className="hidden sm:inline">ปีเกษียณอายุ (เหลือ)</span>
                      {getSortIcon("yearsLeft")}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60 text-sm md:text-base leading-relaxed text-zinc-800 dark:text-zinc-200 tabular-nums">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-500 font-bold">
                      ไม่พบข้อมูลสมาชิกตามตัวกรอง
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => {
                    const retInfo = calculateRetirement(m, settings);

                    let evaluationIconColor = "text-emerald-600 dark:text-emerald-400";
                    let evaluationTextColor = "text-emerald-700 dark:text-emerald-400";
                    if (retInfo.yearsLeft !== undefined) {
                      if (retInfo.yearsLeft <= 1) {
                        evaluationIconColor = "text-rose-500";
                        evaluationTextColor = "text-rose-600 dark:text-rose-400 font-bold";
                      } else if (retInfo.yearsLeft <= 5) {
                        evaluationIconColor = "text-amber-500";
                        evaluationTextColor = "text-amber-600 dark:text-amber-400 font-bold";
                      }
                    }

                    return (
                      <tr
                        key={m.id}
                        onClick={() => setSelectedMemberForView(m)}
                        className="cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-zinc-800/40 transition-colors"
                        title="คลิกเพื่อดูรายละเอียดและแก้ไขข้อมูล"
                      >
                        <td className="py-2 px-2 sm:py-2.5 sm:px-4 font-mono font-bold text-zinc-500 dark:text-zinc-400 whitespace-nowrap align-middle">
                          {m.memberId}
                        </td>
                        <td className="py-2 px-2 sm:py-2.5 sm:px-4 align-middle min-w-0">
                          <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {m.name}
                          </div>
                          <div className="sm:hidden flex items-center gap-1.5 mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 min-w-0">
                            <span className="truncate">{m.school || "-"}</span>
                            {m.employmentType && (
                              <span className="shrink-0 font-bold text-emerald-600 dark:text-emerald-400">
                                · {m.employmentType === "civil_servant" ? "ข้าราชการ" : m.employmentType === "gov_employee" ? "พนักงานราชการ" : m.employmentType}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="hidden sm:table-cell py-2.5 px-4 text-zinc-600 dark:text-zinc-300 truncate align-middle">
                          {m.school || "-"}
                        </td>
                        <td className="hidden sm:table-cell py-2.5 px-4 whitespace-nowrap align-middle">
                          {m.employmentType === "civil_servant" || m.employmentType === "ข้าราชการ" ? (
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                              <User size={13} className="text-emerald-500 shrink-0" />
                              <span>ข้าราชการ</span>
                            </span>
                          ) : m.employmentType === "gov_employee" || m.employmentType === "พนักงานราชการ" ? (
                            <span className="inline-flex items-center gap-1 font-bold text-sky-700 dark:text-sky-400">
                              <User size={13} className="text-sky-500 shrink-0" />
                              <span>พนักงานราชการ</span>
                            </span>
                          ) : m.employmentType ? (
                            <span className="inline-flex items-center gap-1 font-bold text-zinc-700 dark:text-zinc-300">
                              <User size={13} className="text-zinc-400 shrink-0" />
                              <span>{m.employmentType}</span>
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-2 px-2 sm:py-2.5 sm:px-4 whitespace-nowrap align-middle text-right sm:text-left">
                          {retInfo?.type === "civil_servant" && retInfo.yearsLeft !== undefined ? (
                            <div className="flex flex-col items-end sm:items-start">
                              <div className="flex items-center gap-1">
                                <Clock size={12} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                                  {retInfo.yearsLeft > 0 || (retInfo.remainingMonths ?? 0) > 0
                                    ? `${retInfo.yearsLeft} ป. ${retInfo.remainingMonths} ด.`
                                    : "เกษียณแล้ว"}
                                </span>
                              </div>
                              <div className="hidden sm:block text-xs text-zinc-500 font-medium font-mono">
                                เกษียณ {(retInfo as { retireDateStr?: string }).retireDateStr || "-"} · อายุ {retInfo.age} ปี
                              </div>
                            </div>
                          ) : retInfo?.type === "gov_employee" && retInfo.yearsLeft !== undefined ? (
                            <div className="flex flex-col items-end sm:items-start">
                              <div className="flex items-center gap-1">
                                <Clock size={12} className="text-sky-600 dark:text-sky-400 shrink-0" />
                                <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                                  {retInfo.yearsLeft > 0 || (retInfo.remainingMonths ?? 0) > 0
                                    ? `${retInfo.yearsLeft} ป. ${retInfo.remainingMonths} ด.`
                                    : "หมดสัญญา"}
                                </span>
                              </div>
                              <div className="hidden sm:block text-xs text-zinc-500 font-medium font-mono">
                                หมดสัญญา {m.contractEndDate ? formatThaiDate(m.contractEndDate) : "-"} · อายุ {retInfo.age} ปี
                              </div>
                            </div>
                          ) : (
                            <span className="text-zinc-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Resigned records single-screen vertical-scroll table view */
          <div className="w-full max-h-[calc(100dvh-275px)] sm:max-h-[calc(100dvh-295px)] overflow-y-auto overflow-x-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left border-collapse table-fixed">
              <thead className="sticky top-0 z-10 bg-zinc-50 dark:bg-zinc-800 shadow-[0_1px_0_0_rgba(228,228,231,1)] dark:shadow-[0_1px_0_0_rgba(63,63,70,1)]">
                <tr className="text-sm md:text-base font-bold text-zinc-600 dark:text-zinc-300">
                  <th
                    onClick={() => handleHeaderClick("memberId")}
                    className="py-2.5 px-2 sm:px-4 w-[50px] sm:w-[74px] cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      รหัส {getSortIcon("memberId")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleHeaderClick("name")}
                    className="py-2.5 px-2 sm:px-4 w-auto cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      ชื่อ-สกุล {getSortIcon("name")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleHeaderClick("school")}
                    className="hidden sm:table-cell py-2.5 px-4 sm:w-[20%] cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      สังกัด {getSortIcon("school")}
                    </div>
                  </th>
                  <th
                    onClick={() => handleHeaderClick("resignDate")}
                    className="hidden sm:table-cell py-2.5 px-3 sm:w-[14%] cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-700/60 transition-colors whitespace-nowrap"
                  >
                    <div className="flex items-center gap-0.5">
                      วันที่ออก {getSortIcon("resignDate")}
                    </div>
                  </th>
                  <th className="hidden md:table-cell py-2.5 px-3 md:w-[11%] text-right whitespace-nowrap">หุ้น</th>
                  <th className="hidden md:table-cell py-2.5 px-3 md:w-[11%] text-right whitespace-nowrap">หักหนี้</th>
                  <th className="py-2.5 px-2 sm:px-4 w-[76px] sm:w-[13%] text-right whitespace-nowrap">สุทธิ</th>
                  <th className="py-2.5 px-1.5 sm:px-3 w-[76px] sm:w-[92px] text-center whitespace-nowrap">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60 text-base sm:text-xs text-zinc-800 dark:text-zinc-200 tabular-nums">
                {filteredResigned.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-zinc-500 font-bold">
                      ไม่พบประวัติการลาออกหรือพ้นสภาพ
                    </td>
                  </tr>
                ) : (
                  filteredResigned.map((r) => (
                    <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="py-2 px-2 sm:py-2.5 sm:px-4 font-mono font-bold text-zinc-500 dark:text-zinc-400 whitespace-nowrap align-middle">
                        {r.memberId}
                      </td>
                      <td className="py-2 px-2 sm:py-2.5 sm:px-4 align-middle min-w-0">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">{r.name}</div>
                        <div className="sm:hidden flex items-center gap-1.5 mt-0.5 text-base text-zinc-500 dark:text-zinc-400 min-w-0">
                          <span className="truncate">{r.school || "-"}</span>
                          <span className="shrink-0 font-mono">· {formatThaiDate(r.resignDate)}</span>
                        </div>
                      </td>
                      <td className="hidden sm:table-cell py-2.5 px-4 text-zinc-600 dark:text-zinc-300 truncate align-middle">
                        {r.school || "-"}
                      </td>
                      <td className="hidden sm:table-cell py-2.5 px-3 font-mono text-zinc-500 dark:text-zinc-400 whitespace-nowrap align-middle">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={11} className="shrink-0" />
                          {formatThaiDate(r.resignDate)}
                        </span>
                      </td>
                      <td className="hidden md:table-cell py-2.5 px-3 text-right font-semibold whitespace-nowrap align-middle">
                        {r.totalStock.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
                      </td>
                      <td className="hidden md:table-cell py-2.5 px-3 text-right font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap align-middle">
                        {r.totalLoan > 0 ? `-${r.totalLoan.toLocaleString("th-TH", { maximumFractionDigits: 0 })}` : "0"}
                      </td>
                      <td className="py-2 px-2 sm:py-2.5 sm:px-4 text-right font-bold text-[#00b074] dark:text-emerald-400 whitespace-nowrap align-middle">
                        {r.netAmount.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2 px-1.5 sm:py-2.5 sm:px-3 text-center whitespace-nowrap align-middle">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            onClick={() => setSelectedResignedRecord(r)}
                            type="button"
                            title="ดูใบคำนวณสิทธิประโยชน์"
                            className="min-w-[32px] min-h-[32px] p-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-600 hover:text-[#00b074] rounded-lg transition-colors flex items-center justify-center"
                          >
                            <Eye size={14} />
                          </button>
                          {confirmDeleteId === r.id ? (
                            <button
                              onClick={() => handleDeleteResignedRecord(r.id, r.name)}
                              type="button"
                              className="px-1.5 min-h-[32px] bg-rose-600 text-white rounded-lg text-base font-bold"
                            >
                              ลบ
                            </button>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(r.id)}
                              type="button"
                              title="ลบออกจากระบบประวัติ"
                              className="min-w-[32px] min-h-[32px] p-1 bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-rose-600 rounded-lg transition-colors flex items-center justify-center"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit/Add Member Modal */}
      {isModalOpen && editingMember && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
            <button
              onClick={() => setIsModalOpen(false)}
              aria-label="ปิดหน้าต่าง"
              className="absolute top-5 right-5 w-9 h-9 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
            >
              <X size={20} />
            </button>
            <form onSubmit={handleSaveMember} className="space-y-5">
              <div className="flex items-start gap-3.5 pr-8">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[#009b77] flex items-center justify-center shrink-0 border border-emerald-100 dark:border-emerald-900/50">
                  {members.some(m => m.id === editingMember.id) ? <Edit size={22} /> : <UserPlus size={22} />}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                    {members.some(m => m.id === editingMember.id) ? "แก้ไขข้อมูลสมาชิก" : "เพิ่มสมาชิกใหม่"}
                  </h3>
                  <p className="text-base text-zinc-500 dark:text-zinc-400 mt-0.5">
                    กรอกข้อมูลสมาชิกให้ครบถ้วนเพื่อบันทึก
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">รหัสสมาชิก *</label>
                  <input
                    type="text"
                    required
                    value={editingMember.memberId}
                    onChange={(e) => setEditingMember({ ...editingMember, memberId: e.target.value })}
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] transition-all"
                  />
                </div>
                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">ชื่อ-สกุล *</label>
                  <input
                    type="text"
                    required
                    value={editingMember.name}
                    onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">โรงเรียน</label>
                  <input
                    type="text"
                    list="school-list"
                    value={editingMember.school || ""}
                    onChange={(e) => setEditingMember({ ...editingMember, school: e.target.value })}
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] transition-all"
                    placeholder="พิมพ์หรือเลือกโรงเรียน"
                  />
                  <datalist id="school-list">
                    {uniqueSchools.map(s => <option key={s} value={s} />)}
                  </datalist>
                </div>
                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">ประเภทบุคลากร</label>
                  <CustomSelect
                    value={editingMember.employmentType || "civil_servant"}
                    onChange={(val) => setEditingMember({ ...editingMember, employmentType: val as any })}
                    ariaLabel="ประเภทบุคลากร"
                    optionIcon={<Briefcase size={16} />}
                    options={[
                      { value: "civil_servant", label: "ข้าราชการ" },
                      { value: "gov_employee", label: "พนักงานราชการ" },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">
                    วันเกิด {editingMember.birthDate && `(${formatThaiDate(editingMember.birthDate)})`}
                  </label>
                  <ManualDateInput
                    value={editingMember.birthDate || ""}
                    onChange={(val) => setEditingMember({ ...editingMember, birthDate: val })}
                    placeholder="d/mm/yyyy"
                    ariaLabel="วันเกิด"
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] font-bold transition-all"
                  />
                </div>
                {editingMember.employmentType === "gov_employee" && (
                  <div>
                    <label className="block text-base font-bold text-rose-500 mb-2">
                      วันหมดสัญญา {editingMember.contractEndDate && `(${formatThaiDate(editingMember.contractEndDate)})`}
                    </label>
                    <ManualDateInput
                      value={editingMember.contractEndDate || ""}
                      onChange={(val) => setEditingMember({ ...editingMember, contractEndDate: val })}
                      placeholder="d/mm/yyyy"
                      ariaLabel="วันหมดสัญญา"
                      className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] font-bold transition-all"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full mt-2 bg-[#009b77] hover:bg-[#008565] text-white font-bold text-base py-3.5 rounded-2xl transition-all shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2"
              >
                <Save size={18} />
                บันทึกข้อมูล
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Resignation Processing Modal */}
      {isResignModalOpen && memberToResign && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/45 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative my-auto">
            <button
              onClick={() => {
                setIsResignModalOpen(false);
                setMemberToResign(null);
              }}
              aria-label="ปิดหน้าต่าง"
              className="absolute top-5 right-5 w-9 h-9 flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
            >
              <X size={20} />
            </button>
            <form onSubmit={handleConfirmResign} className="space-y-5">
              <div className="flex items-start gap-3.5 pr-8">
                <div className="w-11 h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center shrink-0 border border-rose-100 dark:border-rose-900/50">
                  <UserMinus size={22} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                    ดำเนินการพ้นสภาพสมาชิก
                  </h3>
                  <p className="text-base text-zinc-500 dark:text-zinc-400 mt-0.5">
                    ตรวจสอบยอดหุ้น หนี้สิน และยืนยันการจำหน่ายออก
                  </p>
                </div>
              </div>

              <div className="p-4 bg-zinc-50/90 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-800 rounded-2xl space-y-1.5 text-base">
                <div><span className="font-bold text-zinc-500">รหัสสมาชิก:</span> <span className="font-mono text-zinc-900 dark:text-zinc-100 font-bold">{memberToResign.memberId}</span></div>
                <div><span className="font-bold text-zinc-500">ชื่อ-สกุล:</span> <span className="text-zinc-900 dark:text-zinc-100 font-bold">{memberToResign.name}</span></div>
                {memberToResign.school && <div><span className="font-bold text-zinc-500">โรงเรียน:</span> <span className="text-zinc-900 dark:text-zinc-100 font-semibold">{memberToResign.school}</span></div>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">วันที่พ้นสภาพ *</label>
                  <ManualDateInput
                    value={resignDate}
                    onChange={(val) => setResignDate(val)}
                    required
                    placeholder="d/mm/yyyy"
                    ariaLabel="วันที่พ้นสภาพ"
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 font-bold transition-all"
                  />
                </div>
                <div>
                  <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">ปันผลเสนอแนะ (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={toIsoDateString(resignDate).endsWith("-09-30") ? dividendPercent : 0}
                    onChange={(e) => setDividendPercent(Number(e.target.value))}
                    disabled={!toIsoDateString(resignDate).endsWith("-09-30")}
                    className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 disabled:opacity-50 disabled:bg-zinc-100 dark:disabled:bg-zinc-900 font-bold transition-all"
                  />
                </div>
              </div>

              {resignDate && (
                <div className={`p-2.5 rounded-xl text-base font-bold leading-normal ${
                  resignDate.endsWith("-09-30")
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30"
                    : "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30"
                }`}>
                  {resignDate.endsWith("-09-30")
                    ? "✓ สมาชิกมีสิทธิ์ได้รับเงินปันผล (พ้นสภาพวันที่ 30 ก.ย.)"
                    : "⚠️ ไม่มีสิทธิ์ได้รับเงินปันผล (เงินปันผลจะเป็น 0 บาท เนื่องจากไม่ได้พ้นสภาพในวันที่ 30 ก.ย. ของปีงบประมาณ)"}
                </div>
              )}

              {/* Live Calculations Panel */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
                <h4 className="text-xs font-bold text-slate-600 dark:text-slate-400">สรุปการคำนวณผลประโยชน์และหักหนี้ (บาท)</h4>
                
                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-3 rounded-xl">
                  <div className="text-slate-500 font-medium">1. ทุนเรือนหุ้นรวม:</div>
                  <div className="text-right font-extrabold text-slate-800 dark:text-slate-200">
                    {((memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0)).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </div>

                  <div className="text-slate-500 font-medium">2. เงินปันผลคำนวณ ({resignDate.endsWith("-09-30") ? dividendPercent : 0}%):</div>
                  <div className="text-right font-extrabold text-emerald-600 dark:text-emerald-400">
                    {Math.round(((memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0)) * ((resignDate.endsWith("-09-30") ? dividendPercent : 0) / 100)).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </div>

                  <div className="text-slate-500 font-medium">3. หนี้กู้คงเหลือสุทธิ:</div>
                  <div className="text-right font-extrabold text-rose-600 dark:text-rose-400">
                    -{(memberToResign.loanBalanceNov || 0).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </div>
                  
                  <div className="text-slate-500 font-medium flex items-center gap-1">4. หักค่าใช้จ่ายอื่นๆ:</div>
                  <div className="text-right flex justify-end">
                    <input 
                      type="number"
                      min={0}
                      value={resignOtherExpenses || ""}
                      onChange={(e) => setResignOtherExpenses(Number(e.target.value))}
                      className="w-24 px-2 py-0.5 rounded text-right text-xs border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-950 text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-1 focus:ring-rose-500 font-bold"
                      placeholder="0"
                    />
                  </div>

                  <div className="col-span-2 border-t border-dashed border-slate-200 dark:border-slate-800 my-1"></div>

                  <div className="text-slate-800 dark:text-slate-200 font-extrabold text-base">ยอดคงเหลือสุทธิ:</div>
                  <div className={`text-right font-extrabold text-base ${
                    (((memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0)) + Math.round(((memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0)) * ((resignDate.endsWith("-09-30") ? dividendPercent : 0) / 100)) - (memberToResign.loanBalanceNov || 0) - resignOtherExpenses) >= 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }`}>
                    {Math.round((((memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0)) + Math.round(((memberToResign.stockPrevious || 0) + (memberToResign.stockMonthly || 0)) * ((resignDate.endsWith("-09-30") ? dividendPercent : 0) / 100))) - (memberToResign.loanBalanceNov || 0) - resignOtherExpenses).toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                  </div>
                </div>
              </div>

              {/* Typed confirmation input */}
              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <label className="block text-base font-bold text-zinc-700 dark:text-zinc-300 mb-2">
                  พิมพ์คำว่า <span className="text-rose-600 font-extrabold text-base bg-rose-50 dark:bg-rose-950/20 px-1.5 py-0.5 rounded">ยืนยัน</span> เพื่อดำเนินการลาออก *
                </label>
                <input
                  type="text"
                  required
                  placeholder="พิมพ์คำว่า ยืนยัน"
                  value={resignConfirmInput}
                  onChange={(e) => {
                    setResignConfirmInput(e.target.value);
                    if (resignError) setResignError("");
                  }}
                  className="w-full px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 font-bold transition-all"
                />
                {resignError && (
                  <p className="mt-1.5 text-base font-bold text-rose-600">{resignError}</p>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsResignModalOpen(false);
                    setMemberToResign(null);
                    setResignConfirmInput("");
                  }}
                  className="flex-1 py-3 rounded-2xl text-base font-bold border border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={resignConfirmInput.trim() !== "ยืนยัน"}
                  className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white text-base font-bold rounded-2xl shadow-md shadow-rose-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <UserMinus size={18} />
                  ยืนยันจำหน่ายออก
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resigned Record Details / Receipt Modal */}
      {selectedResignedRecord && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-zinc-950/40 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 py-10 sm:p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800 p-6 rounded-3xl shadow-xl w-full max-w-md relative my-auto">
            <button
              onClick={() => setSelectedResignedRecord(null)}
              className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
            >
              <X size={20} />
            </button>
            <div className="space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                <Eye className="text-[#00b074]" size={18} />
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
                  ใบคำนวณคืนสิทธิประโยชน์และหักกลบหนี้สิน
                </h3>
              </div>

              <div className="space-y-3">
                {/* Member Info Card */}
                <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/10 border border-emerald-100/60 dark:border-emerald-900/40 rounded-xl space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-zinc-500">รหัสสมาชิก:</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400 font-extrabold">{selectedResignedRecord.memberId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-bold text-zinc-500">ชื่อ-สกุล:</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-bold">{selectedResignedRecord.name}</span>
                  </div>
                  {selectedResignedRecord.school && (
                    <div className="flex justify-between">
                      <span className="font-bold text-zinc-500">โรงเรียน:</span>
                      <span className="text-zinc-800 dark:text-zinc-300 font-semibold">{selectedResignedRecord.school}</span>
                    </div>
                  )}
                  {selectedResignedRecord.employmentType && (
                    <div className="flex justify-between">
                      <span className="font-bold text-zinc-500">ประเภทบุคลากร:</span>
                      <span className="text-zinc-800 dark:text-zinc-300 font-semibold">
                        {selectedResignedRecord.employmentType === "civil_servant" ? "ข้าราชการ" : "พนักงานราชการ"}
                      </span>
                    </div>
                  )}
                </div>

                {/* Calculation Table */}
                <div className="space-y-2 border border-zinc-200 dark:border-zinc-800 p-4 rounded-xl text-xs tabular-nums">
                  <div className="flex justify-between text-zinc-500 font-medium">
                    <span>วันที่ทำรายการพ้นสภาพ:</span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200 font-semibold">{formatThaiDate(selectedResignedRecord.resignDate)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-500 font-medium">
                    <span>วันที่เก็บบันทึกข้อมูล:</span>
                    <span className="font-mono text-zinc-800 dark:text-zinc-200 font-semibold">
                      {formatThaiDateTime(selectedResignedRecord.calculatedAt)}
                    </span>
                  </div>

                  <div className="border-t border-zinc-100 dark:border-zinc-800 my-2"></div>

                  <div className="flex justify-between font-bold text-zinc-700 dark:text-zinc-300">
                    <span>1. ยอดทุนเรือนหุ้นสะสม:</span>
                    <span className="text-zinc-900 dark:text-zinc-100">
                      {selectedResignedRecord.totalStock.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </span>
                  </div>

                  <div className="flex justify-between font-bold text-zinc-700 dark:text-zinc-300">
                    <span>2. อัตราเสนอแนะปันผล ({selectedResignedRecord.dividendPercent}%):</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      +{selectedResignedRecord.dividendAmount.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </span>
                  </div>

                  <div className="flex justify-between font-bold text-zinc-700 dark:text-zinc-300">
                    <span>3. หนี้คงค้างที่ต้องหักกลบสุทธิ:</span>
                    <span className="text-rose-600 dark:text-rose-400">
                      -{selectedResignedRecord.totalLoan.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </span>
                  </div>

                  {selectedResignedRecord.otherExpenses !== undefined && (
                    <div className="flex justify-between font-bold text-zinc-700 dark:text-zinc-300">
                      <span>4. หักค่าใช้จ่ายอื่นๆ:</span>
                      <span className="text-rose-600 dark:text-rose-400">
                        -{selectedResignedRecord.otherExpenses.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </span>
                    </div>
                  )}

                  <div className="border-t-2 border-double border-zinc-200 dark:border-zinc-800 my-2"></div>

                  <div className="flex justify-between items-center text-base">
                    <span className="font-extrabold text-zinc-900 dark:text-zinc-50">ยอดคงเหลือสุทธิ:</span>
                    <span className={`font-extrabold ${selectedResignedRecord.netAmount >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      {selectedResignedRecord.netAmount.toLocaleString("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedResignedRecord(null)}
                className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs py-2.5 rounded-xl transition-colors"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Member Detail View Modal (Single-Page, Icon-Centric, No Text Truncation) */}
      {selectedMemberForView && (
        <div className="fixed inset-0 z-50 bg-zinc-950/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 p-6 sm:p-7 rounded-3xl shadow-2xl w-full max-w-lg relative">
            {/* Compact Header */}
            <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-zinc-200/70 dark:border-zinc-800">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-[#009b77] flex items-center justify-center shrink-0 border border-emerald-100 dark:border-emerald-900/50">
                  <User size={22} />
                </div>
                <h3 className="font-bold text-zinc-900 dark:text-zinc-50 text-xl leading-snug">
                  รายละเอียดข้อมูลสมาชิก
                </h3>
              </div>
              <button
                onClick={() => setSelectedMemberForView(null)}
                aria-label="ปิดหน้าต่าง"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5">
              {/* 1. Personal Info Grid (Wrapped, Never Truncated) */}
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-xl grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                <div className="flex items-start gap-1.5">
                  <Hash size={14} className="text-[#00b074] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-zinc-500">รหัสสมาชิก</div>
                    <div className="font-mono tabular-nums font-extrabold text-zinc-900 dark:text-zinc-100">{selectedMemberForView.memberId}</div>
                  </div>
                </div>

                <div className="flex items-start gap-1.5">
                  <Briefcase size={14} className="text-sky-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-zinc-500">ประเภทบุคลากร</div>
                    <div className="font-bold text-zinc-900 dark:text-zinc-100 whitespace-normal">
                      {selectedMemberForView.employmentType === "civil_servant" ? "ข้าราชการ" : selectedMemberForView.employmentType === "gov_employee" ? "พนักงานราชการ" : "-"}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-1.5 col-span-2 sm:col-span-1">
                  <User size={14} className="text-[#00b074] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-zinc-500">ชื่อ-สกุล</div>
                    <div className="font-bold text-zinc-900 dark:text-zinc-50 whitespace-normal break-words">{selectedMemberForView.name}</div>
                  </div>
                </div>

                <div className="flex items-start gap-1.5 col-span-2 sm:col-span-1">
                  <Building2 size={14} className="text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-zinc-500">โรงเรียน / สังกัด</div>
                    <div className="font-semibold text-zinc-800 dark:text-zinc-200 whitespace-normal break-words">{selectedMemberForView.school || "-"}</div>
                  </div>
                </div>

                <div className="flex items-start gap-1.5">
                  <Calendar size={14} className="text-zinc-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-zinc-500">วันเกิด</div>
                    <div className="font-mono tabular-nums font-bold text-zinc-800 dark:text-zinc-200">
                      {selectedMemberForView.birthDate ? formatThaiDate(selectedMemberForView.birthDate) : "-"}
                    </div>
                  </div>
                </div>

                {selectedMemberForView.employmentType === "gov_employee" && (
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle size={14} className="text-rose-500 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-base font-bold text-rose-500">วันหมดสัญญา</div>
                      <div className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                        {selectedMemberForView.contractEndDate ? formatThaiDate(selectedMemberForView.contractEndDate) : "-"}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Retirement & Age Compact Row */}
              {(() => {
                const ret = calculateRetirement(selectedMemberForView, settings);
                return (
                  <div className="p-3 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-xl grid grid-cols-2 gap-3 text-xs">
                    <div className="flex items-start gap-1.5">
                      <User size={14} className="text-blue-500 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-base font-bold text-zinc-500">อายุปัจจุบัน</div>
                        <div className="font-mono tabular-nums font-extrabold text-zinc-900 dark:text-zinc-100">{ret.age} ปี</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Clock size={14} className="text-[#00b074] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-base font-bold text-zinc-500">อายุราชการ / สัญญาคงเหลือ</div>
                        <div className="font-extrabold text-[#00b074] dark:text-emerald-400 whitespace-normal">
                          {ret.yearsLeft !== undefined && (ret.yearsLeft > 0 || (ret.remainingMonths || 0) > 0)
                            ? `อีก ${ret.yearsLeft} ปี ${ret.remainingMonths} เดือน`
                            : <span className="text-rose-600 dark:text-rose-400">พ้นสภาพ / ครบกำหนดแล้ว</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 3. Financial Summary Grid */}
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 rounded-xl grid grid-cols-2 gap-2 text-xs">
                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                  <Coins size={14} className="text-zinc-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-zinc-500">ทุนเรือนหุ้นยกมา</div>
                    <div className="font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100">
                      {Math.round(selectedMemberForView.stockPrevious || 0).toLocaleString("th-TH")} บ.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                  <Coins size={14} className="text-teal-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-zinc-500">หุ้นสะสมรอบปีนี้</div>
                    <div className="font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100">
                      {Math.round(selectedMemberForView.stockMonthly || 0).toLocaleString("th-TH")} บ.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50">
                  <Landmark size={14} className="text-[#00b074] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-emerald-700 dark:text-emerald-400">รวมทุนเรือนหุ้นทั้งหมด</div>
                    <div className="font-mono tabular-nums font-extrabold text-[#00b074] dark:text-emerald-300">
                      {Math.round((selectedMemberForView.stockPrevious || 0) + (selectedMemberForView.stockMonthly || 0)).toLocaleString("th-TH")} บ.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-1.5 p-2 rounded-lg bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-900/40">
                  <TrendingUp size={14} className="text-rose-500 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-base font-bold text-rose-600 dark:text-rose-400">ยอดหนี้กู้คงค้างสุทธิ</div>
                    <div className="font-mono tabular-nums font-extrabold text-rose-600 dark:text-rose-400">
                      {Math.round((selectedMemberForView.loanBalanceOct || 0) + (selectedMemberForView.loanBalanceNov || 0)).toLocaleString("th-TH")} บ.
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Row */}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    handleOpenModal(selectedMemberForView);
                    setSelectedMemberForView(null);
                  }}
                  className="flex-1 min-h-[42px] bg-[#00b074] hover:bg-[#009662] text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1.5"
                >
                  <Edit size={15} />
                  <span>แก้ไขข้อมูลสมาชิก</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMemberForView(null)}
                  className="min-h-[42px] px-4 rounded-xl text-xs font-bold border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                >
                  ปิด
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
