import { apiRequest } from "./api.js";

export const authService = {
  login: credentials => apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify(credentials)
  }),
  register: account => apiRequest("/auth/register", {
    method: "POST",
    body: JSON.stringify(account)
  }),
  logout: () => apiRequest("/auth/logout", { method: "POST" })
};
