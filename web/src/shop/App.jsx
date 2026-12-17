import { useCallback, useEffect, useState } from "react";
import { ToastHost } from "../shared/toast.jsx";
import { ChristmasEffects } from "./christmas/Effects.jsx";
import { Categories, Circles, Promos, Ticker } from "./sections/Collections.jsx";
import Details from "./sections/Details.jsx";
import { Features, Footer, Instagram } from "./sections/Footer.jsx";
import { GalleryPage, GallerySlides } from "./sections/Gallery.jsx";
import Header from "./sections/Header.jsx";
import Lookbook from "./sections/Lookbook.jsx";
import ProductRail from "./sections/ProductRail.jsx";
import Offers from "./sections/Offers.jsx";
import PromoPopup from "./sections/PromoPopup.jsx";
import Showcase from "./sections/Showcase.jsx";
import TopBanner, { SecondBanner } from "./sections/TopBanner.jsx";
import Zoom from "./sections/Zoom.jsx";
import AccountModal from "./windows/AccountModal.jsx";
import CartDrawer from "./windows/CartDrawer.jsx";
import CheckoutPage from "./windows/CheckoutPage.jsx";
import QuickView from "./windows/QuickView.jsx";
import ThanksDialog from "./windows/ThanksDialog.jsx";
import { Cursor, Intro, ScrollReveal } from "./PageEffects.jsx";

export default function App() {
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountUser, setAccountUser] = useState(null);
  const closeCheckout = useCallback(() => setCheckoutOpen(false), []);
  const closeAccount = useCallback(() => setAccountOpen(false), []);

  // The page is drawn after it opens, so go to a link such as /#contact now.
  useEffect(() => {
    if (location.hash.length > 1 && location.hash !== "#gallery") document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <>
      <Cursor />
      <Header onOpenCart={() => setCartOpen(true)} onOpenAccount={() => setAccountOpen(true)} accountUser={accountUser} />
      <main>
        <TopBanner />
        <Circles />
        <SecondBanner />
        <Ticker />
        <Offers />
        <Showcase />
        <GallerySlides />
        <Categories />
        <Promos />
        <ProductRail />
        <Features />
        <Details />
        <Lookbook />
        <Zoom />
        <Instagram />
      </main>
      <Footer />
      <ChristmasEffects />

      <QuickView onBuyNow={() => setCheckoutOpen(true)} />
      <AccountModal open={accountOpen} onClose={closeAccount} onUserChange={setAccountUser} />
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} onCheckout={() => { setCartOpen(false); setCheckoutOpen(true); }} />
      <CheckoutPage open={checkoutOpen} onClose={closeCheckout} onBackToBag={() => { setCheckoutOpen(false); setCartOpen(true); }}
        accountUser={accountUser} onUserChange={setAccountUser} />
      <GalleryPage />
      <ThanksDialog />
      <PromoPopup />
      <ToastHost />
      <Intro />
      <ScrollReveal />
    </>
  );
}
