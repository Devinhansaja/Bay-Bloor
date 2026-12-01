import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

let current = { id: 0, text: "" };
const listeners = new Set();
const subscribe = (notify) => { listeners.add(notify); return () => listeners.delete(notify); };

/** Shows a short message. It can be called from anywhere. */
export function toast(text) {
  current = { id: current.id + 1, text };
  listeners.forEach((notify) => notify());
}

/** Place this once per page, after all the dialogs. */
export function ToastHost() {
  const message = useSyncExternalStore(subscribe, () => current);
  const [host, setHost] = useState(document.body);
  const [hiddenId, setHiddenId] = useState(0);

  // An open dialog covers the rest of the page, so the message goes inside it.
  useLayoutEffect(() => {
    setHost([...document.querySelectorAll("dialog[open]")].at(-1) || document.body);
  }, [message.id]);

  useEffect(() => {
    const timer = setTimeout(() => setHiddenId(message.id), 2800);
    return () => clearTimeout(timer);
  }, [message.id]);

  return createPortal(
    <div className={message.id === hiddenId ? "toast" : "toast show"} role="status">{message.text}</div>,
    host,
  );
}
