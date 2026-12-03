import React, { useRef } from "react";

/**
 * Enables smooth horizontal scrolling via finger swipe, long-click/mouse drag,
 * and mouse wheel while isolating pointer/touch gestures from parent maps.
 */
export function useHorizontalDragScroll<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const movedRef = useRef(false);

  const onPointerDown = (e: React.PointerEvent<T>) => {
    e.stopPropagation();
    if (e.pointerType === "touch") {
      movedRef.current = false;
      return;
    }
    if (e.button !== 0 || !ref.current) return;

    const el = ref.current;
    const startX = e.clientX;
    const startScrollLeft = el.scrollLeft;
    movedRef.current = false;

    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 5) {
        movedRef.current = true;
      }
      el.scrollLeft = startScrollLeft - dx;
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      if (movedRef.current) {
        setTimeout(() => {
          movedRef.current = false;
        }, 60);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const onClickCapture = (e: React.MouseEvent<T>) => {
    if (movedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      movedRef.current = false;
    }
  };

  const onTouchStart = (e: React.TouchEvent<T>) => {
    e.stopPropagation();
  };

  const onTouchMove = (e: React.TouchEvent<T>) => {
    e.stopPropagation();
  };

  const onWheel = (e: React.WheelEvent<T>) => {
    const el = ref.current;
    if (!el) return;
    e.stopPropagation();
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
    }
  };

  return {
    ref,
    scrollProps: {
      onPointerDown,
      onClickCapture,
      onTouchStart,
      onTouchMove,
      onWheel,
      style: {
        touchAction: "pan-x" as const,
        overscrollBehaviorX: "contain" as const,
        WebkitOverflowScrolling: "touch" as const,
        cursor: "grab",
        userSelect: "none" as const,
      },
    },
  };
}
