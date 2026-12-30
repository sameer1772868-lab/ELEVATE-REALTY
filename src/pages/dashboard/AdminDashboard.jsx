import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { formatPrice, formatRupeeAmount } from "../../utils/format.js";
import "../../styles/admin.css";

const navigation = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "properties", label: "Properties", icon: "▧" },
  { id: "enquiries", label: "Enquiries", icon: "✉" },
  { id: "owners", label: "Owner submissions", icon: "♧" },
  { id: "market-feed", label: "Market feed", icon: "↗" }
];

const forecastProjectTypes = [
  ["metro_station", "Metro station / line"],
  ["it_park", "IT park / SEZ / office campus"],
  ["major_road", "Major road / ORR / RRR / flyover"],
  ["airport_link", "Airport link"],
  ["rail", "Rail"],
  ["mall", "Mall"],
  ["hospital", "Hospital"],
  ["top_school", "Top school"],
  ["large_new_supply", "Large new supply"]
];

function emptyForecastLocality() {
  return {
    name: "",
    price_per_sqft: "",
    rent_per_sqft: "0",
    g_city: "7",
    locality_3yr_growth: "7",
    s_supply: "0",
    data_points: "0"
  };
}

function emptyForecastDriver() {
  return {
    locality: "",
    title: "",
    project_type: "metro_station",
    status: "announced",
    expected_year: String(new Date().getFullYear() + 1),
    distance_km: "1",
    source_name: "",
    source_url: "",
    source_date: new Date().toISOString().slice(0, 10),
    verified: false,
    approved: false
  };
}

function priceLabel(property) {
  const price = Number(property.price);
  if (!Number.isFinite(price)) return "Price unavailable";
  return property.listing === "Rent" ? formatRupeeAmount(price) : formatPrice(price);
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
            <td><strong>{property.title}</strong><span>{property.location} · {property.bhk}</span></td>
            <td>{property.type}</td>
            <td><span className={`admin-mode ${property.listing === "Rent" ? "rent" : ""}`}>{property.listing}</span></td>
            <td className="admin-price">{priceLabel(property)}{property.listing === "Rent" ? <small> / mo</small> : null}</td>
            <td><span className={`admin-record-status ${property.status === "Live" ? "live" : "archived"}`}>{property.status}</span></td>
            <td><button className="admin-row-action" type="button" onClick={() => onToggleStatus(property.id)}>{property.status === "Live" ? "Archive" : "Restore"}</button></td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>;
}

function EnquiryTable({ enquiries, onSetStatus }) {
  if (!enquiries.length) return <div className="admin-empty">No enquiries yet.</div>;
  return <div className="admin-table-scroll">
    <table className="admin-table admin-lead-table admin-enquiry-table">
      <thead><tr><th>Contact</th><th>Interest</th><th>Property</th><th>Received</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>{enquiries.map(enquiry => (
        <tr key={enquiry.id}>
          <td><strong>{enquiry.name}</strong><span className="admin-enquiry-contact">{enquiry.phone} · {enquiry.email}</span><span className="admin-enquiry-message">{enquiry.message}</span></td>
          <td>{enquiry.source}</td><td>{enquiry.property_title || "General enquiry"}</td><td>{formatDate(enquiry.created_at)}</td>
          <td><span className={`admin-record-status ${enquiry.status === "New" ? "pending" : "reviewed"}`}>{enquiry.status}</span></td>
          <td><button className="admin-row-action" type="button" onClick={() => onSetStatus(enquiry.id, enquiry.status === "New" ? "Contacted" : enquiry.status === "Contacted" ? "Closed" : "New")}>{enquiry.status === "New" ? "Mark contacted" : enquiry.status === "Contacted" ? "Close" : "Reopen"}</button></td>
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
          <td><strong>{owner.owner_name}</strong><span>{owner.phone} · {owner.email}</span></td><td>{owner.type}</td><td>{owner.location}</td><td className="admin-price">{formatPrice(Number(owner.expected_price))}</td>
          <td>{formatDate(owner.created_at)}</td><td><span className={`admin-record-status ${owner.status.toLowerCase()}`}>{owner.status}</span></td>
          <td>{owner.status === "New" || owner.status === "Contacted" ? <div className="admin-row-actions">
            {owner.status === "New" && <button className="admin-row-action" type="button" onClick={() => onSetStatus(owner.id, "Contacted")}>Contact</button>}
            <button className="admin-row-action" type="button" onClick={() => onSetStatus(owner.id, "Approved")}>Approve</button>
            <button className="admin-row-action reject" type="button" onClick={() => onSetStatus(owner.id, "Rejected")}>Reject</button>
          </div> : <button className="admin-row-action" type="button" onClick={() => onSetStatus(owner.id, "New")}>Reopen</button>}</td>
        </tr>
      ))}</tbody>
    </table>
  </div>;
}

function AddPropertyDialog({ onClose, onSave }) {
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [listing, setListing] = useState("Buy");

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
        bhk: String(formData.get("bhk")),
        listing: String(formData.get("listing")),
        price: Number(formData.get("price")),
        area_sqft: Number(formData.get("area_sqft")),
        image_url: String(formData.get("image_url")).trim(),
        description: String(formData.get("description")).trim(),
        status: "Live"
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
      <p className="admin-modal-copy">The listing will be added to the live website.</p>
      <form className="admin-property-form" onSubmit={submit}>
        <label>Property name<input name="title" required maxLength="100" placeholder="e.g. Cedar Grove Homes" /></label>
        <label>Location<input name="location" required maxLength="80" placeholder="e.g. Hyderabad locality" /></label>
        <div className="admin-form-row">
          <label>Type<select name="type"><option>Apartment</option><option>Villa</option><option>Plot</option><option>Land</option><option>Commercial</option></select></label>
          <label>Bedrooms<select name="bhk"><option>2 BHK</option><option>3 BHK</option><option>4 BHK</option><option>5 BHK</option><option>Studio</option></select></label>
        </div>
        <div className="admin-form-row">
          <label>Listing<select name="listing" value={listing} onChange={event => setListing(event.target.value)}><option value="Buy">For sale</option><option value="Rent">For rent</option></select></label>
          <label>Price (₹)<input name="price" type="number" min="0" max="1000000000000" step="1" required placeholder={listing === "Rent" ? "e.g. 38000" : "e.g. 12000000"} /></label>
        </div>
        <label>Area (sq ft)<input name="area_sqft" type="number" min="0" step="1" required /></label>
        <label>Image URL<input name="image_url" type="url" placeholder="https://..." /></label>
        <label>Description<textarea name="description" rows="3" /></label>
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
  const [properties, setProperties] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [owners, setOwners] = useState([]);
  const [propertiesLoading, setPropertiesLoading] = useState(true);
  const [enquiriesLoading, setEnquiriesLoading] = useState(true);
  const [ownersLoading, setOwnersLoading] = useState(true);
  const [propertiesError, setPropertiesError] = useState("");
  const [enquiriesError, setEnquiriesError] = useState("");
  const [ownersError, setOwnersError] = useState("");
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showAddProperty, setShowAddProperty] = useState(false);
  const [notice, setNotice] = useState("");
  const [marketArea, setMarketArea] = useState("");
  const [marketPrice, setMarketPrice] = useState("");
  const [marketSource, setMarketSource] = useState("");
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState("");
  const [marketSaveMessage, setMarketSaveMessage] = useState("");
  const [marketFeed, setMarketFeed] = useState([]);
  const [forecastLocalities, setForecastLocalities] = useState([]);
  const [forecastDrivers, setForecastDrivers] = useState([]);
  const [forecastDataLoading, setForecastDataLoading] = useState(false);
  const [forecastDataError, setForecastDataError] = useState("");
  const [forecastDataMessage, setForecastDataMessage] = useState("");
  const [forecastDataSaving, setForecastDataSaving] = useState(false);
  const [forecastLocalityForm, setForecastLocalityForm] = useState(emptyForecastLocality);
  const [forecastDriverForm, setForecastDriverForm] = useState(emptyForecastDriver);

  useEffect(() => {
    document.title = "Admin Dashboard | Elevate Realty";
  }, []);

  function handleSessionError(status) {
    if (status === 401 || status === 403) {
      localStorage.removeItem("authToken");
      localStorage.removeItem("userRole");
      localStorage.removeItem("user");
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

  async function loadForecastData() {
    setForecastDataLoading(true);
    setForecastDataError("");
    try {
      const [localities, drivers] = await Promise.all([
        adminRequest("/api/localities"),
        adminRequest("/api/admin/infrastructure-events")
      ]);
      setForecastLocalities(localities);
      setForecastDrivers(drivers);
      setForecastDriverForm(current => ({
        ...current,
        locality: current.locality || localities[0]?.name || ""
      }));
    } catch (error) {
      setForecastDataError(error?.message || "Unable to load forecast data.");
    } finally {
      setForecastDataLoading(false);
    }
  }

  async function adminRequest(path, options = {}) {
    if (!API_BASE) throw new Error("Server not reachable. Please try again.");
    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("authToken")}`,
          ...options.headers
        }
      });
    } catch (error) {
      if (error instanceof TypeError) throw new Error("Server not reachable. Please try again.");
      throw error;
    }

    const data = await response.json().catch(() => null);
    if (response.status === 401) {
      handleSessionError(401);
      throw new Error("Session expired, please login again");
    }
    if (!response.ok) {
      if (response.status >= 500) throw new Error("Server not reachable. Please try again.");
      throw new Error(data?.message || data?.detail || "Server not reachable. Please try again.");
    }
    return data;
  }

  async function loadAdminRecords(path, setRecords, setLoading, setError) {
    setLoading(true);
    setError("");
    try {
      const records = await adminRequest(path);
      setRecords(records);
    } catch (error) {
      setRecords([]);
      setError(error?.message || "Server not reachable. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function loadProperties() {
    return loadAdminRecords("/api/admin/properties", setProperties, setPropertiesLoading, setPropertiesError);
  }

  function loadEnquiries() {
    return loadAdminRecords("/api/admin/enquiries", setEnquiries, setEnquiriesLoading, setEnquiriesError);
  }

  function loadOwners() {
    return loadAdminRecords("/api/admin/owner-submissions", setOwners, setOwnersLoading, setOwnersError);
  }

  useEffect(() => {
    loadProperties();
    loadEnquiries();
    loadOwners();
    loadMarketFeed();
    loadForecastData();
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
      await Promise.all([loadMarketFeed(), loadForecastData()]);
    } catch (error) {
      setMarketError(error?.message || "Server not reachable. Please try again.");
    } finally {
      setMarketLoading(false);
    }
  }

  async function saveForecastLocality(event) {
    event.preventDefault();
    setForecastDataSaving(true);
    setForecastDataError("");
    setForecastDataMessage("");
    try {
      const payload = {
        ...forecastLocalityForm,
        price_per_sqft: Number(forecastLocalityForm.price_per_sqft),
        rent_per_sqft: Number(forecastLocalityForm.rent_per_sqft),
        g_city: Number(forecastLocalityForm.g_city),
        locality_3yr_growth: Number(forecastLocalityForm.locality_3yr_growth),
        s_supply: Number(forecastLocalityForm.s_supply),
        data_points: Number(forecastLocalityForm.data_points)
      };
      await adminRequest("/api/admin/localities", {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      setForecastDataMessage("Forecast locality data saved.");
      setForecastLocalityForm(emptyForecastLocality());
      await loadForecastData();
    } catch (error) {
      setForecastDataError(error?.message || "Unable to save locality data.");
    } finally {
      setForecastDataSaving(false);
    }
  }

  async function saveForecastDriver(event) {
    event.preventDefault();
    setForecastDataSaving(true);
    setForecastDataError("");
    setForecastDataMessage("");
    try {
      await adminRequest("/api/admin/infrastructure-events", {
        method: "POST",
        body: JSON.stringify({
          ...forecastDriverForm,
          expected_year: Number(forecastDriverForm.expected_year),
          distance_km: Number(forecastDriverForm.distance_km)
        })
      });
      setForecastDataMessage("Infrastructure driver saved.");
      setForecastDriverForm(emptyForecastDriver());
      await loadForecastData();
    } catch (error) {
      setForecastDataError(error?.message || "Unable to save infrastructure driver.");
    } finally {
      setForecastDataSaving(false);
    }
  }

  async function approveForecastDriver(id) {
    setForecastDataError("");
    setForecastDataMessage("");
    try {
      await adminRequest(`/api/admin/infrastructure-events/${encodeURIComponent(id)}/approve`, {
        method: "PATCH",
        body: JSON.stringify({})
      });
      setForecastDataMessage("Infrastructure driver approved.");
      await loadForecastData();
    } catch (error) {
      setForecastDataError(error?.message || "Unable to approve infrastructure driver.");
    }
  }

  async function deleteForecastDriver(id) {
    setForecastDataError("");
    setForecastDataMessage("");
    try {
      await adminRequest(`/api/admin/infrastructure-events/${encodeURIComponent(id)}`, {
        method: "DELETE"
      });
      setForecastDataMessage("Infrastructure driver deleted.");
      await loadForecastData();
    } catch (error) {
      setForecastDataError(error?.message || "Unable to delete infrastructure driver.");
    }
  }

  const activeProperties = properties.filter(property => property.status === "Live");
  const newEnquiries = enquiries.filter(enquiry => enquiry.status === "New");
  const pendingOwners = owners.filter(owner => owner.status === "New" || owner.status === "Contacted");
  const visibleProperties = useMemo(() => {
    const query = search.trim().toLowerCase();
    return properties.filter(property => {
      const matchesMode = mode === "all" || property.listing === mode;
      const matchesStatus = statusFilter === "all" || property.status === statusFilter;
      const matchesSearch = !query || [property.title, property.location, property.type, property.bhk]
        .some(value => String(value || "").toLowerCase().includes(query));
      return matchesMode && matchesStatus && matchesSearch;
    });
  }, [properties, search, mode, statusFilter]);

  const title = navigation.find(item => item.id === section)?.label || "Overview";

  async function addProperty(property) {
    await adminRequest("/api/admin/properties", {
      method: "POST",
      body: JSON.stringify(property)
    });
    await loadProperties();
    setNotice("Property added to live listings.");
    window.setTimeout(() => setNotice(""), 2600);
  }

  async function updatePropertyStatus(id, status) {
    try {
      await adminRequest(`/api/admin/properties/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await loadProperties();
      setNotice("Property status updated.");
      window.setTimeout(() => setNotice(""), 2600);
    } catch (error) {
      setPropertiesError(error?.message || "Server not reachable. Please try again.");
    }
  }

  async function updateEnquiryStatus(id, status) {
    try {
      await adminRequest(`/api/admin/enquiries/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await loadEnquiries();
    } catch (error) {
      setEnquiriesError(error?.message || "Server not reachable. Please try again.");
    }
  }

  async function updateOwnerStatus(id, status) {
    try {
      await adminRequest(`/api/admin/owner-submissions/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      await loadOwners();
    } catch (error) {
      setOwnersError(error?.message || "Server not reachable. Please try again.");
    }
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
            {item.id === "properties" && <span className="admin-nav-count">{properties.length}</span>}
            {item.id === "enquiries" && <span className="admin-nav-count">{enquiries.length}</span>}
            {item.id === "owners" && <span className="admin-nav-count">{owners.length}</span>}
          </button>
        ))}
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-profile-mark">E</div>
        <div><strong>Elevate Realty</strong><span>Live workspace</span></div>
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
        <div className="admin-demo-banner"><span>LIVE WORKSPACE</span> Property and customer data from backend database.</div>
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
            <article className="admin-stat-card"><span className="admin-stat-icon">⌂</span><p>FOR SALE</p><strong>{activeProperties.filter(property => property.listing === "Buy").length}</strong><small>Active buy listings</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">⌑</span><p>FOR RENT</p><strong>{activeProperties.filter(property => property.listing === "Rent").length}</strong><small>Active rental listings</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">✉</span><p>NEW ENQUIRIES</p><strong>{newEnquiries.length}</strong><small>{pendingOwners.length} owner submissions awaiting review</small></article>
          </section>

          <section className="admin-overview-grid">
            <div className="admin-panel admin-inventory-panel">
              <div className="admin-panel-heading">
                <div><p className="admin-eyebrow">PROPERTY MANAGEMENT</p><h2>Recent inventory</h2></div>
                <button className="admin-text-button" type="button" onClick={() => setSection("properties")}>View all <span>→</span></button>
              </div>
              {propertiesLoading ? <div className="admin-empty">Loading properties...</div> : propertiesError ? <div className="admin-form-error" role="alert">{propertiesError}</div> : <PropertyTable properties={activeProperties.slice(0, 5)} onToggleStatus={id => updatePropertyStatus(id, "Archived")} />}
            </div>
            <aside className="admin-panel admin-health-panel">
              <p className="admin-eyebrow">WORKSPACE STATUS</p>
              <h2>Live database workspace</h2>
              <div className="admin-connection"><i /> Backend database</div>
              <p className="admin-health-copy">Listings, enquiries, and owner submissions are managed in the backend database.</p>
              <div className="admin-health-divider" />
              <div className="admin-updated"><span>DATA MODE</span><strong>Live</strong></div>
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
                <option value="all">All statuses</option><option value="Live">Live</option><option value="Draft">Draft</option><option value="Archived">Archived</option>
              </select>
            </div>
          </div>
          {propertiesLoading ? <div className="admin-empty">Loading properties...</div> : propertiesError ? <div className="admin-form-error" role="alert">{propertiesError}</div> : <PropertyTable properties={visibleProperties} onToggleStatus={id => {
            const property = properties.find(item => item.id === id);
            updatePropertyStatus(id, property.status === "Live" ? "Archived" : "Live");
          }} />}
          <p className="admin-table-footnote">Status changes apply to the live website listings.</p>
        </section>}

        {section === "enquiries" && <section className="admin-panel admin-records-panel admin-enquiries-panel">
          <div className="admin-panel-heading"><div><p className="admin-eyebrow">CUSTOMER INBOX</p><h2>Buyer enquiries <span className="admin-enquiry-count">{newEnquiries.length} new</span></h2></div></div>
          {enquiriesLoading ? <div className="admin-empty">Loading enquiries...</div> : enquiriesError ? <div className="admin-form-error" role="alert">{enquiriesError}</div> : <EnquiryTable enquiries={enquiries} onSetStatus={updateEnquiryStatus} />}
          <p className="admin-table-footnote admin-enquiry-footnote">Customer messages are visible only to authorized staff.</p>
        </section>}

        {section === "owners" && <section className="admin-panel admin-records-panel">
          <div className="admin-panel-heading"><div><p className="admin-eyebrow">OWNER SUBMISSIONS</p><h2>Owner listings <span>{pendingOwners.length} pending</span></h2></div></div>
          {ownersLoading ? <div className="admin-empty">Loading owner submissions...</div> : ownersError ? <div className="admin-form-error" role="alert">{ownersError}</div> : <OwnerTable owners={owners} onSetStatus={updateOwnerStatus} />}
          <p className="admin-table-footnote">Approvals change submission status; they do not publish a property automatically.</p>
        </section>}

        {section === "market-feed" && <>
          <section className="admin-panel admin-records-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">MARKET FEED</p><h2>Growth Forecast</h2></div></div>
            <form className="admin-property-form" onSubmit={saveMarketFeed}>
              <div className="admin-form-row">
                <label>Area<input value={marketArea} onChange={event => setMarketArea(event.target.value)} required placeholder="e.g. Hyderabad locality" /></label>
                <label>Price per sqft (₹)<input type="number" min="0" step="1" value={marketPrice} onChange={event => setMarketPrice(event.target.value)} required placeholder="e.g. 12000" /></label>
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
            {forecastDataLoading ? <div className="admin-empty">Loading forecast...</div> : forecastLocalities.length ? <>
              <p className="admin-health-copy">City growth baseline: <strong>{Number(forecastLocalities[0].g_city).toFixed(2)}%</strong></p>
              <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Locality</th><th>Annual growth</th><th>Confidence</th></tr></thead><tbody>{forecastLocalities.map(locality => <tr key={locality.name}><td><strong>{locality.name}</strong></td><td className="admin-price">{Number(locality.annual_growth_percent).toFixed(2)}%</td><td>{locality.confidence}</td></tr>)}</tbody></table></div>
            </> : <div className="admin-empty">No locality forecasts available.</div>}
          </section>

          <section className="admin-panel admin-records-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">FORECAST DATA</p><h2>Localities and infrastructure drivers</h2></div></div>
            {forecastDataError && <p className="admin-form-error" role="alert">{forecastDataError}</p>}
            {forecastDataMessage && <p className="admin-record-status live" role="status">{forecastDataMessage}</p>}
            <h3>Locality settings</h3>
            <form className="admin-property-form" onSubmit={saveForecastLocality}>
              <div className="admin-form-row">
                <label>Locality name<input value={forecastLocalityForm.name} onChange={event => setForecastLocalityForm(current => ({ ...current, name: event.target.value }))} required /></label>
                <label>Price per sqft (₹)<input type="number" min="1" step="1" value={forecastLocalityForm.price_per_sqft} onChange={event => setForecastLocalityForm(current => ({ ...current, price_per_sqft: event.target.value }))} required /></label>
              </div>
              <div className="admin-form-row">
                <label>Rent per sqft (₹)<input type="number" min="0" step="1" value={forecastLocalityForm.rent_per_sqft} onChange={event => setForecastLocalityForm(current => ({ ...current, rent_per_sqft: event.target.value }))} required /></label>
                <label>City growth (g_city %)<input type="number" min="6" max="8" step="0.1" value={forecastLocalityForm.g_city} onChange={event => setForecastLocalityForm(current => ({ ...current, g_city: event.target.value }))} required /></label>
              </div>
              <div className="admin-form-row">
                <label>Locality 3-year growth (%)<input type="number" step="0.1" value={forecastLocalityForm.locality_3yr_growth} onChange={event => setForecastLocalityForm(current => ({ ...current, locality_3yr_growth: event.target.value }))} required /></label>
                <label>Supply penalty (%)<input type="number" min="0" max="2" step="0.1" value={forecastLocalityForm.s_supply} onChange={event => setForecastLocalityForm(current => ({ ...current, s_supply: event.target.value }))} required /></label>
              </div>
              <label>Data points<input type="number" min="0" step="1" value={forecastLocalityForm.data_points} onChange={event => setForecastLocalityForm(current => ({ ...current, data_points: event.target.value }))} required /></label>
              <button className="admin-save-button" type="submit" disabled={forecastDataSaving}>{forecastDataSaving ? "Saving..." : "Save locality"} <span>→</span></button>
            </form>
            {forecastDataLoading ? <div className="admin-empty">Loading forecast data...</div> : forecastLocalities.length ? <div className="admin-table-scroll">
              <table className="admin-table">
                <thead><tr><th>Locality</th><th>g_city</th><th>3-year growth</th><th>Supply</th><th>Data points</th><th>Confidence</th><th>Action</th></tr></thead>
                <tbody>{forecastLocalities.map(locality => <tr key={locality.name}>
                  <td><strong>{locality.name}</strong>{locality.is_illustrative && <small>Illustrative seed</small>}</td>
                  <td>{Number(locality.g_city).toFixed(1)}%</td>
                  <td>{Number(locality.locality_3yr_growth).toFixed(1)}%</td>
                  <td>{Number(locality.s_supply).toFixed(1)}%</td>
                  <td>{locality.data_points}</td>
                  <td>{locality.confidence}</td>
                  <td><button className="admin-row-action" type="button" onClick={() => setForecastLocalityForm({
                    name: locality.name,
                    price_per_sqft: String(locality.price_per_sqft),
                    rent_per_sqft: String(locality.rent_per_sqft),
                    g_city: String(locality.g_city),
                    locality_3yr_growth: String(locality.locality_3yr_growth),
                    s_supply: String(locality.s_supply),
                    data_points: String(locality.data_points)
                  })}>Edit</button></td>
                </tr>)}</tbody>
              </table>
            </div> : <div className="admin-empty">No localities available.</div>}

            <h3>Infrastructure driver</h3>
            <form className="admin-property-form" onSubmit={saveForecastDriver}>
              <label>Locality<select value={forecastDriverForm.locality} onChange={event => setForecastDriverForm(current => ({ ...current, locality: event.target.value }))} required>
                <option value="" disabled>Select locality</option>
                {forecastLocalities.map(locality => <option key={locality.name} value={locality.name}>{locality.name}</option>)}
              </select></label>
              <label>Driver title<input value={forecastDriverForm.title} onChange={event => setForecastDriverForm(current => ({ ...current, title: event.target.value }))} required /></label>
              <div className="admin-form-row">
                <label>Project type<select value={forecastDriverForm.project_type} onChange={event => setForecastDriverForm(current => ({ ...current, project_type: event.target.value }))}>{forecastProjectTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label>Status<select value={forecastDriverForm.status} onChange={event => setForecastDriverForm(current => ({ ...current, status: event.target.value }))}>
                  <option value="announced">Announced</option><option value="approved">Approved</option><option value="under_construction">Under construction</option><option value="opened">Opened</option>
                </select></label>
              </div>
              <div className="admin-form-row">
                <label>Expected year<input type="number" min="2000" max="2200" step="1" value={forecastDriverForm.expected_year} onChange={event => setForecastDriverForm(current => ({ ...current, expected_year: event.target.value }))} required /></label>
                <label>Distance (km)<input type="number" min="0" step="0.1" value={forecastDriverForm.distance_km} onChange={event => setForecastDriverForm(current => ({ ...current, distance_km: event.target.value }))} required /></label>
              </div>
              <div className="admin-form-row">
                <label>Source name<input value={forecastDriverForm.source_name} onChange={event => setForecastDriverForm(current => ({ ...current, source_name: event.target.value }))} required /></label>
                <label>Source URL<input type="url" value={forecastDriverForm.source_url} onChange={event => setForecastDriverForm(current => ({ ...current, source_url: event.target.value }))} /></label>
              </div>
              <label>Source date<input type="date" value={forecastDriverForm.source_date} onChange={event => setForecastDriverForm(current => ({ ...current, source_date: event.target.value }))} required /></label>
              <div className="admin-form-row">
                <label className="admin-checkbox"><input type="checkbox" checked={forecastDriverForm.verified} onChange={event => setForecastDriverForm(current => ({ ...current, verified: event.target.checked }))} /> Verified official source</label>
                <label className="admin-checkbox"><input type="checkbox" checked={forecastDriverForm.approved} onChange={event => setForecastDriverForm(current => ({ ...current, approved: event.target.checked }))} /> Admin-approved</label>
              </div>
              <button className="admin-save-button" type="submit" disabled={forecastDataSaving || !forecastLocalities.length}>{forecastDataSaving ? "Saving..." : "Save driver"} <span>→</span></button>
            </form>
            {forecastDrivers.length ? <div className="admin-table-scroll">
              <table className="admin-table">
                <thead><tr><th>Driver</th><th>Locality</th><th>Status</th><th>Source</th><th>Verified</th><th>Approved</th><th>Actions</th></tr></thead>
                <tbody>{forecastDrivers.map(driver => <tr key={driver.id}>
                  <td><strong>{driver.title}</strong>{driver.is_illustrative && <small>Illustrative input</small>}</td>
                  <td>{driver.locality}</td>
                  <td>{driver.status}</td>
                  <td>{driver.source_name}</td>
                  <td>{driver.verified ? "Yes" : "No"}</td>
                  <td>{driver.approved ? "Yes" : "Pending"}</td>
                  <td>
                    {!driver.approved && <button className="admin-row-action" type="button" onClick={() => approveForecastDriver(driver.id)}>Approve</button>}
                    <button className="admin-row-action reject" type="button" onClick={() => deleteForecastDriver(driver.id)}>Delete</button>
                  </td>
                </tr>)}</tbody>
              </table>
            </div> : <div className="admin-empty">No infrastructure drivers available.</div>}
          </section>
        </>}
      </div>
    </main>
    {showAddProperty && <AddPropertyDialog onClose={() => setShowAddProperty(false)} onSave={addProperty} />}
  </div>;
}
