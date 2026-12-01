import { useLayoutEffect, useRef } from "react";

/** A browser <dialog> controlled by `open`. Escape closes it, and so does a click outside unless turned off. */
export default function Dialog({ open, onClose, closeOutside = true, children, ...props }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const onClick = (e) => {
    // A click on the dialog element itself, outside its box, is a click on the backdrop.
    if (!closeOutside || e.target !== ref.current) return;
    const r = ref.current.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
  };

  return <dialog {...props} ref={ref} onClose={onClose} onClick={onClick}>{children}</dialog>;
}
