import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { propertySlides } from "../../utils/constants.js";

export default function PropertyCard({ property, onDetails, saved, onSave }) {
  const initialPhotoIndex = propertySlides.indexOf(property.image);
  const [photoIndex, setPhotoIndex] = useState(initialPhotoIndex >= 0 ? initialPhotoIndex : 0);
  const photoTimer = useRef(null);

  useEffect(() => {
    const nextIndex = propertySlides.indexOf(property.image);
    setPhotoIndex(nextIndex >= 0 ? nextIndex : 0);
  }, [property.image]);

  useEffect(() => () => window.clearInterval(photoTimer.current), []);

  function startPhotoSlides() {
    if (photoTimer.current) return;
    photoTimer.current = window.setInterval(() => {
      setPhotoIndex(previous => (previous + 1) % propertySlides.length);
    }, 1800);
  }

  function stopPhotoSlides() {
    window.clearInterval(photoTimer.current);
    photoTimer.current = null;
  }

  function changePhoto(direction) {
    stopPhotoSlides();
    setPhotoIndex(previous => (previous + direction + propertySlides.length) % propertySlides.length);
  }

  return <article
    className="property-card"
    tabIndex="0"
    aria-label={`View details for ${property.title}`}
    onClick={event => {
      if (event.target.closest("button, a, input, select")) return;
      onDetails(property);
    }}
    onKeyDown={event => {
      if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        onDetails(property);
      }
    }}
  >
    <div className={`property-photo ${propertySlides[photoIndex]}`} style={property.image_url ? { backgroundImage: `url(${JSON.stringify(property.image_url)})` } : undefined} onMouseEnter={startPhotoSlides} onMouseLeave={stopPhotoSlides}>
      <Link className="property-photo-link" to={`/property/${encodeURIComponent(property.id)}`} aria-label={`View details for ${property.title}`} />
      <span className="verified">✓ VERIFIED</span>
      <button className={`save-btn${saved ? " saved" : ""}`} type="button" aria-label={saved ? "Remove saved property" : "Save property"} onClick={event => { event.stopPropagation(); onSave(property.id); }}>{saved ? "♥" : "♡"}</button>
      <button className="photo-arrow photo-arrow-prev" type="button" aria-label={`Previous photo of ${property.title}`} onClick={event => { event.stopPropagation(); changePhoto(-1); }}>‹</button>
      <button className="photo-arrow photo-arrow-next" type="button" aria-label={`Next photo of ${property.title}`} onClick={event => { event.stopPropagation(); changePhoto(1); }}>›</button>
    </div>
    <div className="property-info">
      <div className="property-meta"><span>{property.location.toUpperCase()} · {property.type.toUpperCase()}</span><span>{property.bedrooms}</span></div>
      <h3><button className="property-title-button" type="button" onClick={() => onDetails(property)}>{property.title}</button></h3>
      <div className="property-bottom">
        <strong>{property.price}{property.mode === "Rent" && <small> / month</small>}</strong>
        <button className="detail-link" type="button" onClick={() => onDetails(property)}>View details ↗</button>
      </div>
    </div>
  </article>;
}
