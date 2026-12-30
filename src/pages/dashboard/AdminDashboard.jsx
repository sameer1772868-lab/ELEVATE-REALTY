import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../../styles/admin.css";

const navigation = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "properties", label: "Properties", icon: "▧" },
  { id: "enquiries", label: "Enquiries", icon: "✉" },
  { id: "owners", label: "Owner submissions", icon: "♧" },
  { id: "market-feed", label: "Market feed", icon: "↗" }
];

function priceLabel(property) {
  if (property.priceLabel) return property.priceLabel;
  const price = Number(property.price);
  return Number.isFinite(price) ? `₹${price.toLocaleString("en-IN")}` : "Price unavailable";
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(value));
}

function PropertyTable({ properties, onToggleStatus }) {
  if (!properties.length) return <div className="admin-empty">No properties match these filters.</div>;

  return <div className="admin-table-scroll">
    <table className="admin-table">
      <thead>
        <tr><th>Property</th><th>Type</th><th>Listing</th><th>Price</th><th>Status</th><th>Action</th></tr>
      </thead>
      <tbody>
        {properties.map(property => (
          <tr key={property.id}>
            <td><strong>{property.title}</strong><span>{property.location} · {property.bedrooms}</span></td>
            <td>{property.type}</td>
            <td><span className={`admin-mode ${property.mode === "Rent" ? "rent" : ""}`}>{property.mode}</span></td>
            <td className="admin-price">{priceLabel(property)}{property.mode === "Rent" ? <small> / mo</small> : null}</td>
            <td><span className={`admin-record-status ${property.status === "Live" ? "live" : "archived"}`}>{property.status}</span></td>
            <td><button className="admin-row-action" type="button" onClick={() => onToggleStatus(property.id)}>{property.status === "Live" ? "Archive" : "Restore"}</button></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>;
}

function EnquiryTable({ enquiries, onToggleStatus }) {
  if (!enquiries.length) return <div className="admin-empty">No enquiries yet.</div>;
  return <div className="admin-table-scroll">
    <table className="admin-table admin-lead-table">
      <thead><tr><th>Contact</th><th>Interest</th><th>Property</th><th>Received</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{enquiries.map(enquiry => (
        <tr key={enquiry.id}>
          <td><strong>{enquiry.name}</strong><span>{enquiry.message}</span></td>
          <td>{enquiry.interest}</td><td>{enquiry.property}</td><td>{formatDate(enquiry.receivedAt)}</td>
          <td><span className={`admin-record-status ${enquiry.status === "New" ? "pending" : "reviewed"}`}>{enquiry.status}</span></td>
          <td><button className="admin-row-action" type="button" onClick={() => onToggleStatus(enquiry.id)}>{enquiry.status === "New" ? "Mark reviewed" : "Mark new"}</button></td>
        </tr>
      ))}</tbody>
    </table>
  </div>;
}

function OwnerTable({ owners, onSetStatus }) {
  if (!owners.length) return <div className="admin-empty">No owner submissions yet.</div>;
  return <div className="admin-table-scroll">
    <table className="admin-table admin-lead-table">
      <thead><tr><th>Owner</th><th>Property</th><th>Location</th><th>Expected price</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{owners.map(owner => (
        <tr key={owner.id}>
          <td><strong>{owner.name}</strong></td><td>{owner.property}</td><td>{owner.location}</td><td className="admin-price">{owner.expectedPrice}</td>
          <td>{formatDate(owner.submittedAt)}</td><td><span className={`admin-record-status ${owner.status.toLowerCase()}`}>{owner.status}</span></td>
          <td>{owner.status === "Pending" ? <div className="admin-row-actions">
            <button className="admin-row-action" type="button" onClick={() => onSetStatus(owner.id, "Approved")}>Approve</button>
            <button className="admin-row-action reject" type="button" onClick={() => onSetStatus(owner.id, "Declined")}>Decline</button>
          </div> : <button className="admin-row-action" type="button" onClick={() => onSetStatus(owner.id, "Pending")}>Reopen</button>}</td>
        </tr>
      ))}</tbody>
    </table>
  </div>;
}

function AddPropertyDialog({ onClose, onSave }) {
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setIsSaving(true);
    setError("");
    try {
      await onSave({
        title: String(formData.get("title")).trim(),
        location: String(formData.get("location")).trim(),
        type: String(formData.get("type")),
        bedrooms: String(formData.get("bedrooms")),
        mode: String(formData.get("mode")),
        price: Number(formData.get("price"))
      });
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  }

  return <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-modal-title">
      <button className="admin-modal-close" type="button" aria-label="Close dialog" onClick={onClose}>×</button>
      <p className="admin-eyebrow">LIVE LISTING</p>
      <h2 id="admin-modal-title">Add a property</h2>
      <p className="admin-modal-copy">The listing will be added to the local demo workspace.</p>
      <form className="admin-property-form" onSubmit={submit}>
        <label>Property name<input name="title" required maxLength="100" placeholder="e.g. Cedar Grove Homes" /></label>
        <label>Location<input name="location" required maxLength="80" placeholder="e.g. Kondapur" /></label>
        <div className="admin-form-row">
          <label>Type<select name="type"><option>Apartment</option><option>Villa</option><option>Plot</option><option>Commercial</option></select></label>
          <label>Bedrooms<select name="bedrooms"><option>2 BHK</option><option>3 BHK</option><option>4 BHK</option><option>5 BHK</option><option>Studio</option></select></label>
        </div>
        <div className="admin-form-row">
          <label>Listing<select name="mode"><option value="Buy">For sale</option><option value="Rent">For rent</option></select></label>
          <label>Price (₹)<input name="price" type="number" min="100000" max="1000000000000" step="100000" required placeholder="e.g. 12000000" /></label>
        </div>
        {error && <p className="admin-form-error" role="alert">{error}</p>}
        <button className="admin-save-button" type="submit" disabled={isSaving}>{isSaving ? "Saving..." : "Add property"} <span>→</span></button>
      </form>
    </section>
  </div>;
}

export default function AdminDashboard({ onLogout, onSwitchWorkspace, currentRole }) {
  const navigate = useNavigate();
  const API_BASE = import.meta.env.VITE_API_BASE;
  const [section, setSection] = useState("overview");
  const [workspace, setWorkspace] = useState({
    properties: [
      { id: "skyline", title: "Skyline Residences", location: "Kokapet", type: "Apartment", bedrooms: "3 BHK", mode: "Buy", price: 14500000, priceLabel: "₹1.45 Cr", status: "Live" },
      { id: "olive", title: "Olive Park Living", location: "Kondapur", type: "Apartment", bedrooms: "2 BHK", mode: "Rent", price: 38000, priceLabel: "₹38,000", status: "Live" }
    ],
    enquiries: [
      { id: "eq-1", name: "Rohan Mehta", interest: "Buying a property", property: "Skyline Residences", message: "Interested in a 3 BHK viewing.", receivedAt: "2026-12-20", status: "New" }
    ],
    owners: []
  });
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showAddProperty, setShowAddProperty] = useState(false);
  const [storageReady, setStorageReady] = useState(true);
  const [storageMessage, setStorageMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [marketArea, setMarketArea] = useState("Kokapet");
  const [marketPrice, setMarketPrice] = useState("");
  const [marketSource, setMarketSource] = useState("");
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState("");
  const [marketSaveMessage, setMarketSaveMessage] = useState("");
  const [marketFeed, setMarketFeed] = useState([]);
  const [forecastConfig, setForecastConfig] = useState(null);

  useEffect(() => {
    document.title = "Admin Dashboard | Elevate Realty";
  }, []);

  function handleSessionError(status) {
    if (status === 401 || status === 403) {
      localStorage.removeItem("authToken");
      localStorage.removeItem("userRole");
      localStorage.removeItem("activeWorkspace");
      localStorage.removeItem("elevate_session");
      navigate("/login", { replace: true, state: { message: "Session expired, please login again" } });
      return true;
    }
    return false;
  }

  async function loadMarketFeed() {
    setMarketError("");
    try {
      const response = await fetch(`${API_BASE}/api/market-feed`);
      if (handleSessionError(response.status)) return;
      if (!response.ok) throw new Error("Server not reachable. Please try again.");
      setMarketFeed(await response.json());
    } catch (error) {
      setMarketError(error?.message || "Server not reachable. Please try again.");
    }
  }

  async function loadForecastConfig() {
    try {
      const response = await fetch(`${API_BASE}/api/forecast`);
      if (handleSessionError(response.status)) return;
      if (!response.ok) throw new Error("Server not reachable. Please try again.");
      setForecastConfig(await response.json());
    } catch (error) {
      setMarketError(error?.message || "Server not reachable. Please try again.");
    }
  }

  useEffect(() => {
    loadMarketFeed();
    loadForecastConfig();
  }, []);

  async function saveMarketFeed(event) {
    event.preventDefault();
    setMarketLoading(true);
    setMarketError("");
    setMarketSaveMessage("");
    try {
      const token = localStorage.getItem("authToken");
      const response = await fetch(`${API_BASE}/api/admin/market-feed`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          area: marketArea,
          price_per_sqft: Number(marketPrice),
          source: marketSource
        })
      });
      if (handleSessionError(response.status)) return;
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.detail || data?.message || "Unable to save market feed.");
      }
      const data = await response.json();
      setMarketSaveMessage(`Old price: ₹${Number(data.old_price).toLocaleString("en-IN")}, New price: ₹${Number(data.new_price).toLocaleString("en-IN")}, Growth: ${Number(data.growth_percent).toFixed(2)}%`);
      await Promise.all([loadMarketFeed(), loadForecastConfig()]);
    } catch (error) {
      setMarketError(error?.message || "Server not reachable. Please try again.");
    } finally {
      setMarketLoading(false);
    }
  }

  const properties = workspace.properties;
  const activeProperties = properties.filter(property => property.status === "Live");
  const newEnquiries = workspace.enquiries.filter(enquiry => enquiry.status === "New");
  const pendingOwners = workspace.owners.filter(owner => owner.status === "Pending");
  const visibleProperties = useMemo(() => {
    const query = search.trim().toLowerCase();
    return properties.filter(property => {
      const matchesMode = mode === "all" || property.mode === mode;
      const matchesStatus = statusFilter === "all" || property.status === statusFilter;
      const matchesSearch = !query || [property.title, property.location, property.type, property.bedrooms]
        .some(value => String(value || "").toLowerCase().includes(query));
      return matchesMode && matchesStatus && matchesSearch;
    });
  }, [properties, search, mode, statusFilter]);

  const title = navigation.find(item => item.id === section)?.label || "Overview";

  async function updateRecord(collection, id, updates) {
    setStorageMessage("");
    setWorkspace(current => ({
      ...current,
      [collection]: current[collection].map(record => record.id === id ? { ...record, ...updates } : record)
    }));
    setNotice("Changes saved for this session.");
    window.setTimeout(() => setNotice(""), 2600);
  }

  async function addProperty(property) {
    const result = {
      ...property,
      id: `property-${Date.now()}`,
      status: "Live",
      priceLabel: property.mode === "Rent" ? `₹${property.price.toLocaleString("en-IN")}` : `₹${(property.price / 10000000).toFixed(2)} Cr`
    };
    setWorkspace(current => ({ ...current, properties: [result, ...current.properties] }));
    setNotice("Property added for this session.");
    window.setTimeout(() => setNotice(""), 2600);
  }

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link className="admin-brand" to="/" aria-label="Elevate Realty home">
        <img src="/elevate-realty-logo.png" alt="Elevate Realty" />
        <span>ADMIN WORKSPACE</span>
      </Link>
      <div className="admin-nav-label">WORKSPACE</div>
      <nav className="admin-nav" aria-label="Admin sections">
        {navigation.map(item => (
          <button key={item.id} className={section === item.id ? "active" : ""} type="button" onClick={() => setSection(item.id)} aria-current={section === item.id ? "page" : undefined}>
            <span className="admin-nav-icon" aria-hidden="true">{item.icon}</span>
            {item.label}
            {item.id === "properties" && <span className="admin-nav-count">{activeProperties.length}</span>}
            {item.id === "enquiries" && <span className="admin-nav-count">{newEnquiries.length}</span>}
            {item.id === "owners" && <span className="admin-nav-count">{pendingOwners.length}</span>}
          </button>
        ))}
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-profile-mark">E</div>
        <div><strong>Elevate Realty</strong><span>Local demo workspace</span></div>
      </div>
    </aside>

    <main className="admin-main">
      <header className="admin-topbar">
        <div className="admin-breadcrumb">ELEVATE REALTY <span>/</span> {title.toUpperCase()}</div>
        <div className="admin-topbar-links">
          <Link to="/" className="admin-site-link">View website <span>↗</span></Link>
          <button className="dashboard-logout" type="button" onClick={onLogout}>Sign out</button>
        </div>
      </header>

      <div className="admin-content">
        <div className="admin-demo-banner"><span>LOCAL WORKSPACE</span> Property and customer data for this browser session.</div>
        {storageMessage && <div className="admin-alert" role="alert"><span>!</span><p>{storageMessage}</p></div>}
        {notice && <div className="admin-toast" role="status">{notice}</div>}

        <section className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">{new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(new Date()).toUpperCase()} · HYDERABAD, INDIA</p>
            <h1>{section === "overview" ? <>Good to see you<span>.</span></> : title}</h1>
            <p className="admin-heading-copy">
              {section === "overview" ? "A clear view of your real estate business, all in one place." :
                section === "properties" ? "Browse, add, and update shared property listings." :
                  section === "enquiries" ? "Review and update customer enquiries." : "Review owner property submissions."}
            </p>
          </div>
          {section === "properties" && <button className="admin-refresh" type="button" onClick={() => setShowAddProperty(true)}><span>＋</span> Add property</button>}
        </section>

        {section === "overview" && <>
          <section className="admin-stats" aria-label="Business overview">
            <article className="admin-stat-card"><span className="admin-stat-icon">▧</span><p>ACTIVE PROPERTIES</p><strong>{activeProperties.length}</strong><small>Live listings</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">⌂</span><p>FOR SALE</p><strong>{activeProperties.filter(property => property.mode === "Buy").length}</strong><small>Active buy listings</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">⌑</span><p>FOR RENT</p><strong>{activeProperties.filter(property => property.mode === "Rent").length}</strong><small>Active rental listings</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">✉</span><p>NEW ENQUIRIES</p><strong>{newEnquiries.length}</strong><small>{pendingOwners.length} owner submissions awaiting review</small></article>
          </section>

          <section className="admin-overview-grid">
            <div className="admin-panel admin-inventory-panel">
              <div className="admin-panel-heading">
                <div><p className="admin-eyebrow">PROPERTY MANAGEMENT</p><h2>Recent inventory</h2></div>
                <button className="admin-text-button" type="button" onClick={() => setSection("properties")}>View all <span>→</span></button>
              </div>
              <PropertyTable properties={activeProperties.slice(0, 5)} onToggleStatus={id => updateRecord("properties", id, { status: "Archived" })} />
            </div>
            <aside className="admin-panel admin-health-panel">
              <p className="admin-eyebrow">WORKSPACE STATUS</p>
              <h2>Database connected</h2>
              <div className="admin-connection"><i /> Local demo workspace</div>
              <p className="admin-health-copy">Listings, enquiries, and owner submissions are stored locally for this session.</p>
              <div className="admin-health-divider" />
              <div className="admin-updated"><span>DATA MODE</span><strong>Local</strong></div>
              <Link className="admin-public-link" to="/properties">Open public listings <span>↗</span></Link>
            </aside>
          </section>
          <p className="admin-disclaimer">Only staff accounts with admin access can view or update this workspace.</p>
        </>}

        {section === "properties" && <section className="admin-panel admin-properties-panel">
          <div className="admin-panel-heading admin-properties-heading">
            <div><p className="admin-eyebrow">SHARED INVENTORY</p><h2>All properties <span>{activeProperties.length} live</span></h2></div>
            <div className="admin-property-tools">
              <label className="admin-search"><span aria-hidden="true">⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search properties" aria-label="Search properties" /></label>
              <select value={mode} onChange={event => setMode(event.target.value)} aria-label="Filter by listing type">
                <option value="all">All listings</option><option value="Buy">For sale</option><option value="Rent">For rent</option>
              </select>
              <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} aria-label="Filter by property status">
                <option value="all">All statuses</option><option value="Live">Live</option><option value="Archived">Archived</option>
              </select>
            </div>
          </div>
          <PropertyTable properties={visibleProperties} onToggleStatus={id => {
            const property = properties.find(item => item.id === id);
            updateRecord("properties", id, { status: property.status === "Live" ? "Archived" : "Live" });
          }} />
          <p className="admin-table-footnote">Status changes apply to the local demo listings.</p>
        </section>}

        {section === "enquiries" && <section className="admin-panel admin-records-panel">
          <div className="admin-panel-heading"><div><p className="admin-eyebrow">CUSTOMER INBOX</p><h2>Buyer enquiries <span>{newEnquiries.length} new</span></h2></div></div>
          <EnquiryTable enquiries={workspace.enquiries} onToggleStatus={id => {
            const enquiry = workspace.enquiries.find(item => item.id === id);
            updateRecord("enquiries", id, { status: enquiry.status === "New" ? "Reviewed" : "New" });
          }} />
          <p className="admin-table-footnote">Customer messages are visible only to authorized staff.</p>
        </section>}

        {section === "owners" && <section className="admin-panel admin-records-panel">
          <div className="admin-panel-heading"><div><p className="admin-eyebrow">OWNER SUBMISSIONS</p><h2>Owner listings <span>{pendingOwners.length} pending</span></h2></div></div>
          <OwnerTable owners={workspace.owners} onSetStatus={(id, status) => updateRecord("owners", id, { status })} />
          <p className="admin-table-footnote">Approvals change submission status; they do not publish a property automatically.</p>
        </section>}

        {section === "market-feed" && <>
          <section className="admin-panel admin-records-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">MARKET FEED</p><h2>Growth Forecast</h2></div></div>
            <form className="admin-property-form" onSubmit={saveMarketFeed}>
              <div className="admin-form-row">
                <label>Area<input value={marketArea} onChange={event => setMarketArea(event.target.value)} required placeholder="e.g. Kokapet" /></label>
                <label>Price per sqft (₹)<input type="number" min="1" step="1" value={marketPrice} onChange={event => setMarketPrice(event.target.value)} required placeholder="e.g. 12000" /></label>
              </div>
              <label>Source<input value={marketSource} onChange={event => setMarketSource(event.target.value)} required placeholder="Magicbricks" /></label>
              {marketSaveMessage && <p className="admin-record-status live" role="status">{marketSaveMessage}</p>}
              {marketError && <p className="admin-form-error" role="alert">{marketError}</p>}
              <button className="admin-save-button" type="submit" disabled={marketLoading}>{marketLoading ? "Saving..." : "Save"} <span>→</span></button>
            </form>
          </section>

          <section className="admin-panel admin-records-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">LATEST MARKET PRICES</p><h2>Market feed <span>{marketFeed.length} areas</span></h2></div></div>
            {marketFeed.length ? <div className="admin-table-scroll">
              <table className="admin-table">
                <thead><tr><th>Area</th><th>Price/sqft</th><th>Source</th><th>Date</th></tr></thead>
                <tbody>{marketFeed.map(record => <tr key={`${record.area}-${record.date}`}>
                  <td><strong>{record.area}</strong></td>
                  <td className="admin-price">₹{Number(record.price_per_sqft).toLocaleString("en-IN")}</td>
                  <td>{record.source}</td>
                  <td>{formatDate(record.date)}</td>
                </tr>)}</tbody>
              </table>
            </div> : <div className="admin-empty">No market prices available.</div>}
          </section>

          <section className="admin-panel admin-records-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">CURRENT FORECAST</p><h2>Forecast percentages</h2></div></div>
            {forecastConfig ? <>
              <p className="admin-health-copy">Default growth: <strong>{Number(forecastConfig.default_growth_percent).toFixed(2)}%</strong></p>
              {forecastConfig.areas?.length ? <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Area</th><th>Growth</th></tr></thead><tbody>{forecastConfig.areas.map(area => <tr key={area.area}><td><strong>{area.area}</strong></td><td className="admin-price">{Number(area.growth_percent).toFixed(2)}%</td></tr>)}</tbody></table></div> : <div className="admin-empty">No area forecasts available.</div>}
            </> : <div className="admin-empty">Loading forecast...</div>}
          </section>
        </>}
      </div>
    </main>
    {showAddProperty && <AddPropertyDialog onClose={() => setShowAddProperty(false)} onSave={addProperty} />}
  </div>;
}
