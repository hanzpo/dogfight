import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./ui/App";
import "./style.css";
import "./hangar.css";
import "./flight.css";
import "./map.css";
import "./flight-plan.css";
import "./flight-menu.css";
import "./touch.css";
import "./together.css";

createRoot(document.querySelector("#app")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
