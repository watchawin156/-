import React from "react";
import { parseDateParts } from "../utils";

export interface ManualDateInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * Formats a Date or recognized date string into `d/mm/yyyy` (Thai Buddhist Era).
 * Example: new Date(2026, 8, 5) -> "5/09/2569"
 */
export function formatManualThaiDate(dateInput?: string | Date | null): string {
  if (!dateInput) return "";
  const parts = parseDateParts(dateInput);
  if (!parts) return typeof dateInput === "string" ? dateInput : "";
  const d = String(parts.day);
  const mm = String(parts.month).padStart(2, "0");
  const yyyy = String(parts.beYear).padStart(4, "0");
  return `${d}/${mm}/${yyyy}`;
}

/**
 * Smartly normalizes user-typed dates:
 * - "30/12/69" or "30/12/2569" -> "30/12/2569"
 * - "5/9/69" -> "5/09/2569"
 * - "301269" (6 digits) -> "30/12/2569"
 * - "30122569" (8 digits) -> "30/12/2569"
 */
export function formatSmartThaiDateInput(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";

  const digitsOnly = trimmed.replace(/\D/g, "");
  if (!trimmed.includes("/") && digitsOnly.length === 6) {
    const d = parseInt(digitsOnly.slice(0, 2), 10);
    const m = parseInt(digitsOnly.slice(2, 4), 10);
    const yy = parseInt(digitsOnly.slice(4, 6), 10);
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `${d}/${String(m).padStart(2, "0")}/${2500 + yy}`;
    }
  }
  if (!trimmed.includes("/") && digitsOnly.length === 8) {
    const d = parseInt(digitsOnly.slice(0, 2), 10);
    const m = parseInt(digitsOnly.slice(2, 4), 10);
    const yyyy = parseInt(digitsOnly.slice(4, 8), 10);
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      const beYear = yyyy >= 2400 ? yyyy : yyyy + 543;
      return `${d}/${String(m).padStart(2, "0")}/${beYear}`;
    }
  }

  const parts = parseDateParts(trimmed);
  if (parts) {
    return `${parts.day}/${String(parts.month).padStart(2, "0")}/${String(parts.beYear).padStart(4, "0")}`;
  }
  return trimmed;
}

export function getTodayManualThaiDate(): string {
  return formatManualThaiDate(new Date());
}

/**
 * Plain text manual date input in `d/mm/yyyy` (Thai BE) format.
 * Automatically formats 2-digit years (e.g. 69 -> 2569) and slashless dates on blur.
 */
export function ManualDateInput({
  value,
  onChange,
  placeholder = "d/mm/yyyy",
  className = "",
  required = false,
  disabled = false,
  ariaLabel,
}: ManualDateInputProps) {
  const displayValue = /^\d{4}-\d{2}-\d{2}$/.test(value?.trim() || "")
    ? formatManualThaiDate(value)
    : value || "";

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cleaned = raw.replace(/[^\d/]/g, "").slice(0, 10);
    onChange(cleaned);
  };

  const handleBlur = () => {
    const normalized = formatSmartThaiDateInput(displayValue);
    if (normalized && normalized !== value) {
      onChange(normalized);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={displayValue}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      aria-label={ariaLabel}
      className={className}
    />
  );
}
