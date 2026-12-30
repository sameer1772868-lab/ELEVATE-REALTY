import { useState } from "react";
import { Link } from "react-router-dom";
import { contactPhone, contactPhoneDisplay, whatsappUrl } from "../../utils/constants.js";

function Topbar() {
  return <div className="topbar">A more considered way to find your place <span>·</span> Hyderabad, India</div>;
}

function WhatsAppIcon() {
  return <svg className="whatsapp-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.52 3.48A11.83 11.83 0 0 0 12.08 0C5.52 0 .18 5.33.18 11.9c0 2.1.55 4.15 1.6 5.96L.08 24l6.3-1.65a11.9 11.9 0 0 0 5.7 1.45h.01c6.56 0 11.9-5.34 11.9-11.9a11.83 11.83 0 0 0-3.47-8.42ZM12.1 21.78a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.88 9.88 0 0 1-1.52-5.25c0-5.47 4.45-9.91 9.92-9.91 2.65 0 5.14 1.03 7.01 2.9a9.86 9.86 0 0 1 2.9 7.01c0 5.47-4.45 9.91-9.92 9.91Zm5.44-7.42c-.3-.15-1.77-.87-2.05-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.18.2-.35.22-.65.07-.3-.15-1.26-.47-2.4-1.49-.89-.79-1.49-1.77-1.67-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.49s1.07 2.9 1.22 3.1c.15.2 2.1 3.22 5.1 4.51.71.31 1.27.49 1.7.63.71.23 1.36.19 1.87.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z"/></svg>;
}

export default function Navbar({ page, onContact }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const homePage = page === "home";
  const homeLink = homePage ? "" : "/";
  const nav = [
    { title: "Buy", href: "/properties" },
    { title: "Rent", href: "/rent" },
    { title: "Sell", href: "/sell" },
    { title: "Invest", href: `${homeLink}#invest` },
    { title: "Services", href: `${homeLink}#management` },
    { title: "NRI Desk", href: `${homeLink}#nri` }
  ];

  return <>
    <Topbar />
    <header className="site-header">
      <Link className="brand" to="/" aria-label="Elevate Realty home"><img className="brand-logo" src="/elevate-realty-logo.png" alt="Elevate Realty" /></Link>
      <button className="menu-toggle" type="button" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "×" : "☰"}</button>
      <nav className={`main-nav${menuOpen ? " open" : ""}`} id="mainNav">
        {nav.map(item => <Link key={item.title} className={(page === "rent" && item.title === "Rent") || (page === "properties" && item.title === "Buy") || (page === "sell" && item.title === "Sell") ? "active-page" : ""} to={item.href} onClick={() => setMenuOpen(false)}>{item.title}</Link>)}
      </nav>
      <div className="header-actions">
        {page !== "home" && page !== "property" && page !== "properties" && page !== "rent" && page !== "sell" && <a className="header-contact header-call" href={`tel:${contactPhone}`} aria-label={`Call ${contactPhoneDisplay}`}>Call</a>}
        <a className="header-contact header-whatsapp" href={whatsappUrl} target="_blank" rel="noreferrer" aria-label="Chat with Elevate Realty on WhatsApp">
          <WhatsAppIcon />
          <span>WhatsApp</span>
        </a>
        <button className="btn btn-dark btn-small" type="button" onClick={onContact}>
          <span className="phone-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.56 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .56 3.59 1 1 0 0 1-.25 1.01z" /></svg></span>
          Talk to an advisor
        </button>
      </div>
    </header>
  </>;
}
