import React, { useState } from "react";
import {
  LayoutDashboard,
  Calendar,
  CheckSquare,
  ShoppingBag,
  HeartPulse,
  MapPin,
  CreditCard,
  Package,
  FileText,
  HelpCircle,
  Users,
  Sparkles,
  Home,
  Plus,
  X,
} from "lucide-react";
import { ViewMode, Family } from "../types";

interface NavigationProps {
  currentView: ViewMode;
  onSelectView: (view: ViewMode) => void;
  onOpenAi: () => void;
  activeFamily: Family | null;
  memberCount?: number;
}

export const navItems: { view: ViewMode; label: string; icon: React.ComponentType<any> }[] = [
  { view: "Dashboard", label: "Dashboard", icon: LayoutDashboard },
  { view: "Calendar", label: "Calendar", icon: Calendar },
  { view: "Tasks", label: "Tasks", icon: CheckSquare },
  { view: "Groceries", label: "Groceries", icon: ShoppingBag },
  { view: "Care", label: "Care", icon: HeartPulse },
  { view: "Map", label: "India Satellite Map", icon: MapPin },
  { view: "Finance", label: "Bills & Finance", icon: CreditCard },
  { view: "Inventory", label: "Inventory", icon: Package },
  { view: "Documents", label: "Documents", icon: FileText },
  { view: "Requests", label: "Requests", icon: HelpCircle },
  { view: "Family", label: "Family Settings", icon: Users },
];

export const Navigation: React.FC<NavigationProps> = ({
  currentView,
  onSelectView,
  onOpenAi,
  activeFamily,
  memberCount = 1,
}) => {
  const [showQuickSheet, setShowQuickSheet] = useState(false);
  const [tappedSlot, setTappedSlot] = useState<number | null>(null);

  const activeSlot =
    showQuickSheet
      ? 2
      : currentView === "Dashboard"
      ? 0
      : currentView === "Calendar"
      ? 1
      : currentView === "Tasks"
      ? 3
      : currentView === "Care"
      ? 4
      : 2;

  const handleMobileTabClick = (slot: number, view: ViewMode) => {
    setTappedSlot(slot);
    setTimeout(() => setTappedSlot((curr) => (curr === slot ? null : curr)), 450);
    onSelectView(view);
    setShowQuickSheet(false);
  };

  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon-box">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 2.5L20.5 7.25V16.75L12 21.5L3.5 16.75V7.25L12 2.5Z" fill="url(#hsPrismA)" fillOpacity="0.24" stroke="url(#hsPrismB)" strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M12 2.5V12M12 12L20.5 7.25M12 12L3.5 7.25M12 12V21.5" stroke="url(#hsPrismB)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              <defs>
                <linearGradient id="hsPrismA" x1="3.5" y1="2.5" x2="20.5" y2="21.5" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#F2D8A7" />
                  <stop offset="0.5" stopColor="#D4AF72" />
                  <stop offset="1" stopColor="#9A7034" />
                </linearGradient>
                <linearGradient id="hsPrismB" x1="3.5" y1="2.5" x2="20.5" y2="21.5" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#E6C78D" />
                  <stop offset="0.55" stopColor="#C19453" />
                  <stop offset="1" stopColor="#8A6128" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <div className="brand-info">
            <span className="brand-title">HomeSync</span>
            <span className="brand-tagline">Living Household</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.view;
            return (
              <button
                key={item.view}
                className={`nav-item ${isActive ? "active" : ""}`}
                onClick={() => onSelectView(item.view)}
                aria-label={item.label}
              >
                <Icon size={19} strokeWidth={1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          {activeFamily && (
            <div
              className="sidebar-family-chip"
              onClick={() => onSelectView("Family")}
              style={{ cursor: "pointer" }}
            >
              <div className="family-chip-avatar">
                {activeFamily.name.charAt(0).toUpperCase()}
              </div>
              <div style={{ minWidth: 0, overflow: "hidden" }}>
                <div
                  className="family-chip-name"
                  style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                >
                  {activeFamily.name}
                </div>
                <div className="family-chip-count">{memberCount} members synced</div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Animated Liquid Glass Dock (Sliding Background + Moving Glowing Dot + Click Spring Ripple) */}
      <nav
        className="mobile-glass-tab-bar"
        aria-label="Mobile Navigation"
        style={{ "--active-slot": activeSlot } as React.CSSProperties}
      >
        <div className="mobile-dock-track">
          {/* Moving Liquid Glass Capsule */}
          <div className="mobile-nav-slider" aria-hidden="true">
            <div className="mobile-nav-slider-inner" />
          </div>

          {/* Moving Luminescent Dot */}
          <div className="mobile-nav-moving-dot-wrap" aria-hidden="true">
            <span className="mobile-nav-moving-dot" />
          </div>

          {/* Slot 0: Home */}
          <button
            type="button"
            className={`tab-bar-item ${!showQuickSheet && currentView === "Dashboard" ? "active" : ""} ${tappedSlot === 0 ? "tapped" : ""}`}
            onClick={() => handleMobileTabClick(0, "Dashboard")}
            aria-label="Home"
          >
            <span className="tab-icon-wrap">
              <Home size={20} strokeWidth={currentView === "Dashboard" ? 2.2 : 1.8} />
            </span>
            <span>Home</span>
          </button>

          {/* Slot 1: Schedule */}
          <button
            type="button"
            className={`tab-bar-item ${!showQuickSheet && currentView === "Calendar" ? "active" : ""} ${tappedSlot === 1 ? "tapped" : ""}`}
            onClick={() => handleMobileTabClick(1, "Calendar")}
            aria-label="Schedule"
          >
            <span className="tab-icon-wrap">
              <Calendar size={20} strokeWidth={currentView === "Calendar" ? 2.2 : 1.8} />
            </span>
            <span>Schedule</span>
          </button>

          {/* Slot 2: Central Dimensional 3D Action & All-Views Launcher */}
          <div className="mobile-central-slot">
            <button
              type="button"
              className={`mobile-central-3d-btn ${showQuickSheet ? "open" : ""}`}
              onClick={() => setShowQuickSheet((v) => !v)}
              aria-label="Household Action & Menu"
              title="Household Action & Menu"
            >
              {showQuickSheet ? (
                <X size={23} strokeWidth={2.4} />
              ) : (
                <div className="dimensional-home-icon">
                  <Plus size={25} strokeWidth={2.4} />
                </div>
              )}
            </button>
          </div>

          {/* Slot 3: Tasks */}
          <button
            type="button"
            className={`tab-bar-item ${!showQuickSheet && currentView === "Tasks" ? "active" : ""} ${tappedSlot === 3 ? "tapped" : ""}`}
            onClick={() => handleMobileTabClick(3, "Tasks")}
            aria-label="Tasks"
          >
            <span className="tab-icon-wrap">
              <CheckSquare size={20} strokeWidth={currentView === "Tasks" ? 2.2 : 1.8} />
            </span>
            <span>Tasks</span>
          </button>

          {/* Slot 4: Medicine & Care */}
          <button
            type="button"
            className={`tab-bar-item ${!showQuickSheet && currentView === "Care" ? "active" : ""} ${tappedSlot === 4 ? "tapped" : ""}`}
            onClick={() => handleMobileTabClick(4, "Care")}
            aria-label="Care"
          >
            <span className="tab-icon-wrap">
              <HeartPulse size={20} strokeWidth={currentView === "Care" ? 2.2 : 1.8} />
            </span>
            <span>Care</span>
          </button>
        </div>
      </nav>

      {/* Mobile Quick Action & Navigation Sheet */}
      {showQuickSheet && (
        <div
          style={{
            position: "fixed",
            bottom: "88px",
            left: "14px",
            right: "14px",
            maxWidth: "420px",
            margin: "0 auto",
            background: "var(--surface-elevated)",
            backdropFilter: "var(--glass-blur)",
            WebkitBackdropFilter: "var(--glass-blur)",
            border: "1px solid var(--border-strong)",
            borderRadius: "var(--radius-card)",
            boxShadow: "var(--shadow-elevated)",
            padding: "16px",
            zIndex: 1050,
            animation: "modalPop 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards",
          }}
        >
          <div style={{ fontWeight: 800, fontSize: "0.88rem", color: "var(--text)", marginBottom: 12 }}>
            Quick Household Actions & Views
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onSelectView("Groceries");
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon chip-grocery">
                <ShoppingBag size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>Groceries</span>
            </button>

            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onSelectView("Map");
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon chip-map">
                <MapPin size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>India Map</span>
            </button>

            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onSelectView("Finance");
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon chip-bills">
                <CreditCard size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>Bills & Finance</span>
            </button>

            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onOpenAi();
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon" style={{ background: "var(--accent-subtle)", color: "var(--accent)" }}>
                <Sparkles size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>AI Assistant</span>
            </button>

            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onSelectView("Inventory");
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon">
                <Package size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>Inventory</span>
            </button>

            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onSelectView("Documents");
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon">
                <FileText size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>Documents</span>
            </button>

            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onSelectView("Requests");
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon">
                <HelpCircle size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>Requests</span>
            </button>

            <button
              type="button"
              className="action-glass-pill"
              style={{ justifyContent: "flex-start", padding: "9px 11px" }}
              onClick={() => {
                onSelectView("Family");
                setShowQuickSheet(false);
              }}
            >
              <div className="chip-icon">
                <Users size={14} />
              </div>
              <span style={{ fontSize: "0.8rem" }}>Family Settings</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
