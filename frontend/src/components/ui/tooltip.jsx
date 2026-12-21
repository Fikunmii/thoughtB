import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";

/**
 * Small hover/focus tooltip that appears beside its trigger.
 * Not shown on touch devices (no hover) or while the pointer is pressed.
 */
export function Tooltip({ label, shortcut, side = "right", children, className }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const [pos, setPos] = useState(null);

  const show = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setPos(
        side === "bottom"
          ? { left: r.left + r.width / 2, top: r.bottom + 8, transform: "translateX(-50%)" }
          : { left: r.right + 8, top: r.top + r.height / 2, transform: "translateY(-50%)" }
      );
    }, 120);
  }, [side]);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setPos(null);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!pos) return;
    const onKey = (e) => e.key === "Escape" && hide();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", hide, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", hide, true);
    };
  }, [pos, hide]);

  return (
    <span
      ref={ref}
      className={className ?? "inline-flex"}
      onPointerEnter={(e) => e.pointerType === "mouse" && show()}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {pos &&
        createPortal(
          <div
            role="tooltip"
            style={{ position: "fixed", left: pos.left, top: pos.top, transform: pos.transform, zIndex: 500 }}
            className="pointer-events-none flex items-center gap-2 whitespace-nowrap rounded-md border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-lg"
          >
            <span>{label}</span>
            {shortcut && (
              <kbd className="rounded border border-border bg-muted px-1.5 font-sans text-[11px] text-muted-foreground">
                {shortcut}
              </kbd>
            )}
          </div>,
          document.body
        )}
    </span>
  );
}
