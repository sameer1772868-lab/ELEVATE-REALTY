export const API_BASE_URL = import.meta.env.VITE_API_BASE;

export async function apiRequest(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("Server not reachable. Please try again.");
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers
      }
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Server not reachable. Please try again.");
    }
    throw error;
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : await response.text();

  if (!response.ok) {
    const message = typeof data === "object" && (data?.message || data?.detail)
      ? data.message || data.detail
      : `API request failed (${response.status}).`;
    throw new Error(message);
  }

  return data;
}
