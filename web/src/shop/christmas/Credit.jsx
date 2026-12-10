import { christmas } from "./season.js";

/** The models' CC BY 4.0 licence requires this credit wherever the pictures are used. */
export function ChristmasCredit() {
  if (!christmas) return null;
  const link = (href, text) => <a href={href} target="_blank" rel="noopener">{text}</a>;
  return (
    <p className="wrap xmas-credit">
      Christmas pictures made from the 3D models{" "}
      {link("https://sketchfab.com/3d-models/stylized-christmas-pack-ea57b1cc9a1644229d2b1aef1901ca3a", "Stylized Christmas Pack")} and{" "}
      {link("https://sketchfab.com/3d-models/stylized-christmas-characters-santas-sleigh-516e18053eb540839a9d9a1a6b721b81", "Stylized Christmas Characters & Santa's Sleigh")} by{" "}
      {link("https://sketchfab.com/willowboxart", "WillowBoxArt")}, licensed under{" "}
      {link("http://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}. We arranged, lit and animated them.
    </p>
  );
}
