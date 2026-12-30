import { useEffect } from "react";
import { BrowserRouter, useLocation } from "react-router-dom";
import AppRoutes from "./routes/AppRoutes.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";

function ScrollToTop() {
  const location = useLocation();

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  useEffect(() => {
    if (location.hash) {
      let attempts = 0;
      let timer;
      const scrollToHash = () => {
        const id = decodeURIComponent(location.hash.slice(1));
        const section = document.getElementById(id);
        if (section) {
          section.scrollIntoView({ behavior: "instant", block: "start" });
          return;
        }
        if (attempts < 30) {
          attempts += 1;
          timer = window.setTimeout(scrollToHash, 50);
        }
      };
      scrollToHash();
      return () => window.clearTimeout(timer);
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [location.pathname, location.hash]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
