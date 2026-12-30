import { useEffect, useState } from "react";

export default function ContactForm({
  onSubmit,
  prefillMessage = "",
  enquirySource = "website",
  onPrefillConsumed
}) {
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(prefillMessage);

  useEffect(() => {
    setMessage(prefillMessage);
  }, [prefillMessage]);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    setStatus("");
    setHasError(false);
    setIsSubmitting(true);
    try {
      const interest = String(formData.get("interest") || "").trim();
      const notes = message.trim();
      await onSubmit({
        name: String(formData.get("name") || "").trim(),
        phone: String(formData.get("phone") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        property_id: "",
        property_title: "General enquiry",
        message: notes ? `${interest}: ${notes}` : interest,
        source: enquirySource
      });
      form.reset();
      setMessage("");
      if (enquirySource === "forecast-advisor") onPrefillConsumed?.();
      setStatus("Enquiry submitted successfully.");
    } catch (error) {
      setHasError(true);
      setStatus(error?.message || "Server not reachable. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return <section className="section contact-section" id="contact">
    <div className="contact-copy"><p className="eyebrow">LET'S FIND YOUR NEXT STEP</p><h2>Tell us what<br />you're <em>looking for.</em></h2><p>Share a few details. An Elevate Realty advisor will get in touch to understand what matters to you.</p><div className="contact-detail"><span>☎</span><div><small>PHONE</small><strong><a href="tel:+919876543210">+91 98765 43210</a></strong></div></div><div className="contact-detail"><span>↗</span><div><small>WEBSITE</small><strong>elevaterealty.co.in</strong></div></div><div className="contact-detail"><span>⌕</span><div><small>LOCATION</small><strong>Hyderabad, Telangana, India</strong></div></div></div>
    <form className="contact-form" onSubmit={submit}><div className="form-row"><label>Your name<input required name="name" placeholder="Enter your name" /></label><label>Phone number<input required name="phone" type="tel" pattern="(?:\+91(?:\s|-)?)?(?=(?:\D*\d){10,15}\D*$)(?:\d|\s|-)+" maxLength="18" placeholder="+91 98765 43210" /></label></div><label>Email address<input name="email" type="email" placeholder="you@example.com" /></label><label>I'm interested in<select name="interest"><option>Buying a property</option><option>Renting a property</option><option>Selling a property</option><option>Property investment</option><option>Property management</option><option>NRI services</option></select></label><label>Tell us a little more<textarea name="message" rows="3" placeholder="Preferred location, budget or any questions..." value={message} onChange={event => setMessage(event.target.value)} /></label><button className="btn btn-dark" type="submit" disabled={isSubmitting}>{isSubmitting ? "Sending..." : "Submit Enquiry"} <span>→</span></button><p className={`form-status${hasError ? " error" : status ? " success" : ""}`} aria-live="polite">{status}</p></form>
  </section>;
}
