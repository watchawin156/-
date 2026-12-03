import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  leftIcon?: React.ReactNode;
  optionIcon?: React.ReactNode;
  triggerClassName?: string;
  menuClassName?: string;
  align?: "left" | "right";
  required?: boolean;
}

/**
 * Floating card dropdown styled with rounded-3xl container, soft icon badges,
 * emerald active highlight, and indicator dot matching the system's topbar menu.
 */
export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = "-- เลือก --",
  ariaLabel,
  leftIcon,
  optionIcon,
  triggerClassName = "",
  menuClassName = "",
  align = "left",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
          triggerClassName ||
          "px-4 py-3 rounded-2xl text-base border border-zinc-200/80 dark:border-zinc-700 bg-zinc-50/90 dark:bg-zinc-800/70 text-zinc-900 dark:text-zinc-100 hover:border-[#009b77]/60 focus:outline-none focus:ring-2 focus:ring-[#009b77]/25 focus:border-[#009b77] font-semibold"
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {leftIcon && <span className="shrink-0 flex items-center">{leftIcon}</span>}
          <span className={`truncate ${selectedOption ? "" : "text-zinc-400"}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-zinc-400 transition-transform duration-200 ${isOpen ? "rotate-180 text-[#009b77]" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className={`absolute ${align === "right" ? "right-0" : "left-0"} mt-2 ${
            options.length > 6
              ? "w-[min(92vw,580px)] grid grid-cols-1 sm:grid-cols-2 gap-1.5"
              : "min-w-full w-max max-w-[min(92vw,340px)] space-y-1"
          } bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 rounded-3xl shadow-2xl p-2.5 z-50 ${
            options.length > 20 ? "max-h-[70vh] overflow-y-auto" : ""
          } ${menuClassName}`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            const iconNode = opt.icon ?? optionIcon ?? <Check size={16} />;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl text-base text-left transition-all ${
                  opt.disabled
                    ? "opacity-45 cursor-not-allowed text-zinc-400"
                    : isSelected
                    ? "bg-emerald-50/90 dark:bg-emerald-950/40 text-[#009b77] dark:text-emerald-400 font-bold cursor-pointer"
                    : "text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 font-medium cursor-pointer"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0 flex-1">
                  <span
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? "bg-[#009b77] text-white shadow-xs"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {iconNode}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </span>
                {isSelected && <span className="w-2 h-2 rounded-full bg-[#009b77] shrink-0 mr-1" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
