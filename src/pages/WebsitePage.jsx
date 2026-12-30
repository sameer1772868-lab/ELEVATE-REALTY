import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/common/Navbar.jsx";
import Footer from "../components/common/Footer.jsx";
import SearchBar from "../components/common/SearchBar.jsx";
import ContactForm from "../components/forms/ContactForm.jsx";
import PropertyGrid from "../components/property/PropertyGrid.jsx";
import { contactPhone, contactPhoneDisplay, contactWebsite, propertySlides, whatsappUrl } from "../utils/constants.js";
import { formatPrice, formatRupeeAmount } from "../utils/format.js";
import { calculateProperty, getGrowthForecast } from "../services/calculationService.js";
import SellPage from "./SellPage.jsx";

const DashboardPortal = lazy(() => import("./DashboardPortal.jsx"));

const buyProperties = [
  { id: "skyline", location: "Kokapet", type: "Apartment", bedrooms: "3 BHK", title: "Skyline Residences", price: "₹1.45 Cr", value: 1.45, image: "photo-one", photos: "01 / 08", area: "1,850", possession: "Dec 2027", rera: "RERA details on request" },
  { id: "courtyard", location: "Narsingi", type: "Villa", bedrooms: "4 BHK", title: "The Courtyard Villas", price: "₹2.80 Cr", value: 2.8, image: "photo-two", photos: "01 / 12", area: "3,200", possession: "Jun 2028", rera: "RERA details on request" },
  { id: "palm-grove", location: "Tellapur", type: "Villa", bedrooms: "4 BHK", title: "Palm Grove Villas", price: "₹2.25 Cr", value: 2.25, image: "photo-four", photos: "01 / 10", area: "2,850", possession: "Ready to move", rera: "RERA details on request" },
  { id: "urban-square", location: "Hitec City", type: "Apartment", bedrooms: "3 BHK", title: "Urban Square", price: "₹1.82 Cr", value: 1.82, image: "photo-seven", photos: "01 / 09", area: "2,050", possession: "Mar 2027", rera: "RERA details on request" },
  { id: "greenwood", location: "Gachibowli", type: "Villa", bedrooms: "5 BHK", title: "Greenwood Estate", price: "₹3.40 Cr", value: 3.4, image: "photo-eight", photos: "01 / 11", area: "4,100", possession: "Sep 2028", rera: "RERA details on request" },
  { id: "maple", location: "Kondapur", type: "Apartment", bedrooms: "2 BHK", title: "Maple Residency", price: "₹98 L", value: 0.98, image: "photo-three", photos: "01 / 07", area: "1,320", possession: "Ready to move", rera: "RERA details on request" }
].map(property => ({ ...property, mode: "Buy", listingType: "buy" }));

const rentProperties = [
  { id: "olive", location: "Kondapur", type: "Apartment", bedrooms: "2 BHK", title: "Olive Park Living", price: "₹38,000", image: "photo-five", photos: "01 / 06", area: "1,180", possession: "Immediate", rera: "RERA details on request" },
  { id: "horizon", location: "Hitec City", type: "Apartment", bedrooms: "3 BHK", title: "Horizon Heights", price: "₹52,000", image: "photo-six", photos: "01 / 10", area: "1,620", possession: "Immediate", rera: "RERA details on request" },
  { id: "lakeview", location: "Financial District", type: "Apartment", bedrooms: "3 BHK", title: "Lakeview Residences", price: "₹68,000", image: "photo-nine", photos: "01 / 08", area: "1,940", possession: "Immediate", rera: "RERA details on request" },
  { id: "garden-villa", location: "Gachibowli", type: "Villa", bedrooms: "4 BHK", title: "The Garden Villa", price: "₹95,000", image: "photo-ten", photos: "01 / 14", area: "3,400", possession: "Immediate", rera: "RERA details on request" }
].map(property => ({ ...property, mode: "Rent", listingType: "rent" }));

const allProperties = [...buyProperties, ...rentProperties];
const heroSlides = [
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2000&q=85",
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=2000&q=85",
  "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=2000&q=85",
  "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=2000&q=85"
];
function navigateToSection(sectionId, navigate) {
  const section = document.getElementById(sectionId);
  if (section) {
    sessionStorage.removeItem("pendingSection");
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  sessionStorage.setItem("pendingSection", sectionId);
  navigate(`/#${sectionId}`);
}

function mapApiProperty(property) {
  return {
    ...property,
    price: property.priceLabel || `₹${property.price}`,
    value: property.mode === "Buy" ? Number(property.price) / 10000000 : undefined
  };
}

function Assistant() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("menu");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([{ role: "bot", text: "Hello! I can help you explore properties, rental options, and investment guidance." }]);
  const messagesRef = useRef(null);
  useEffect(() => {
    if (open && mode === "chat") messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open, mode]);

  function reply(question) {
    const text = question.toLowerCase();
    if (text.includes("rent") || text.includes("rental")) return "Explore verified rental homes on our Rent page. Popular areas include Kondapur, Hitec City, Financial District, and Gachibowli.";
    if (text.includes("advisor") || text.includes("contact") || text.includes("enquiry")) return "Our advisors can help you find the right property. Use the enquiry form or choose “Talk to an advisor” in the header.";
    if (text.includes("invest")) return "The investment section includes an illustrative property value forecast. It is not a guaranteed return.";
    if (text.includes("sell") || text.includes("value")) return "We offer property valuation and guided selling assistance. Open the Sell section to estimate your property value.";
    if (text.includes("buy") || text.includes("property") || text.includes("show")) return "Compare featured homes or open “View all properties” to explore more Buy and Rent listings.";
    return "I can help with buying, renting, selling, investment planning, and contacting an advisor. What are you looking for?";
  }

  function send(text) {
    const question = text.trim();
    if (!question) return;
    setMessages(previous => [...previous, { role: "user", text: question }]);
    setInput("");
    window.setTimeout(() => setMessages(previous => [...previous, { role: "bot", text: reply(question) }]), 350);
  }

  function closeSupport() {
    setOpen(false);
    setMode("menu");
  }

  return <div className="ai-assistant">
    <button className="ai-toggle" type="button" aria-label="Open support" aria-expanded={open} onClick={() => open ? closeSupport() : setOpen(true)}><span>Support</span></button>
    <div className={`ai-panel${open ? " open" : ""}`} aria-hidden={!open}>
      <div className="ai-header">
        {mode !== "menu" && <button className="ai-back" type="button" aria-label="Back to support options" onClick={() => setMode("menu")}>←</button>}
        <div><p>SUPPORT</p><strong>{mode === "chat" ? "Chat support" : mode === "call" ? "Call support" : "How can we help?"}</strong></div>
        <button type="button" aria-label="Close support" onClick={closeSupport}>×</button>
      </div>
      {mode === "menu" && <div className="support-options">
        <button type="button" onClick={() => setMode("chat")}><span className="support-option-icon">◉</span><span><strong>Chat support</strong><small>Get instant answers to your questions</small></span><span className="support-option-arrow">→</span></button>
        <button type="button" onClick={() => setMode("call")}><span className="support-option-icon">☎</span><span><strong>Call support</strong><small>Talk with an Elevate Realty advisor</small></span><span className="support-option-arrow">→</span></button>
      </div>}
      {mode === "chat" && <>
        <div className="ai-messages" ref={messagesRef} aria-live="polite">{messages.map((message, index) => <div key={`${index}-${message.role}`} className={`ai-message ${message.role}`}>{message.text}</div>)}</div>
        <div className="ai-suggestions">{["Show me properties", "Help me rent a home", "Contact an advisor"].map(question => <button key={question} type="button" onClick={() => send(question)}>{question === "Show me properties" ? "Show properties" : question === "Help me rent a home" ? "Rent a home" : "Contact advisor"}</button>)}</div>
        <form className="ai-form" onSubmit={event => { event.preventDefault(); send(input); }}><input value={input} onChange={event => setInput(event.target.value)} placeholder="Ask about a property..." autoComplete="off" /><button type="submit" aria-label="Send message">→</button></form>
      </>}
      {mode === "call" && <div className="call-support">
        <span className="call-support-icon">☎</span>
        <p className="eyebrow">SCHEDULE A CONVERSATION</p>
        <h3>Speak with an advisor</h3>
        <p>Share your details and preferred interest in the enquiry form. An Elevate Realty advisor will call you back.</p>
        <a className="support-call-button" href="#contact" onClick={closeSupport}>Request a call <span>→</span></a>
        <a className="support-email" href={`tel:${contactPhone}`}>{contactPhoneDisplay}</a>
        <a className="support-email" href={contactWebsite} target="_blank" rel="noreferrer">elevaterealty.co.in</a>
      </div>}
    </div>
  </div>;
}

function PropertyDetailPage({ property, onProperty, savedProperties, onSave }) {
  const [visitStatus, setVisitStatus] = useState("");
  const [visitFallback, setVisitFallback] = useState("");
  const [enquiryStatus, setEnquiryStatus] = useState("");
  const [enquiryFallback, setEnquiryFallback] = useState("");
  const [localForecastYears, setLocalForecastYears] = useState(5);
  const [localForecast, setLocalForecast] = useState(null);
  const [localForecastLoading, setLocalForecastLoading] = useState(false);
  const [localForecastError, setLocalForecastError] = useState("");
  const propertyPrice = property?.mode === "Buy" ? Number(property.value || 0) * 10000000 : 0;
  const [loanAmount, setLoanAmount] = useState(Math.round(propertyPrice * 0.8));
  const [interestRate, setInterestRate] = useState(8.5);
  const [loanYears, setLoanYears] = useState(20);
  const localToday = new Date();
  localToday.setMinutes(localToday.getMinutes() - localToday.getTimezoneOffset());
  const minVisitDate = localToday.toISOString().slice(0, 10);
  const monthlyRate = interestRate / 1200;
  const numberOfPayments = loanYears * 12;
  const monthlyEmi = loanAmount <= 0 || numberOfPayments <= 0
    ? 0
    : monthlyRate === 0
      ? loanAmount / numberOfPayments
      : loanAmount * monthlyRate * ((1 + monthlyRate) ** numberOfPayments) / (((1 + monthlyRate) ** numberOfPayments) - 1);
  const totalPayment = monthlyEmi * numberOfPayments;
  const totalInterest = totalPayment - loanAmount;

  if (!property) {
    return <section className="section property-not-found">
      <p className="eyebrow">PROPERTY NOT FOUND</p>
      <h1>This listing is unavailable.</h1>
      <Link className="btn btn-dark" to="/properties">Browse properties <span>↗</span></Link>
    </section>;
  }

  const photos = [property.image, ...propertySlides.filter(image => image !== property.image).slice(0, 3)];
  const whatsappLink = `https://wa.me/${contactPhone}?text=${encodeURIComponent(`Hello Elevate Realty, I am interested in ${property.title} in ${property.location}. Please share more details.`)}`;
  const similarProperties = allProperties.filter(item => item.id !== property.id && item.listingType === property.listingType).slice(0, 3);

  async function calculateLocalForecast() {
    setLocalForecastLoading(true);
    setLocalForecastError("");
    setLocalForecast(null);
    try {
      setLocalForecast(await getGrowthForecast(property.location));
    } catch (error) {
      setLocalForecastError(error?.message || "Server not reachable. Please try again.");
    } finally {
      setLocalForecastLoading(false);
    }
  }

  function requestVisit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const message = `Hello Elevate Realty, I would like to schedule a ${formData.get("visitType")} for ${property.title} in ${property.location}. Name: ${formData.get("name")}. Phone: +91 ${formData.get("phone")}. Preferred date: ${formData.get("date")}. Preferred time: ${formData.get("time")}.`;
    const requestUrl = `https://wa.me/${contactPhone}?text=${encodeURIComponent(message)}`;
    const visitWindow = window.open(requestUrl, "_blank");
    if (visitWindow) {
      visitWindow.opener = null;
      setVisitFallback("");
      setVisitStatus("Your visit request is ready in WhatsApp. Send the message to complete it.");
    } else {
      setVisitFallback(requestUrl);
      setVisitStatus("Your browser blocked the new tab. Use the link below to continue.");
    }
  }

  function sendPropertyEnquiry(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const message = `Hello Elevate Realty, I am enquiring about ${property.title} in ${property.location}. Name: ${formData.get("name")}. Phone: +91 ${formData.get("phone")}. Message: ${formData.get("message") || "Please contact me with more details."}`;
    const requestUrl = `https://wa.me/${contactPhone}?text=${encodeURIComponent(message)}`;
    const enquiryWindow = window.open(requestUrl, "_blank");
    if (enquiryWindow) {
      enquiryWindow.opener = null;
      setEnquiryFallback("");
      setEnquiryStatus("Your enquiry is ready in WhatsApp. Send the message to complete it.");
    } else {
      setEnquiryFallback(requestUrl);
      setEnquiryStatus("Your browser blocked the new tab. Use the link below to continue.");
    }
  }

  return <>
    <nav className="property-breadcrumbs" aria-label="Breadcrumb">
      <Link to="/">Home</Link><span> / </span><Link to={property.mode === "Rent" ? "/rent" : "/properties"}>{property.mode === "Rent" ? "Rent" : "Buy properties"}</Link><span> / </span><span>{property.title}</span>
    </nav>
    <section className="property-detail-section">
      <div className="property-detail-heading">
        <div><p className="eyebrow">{property.mode === "Rent" ? "HOME FOR RENT" : "VERIFIED PROPERTY LISTING"}</p><h1>{property.title}</h1><p>{property.location}, Hyderabad · {property.type}</p></div>
        <button className={`property-detail-save${savedProperties.has(property.id) ? " saved" : ""}`} type="button" onClick={() => onSave(property.id)}>{savedProperties.has(property.id) ? "♥ Saved" : "♡ Save property"}</button>
      </div>
      <div className="property-detail-gallery">
        {photos.map((image, index) => <div key={`${property.id}-${image}`} className={`property-gallery-image ${propertySlides.includes(image) ? image : "photo-one"}${index === 0 ? " primary" : ""}`} role="img" aria-label={`${property.title} photo ${index + 1}`} />)}
      </div>
      <div className="property-detail-columns">
        <article className="property-detail-main">
          <div className="property-detail-price"><span>{property.mode === "Rent" ? "MONTHLY RENT" : "ASKING PRICE"}</span><strong>{property.price}{property.mode === "Rent" && <small> / month</small>}</strong></div>
          <div className="property-detail-facts">
            <div><span>AREA</span><strong>{property.area || "Details on request"}{property.area && " sq ft"}</strong></div>
            <div><span>BEDROOMS</span><strong>{property.bedrooms || "Details on request"}</strong></div>
            <div><span>PROPERTY TYPE</span><strong>{property.type}</strong></div>
            <div><span>POSSESSION</span><strong>{property.possession || "Please enquire"}</strong></div>
            <div><span>RERA STATUS</span><strong>{property.rera || "Details on request"}</strong></div>
            <div><span>LISTING</span><strong>{property.mode === "Rent" ? "For rent" : "For sale"}</strong></div>
          </div>
          {property.mode === "Buy" && <section className="property-emi-calculator" aria-labelledby="property-emi-title">
            <div className="property-emi-heading"><div><p className="eyebrow">HOME LOAN ESTIMATE</p><h2 id="property-emi-title">EMI calculator</h2></div><span>Estimate only</span></div>
            <div className="property-emi-layout">
              <div className="property-emi-controls">
                <label htmlFor="propertyLoanAmount">LOAN AMOUNT<input id="propertyLoanAmount" type="number" min="0" max={propertyPrice || undefined} step="100000" value={loanAmount} onChange={event => setLoanAmount(Math.min(Number(event.target.value) || 0, propertyPrice || Number.MAX_SAFE_INTEGER))} /></label>
                <input className="property-emi-slider" aria-label="Adjust loan amount" type="range" min="0" max={propertyPrice || 1000000} step="100000" value={Math.min(loanAmount, propertyPrice || 1000000)} onChange={event => setLoanAmount(Number(event.target.value))} />
                <div className="property-emi-input-row">
                  <label htmlFor="propertyInterestRate">INTEREST RATE (% P.A.)<input id="propertyInterestRate" type="number" min="0" max="30" step="0.1" value={interestRate} onChange={event => setInterestRate(Math.min(Math.max(Number(event.target.value) || 0, 0), 30))} /></label>
                  <label htmlFor="propertyLoanYears">LOAN TENURE<select id="propertyLoanYears" value={loanYears} onChange={event => setLoanYears(Number(event.target.value))}>{[5, 10, 15, 20, 25, 30].map(years => <option key={years} value={years}>{years} years</option>)}</select></label>
                </div>
              </div>
              <div className="property-emi-result">
                <span>ESTIMATED MONTHLY EMI</span>
                <strong>{formatRupeeAmount(monthlyEmi)}</strong>
                <div><span>Principal</span><strong>{formatRupeeAmount(loanAmount)}</strong></div>
                <div><span>Total interest</span><strong>{formatRupeeAmount(totalInterest)}</strong></div>
                <div><span>Total repayment</span><strong>{formatRupeeAmount(totalPayment)}</strong></div>
              </div>
            </div>
            <p className="property-emi-disclaimer">Illustrative estimate based on the entered rate and tenure. Actual lender rates, fees, insurance and eligibility may change your EMI.</p>
          </section>}
          {property.mode === "Buy" && <section className="property-forecast-widget" aria-labelledby="property-forecast-title">
            <div className="property-forecast-heading"><div><p className="eyebrow">LOCALITY GROWTH FORECAST</p><h2 id="property-forecast-title">{property.location} estimate</h2></div><Link to="/#invest">Full forecast ↗</Link></div>
            <div className="property-forecast-horizons" aria-label="Forecast period">
              {[1, 3, 5].map(years => <button key={years} type="button" aria-pressed={localForecastYears === years} className={localForecastYears === years ? "active" : ""} onClick={() => setLocalForecastYears(years)}>{years} {years === 1 ? "year" : "years"}</button>)}
            </div>
            <button className="btn btn-dark" type="button" onClick={calculateLocalForecast} disabled={localForecastLoading}>{localForecastLoading ? "Calculating..." : "Calculate"}</button>
            {localForecastError && <p className="property-forecast-disclaimer" role="alert">{localForecastError}</p>}
            {localForecast && <div className="property-forecast-values">
              <div><span>ANNUAL GROWTH</span><strong>{Number(localForecast.annual_growth_percent).toFixed(2)}%</strong></div>
              <div><span>GROWTH FORECAST IN {localForecastYears} {localForecastYears === 1 ? "YEAR" : "YEARS"}</span><strong>{localForecastYears === 1 ? localForecast.growth_1yr : localForecastYears === 3 ? localForecast.growth_3yr : localForecast.growth_5yr}%</strong></div>
              <p>Backend forecast for {property.location}</p>
            </div>}
            <p className="property-forecast-disclaimer">Illustrative estimate for {property.location}, based on the same assumptions as the main forecast. Not a guarantee or financial advice.</p>
          </section>}
          <section className="property-detail-copy">
            <h2>About this property</h2>
            <p>{property.title} is a {property.bedrooms || ""} {property.type.toLowerCase()} in {property.location}, Hyderabad. Contact our advisor to confirm current availability, pricing, floor plans, amenities and documentation.</p>
          </section>
          <section className="property-detail-copy property-resources" aria-labelledby="property-resources-title">
            <h2 id="property-resources-title">Floor plans &amp; amenities</h2>
            <div className="property-resources-grid">
              <article><h3>Floor plans</h3><p>Verified floor-plan details are not listed yet.</p><a href="#property-enquiry">Request floor plans ↗</a></article>
              <article><h3>Amenities</h3><p>Amenities have not been confirmed for this listing.</p><a href="#property-enquiry">Ask about amenities ↗</a></article>
            </div>
          </section>
          <section className="property-detail-copy property-locality">
            <h2>Explore the locality</h2>
            <p>{property.location}, Hyderabad</p>
            <div className="property-map-frame">
              <iframe title={`Approximate map of ${property.location}, Hyderabad`} src={`https://www.google.com/maps?q=${encodeURIComponent(`${property.location}, Hyderabad`)}&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
            <small className="property-map-note">Approximate locality only; exact project location has not been provided.</small>
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${property.location}, Hyderabad`)}`} target="_blank" rel="noreferrer">View {property.location} on Google Maps ↗</a>
          </section>
          <section className="property-detail-enquiry" id="property-enquiry" aria-labelledby="property-enquiry-title">
            <h2 id="property-enquiry-title">Enquire about this property</h2>
            <p>Send your details and question to our advisor through WhatsApp.</p>
            <form className="property-enquiry-form" onSubmit={sendPropertyEnquiry}>
              <label>Your name<input name="name" autoComplete="name" required /></label>
              <label>Phone number<input name="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" minLength="10" maxLength="10" autoComplete="tel-national" placeholder="10-digit number" required /></label>
              <label className="property-enquiry-message">Your question<textarea name="message" rows="3" placeholder="Ask about availability, floor plans, amenities, or anything else." /></label>
              <button type="submit">Continue to WhatsApp ↗</button>
              {enquiryStatus && <p className="property-enquiry-status" role="status">{enquiryStatus}</p>}
              {enquiryFallback && <a className="visit-fallback-link" href={enquiryFallback} target="_blank" rel="noreferrer">Continue in WhatsApp ↗</a>}
            </form>
            <small className="property-enquiry-note">Your message is only sent after you review and send it in WhatsApp.</small>
          </section>
        </article>
        <aside className="property-contact-card">
          <h2>Schedule a Visit</h2>
          <p className="visit-card-copy">Free site visit or virtual tour — usually confirmed within 2 hours.</p>
          <form className="visit-request-form" onSubmit={requestVisit}>
            <input name="name" type="text" autoComplete="name" placeholder="Your Name" aria-label="Your name" required />
            <input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{10}" minLength="10" maxLength="10" placeholder="Phone (10 digits)" aria-label="Phone number (10 digits)" title="Enter your 10-digit mobile number" required />
            <div className="visit-date-time">
              <input name="date" type="date" min={minVisitDate} aria-label="Preferred visit date" required />
              <select name="time" aria-label="Preferred visit time" defaultValue="10:00 AM">
                {["10:00 AM", "11:00 AM", "12:00 PM", "01:00 PM", "02:00 PM", "03:00 PM", "04:00 PM", "05:00 PM"].map(time => <option key={time}>{time}</option>)}
              </select>
            </div>
            <select className="visit-type-select" name="visitType" aria-label="Visit type" defaultValue="site visit">
              <option value="site visit">Site visit</option>
              <option value="virtual tour">Virtual tour</option>
            </select>
            <button type="submit">Request Visit</button>
            {visitStatus && <p className="visit-request-status" role="status">{visitStatus}</p>}
            {visitFallback && <a className="visit-fallback-link" href={visitFallback} target="_blank" rel="noreferrer">Continue in WhatsApp ↗</a>}
          </form>
          <div className="property-quick-contact">
            <a className="property-call-link" href={whatsappLink} target="_blank" rel="noreferrer">Ask about this property on WhatsApp ↗</a>
            <a className="property-call-link" href={`tel:${contactPhone}`}>Call {contactPhoneDisplay}</a>
          </div>
          <a className="property-enquiry-link" href="#property-enquiry">Enquire about this property ↓</a>
        </aside>
      </div>
    </section>
    <section className="section properties-section similar-properties">
      <div className="section-heading"><div><p className="eyebrow">KEEP EXPLORING</p><h2>Similar <em>properties</em></h2></div></div>
      <PropertyGrid properties={similarProperties} onDetails={onProperty} savedProperties={savedProperties} onSave={onSave} showAll />
    </section>
  </>;
}

function HomePage({ onEnquiry, onProperty, savedProperties, onSave }) {
  const navigate = useNavigate();
  const [searchMode, setSearchMode] = useState("Buy");
  const [location, setLocation] = useState("all");
  const [type, setType] = useState("all");
  const [budget, setBudget] = useState("all");
  const [filterMessage, setFilterMessage] = useState("");
  const [submittedFilters, setSubmittedFilters] = useState(null);
  const [buyListings, setBuyListings] = useState(buyProperties);
  const [listingNotice, setListingNotice] = useState("");
  const [investmentAmount, setInvestmentAmount] = useState(10000000);
  const [investmentLocation, setInvestmentLocation] = useState("Kokapet");
  const [forecastYears, setForecastYears] = useState(5);
  const [customForecastYear, setCustomForecastYear] = useState("");
  const [forecastAnimationKey, setForecastAnimationKey] = useState(0);
  const [growthForecast, setGrowthForecast] = useState(null);
  const [growthForecastLoading, setGrowthForecastLoading] = useState(false);
  const [growthForecastError, setGrowthForecastError] = useState("");
  const forecastRequestId = useRef(0);
  const [investmentType, setInvestmentType] = useState("Apartment");
  const [heroIndex, setHeroIndex] = useState(0);
  const storyVideoRef = useRef(null);
  const featured = buyListings;
  const shownFeatured = submittedFilters
    ? featured.filter(property =>
      (submittedFilters.location === "all" || property.location === submittedFilters.location) &&
      (submittedFilters.type === "all" || property.type === submittedFilters.type) &&
      (submittedFilters.budget === "all" || (submittedFilters.budget === "under1" && property.value < 1) || (submittedFilters.budget === "1to2" && property.value >= 1 && property.value <= 2) || (submittedFilters.budget === "above2" && property.value > 2))
    )
    : featured;
  const forecastGraphData = growthForecast?.scenarios || [];
  const forecastGraphMax = forecastGraphData.length
    ? Math.max(...forecastGraphData.map(point => point.value_high)) * 1.12
    : 1;
  const forecastGraphTop = 28;
  const forecastGraphBottom = 320;
  const forecastGraphLeft = 96;
  const forecastGraphRight = 1060;
  const forecastGraphY = value => forecastGraphBottom - (value / forecastGraphMax) * (forecastGraphBottom - forecastGraphTop);
  const forecastGraphX = years => forecastGraphLeft + (years / 20) * (forecastGraphRight - forecastGraphLeft);
  const forecastGraphLikelyPoints = forecastGraphData.map(point => `${forecastGraphX(point.years)},${forecastGraphY(point.likely_value)}`).join(" ");
  const forecastGraphRangePoints = forecastGraphData.length ? [
    ...forecastGraphData.map(point => `${forecastGraphX(point.years)},${forecastGraphY(point.value_high)}`),
    ...forecastGraphData.slice().reverse().map(point => `${forecastGraphX(point.years)},${forecastGraphY(point.value_low)}`)
  ].join(" ") : "";
  const forecastGraphSelectedYear = forecastGraphData.length
    ? forecastGraphData.reduce((nearest, point) =>
      Math.abs(point.years - Number(forecastYears)) < Math.abs(nearest.years - Number(forecastYears))
        ? point
        : nearest
    ).years
    : null;
  const formatForecastAxisPrice = value => value === 0 ? "₹0 L" : formatRupeeAmount(value);

  async function calculateGrowthForecast() {
    const requestId = ++forecastRequestId.current;
    setGrowthForecastLoading(true);
    setGrowthForecastError("");
    setGrowthForecast(null);
    try {
      const result = await calculateProperty({
        property_price: Number(investmentAmount),
        location: investmentLocation,
        type: investmentType,
        years: Number(forecastYears)
      });
      if (requestId === forecastRequestId.current) {
        setGrowthForecast(result);
        setForecastAnimationKey(previous => previous + 1);
      }
    } catch {
      if (requestId === forecastRequestId.current) {
        setGrowthForecastError("Server not reachable. Please try again.");
      }
    } finally {
      if (requestId === forecastRequestId.current) setGrowthForecastLoading(false);
    }
  }
  useEffect(() => {
    calculateGrowthForecast();
  }, [investmentLocation, investmentAmount, investmentType, forecastYears]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setHeroIndex(previous => (previous + 1) % heroSlides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [navigate]);
  useEffect(() => {
    const video = storyVideoRef.current;
    if (!video) return;
    const updatePlayback = () => {
      const bounds = video.getBoundingClientRect();
      const visibleHeight = Math.max(0, Math.min(bounds.bottom, window.innerHeight) - Math.max(bounds.top, 0));
      const isVisible = visibleHeight / bounds.height >= 0.5;
      if (isVisible && video.paused) {
        video.muted = true;
        video.play().catch(error => {
          if (error.name !== "AbortError") console.error("Could not play the story video:", error);
        });
      } else if (!isVisible && !video.paused) {
        video.pause();
      }
    };
    const observer = new IntersectionObserver(updatePlayback, { threshold: [0, 0.5] });
    observer.observe(video);
    window.addEventListener("scroll", updatePlayback, { passive: true });
    window.addEventListener("resize", updatePlayback);
    updatePlayback();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", updatePlayback);
      window.removeEventListener("resize", updatePlayback);
      video.pause();
    };
  }, [navigate]);
  useEffect(() => {
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = document.querySelectorAll("main > section:not(.hero):not(.search-wrap), main > section article, main > section .service-card");
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -32px 0px" });
    targets.forEach(target => {
      target.classList.add("scroll-reveal");
      observer.observe(target);
    });
    return () => {
      observer.disconnect();
      targets.forEach(target => target.classList.remove("scroll-reveal", "is-visible"));
    };
  }, []);

  function onSearch(event) {
    event.preventDefault();
    if (searchMode === "Rent") {
      navigate("/rent");
      return;
    }
    if (searchMode === "Sell") {
      navigate("/sell");
      return;
    }
    const matches = featured.filter(property =>
      (location === "all" || property.location === location) &&
      (type === "all" || property.type === type) &&
      (budget === "all" || (budget === "under1" && property.value < 1) || (budget === "1to2" && property.value >= 1 && property.value <= 2) || (budget === "above2" && property.value > 2))
    );
    setSubmittedFilters({ location, type, budget });
    setFilterMessage(matches.length ? `${matches.length} matching featured ${searchMode.toLowerCase()} listing(s) shown.` : "No featured properties match these filters. Try a wider search.");
    document.getElementById("buy").scrollIntoView({ behavior: "smooth" });
  }

  return <>
    <section className="hero" id="home">
      <div className="hero-image" style={{ backgroundImage: `linear-gradient(90deg,rgba(19,29,23,.86) 0%,rgba(19,29,23,.57) 42%,rgba(19,29,23,.05) 100%),url("${heroSlides[heroIndex]}")` }}></div><div className="hero-content"><p className="eyebrow light">REAL ESTATE, REIMAGINED</p><h1>Find a place<br /><em>to belong.</em></h1><p className="hero-copy">Thoughtfully verified homes. Clear advice. A better experience from the first search to the keys in your hand.</p><a className="btn btn-light" href="#buy">Explore properties <span>↗</span></a></div>
      <div className="hero-note"><span className="note-line"></span><span>Curated homes across<br />Hyderabad</span></div>
      <div className="hero-controls" aria-label="Hero photo controls">
        {heroSlides.map((_, index) => <button key={index} type="button" className={index === heroIndex ? "active" : ""} aria-label={`Show photo ${index + 1}`} onClick={() => setHeroIndex(index)} />)}
      </div>
    </section>

    <SearchBar
      mode={searchMode}
      onModeChange={setSearchMode}
      location={location}
      onLocationChange={setLocation}
      type={type}
      onTypeChange={setType}
      budget={budget}
      onBudgetChange={setBudget}
      onSubmit={onSearch}
    />

    <section className="section intro-section"><div><p className="eyebrow">THE ELEVATE DIFFERENCE</p><h2>Property decisions,<br /><em>without the guesswork.</em></h2></div><div className="intro-copy"><p className="uniform-section-paragraph">Buying or managing a property should feel exciting, not exhausting. We bring verified information, real walkthroughs and dependable people together in one place.</p><a className="text-link" href="#about">Discover our approach <span>↗</span></a></div></section>

    <section className="section properties-section" id="buy">
      <div className="section-heading"><div><p className="eyebrow">A PLACE TO CALL YOURS</p><h2>Featured <em>properties</em></h2></div><Link className="text-link" to="/properties">View all properties <span>↗</span></Link></div>
      <PropertyGrid properties={shownFeatured} onDetails={onProperty} savedProperties={savedProperties} onSave={onSave} />
      <p className={`filter-message${listingNotice ? " error" : ""}`} aria-live="polite">{filterMessage || listingNotice}</p>
    </section>

    <section className="video-banner"><img className="video-banner-image" src="/but-not-fit-words.webp" alt="See it before you visit — Every home has a story" /><video className="story-video" id="story-video" ref={storyVideoRef} loop muted preload="metadata" playsInline><source src="/final-video.mp4?v=story-20261222" type="video/mp4" />Your browser does not support embedded videos.</video></section>

    <section className="section services-section" id="management">
      <div className="section-heading"><div><p className="eyebrow">MORE THAN A PROPERTY DEAL</p><h2>Care that goes<br /><em>beyond the keys.</em></h2></div><p className="section-side-copy uniform-section-paragraph">From tenant finding to monthly property reports, we look after the details so you can enjoy peace of mind.</p></div>
      <div className="service-grid">
        <a className="service-card" href="#sell"><span className="service-number">01</span><div className="service-card-content"><div className="service-card-copy"><h3>Buy, sell &amp; rent</h3><p>Verified homes, transparent listings and guided visits.</p></div><span className="service-icon">⌂</span></div></a>
        <a className="service-card" href="#invest"><span className="service-number">02</span><div className="service-card-content"><div className="service-card-copy"><h3>Invest with clarity</h3><p>Explore opportunities with thoughtful forecasts and advice.</p></div><span className="service-icon">↗</span></div></a>
        <a className="service-card" href="#management"><span className="service-number">03</span><div className="service-card-content"><div className="service-card-copy"><h3>Property care</h3><p>Tenant support, rent collection, repairs and regular updates.</p></div><span className="service-icon">✳</span></div></a>
        <a className="service-card" href="#contact"><span className="service-number">04</span><div className="service-card-content"><div className="service-card-copy"><h3>Legal &amp; checks</h3><p>Document checks, agreements and registration assistance.</p></div><span className="service-icon">▤</span></div></a>
      </div>
    </section>

    <SellPage />

    <section className="growth-section" id="invest">
      <header className="growth-report-heading">
        <p className="eyebrow">GROWTH FORECAST</p>
        <h2>Make your next move <em>an informed one</em></h2>
        <p>See what a Hyderabad property could be worth, and why.</p>
      </header>
      <div className="forecast-layout">
        <aside className="forecast-controls">
          <label htmlFor="investmentAmount">PROPERTY VALUE<div className="forecast-input"><span>₹</span><input id="investmentAmount" type="number" value={investmentAmount} min="100000" max="1000000000" step="500000" onChange={event => setInvestmentAmount(Number(event.target.value))} /></div><input className="forecast-amount-slider" aria-label="Adjust property value" type="range" min="100000" max="1000000000" step="500000" value={Math.min(Math.max(investmentAmount, 100000), 1000000000)} onChange={event => setInvestmentAmount(Number(event.target.value))} /><span className="forecast-range-labels"><small>₹1 L</small><small>₹100 Cr</small></span></label>
          <label htmlFor="investmentLocation">LOCALITY<select id="investmentLocation" value={investmentLocation} onChange={event => setInvestmentLocation(event.target.value)}>{["Kokapet", "Financial District", "Kondapur", "Narsingi", "Tellapur", "Hitec City", "Gachibowli"].map(name => <option key={name}>{name}</option>)}</select></label>
          <label htmlFor="investmentType">PROPERTY TYPE<select id="investmentType" value={investmentType} onChange={event => setInvestmentType(event.target.value)}>{["Apartment", "Villa", "Plot", "Commercial"].map(name => <option key={name}>{name}</option>)}</select></label>
          <label className="forecast-years-label">YEARS<div className="forecast-years">{[3, 5, 7, 10, 15, 20].map(year => <button type="button" className={forecastYears === year ? "active" : ""} key={year} onClick={() => { setForecastYears(year); setCustomForecastYear(""); setForecastAnimationKey(previous => previous + 1); }}>{year}</button>)}</div></label>
          <label htmlFor="customForecastYear">CUSTOM YEARS<input id="customForecastYear" type="number" min="1" max="40" step="1" value={customForecastYear} placeholder="Enter years (1-40)" onChange={event => { setCustomForecastYear(event.target.value); const year = Number(event.target.value); if (year > 0) setForecastYears(year); }} /></label>
          <button className="btn btn-light forecast-full-report" type="button" onClick={calculateGrowthForecast} disabled={growthForecastLoading}>{growthForecastLoading ? "Calculating..." : "Calculate"}</button>
        </aside>
        <div className="forecast-main-column">
          <div className="forecast-summary-card">
            <div className="forecast-summary-top">
              <div className="forecast-summary-primary">
                <span className="forecast-summary-label">Likely value in {forecastYears} years · Medium confidence</span>
                <strong key={forecastAnimationKey} className="forecast-summary-value">{growthForecast ? formatRupeeAmount(growthForecast.likely_value) : "—"}</strong>
                {growthForecast && <p>Likely range {formatRupeeAmount(growthForecast.value_low)} to {formatRupeeAmount(growthForecast.value_high)}, from {formatRupeeAmount(investmentAmount)} today</p>}
                {growthForecastError && <p className="forecast-summary-highlight" role="alert">{growthForecastError}</p>}
                {growthForecast && <p>Annual growth: <span className="forecast-summary-highlight">{Number(growthForecast.annual_growth_percent).toFixed(2)}%</span> · Forecast: <span className="forecast-summary-highlight">{Number(growthForecast.forecast_percent).toFixed(2)}%</span> · <span className="forecast-summary-highlight">{investmentLocation}</span></p>}
              </div>
              <a className="btn btn-light forecast-advisor-link" href={`https://wa.me/${contactPhone}?text=${encodeURIComponent(`Hello Elevate Realty, please share guidance for a ${investmentType} investment in ${investmentLocation} over ${forecastYears} years.`)}`} target="_blank" rel="noreferrer">Talk to an advisor</a>
            </div>
            <div className="forecast-summary-metrics">
              <div><span>Monthly rent</span><strong>{growthForecast ? formatRupeeAmount(growthForecast.monthly_rent) : "—"}</strong></div>
              <div><span>Rental yield</span><strong>{growthForecast ? `${growthForecast.rental_yield_percent}%` : "—"}</strong></div>
              <div><span>Value plus {forecastYears} years' rent</span><strong>{growthForecast ? formatRupeeAmount(growthForecast.value_plus_rent) : "—"}</strong></div>
            </div>
          </div>
          <section className="forecast-scenario-chart" aria-labelledby="scenario-chart-heading">
            <div className="forecast-scenario-heading"><div><p className="eyebrow">VALUE SCENARIOS</p><h3 id="scenario-chart-heading">Value over 20 years</h3><p>Line shows the likely value. Shading shows the low to high range. Illustrative.</p></div></div>
            <svg key={forecastAnimationKey} viewBox="0 0 1100 390" role="img" aria-labelledby="scenario-chart-title scenario-chart-description" preserveAspectRatio="xMidYMid meet">
              <title id="scenario-chart-title">Property value over 20 years</title>
              <desc id="scenario-chart-description">A line shows likely property values over time; the shaded area shows the low-to-high range.</desc>
              {[0, 1 / 3, 2 / 3, 1].map(fraction => {
                const y = forecastGraphY(forecastGraphMax * fraction);
                return <g key={fraction}><line x1={forecastGraphLeft} x2={forecastGraphRight} y1={y} y2={y} className="forecast-gridline" /><text x={forecastGraphLeft - 12} y={y + 5} textAnchor="end" className="forecast-axis-label">{formatForecastAxisPrice(forecastGraphMax * fraction)}</text></g>;
              })}
              <polygon points={forecastGraphRangePoints} className="forecast-range-area" />
              <polyline points={forecastGraphLikelyPoints} className="forecast-likely-line" />
              {forecastGraphData.map((point, index) => {
                const isSelected = point.years === forecastGraphSelectedYear;
                  return <g key={point.years} role="img" tabIndex={0} aria-label={`${point.label}: likely value ${formatRupeeAmount(point.likely_value)}`}>
                    <title>{`${point.label} — likely ${formatRupeeAmount(point.likely_value)}, range ${formatRupeeAmount(point.value_low)} to ${formatRupeeAmount(point.value_high)}`}</title>
                    <circle cx={forecastGraphX(point.years)} cy={forecastGraphY(point.likely_value)} r={isSelected ? 7 : 4} className={isSelected ? "forecast-likely-point selected" : "forecast-likely-point"} style={{ animationDelay: `${index * 90}ms`, fill: isSelected ? "var(--brand-green)" : "#fff", stroke: "var(--brand-teal)" }} />
                    {isSelected && <text x={forecastGraphX(point.years)} y={forecastGraphY(point.likely_value) - 16} textAnchor="middle" className="forecast-value-label">{formatRupeeAmount(point.likely_value)}</text>}
                    {point.years === 20 && <text x={forecastGraphX(point.years) + 12} y={forecastGraphY(point.likely_value) + 5} textAnchor="start" className="forecast-value-label">{formatRupeeAmount(point.likely_value)}</text>}
                    <text x={forecastGraphX(point.years)} y={forecastGraphBottom + 28} textAnchor="middle" className="forecast-axis-label">{point.label}</text>
                </g>;
              })}
              <line x1={forecastGraphLeft} x2={forecastGraphLeft} y1={forecastGraphTop} y2={forecastGraphBottom} className="forecast-axis-line" />
              <line x1={forecastGraphLeft} x2={forecastGraphRight} y1={forecastGraphBottom} y2={forecastGraphBottom} className="forecast-axis-line" />
            </svg>
          </section>
        </div>
      </div>
      <div className="growth-followup">
        <div className="forecast-drivers"><p className="eyebrow">WHY THIS FORECAST</p>{[
          ["Metro Phase 2 corridor", "May improve long-term access.", "https://hmr.gov.in/", "Project updates"],
          ["Job growth", "Employment hubs can support housing demand.", "https://www.hmda.gov.in/", "HMDA planning"],
          ["New supply", "More launches may influence price and rent growth.", "https://www.rera.telangana.gov.in/", "Telangana RERA"]
        ].map(([title, copy, href, source]) => <a href={href} target="_blank" rel="noreferrer" key={title}><strong>{title}</strong><span>{copy}</span><small>{source} · Reviewed 22 Dec 2026</small></a>)}</div>
        <p className="forecast-disclaimer">Illustrative only: these estimates are not a guarantee of future value or returns. Property prices can fall as well as rise. Please consult an advisor and verify independently before investing.</p>
      </div>
    </section>

    <section className="section packages-section" id="management-packages">
      <div className="section-heading"><div><p className="eyebrow">PROPERTY MANAGEMENT</p><h2>Your property.<br /><em>Our responsibility.</em></h2></div><p className="section-side-copy uniform-section-paragraph">Choose a level of support that suits your property and the way you want it managed.</p></div>
      <div className="package-grid">
        <article className="package"><p className="eyebrow">ESSENTIAL CARE</p><h3>Silver</h3><p className="package-price">₹2,999 <small>/ month*</small></p><ul><li>Tenant coordination</li><li>Periodic property check</li><li>Maintenance coordination</li></ul><a href="#contact" className="text-link package-link">Enquire about Silver <span aria-hidden="true">↗</span></a></article>
        <article className="package featured-package"><span className="popular-tag">MOST POPULAR</span><p className="eyebrow">COMPLETE CARE</p><h3>Gold</h3><p className="package-price">₹5,999 <small>/ month*</small></p><ul><li>Everything in Silver</li><li>Rent collection support</li><li>Monthly photo report</li><li>Dedicated executive</li></ul><a href="#contact" className="text-link package-link">Enquire about Gold <span aria-hidden="true">↗</span></a></article>
        <article className="package"><p className="eyebrow">PRIVATE CARE</p><h3>Diamond</h3><p className="package-price">₹9,999+ <small>/ month*</small></p><ul><li>Everything in Gold</li><li>Priority service coordination</li><li>Tailored property reporting</li><li>Premium owner assistance</li></ul><a href="#contact" className="text-link package-link">Enquire about Diamond <span aria-hidden="true">↗</span></a></article>
      </div><p className="fine-print">*Indicative starting prices. Final scope and pricing will be confirmed after consultation.</p>
    </section>

    <section className="nri-section" id="nri"><div className="nri-content"><p className="eyebrow light">YOUR HOME, EVEN FROM FAR AWAY</p><h2>Hyderabad is home.<br /><em>Wherever you are.</em></h2><p>Our NRI desk helps you buy, rent out or manage your property from abroad, with scheduled calls and monthly photo and video updates.</p><a href="#contact" className="btn btn-light">Connect with NRI desk <span>↗</span></a></div><div className="nri-image"></div></section>

    <section className="section about-section" id="about">
      <div className="about-mark">
        <img className="about-logo" src="/elevate-realty-logo.png" alt="Elevate Realty" />
        <svg className="about-buildings" viewBox="0 0 250 220" aria-hidden="true">
          <g className="about-building-lines" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3">
            <path pathLength="1" d="M24 198v-78h48v78M84 198V62l41-27 41 27v136M178 198v-91h48v91" />
            <path pathLength="1" d="M36 138h23m-23 20h23m-23 20h23m56-119v159m-11-121h22m-22 21h22m-22 21h22m-22 21h22m54-22h25m-25 21h25m-25 21h25" />
          </g>
          <g className="about-growth-arrow" fill="none" stroke="var(--brand-green)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5">
            <path pathLength="1" d="m103 147 25-25 21 15 38-42" />
            <path pathLength="1" d="M168 95h19v19" />
          </g>
        </svg>
      </div>
      <div><p className="eyebrow">A MORE TRUSTED PROPERTY EXPERIENCE</p><h2>Good decisions begin<br />with <em>good people.</em></h2><p className="uniform-section-paragraph">Elevate Realty brings buyers, owners, builders and trusted service partners together. Our approach is simple: verify before listing, communicate clearly and stay available after the deal.</p><div className="trust-points"><span>✓ Verified listings</span><span>✓ Video walkthroughs</span><span>✓ Human-led advice</span></div></div>
    </section>

    <ContactForm onSubmit={onEnquiry} />
  </>;
}

function SearchHero({ page }) {
  const isRent = page === "rent";
  return <section className="rent-hero"><p className="eyebrow light">{isRent ? "FIND YOUR NEXT HOME" : "CURATED HOMES ACROSS HYDERABAD"}</p><h1>{isRent ? <>Homes available<br /><em>for rent.</em></> : <>Explore all<br /><em>properties.</em></>}</h1></section>;
}

function ListingsPage({ page, onProperty, savedProperties, onSave }) {
  const isRent = page === "rent";
  const baseInventory = (isRent ? rentProperties : buyProperties).filter(property => property.listingType === (isRent ? "rent" : "buy"));
  const [locationFilter, setLocationFilter] = useState("all");
  const [propertyTypeFilter, setPropertyTypeFilter] = useState("all");
  const [budgetFilter, setBudgetFilter] = useState("all");
  const [searchFilter, setSearchFilter] = useState("");
  const locations = [...new Set(baseInventory.map(property => property.location))];
  const propertyTypes = [...new Set(baseInventory.map(property => property.type))];
  const visible = baseInventory.filter(property => {
    const locationMatches = locationFilter === "all" || property.location === locationFilter;
    const typeMatches = propertyTypeFilter === "all" || property.type === propertyTypeFilter;
    const query = searchFilter.trim().toLowerCase();
    const searchMatches = !query || `${property.title} ${property.location} ${property.type}`.toLowerCase().includes(query);
    const budgetMatches = budgetFilter === "all" || (isRent
      ? (budgetFilter === "under50" && Number(property.price.replace(/[^\d]/g, "")) < 50000)
        || (budgetFilter === "50to100" && Number(property.price.replace(/[^\d]/g, "")) >= 50000 && Number(property.price.replace(/[^\d]/g, "")) <= 100000)
        || (budgetFilter === "above100" && Number(property.price.replace(/[^\d]/g, "")) > 100000)
      : (budgetFilter === "under1" && property.value < 1)
        || (budgetFilter === "1to2" && property.value >= 1 && property.value <= 2)
        || (budgetFilter === "above2" && property.value > 2));
    return locationMatches && typeMatches && budgetMatches && searchMatches;
  });
  return <>
    <SearchHero page={page} />
    <section className={`section properties-section rent-listings${page === "rent" ? "" : " buy-listings"}`}>
      <div className="section-heading">
        <div><p className="eyebrow">{page === "rent" ? "VERIFIED RENTAL HOMES" : "AVAILABLE LISTINGS"}</p><h2>{page === "rent" ? <>Explore <em>rent properties</em></> : <>Find your <em>next place</em></>}</h2></div>
        <div className="listing-filter-row">
          <label className="rent-location-filter">SEARCH<input type="search" value={searchFilter} onChange={event => setSearchFilter(event.target.value)} placeholder="Title, location or type" /></label>
          <label className="rent-location-filter">LOCATION<select value={locationFilter} onChange={event => setLocationFilter(event.target.value)}><option value="all">All Hyderabad</option>{locations.map(location => <option key={location}>{location}</option>)}</select></label>
          <label className="rent-location-filter">PROPERTY TYPE<select value={propertyTypeFilter} onChange={event => setPropertyTypeFilter(event.target.value)}><option value="all">All property types</option>{propertyTypes.map(type => <option key={type}>{type}</option>)}</select></label>
          <label className="rent-location-filter">BUDGET<select value={budgetFilter} onChange={event => setBudgetFilter(event.target.value)}><option value="all">{isRent ? "All monthly budgets" : "All sale budgets"}</option>{isRent ? <><option value="under50">Under ₹50K</option><option value="50to100">₹50K–₹1L</option><option value="above100">Above ₹1L</option></> : <><option value="under1">Under ₹1 Cr</option><option value="1to2">₹1–2 Cr</option><option value="above2">Above ₹2 Cr</option></>}</select></label>
        </div>
      </div>
      <PropertyGrid properties={visible} onDetails={onProperty} savedProperties={savedProperties} onSave={onSave} showAll showSpecs={false} />
      <p className="filter-message" aria-live="polite">{visible.length ? `${visible.length} ${isRent ? "rental " : ""}properties shown.` : "No properties found"}</p>
    </section>
  </>;
}

function EnquiryToast({ message }) {
  if (!message) return null;
  return <div className="enquiry-notification show" role="status" aria-live="polite">
    <span className="notification-icon">✓</span><div><strong>{message}</strong><small>Thank you! Our team will contact you soon.</small></div>
  </div>;
}

export default function App({ page: routePage, propertyId: routePropertyId }) {
  const navigate = useNavigate();
  const pathname = window.location.pathname.toLowerCase();
  const detectedPage = pathname === "/sales" || pathname.endsWith("/sales.html") ? "sales" : pathname === "/organization" || pathname === "/organisation" || pathname.endsWith("/organization.html") ? "organization" : pathname === "/admin" || pathname.endsWith("/admin.html") ? "admin" : pathname.endsWith("/rent.html") ? "rent" : pathname.endsWith("/properties.html") ? "properties" : pathname.endsWith("/property.html") ? "property" : pathname.endsWith("/sell.html") ? "sell" : "home";
  const page = routePage || detectedPage;
  const propertyId = routePropertyId || new URLSearchParams(window.location.search).get("id");
  const currentProperty = page === "property" ? allProperties.find(property => property.id === propertyId) : null;
  const [savedProperties, setSavedProperties] = useState(new Set());
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);
  useEffect(() => {
    document.title = page === "property" ? `${currentProperty?.title || "Property details"} | Elevate Realty` : page === "sales" ? "Sales Dashboard | Elevate Realty" : page === "organization" ? "Organization Dashboard | Elevate Realty" : page === "admin" ? "Admin Dashboard | Elevate Realty" : page === "rent" ? "Rent Properties | Elevate Realty" : page === "properties" ? "All Properties | Elevate Realty" : page === "sell" ? "Sell Your Property | Elevate Realty" : "Elevate Realty | Find a place to belong";
    return () => window.clearTimeout(toastTimer.current);
  }, [page, currentProperty?.title]);
  useEffect(() => {
    const pendingSection = sessionStorage.getItem("pendingSection");
    const sectionId = pendingSection || window.location.hash.slice(1);
    if (page !== "home" || !sectionId) return;
    sessionStorage.removeItem("pendingSection");
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    window.requestAnimationFrame(() => {
      navigateToSection(sectionId, navigate);
    });
  }, [page]);
  useEffect(() => {
    function handleSectionLink(event) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest("a[href]");
      if (!anchor) return;
      const url = new URL(anchor.href, window.location.href);
      const sectionId = url.hash.slice(1);
      if (!sectionId) return;
      event.preventDefault();
      if (url.pathname !== window.location.pathname) {
        sessionStorage.setItem("pendingSection", sectionId);
        navigate(`${url.pathname}${url.search}${url.hash}`);
        return;
      }
      navigateToSection(sectionId, navigate);
    }
    document.addEventListener("click", handleSectionLink);
    return () => document.removeEventListener("click", handleSectionLink);
  }, [navigate]);
  function toggleSaved(id) {
    setSavedProperties(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function showEnquiry() {
    setToast("Enquiry submitted successfully");
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 4000);
  }
  function openProperty(property) {
    navigate(`/property/${encodeURIComponent(property.id)}`);
  }
  function goToContact() {
    if (page === "home") {
      document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    navigate("/#contact");
  }
  if (page === "admin" || page === "organization" || page === "sales") {
    return <Suspense fallback={<p>Loading dashboard access…</p>}><DashboardPortal page={page} /></Suspense>;
  }
  return <>
    <Navbar page={page} onContact={goToContact} />
    <main>
      {page === "sell"
        ? <SellPage />
        : page === "property"
        ? <PropertyDetailPage property={currentProperty} onProperty={openProperty} savedProperties={savedProperties} onSave={toggleSaved} />
        : page === "home"
          ? <HomePage onEnquiry={showEnquiry} onProperty={openProperty} savedProperties={savedProperties} onSave={toggleSaved} />
          : <ListingsPage page={page} onProperty={openProperty} savedProperties={savedProperties} onSave={toggleSaved} />}
    </main>
    <Footer page={page} />
    {page === "home" && <EnquiryToast message={toast} />}
    <Assistant />
  </>;
}
