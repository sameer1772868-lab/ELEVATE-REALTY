import { apiRequest } from "./api.js";

export function calculateProperty(payload) {
  return apiRequest("/api/calculate", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getGrowthForecast(location) {
  return apiRequest(`/api/growth-forecast?location=${encodeURIComponent(location)}`);
}

export function getLocalities() {
  return apiRequest("/api/localities");
}

export function getForecastDrivers(locality) {
  return apiRequest(`/api/forecast-drivers?locality=${encodeURIComponent(locality)}`);
}

export function submitForecastReport(payload) {
  return apiRequest("/api/report-requests", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function getPropertyValuation(payload) {
  return apiRequest("/api/valuation", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}
