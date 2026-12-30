import { API_BASE_URL, apiRequest } from "./api.js";

async function submitEnquiry(enquiry) {
  const body = {
    name: String(enquiry?.name ?? "").trim(),
    phone: String(enquiry?.phone ?? "").trim(),
    email: String(enquiry?.email ?? "").trim(),
    property_id: String(enquiry?.property_id ?? ""),
    property_title: String(enquiry?.property_title ?? "General enquiry") || "General enquiry",
    message: String(enquiry?.message ?? ""),
    source: String(enquiry?.source ?? "website")
  };
  console.log("Enquiry request body:", body);

  if (!API_BASE_URL) {
    throw new Error("Server not reachable. Please try again.");
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL.replace(/\/+$/, "")}/api/enquiries`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Server not reachable. Please try again.");
    }
    throw error;
  }

  const responseText = await response.text();
  let data = responseText;
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = responseText;
    }
  }
  console.log("Enquiry response status:", response.status);
  console.log("Enquiry response body:", data);

  if (response.status !== 200 && response.status !== 201) {
    const detail = typeof data === "object" && data
      ? data.message || data.detail
      : data;
    throw new Error(typeof detail === "string" ? detail : detail ? JSON.stringify(detail) : `API request failed (${response.status}).`);
  }

  return data;
}

function queryString(filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters || {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const propertyService = {
  getProperties: filters => apiRequest(`/api/properties${queryString(filters)}`),
  submitEnquiry,
  submitOwnerSubmission: submission => apiRequest("/owner-submissions", {
    method: "POST",
    body: JSON.stringify(submission)
  })
};
