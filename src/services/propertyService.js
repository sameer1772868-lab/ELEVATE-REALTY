import { apiRequest } from "./api.js";

function queryString(filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters || {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const propertyService = {
  getProperties: filters => apiRequest(`/properties${queryString(filters)}`),
  submitEnquiry: enquiry => apiRequest("/enquiries", {
    method: "POST",
    body: JSON.stringify(enquiry)
  }),
  submitOwnerSubmission: submission => apiRequest("/owner-submissions", {
    method: "POST",
    body: JSON.stringify(submission)
  })
};
