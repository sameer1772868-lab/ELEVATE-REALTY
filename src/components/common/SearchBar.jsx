import { sellRates, typeFactors } from "../../data/sell.js";

export default function SearchBar({
  mode,
  onModeChange,
  location,
  onLocationChange,
  type,
  onTypeChange,
  budget,
  onBudgetChange,
  onSubmit
}) {
  return <section className="search-wrap" aria-label="Property search">
    <div className="search-tabs">
      {["Buy", "Rent", "Sell", "Invest"].map(searchMode =>
        <button key={searchMode} className={`search-tab${mode === searchMode ? " active" : ""}`} type="button" onClick={() => onModeChange(searchMode)}>{searchMode}</button>
      )}
    </div>
    <form className="search-panel" onSubmit={onSubmit}>
      <label>LOCATION<select value={location} onChange={event => onLocationChange(event.target.value)}><option value="all">All Hyderabad</option>{Object.keys(sellRates).map(name => <option key={name}>{name}</option>)}<option>Gachibowli</option></select></label>
      <label>PROPERTY TYPE<select value={type} onChange={event => onTypeChange(event.target.value)}><option value="all">Any property</option>{Object.keys(typeFactors).map(name => <option key={name}>{name}</option>)}</select></label>
      <label>YOUR BUDGET<select value={budget} disabled={mode === "Sell"} onChange={event => onBudgetChange(event.target.value)}><option value="all">Any budget</option><option value="under1">Under ₹1 Cr</option><option value="1to2">₹1–2 Cr</option><option value="above2">Above ₹2 Cr</option></select></label>
      <button className="btn btn-gold search-submit" type="submit">{mode === "Sell" ? "Value my property" : "Find a property"} <span>→</span></button>
    </form>
  </section>;
}
