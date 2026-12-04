import { type PopoverPosition } from "../utils/popoverPosition";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function Popover({
  position,
  onClose,
  children,
  label,
  id,
}: {
  position: PopoverPosition;
  onClose: () => void;
  children: ReactNode;
  label: string;
  id: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const items = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not(:disabled)',
        ) || [],
      );
    items()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Tab") {
        if (e.key === "Escape") e.preventDefault();
        closeRef.current();
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const list = items();
        const index = list.indexOf(document.activeElement as HTMLButtonElement);
        list[
          (index + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length
        ]?.focus();
      }
    };
    const close = () => closeRef.current();
    window.addEventListener("resize", close);
    document.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return createPortal(
    <div className="popover-layer">
      <div className="popover-backdrop" onClick={onClose} />
      <div
        ref={ref}
        role="menu"
        id={id}
        aria-label={label}
        className="product-popover"
        style={{
          left: position.left,
          ...(position.bottom === undefined
            ? { top: position.top }
            : { bottom: position.bottom }),
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
