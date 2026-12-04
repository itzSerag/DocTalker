export interface PopoverPosition {
  left: number;
  top: number;
  bottom?: number;
}
export function popoverPosition(
  button: HTMLElement,
  direction: "up" | "down",
  width = 272,
): PopoverPosition {
  const rect = button.getBoundingClientRect();
  const left = Math.max(
    12,
    Math.min(rect.right - width, window.innerWidth - width - 12),
  );
  return direction === "up"
    ? { left, top: 0, bottom: window.innerHeight - rect.top + 8 }
    : { left, top: rect.bottom + 8 };
}
