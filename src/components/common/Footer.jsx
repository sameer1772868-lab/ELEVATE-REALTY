import { useState } from "react";
import { Link } from "react-router-dom";
import { contactPhone, contactPhoneDisplay, contactWebsite } from "../../utils/constants.js";

function Newsletter() {
  const [status, setStatus] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setIsSubmitting(true);
    setStatus("");
    window.setTimeout(() => {
      setStatus("Thanks for subscribing.");
      form.reset();
      setIsSubmitting(false);
    }, 300);
  }

  return <div className="footer-news"><small>STAY IN THE KNOW</small><p>Property insights and new listings, occasionally.</p><form onSubmit={submit}><input type="email" name="email" required placeholder="Your email address" /><button aria-label="Subscribe" disabled={isSubmitting}>→</button></form><span aria-live="polite">{status}</span></div>;
}

export default function Footer({ page }) {
  const root = page === "home" ? "" : "/";

  return <footer className={`footer${page !== "home" ? " rent-footer" : ""}`}>
    {page === "home" ? <>
      <div className="footer-top"><Link className="brand brand-footer" to="/" aria-label="Elevate Realty home"><img className="brand-logo" src="/elevate-realty-logo-footer.png" alt="Elevate Realty" /></Link><p className="footer-tagline">Hand us the headache.<br /><em>Enjoy the home.</em></p><a className="back-top" href="#home">Back to top ↑</a></div>
      <div className="footer-links">
        <div><small>EXPLORE</small><a href="#buy">Buy property</a><Link to="/rent">Rent property</Link><Link to="/sell">Sell property</Link><Link to="/properties">All properties</Link></div>
        <div><small>SERVICES</small><a href="#management">Property management</a><a href="#contact">Legal &amp; checks</a><a href="#nri">NRI desk</a><a href="#contact">Home services</a></div>
        <div><small>CONTACT</small><a href={`tel:${contactPhone}`}>{contactPhoneDisplay}</a><a href={contactWebsite} target="_blank" rel="noreferrer">elevaterealty.co.in</a><a href="#contact">Hyderabad, Telangana, India</a><span>RERA: To be updated</span></div>
        <Newsletter />
      </div>
    </> : null}
    <div className="footer-bottom"><span>© 2026 Elevate Realty. All rights reserved.</span>{page === "home" ? <span><a href="#privacy">Privacy</a> · <a href="#terms">Terms</a> · Hyderabad, India</span> : <Link to={`${root}#home`}>Back to home ↑</Link>}</div>
  </footer>;
}
