const API_BASE = import.meta.env.VITE_API_BASE;
const SERVER_UNREACHABLE_MESSAGE = "Server not reachable. Please try again.";

console.log("API_BASE:", API_BASE);

async function fetchApiResponse(url, options, label) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (error instanceof TypeError) throw new Error(SERVER_UNREACHABLE_MESSAGE);
    throw error;
  }

  if (!response.ok) throw new Error(SERVER_UNREACHABLE_MESSAGE);

  try {
    const result = await response.json();
    console.log(`${label} response:`, result);
    return result;
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error(SERVER_UNREACHABLE_MESSAGE);
    }
    throw error;
  }
}

export async function calculateProperty(payload) {
  return fetchApiResponse(`${API_BASE}/api/calculate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }, "Calculation API");
}

export async function getGrowthForecast(location) {
  return fetchApiResponse(
    `${API_BASE}/api/growth-forecast?location=${encodeURIComponent(location)}`,
    undefined,
    "Growth forecast API"
  );
}

export async function getPropertyValuation(payload) {
  return fetchApiResponse(`${API_BASE}/api/valuation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  }, "Valuation API");
}
