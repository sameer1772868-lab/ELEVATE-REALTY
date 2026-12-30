import React from "react";
import { createRoot } from "react-dom/client";
import App from "./src/App.jsx";
import "./src/styles/variables.css";
import "./src/styles/global.css";
import "./src/styles/responsive.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
