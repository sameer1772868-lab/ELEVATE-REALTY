import { apiRequest } from "./api.js";

const leadStages = new Set(["New", "Contacted", "Viewing", "Negotiation", "Won", "Lost"]);

function authHeaders() {
  const token = localStorage.getItem("authToken");
  if (!token) throw new Error("Session expired, please login again.");
  return { Authorization: `Bearer ${token}` };
}

function normalizeBudget(record) {
  const hasBudget = record.budget !== undefined && record.budget !== null && record.budget !== "";
  const value = hasBudget ? record.budget : record.value ?? record.pipelineValue ?? record.pipeline_value;
  if (value === undefined || value === null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  if (hasBudget) return amount;
  return Math.abs(amount) >= 10000 ? amount / 10000000 : amount;
}

function normalizeStage(value) {
  const normalized = String(value ?? "").toLowerCase();
  if (normalized === "closed") return "Lost";
  return [...leadStages].find(stage => stage.toLowerCase() === normalized) || "New";
}

export function normalizeLead(record) {
  if (!record || typeof record !== "object") {
    throw new Error("The server returned an invalid lead record.");
  }

  const id = record.id ?? record._id;
  const name = String(record.name ?? record.leadName ?? "").trim();
  if (!id || !name) throw new Error("The server returned an incomplete lead record.");

  return {
    id: String(id),
    name,
    email: String(record.email ?? "").trim(),
    phone: String(record.phone ?? record.mobile ?? "").trim(),
    property: String(record.property ?? record.property_title ?? record.area ?? record.location ?? "General enquiry"),
    area: String(record.area ?? record.location ?? ""),
    bhk: String(record.bhk ?? ""),
    budget: normalizeBudget(record),
    stage: normalizeStage(record.stage ?? record.status),
    agent: String(record.assigned_to ?? record.assignedTo ?? record.agent ?? ""),
    followUp: record.follow_up_date ?? record.followUpDate ?? record.followUp ?? record.nextFollowUp ?? null,
    createdAt: record.created_at ?? record.createdAt ?? null,
    nextStep: String(record.next_step ?? record.nextStep ?? record.message ?? ""),
    source: String(record.source ?? "")
  };
}

function normalizeLeadList(records) {
  if (!Array.isArray(records)) {
    throw new Error("The server returned an invalid leads response.");
  }
  return records.map(normalizeLead);
}

export async function getSalesLeads() {
  const records = await apiRequest("/api/leads", { headers: authHeaders() });
  return normalizeLeadList(records);
}

export async function createSalesLead(lead) {
  const budget = lead.budget === "" || lead.budget === undefined ? null : Number(lead.budget);
  const record = await apiRequest("/api/leads", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      name: lead.name,
      phone: lead.phone || "",
      email: lead.email || "",
      area: lead.area || lead.property,
      bhk: lead.bhk || "",
      budget,
      stage: lead.stage || "New",
      source: lead.source || "sales",
      follow_up_date: lead.followUpDate || null,
      assigned_to: lead.assignedTo || lead.agent || "",
      next_step: lead.nextStep || "Initial follow-up"
    })
  });
  return normalizeLead(record);
}

export async function updateSalesLeadStage(id, stage) {
  const record = await apiRequest(`/api/leads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({ stage })
  });
  return normalizeLead(record);
}
