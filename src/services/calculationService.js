const API_BASE = import.meta.env.VITE_API_BASE;

export async function calculateProperty(payload) {
  try {
    const response = await fetch(`${API_BASE}/api/calculate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) throw new Error("Calculation service unavailable");
    return await response.json();
  } catch (error) {
    if (error instanceof TypeError) throw new Error("Server not reachable. Please try again.");
    throw error;
  }
}

export async function getGrowthForecast(location) {
  try {
    const response = await fetch(
      `${API_BASE}/api/growth-forecast?location=${encodeURIComponent(location)}`
    );

    if (!response.ok) throw new Error("Calculation service unavailable");
    return await response.json();
  } catch (error) {
    if (error instanceof TypeError) throw new Error("Server not reachable. Please try again.");
    throw error;
  }
}
