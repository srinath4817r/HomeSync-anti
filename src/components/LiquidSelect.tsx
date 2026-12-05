import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Lock } from "lucide-react";

export interface LiquidSelectOption {
  value: string;
  label: string;
  imageUrl?: string;
  disabled?: boolean;
  badge?: string;
}

interface LiquidSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: LiquidSelectOption[];
  placeholder?: string;
  style?: React.CSSProperties;
  className?: string;
}

export const LiquidSelect: React.FC<LiquidSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = "Select...",
  style,
  className = "",
}) => {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => String(o.value) === String(value));

  const updateMenuPosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const desiredHeight = Math.min(360, options.length * 40 + 16);
    const openUpward = spaceBelow < Math.min(desiredHeight, 260) && spaceAbove > spaceBelow;

    if (openUpward) {
      setMenuPos({
        left: Math.max(8, rect.left),
        width: Math.max(rect.width, 230),
        bottom: window.innerHeight - rect.top + 6,
        maxHeight: Math.min(360, Math.max(150, spaceAbove)),
      });
    } else {
      setMenuPos({
        left: Math.max(8, rect.left),
        width: Math.max(rect.width, 230),
        top: rect.bottom + 6,
        maxHeight: Math.min(360, Math.max(150, spaceBelow)),
      });
    }
  };

  useLayoutEffect(() => {
    if (open) {
      updateMenuPosition();
    }
  }, [open, options.length]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const handleReposition = () => {
      if (open) updateMenuPosition();
    };

    if (open) {
      document.addEventListener("mousedown", handleOutside);
      document.addEventListener("keydown", handleKey);
      window.addEventListener("resize", handleReposition);
      window.addEventListener("scroll", handleReposition, true);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={`liquid-select-wrapper ${className}`}
      style={{ position: "relative", width: "100%", ...style }}
    >
      <button
        type="button"
        className={`liquid-select-trigger ${open ? "open" : ""}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minWidth: 0,
            overflow: "hidden",
            color: selectedOption ? "var(--text)" : "var(--text-muted)",
          }}
        >
          {selectedOption?.imageUrl && (
            <img
              src={selectedOption.imageUrl}
              alt=""
              style={{
                width: 22,
                height: 22,
                borderRadius: "50%",
                objectFit: "cover",
                objectPosition: "top center",
                flexShrink: 0,
                background: "var(--surface-subtle)",
              }}
            />
          )}
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          size={15}
          style={{
            flexShrink: 0,
            color: "var(--text-muted)",
            transition: "transform 0.2s ease",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
          }}
        />
      </button>

      {open &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            className="liquid-select-menu"
            role="listbox"
            style={{
              position: "fixed",
              left: menuPos.left,
              width: menuPos.width,
              top: menuPos.top,
              bottom: menuPos.bottom,
              maxHeight: menuPos.maxHeight,
              zIndex: 9999,
            }}
          >
            {options.map((opt) => {
              const isSelected = String(opt.value) === String(value);
              const isDisabled = Boolean(opt.disabled) && !isSelected;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={isDisabled}
                  disabled={isDisabled}
                  className={`liquid-select-option ${isSelected ? "selected" : ""} ${isDisabled ? "disabled" : ""}`}
                  onClick={() => {
                    if (isDisabled) return;
                    // Never allow unselecting currently active character
                    if (!isSelected) {
                      onChange(opt.value);
                    }
                    setOpen(false);
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, overflow: "hidden" }}>
                    {opt.imageUrl && (
                      <img
                        src={opt.imageUrl}
                        alt=""
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: "50%",
                          objectFit: "cover",
                          objectPosition: "top center",
                          flexShrink: 0,
                          background: "var(--surface-subtle)",
                        }}
                      />
                    )}
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {opt.label}
                    </span>
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                    {opt.badge && !isSelected && (
                      <span style={{ fontSize: "0.68rem", color: "var(--text-muted)", fontWeight: 600 }}>
                        {opt.badge}
                      </span>
                    )}
                    {isDisabled ? (
                      <Lock size={12} color="var(--text-muted)" />
                    ) : isSelected ? (
                      <Check size={14} color="var(--accent)" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
};
