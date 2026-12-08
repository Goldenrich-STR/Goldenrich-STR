import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import "@/index.css";
import App from "@/App";
import { campaignAPI } from "@/services/campaignAPI";

// Start the public offer request before the lazy landing page mounts.
// Popup and strip share this request; page rendering never waits for it.
if (window.location.pathname === '/') {
  campaignAPI.publicList().catch(() => {});
}

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>,
);
