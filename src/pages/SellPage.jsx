import { useEffect, useRef, useState } from "react";
import { sellRates, typeFactors } from "../data/sell.js";
import { calculateProperty } from "../services/calculationService.js";

export default function SellPage() {
  const [valuation, setValuation] = useState({ location: "Kokapet", type: "Apartment", area: 1650, age: "new", propertyPrice: "" });
  const [calculation, setCalculation] = useState(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [calculationError, setCalculationError] = useState("");
  const calculationRequestId = useRef(0);
  const hasInitializedValuation = useRef(false);
  const [listings, setListings] = useState([]);
  const [sellStatus, setSellStatus] = useState("");
  const [isSubmittingListing, setIsSubmittingListing] = useState(false);
  const [photoHint, setPhotoHint] = useState("Up to 8 images.");
  const [photoError, setPhotoError] = useState(false);

  function formatIndianAmount(value) {
    if (value === null || value === undefined || value === "") return "—";
    const amount = Number(value);
    return Number.isFinite(amount)
      ? `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
      : "—";
  }

  function setValuationField(field, value) {
    setValuation(previous => ({ ...previous, [field]: value }));
  }

  async function handleCalculateProperty() {
    const requestId = ++calculationRequestId.current;
    setIsCalculating(true);
    setCalculationError("");
    setCalculation(null);
    const { propertyPrice: price, area, location, type } = valuation;
    try {
      const result = await calculateProperty({
        property_price: Number(price),
        area_sqft: Number(area),
        location,
        type
      });
      if (requestId === calculationRequestId.current) setCalculation(result);
    } catch {
      if (requestId === calculationRequestId.current) {
        setCalculationError("Server not reachable. Please try again.");
      }
    } finally {
      if (requestId === calculationRequestId.current) setIsCalculating(false);
    }
  }

  useEffect(() => {
    if (!hasInitializedValuation.current) {
      hasInitializedValuation.current = true;
      return;
    }
    handleCalculateProperty();
  }, [valuation.propertyPrice, valuation.area, valuation.location, valuation.type]);

  function handlePhotoChange(event) {
    const files = event.target.files;
    if (files.length > 8) {
      event.target.value = "";
      setPhotoHint("Please choose 8 images or fewer.");
      setPhotoError(true);
    } else {
      setPhotoHint(files.length ? `${files.length} photo(s) selected.` : "Up to 8 images.");
      setPhotoError(false);
    }
  }

  async function handleSellSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const locationValue = data.get("location");
    const typeValue = data.get("type");
    const area = Number(data.get("area"));
    const price = Number(data.get("price"));
    setIsSubmittingListing(true);
    setSellStatus("");
    try {
      const ref = `ER-${Date.now().toString().slice(-6)}`;
      setListings(previous => [{ ref, name: data.get("name"), location: locationValue, type: typeValue, area, price }, ...previous]);
      setSellStatus(`Thank you! Your listing (${ref}) is ready for review.`);
      form.reset();
      setValuation({ location: "Kokapet", type: "Apartment", area: 1650, age: "new", propertyPrice: "" });
      setPhotoHint("Up to 8 images.");
      setPhotoError(false);
      setTimeout(() => document.getElementById("myListings")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
    } catch (error) {
      setSellStatus(`Unable to submit your listing: ${error.message}`);
    } finally {
      setIsSubmittingListing(false);
    }
  }

  return <section className="section sell-section" id="sell">
    <div className="section-heading">
      <div><p className="eyebrow">SELL WITH ELEVATE</p><h2>Sell your property,<br /><em>without the stress.</em></h2></div>
      <p className="section-side-copy uniform-section-paragraph">Get an indicative valuation in seconds, then list with our team. We verify, photograph and present your home to serious buyers.</p>
    </div>
    <div className="sell-steps">
      {[
        ["01", "Know your value", "Use the estimator for an indicative price range in your area."],
        ["02", "List your property", "Share a few details. It takes about two minutes."],
        ["03", "We verify & showcase", "Document checks, professional photos and a video walkthrough."],
        ["04", "Close with support", "Buyer screening, negotiation help, agreements and registration."]
      ].map(([number, title, copy]) => <div className="sell-step" key={number}><span className="service-number">{number}</span><h3>{title}</h3><p>{copy}</p></div>)}
    </div>
    <form className="unified-sell-form" id="sellForm" onSubmit={handleSellSubmit}>
      <section className="unified-sell-preview" aria-live="polite">
        <div><p className="eyebrow">VALUATION PREVIEW</p><h3>What is your property worth?</h3><p>Updates automatically as you change the property details.</p></div>
        <div className="valuation-result">
          <span>BACKEND VALUATION</span>
          <strong>{calculation ? formatIndianAmount(calculation.total_price) : "—"}</strong>
          {calculation && <em>Approx. {formatIndianAmount(calculation.price_per_sqft)} per sq ft</em>}
          {calculation && <em>Stamp duty: {formatIndianAmount(calculation.stamp_duty)} · Registration: {formatIndianAmount(calculation.registration)}</em>}
          {calculation && <em>Grand total: {formatIndianAmount(calculation.grand_total)}</em>}
          {calculationError && <em className="error">{calculationError}</em>}
          <small>Illustration based on backend service data, not a formal valuation or offer. An advisor will confirm a real figure after reviewing your documents.</small>
        </div>
        <button className="btn btn-light" type="button" onClick={handleCalculateProperty} disabled={isCalculating}>{isCalculating ? "Calculating..." : "Calculate"}</button>
      </section>
      <section className="unified-sell-section">
        <div className="unified-sell-heading"><p className="eyebrow">PROPERTY DETAILS</p><h3>Tell us about your property</h3><p>Enter the details below to preview your illustrative valuation.</p></div>
        <div className="unified-sell-fields">
          <label>LOCATION<select name="location" value={valuation.location} onChange={event => setValuationField("location", event.target.value)}>{Object.keys(sellRates).map(name => <option key={name}>{name}</option>)}</select></label>
          <label>PROPERTY TYPE<select name="type" value={valuation.type} onChange={event => setValuationField("type", event.target.value)}>{Object.keys(typeFactors).map(name => <option key={name}>{name}</option>)}</select></label>
          <label>AREA (SQ FT)<input required name="area" type="number" value={valuation.area} min="200" max="50000" step="50" onChange={event => setValuationField("area", event.target.value)} /></label>
          <label>PROPERTY AGE<select name="age" value={valuation.age} onChange={event => setValuationField("age", event.target.value)}><option value="new">New / under construction</option><option value="1to5">1–5 years</option><option value="5to10">5–10 years</option><option value="10plus">10+ years</option></select></label>
          <label>EXPECTED PRICE (₹)<input required name="price" type="number" min="100000" step="100000" value={valuation.propertyPrice} onChange={event => setValuationField("propertyPrice", event.target.value)} placeholder="e.g. 15000000" /></label>
          <label className="unified-sell-full">ABOUT THE PROPERTY<textarea name="message" rows="4" placeholder="Bedrooms, facing, amenities, floor, any loan on the property..." /></label>
          <label className="unified-sell-full">PHOTOS (OPTIONAL)<input type="file" accept="image/*" multiple onChange={handlePhotoChange} /><span className={`field-hint${photoError ? " error" : ""}`}>{photoHint}</span></label>
        </div>
      </section>
      <section className="unified-sell-section unified-sell-confirmation">
        <div className="unified-sell-heading"><p className="eyebrow">CONFIRMATION &amp; SUBMISSION</p><h3>Seller details and confirmation</h3></div>
        <div className="unified-sell-fields">
          <label>Your name<input required name="name" placeholder="Enter your name" /></label>
          <label>Phone number<input required name="phone" type="tel" pattern="(?:[0-9 +]|-){8,16}" placeholder="+91 98765 43210" /></label>
          <label>Email address<input type="email" required name="email" placeholder="you@gmail.com" /></label>
          <label className="consent unified-sell-full"><input type="checkbox" required name="consent" /><span>I am the owner, or authorised to sell this property, and agree to be contacted by Elevate Realty.</span></label>
        </div>
        <div className="unified-sell-submit">
          <button className="btn btn-dark" type="submit" disabled={isSubmittingListing}>{isSubmittingListing ? "Submitting..." : "Submit for review"} <span>→</span></button>
          <p className={`form-status${sellStatus.startsWith("Unable") ? " error" : ""}`} id="sellStatus" aria-live="polite">{sellStatus}</p>
        </div>
      </section>
    </form>
    {listings.length > 0 && <div className="my-listings" id="myListings"><p className="eyebrow">YOUR SUBMITTED LISTINGS · THIS SESSION</p><div className="my-listings-grid">{listings.map(listing => <article className="listing-card" key={listing.ref}><span className="listing-tag">PENDING VERIFICATION</span><div className="property-meta"><span>{listing.location} · {listing.type}</span><span>{new Intl.NumberFormat("en-IN").format(listing.area)} SQ FT</span></div><h4>{listing.type} in {listing.location}</h4><p className="listing-sub">Submitted by {listing.name}. An advisor will call to confirm details and documents.</p><div className="property-bottom"><strong>{formatPrice(listing.price)}</strong><button className="listing-withdraw" type="button" onClick={() => setListings(previous => previous.filter(row => row.ref !== listing.ref))}>Withdraw</button></div><p className="listing-ref">REF {listing.ref}</p></article>)}</div></div>}
  </section>;
}
