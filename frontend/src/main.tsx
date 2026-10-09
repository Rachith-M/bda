import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ErrorBoundary from "./ErrorBoundary";
import "./design-system.css";
import "./motion.css";
import "./liquid.css";
import "./premium.css";
import "./stratosphere.css";
import "./observatory.css";
import "./instruments.css";
import { applyMotionPreference } from "./motion";

applyMotionPreference();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </React.StrictMode>
);
