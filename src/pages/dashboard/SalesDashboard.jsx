import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import "../../styles/admin.css";
import "../../styles/sales.css";
import { createSalesLead, getSalesLeads, updateSalesLeadStage } from "../../services/leadsService.js";

const stages = ["New", "Contacted", "Viewing", "Negotiation", "Won", "Lost"];
const navigation = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "leads", label: "Leads", icon: "♧" },
  { id: "pipeline", label: "Sales pipeline", icon: "⇢" }
];

function formatBudget(value) {
  if (!Number.isFinite(value)) return "Not provided";
  if (value <= 0) return "₹0 L";
  return value >= 1 ? `₹${value.toFixed(2)} Cr` : `₹${Math.round(value * 100)} L`;
}

function formatFollowUp(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "Not scheduled";
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay ? "Today" : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date);
}

function getIsoWeekStart(value) {
  const match = /^(\d{4})-W(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;
  const januaryFourth = new Date(year, 0, 4);
  const mondayOffset = (januaryFourth.getDay() + 6) % 7;
  const monday = new Date(year, 0, 4 - mondayOffset + (week - 1) * 7);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function LeadTable({ leads, onStageChange }) {
  if (!leads.length) return <div className="admin-empty">No leads match these filters.</div>;
  return <div className="admin-table-scroll">
    <table className="admin-table sales-lead-table">
      <thead><tr><th>Lead / contact</th><th>Phone number</th><th>Property</th><th>Budget</th><th>Stage</th><th>Assigned to</th><th>Follow-up</th></tr></thead>
      <tbody>{leads.map(lead => (
        <tr key={lead.id}>
          <td><div className="sales-lead-cell"><span className="sales-avatar">{lead.name.split(" ").slice(-1)[0].slice(-2)}</span><span><strong>{lead.name}</strong><small>{lead.email}</small></span></div></td>
          <td>{lead.phone ? <a className="sales-lead-phone" href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>{lead.phone}</a> : <span className="sales-lead-phone-missing">Not provided</span>}</td>
          <td>{lead.property}</td><td className="admin-price">{formatBudget(lead.budget)}</td>
          <td><select className={`sales-stage-select stage-${lead.stage.toLowerCase()}`} aria-label={`Stage for ${lead.name}`} value={lead.stage} onChange={event => onStageChange(lead.id, event.target.value)}>
            {stages.map(stage => <option key={stage}>{stage}</option>)}
          </select></td>
          <td>{lead.agent}</td><td><span className="sales-followup-date">{formatFollowUp(lead.followUp)}</span><small className="sales-next-step">{lead.nextStep}</small></td>
        </tr>
      ))}</tbody>
    </table>
  </div>;
}

function AddLeadDialog({ onClose, onAdd }) {
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    setIsSaving(true);
    try {
      await onAdd({
        name: String(data.get("name")).trim(),
        email: String(data.get("email")).trim().toLowerCase(),
        phone: String(data.get("phone") || "").trim(),
        property: String(data.get("property")).trim(),
        budget: Number(data.get("budget")),
        stage: String(data.get("stage")),
        agent: String(data.get("agent"))
      });
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsSaving(false);
    }
  }

  return <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="sales-add-title">
      <button className="admin-modal-close" type="button" aria-label="Close dialog" onClick={onClose}>×</button>
      <p className="admin-eyebrow">SHARED SALES PIPELINE</p>
      <h2 id="sales-add-title">Add a lead</h2>
      <p className="admin-modal-copy">The lead will be added to this dashboard.</p>
      <form className="admin-property-form" onSubmit={submit}>
        <label>Lead name<input name="name" required maxLength="100" placeholder="Enter a name" /></label>
        <label>Email address<input name="email" type="email" required maxLength="254" placeholder="name@example.invalid" /></label>
        <label>Phone number (optional)<input name="phone" type="tel" maxLength="30" pattern="[0-9 +()-]{8,30}" placeholder="+91 98765 43210" /></label>
        <label>Interested property<input name="property" required maxLength="120" placeholder="Property or requirement" /></label>
        <div className="admin-form-row">
          <label>Budget (₹ Cr)<input name="budget" type="number" min="0.01" max="100" step="0.01" required placeholder="1.50" /></label>
          <label>Assigned agent<select name="agent"><option>Ananya Rao</option><option>Kabir Mehta</option><option>Isha Reddy</option></select></label>
        </div>
        <label>Pipeline stage<select name="stage">{stages.slice(0, 4).map(stage => <option key={stage}>{stage}</option>)}</select></label>
        {error && <p className="admin-form-error" role="alert">{error}</p>}
        <button className="admin-save-button" type="submit" disabled={isSaving}>{isSaving ? "Saving..." : "Add to sales pipeline"} <span>→</span></button>
      </form>
    </section>
  </div>;
}

export default function SalesDashboard({ onLogout, onSwitchWorkspace, currentRole }) {
  const [section, setSection] = useState("overview");
  const [leads, setLeads] = useState([]);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("all");
  const [selectedWeek, setSelectedWeek] = useState("");
  const [showAddLead, setShowAddLead] = useState(false);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const [leadsError, setLeadsError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    document.title = "Sales Dashboard | Elevate Realty";
  }, []);

  const loadLeads = useCallback(async () => {
    setLeadsLoading(true);
    setLeadsError("");
    try {
      setLeads(await getSalesLeads());
      return { success: true };
    } catch (error) {
      setLeadsError(error.message || "Unable to load sales leads.");
      return { success: false, error: error.message || "Unable to load sales leads." };
    } finally {
      setLeadsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const weeklyLeads = useMemo(() => {
    const start = getIsoWeekStart(selectedWeek);
    if (!selectedWeek) return leads;
    if (!start) return [];
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return leads.filter(lead => {
      if (!lead.createdAt) return false;
      const createdAt = new Date(lead.createdAt);
      return !Number.isNaN(createdAt.getTime()) && createdAt >= start && createdAt < end;
    });
  }, [leads, selectedWeek]);

  const visibleLeads = useMemo(() => {
    const query = search.trim().toLowerCase();
    const sourceLeads = section === "pipeline" ? weeklyLeads : leads;
    return sourceLeads.filter(lead => {
      const matchesSearch = !query || [lead.name, lead.email, lead.property, lead.agent].some(value => value.toLowerCase().includes(query));
      const matchesStage = stageFilter === "all" || lead.stage === stageFilter;
      return matchesSearch && matchesStage;
    });
  }, [leads, weeklyLeads, search, stageFilter, section]);

  const activeLeads = leads.filter(lead => !["Won", "Lost"].includes(lead.stage));
  const pipelineValue = activeLeads.reduce((total, lead) => total + (lead.budget || 0), 0);
  const viewings = leads.filter(lead => lead.stage === "Viewing").length;
  const wonDeals = leads.filter(lead => lead.stage === "Won").length;
  const hasLoadedData = !leadsLoading && !leadsError;
  const upcomingFollowUps = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const datedLeads = activeLeads.map(lead => ({ lead, date: new Date(lead.followUp) }))
      .filter(item => item.lead.followUp && !Number.isNaN(item.date.getTime()));
    if (!datedLeads.length) {
      return activeLeads.slice().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 4);
    }
    return datedLeads.filter(item => item.date >= today)
      .sort((a, b) => a.date - b.date)
      .slice(0, 4)
      .map(item => item.lead);
  }, [activeLeads]);
  const title = navigation.find(item => item.id === section)?.label || "Overview";

  async function updateStage(id, stage) {
    try {
      await updateSalesLeadStage(id, stage);
      const refresh = await loadLeads();
      if (!refresh.success) return;
      setNotice("Pipeline stage updated.");
      window.setTimeout(() => setNotice(""), 2600);
    } catch (error) {
      setLeadsError(error.message || "Unable to update the lead stage.");
    }
  }

  async function addLead(lead) {
    try {
      await createSalesLead(lead);
      const refresh = await loadLeads();
      if (!refresh.success) throw new Error(`Lead was saved, but the refreshed list could not be loaded: ${refresh.error}`);
      setNotice("Lead added to sales pipeline.");
      window.setTimeout(() => setNotice(""), 2600);
    } catch (error) {
      setLeadsError(error.message || "Unable to add the lead.");
      throw error;
    }
  }

  return <div className="admin-shell sales-shell">
    <aside className="admin-sidebar">
      <Link className="admin-brand" to="/" aria-label="Elevate Realty home">
        <img src="/elevate-realty-logo.png" alt="Elevate Realty" />
        <span>SALES WORKSPACE</span>
      </Link>
      <div className="admin-nav-label">WORKSPACE</div>
      <nav className="admin-nav" aria-label="Sales sections">
        {navigation.map(item => <button key={item.id} className={section === item.id ? "active" : ""} type="button" onClick={() => setSection(item.id)} aria-current={section === item.id ? "page" : undefined}>
          <span className="admin-nav-icon" aria-hidden="true">{item.icon}</span>{item.label}
          {item.id === "leads" && <span className="admin-nav-count">{hasLoadedData ? leads.length : "—"}</span>}
        </button>)}
      </nav>
      <div className="admin-sidebar-bottom"><div className="admin-profile-mark">E</div><div><strong>Elevate Realty</strong><span>Sales workspace</span></div></div>
    </aside>

    <main className="admin-main">
      <header className="admin-topbar">
        <div className="admin-breadcrumb">ELEVATE REALTY <span>/</span> {title.toUpperCase()}</div>
        <div className="admin-topbar-links">
          <button className="dashboard-logout" type="button" onClick={onLogout}>Sign out</button>
        </div>
      </header>

      <div className="admin-content">
        <div className="admin-demo-banner"><span>SALES WORKSPACE</span> Leads and website enquiries tracked in this dashboard.</div>
        {leadsError && <div className="admin-alert" role="alert"><span>!</span><p>{leadsError}</p></div>}
        {notice && <div className="admin-toast" role="status">{notice}</div>}

        <section className="admin-page-heading">
          <div>
            <p className="admin-eyebrow">ELEVATE REALTY · SALES</p>
            <h1>{section === "overview" ? <>Sales overview<span>.</span></> : title}</h1>
            <p className="admin-heading-copy">{section === "overview" ? "Keep your sales pipeline and next steps moving." : section === "leads" ? "Search, review, and update your sales leads." : "Track each opportunity from first contact to close."}</p>
          </div>
          <div className="sales-heading-actions">
            {(section === "overview" || section === "pipeline") && <label className="sales-week-filter"><span>WEEK</span><input type="week" value={selectedWeek} onChange={event => setSelectedWeek(event.target.value)} aria-label="Filter leads by week; leave blank to show all weeks" /></label>}
            {section !== "pipeline" && <button className="admin-refresh" type="button" onClick={() => setShowAddLead(true)}><span>＋</span> Add lead</button>}
          </div>
        </section>

        {section === "overview" && <>
          <section className="admin-stats sales-stats" aria-label="Sales overview">
            <article className="admin-stat-card"><span className="admin-stat-icon">♧</span><p>OPEN LEADS</p><strong>{hasLoadedData ? activeLeads.length : "—"}</strong><small>Active sales opportunities</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">₹</span><p>PIPELINE VALUE</p><strong>{hasLoadedData ? formatBudget(pipelineValue) : "—"}</strong><small>Open opportunities</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">⌂</span><p>VIEWINGS</p><strong>{hasLoadedData ? viewings : "—"}</strong><small>At viewing stage</small></article>
            <article className="admin-stat-card"><span className="admin-stat-icon">✓</span><p>DEALS WON</p><strong>{hasLoadedData ? wonDeals : "—"}</strong><small>Closed opportunities</small></article>
          </section>

          <section className="admin-panel sales-pipeline-overview">
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">OPPORTUNITY FLOW</p><h2>Pipeline by stage</h2></div>
              <button className="admin-text-button" type="button" onClick={() => setSection("pipeline")}>View pipeline <span>→</span></button>
            </div>
            <div className="sales-stage-summary">{stages.map((stage, index) => {
              const count = hasLoadedData ? leads.filter(lead => lead.stage === stage).length : "—";
              return <button className={`sales-stage-card sales-stage-${stage.toLowerCase()}`} key={stage} type="button" onClick={() => { setStageFilter(stage); setSection("pipeline"); }}>
                <span className="sales-stage-index">0{index + 1}</span><strong>{stage}</strong><b>{count}</b><small>{count === 1 ? "opportunity" : "opportunities"}</small>
              </button>;
            })}</div>
          </section>

          <section className="admin-panel sales-followups">
            <div className="admin-panel-heading">
              <div><p className="admin-eyebrow">NEXT STEPS</p><h2>Upcoming follow-ups</h2></div>
              <button className="admin-text-button" type="button" onClick={() => setSection("leads")}>All leads <span>→</span></button>
            </div>
            {leadsLoading && !leads.length
              ? <div className="admin-empty" role="status">Loading sales leads...</div>
              : leadsError
                ? <div className="admin-empty">Lead data is unavailable.</div>
                : <LeadTable leads={upcomingFollowUps} onStageChange={updateStage} />}
          </section>
          <p className="admin-disclaimer">Website enquiries and sales leads are shared with authorized staff.</p>
        </>}

        {(section === "leads" || section === "pipeline") && <section className="admin-panel sales-leads-panel">
          <div className="admin-panel-heading sales-leads-heading">
            <div><p className="admin-eyebrow">{section === "pipeline" ? "OPPORTUNITIES BY STAGE" : "SALES DIRECTORY"}</p><h2>{section === "pipeline" ? stageFilter === "all" ? "Sales pipeline" : `${stageFilter} leads` : "All leads"} <span>{hasLoadedData ? visibleLeads.length : "—"}</span></h2></div>
            <div className="admin-property-tools">
              <label className="admin-search"><span aria-hidden="true">⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search leads" aria-label="Search leads" /></label>
              <select value={stageFilter} onChange={event => setStageFilter(event.target.value)} aria-label="Filter by pipeline stage">
                <option value="all">All stages</option>{stages.map(stage => <option key={stage}>{stage}</option>)}
              </select>
            </div>
          </div>
          {leadsLoading && !leads.length
            ? <div className="admin-empty" role="status">Loading sales leads...</div>
            : leadsError
              ? <div className="admin-empty">Lead data is unavailable.</div>
              : <LeadTable leads={visibleLeads} onStageChange={updateStage} />}
          <p className="admin-table-footnote">Changing a stage updates the shared customer record.</p>
        </section>}
      </div>
    </main>
    {showAddLead && <AddLeadDialog onClose={() => setShowAddLead(false)} onAdd={addLead} />}
  </div>;
}
