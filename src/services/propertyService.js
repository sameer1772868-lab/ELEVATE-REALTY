import { apiRequest } from "./api.js";

export const propertyService = {
  getProperties: () => apiRequest("/properties"),
  getProperty: id => apiRequest(`/properties/${encodeURIComponent(id)}`),
  createProperty: property => apiRequest("/properties", {
    method: "POST",
    body: JSON.stringify(property)
  }),
  submitEnquiry: enquiry => apiRequest("/enquiries", {
    method: "POST",
    body: JSON.stringify(enquiry)
  }),
  submitOwnerListing: listing => apiRequest("/owner-listings", {
    method: "POST",
    body: JSON.stringify(listing)
  })
};
