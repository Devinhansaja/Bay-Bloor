import { useEffect, useState } from "react";
import { ToastHost } from "../shared/toast.jsx";
import { ChristmasSection } from "./christmas/ChristmasSection.jsx";
import { ChristmasEffects } from "./christmas/Effects.jsx";
import { Categories, Circles, Promos, Ticker } from "./sections/Collections.jsx";
import Contact from "./sections/Contact.jsx";
import Details from "./sections/Details.jsx";
import { Features, Footer, Newsletter } from "./sections/Footer.jsx";
import Header from "./sections/Header.jsx";
import Lookbook from "./sections/Lookbook.jsx";
import ProductRail from "./sections/ProductRail.jsx";
import Offers from "./sections/Offers.jsx";
import Showcase from "./sections/Showcase.jsx";
import TopBanner from "./sections/TopBanner.jsx";
import Zoom from "./sections/Zoom.jsx";
import CartDrawer from "./windows/CartDrawer.jsx";
import QuickView from "./windows/QuickView.jsx";
import ThanksDialog from "./windows/ThanksDialog.jsx";
import { Cursor, Intro } from "./PageEffects.jsx";

export default function App() {
  const [cartOpen, setCartOpen] = useState(false);

  // The page is drawn after it opens, so go to a link such as /#contact now.
  useEffect(() => {
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <>
      <Cursor />
      <Header onOpenCart={() => setCartOpen(true)} />
      <main>
        <TopBanner />
        <Circles />
        <Ticker />
        <ChristmasSection />
        <Offers />
        <Showcase />
        <Categories />
        <Promos />
        <ProductRail />
        <Features />
        <Details />
        <Lookbook />
        <Zoom />
        <Contact />
        <Newsletter />
      </main>
      <Footer />
      <ChristmasEffects />

      <QuickView />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
      <ThanksDialog />
      <ToastHost />
      <Intro />
    </>
  );
}
