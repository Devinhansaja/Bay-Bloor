import { useEffect, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import Icon from "../../shared/Icon.jsx";

const LOOKS = [
  ["products/468-1", "Tailored Ease"], ["products/442-1", "Midnight Suit"], ["products/560-7", "On The Move"],
  ["products/475-1", "Batik Gold"], ["site/cat-47", "Ballroom Blush"],
];

function Slides() {
  const [look, setLook] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setLook((n) => (n + 1) % LOOKS.length), 3200);
    return () => clearInterval(timer);
  }, []);
  const [image, name] = LOOKS[look];
  return (
    <>
      {/* A new key restarts the zoom animation */}
      <img key={image} src={`/images/${image}.jpg`} alt={name} />
      <p>{name}</p>
      <div className="progress"><i style={{ width: `${((look + 1) / LOOKS.length) * 100}%` }} /></div>
    </>
  );
}

export default function LookbookDialog({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} className="modal lookbook" aria-label="Lookbook">
      <button className="icon-btn close" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      {open && <Slides />}
    </Dialog>
  );
}
