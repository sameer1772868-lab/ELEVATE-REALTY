import { useEffect, useState } from "react";
import PropertyCard from "./PropertyCard.jsx";

export default function PropertyGrid({ properties, onDetails, savedProperties, onSave, showAll = false }) {
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => setCurrentIndex(0), [properties]);

  function moveSlide(direction) {
    if (properties.length <= 1) return;
    setCurrentIndex(previous => (previous + direction + properties.length) % properties.length);
  }

  const visibleProperties = !showAll && properties.length > 3
    ? Array.from({ length: 3 }, (_, offset) => properties[(currentIndex + offset) % properties.length])
    : properties;

  return <div className="property-carousel">
    {!showAll && properties.length > 3 && <div className="property-carousel-controls" aria-label="Property carousel controls">
      <button type="button" aria-label="Previous properties" onClick={() => moveSlide(-1)}>←</button>
      <button type="button" aria-label="Next properties" onClick={() => moveSlide(1)}>→</button>
    </div>}
    <div className={`property-grid${showAll ? " all-listings" : ""}`} key={showAll ? "all" : currentIndex}>
      {visibleProperties.map(property => <PropertyCard key={property.id} property={property} onDetails={onDetails} saved={savedProperties.has(property.id)} onSave={onSave} />)}
    </div>
  </div>;
}
