/** Call when a tap closes a window, so the second half of a double tap doesn't press what was behind it. */
export function absorbDoubleTap() {
  const stop = (e: MouseEvent) => {
    if (e.detail < 2) return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener("click", stop, true);
  setTimeout(() => window.removeEventListener("click", stop, true), 600);
}
