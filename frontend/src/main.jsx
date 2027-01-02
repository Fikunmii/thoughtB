import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Root from "./root";
import { initializeTelemetry } from "./telemetry";


createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Root />
  </StrictMode>
);



// A tester gets no analytics and no offline cache
const isTester = window.location.pathname === "/tester";

if (!isTester) initializeTelemetry();


if (!isTester && "serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(
        `/sw.js?api=${encodeURIComponent(
          import.meta.env.VITE_API_URL ||
            (window.location.hostname === "localhost"
              ? "http://localhost:8000"
              : "https://thoughtb-production.up.railway.app")
        )}`,
        { scope: "/" }
      )
      .then((registration) => {
        console.log(
          "[PWA] Service worker registered:",
          registration.scope
        );

        registration.addEventListener("updatefound", () => {
          const newWorker = registration.installing;

          if (!newWorker) return;

          newWorker.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              console.log(
                "[PWA] New version available — refresh to update."
              );

              window.dispatchEvent(
                new CustomEvent("sw-update-available")
              );
            }
          });
        });
      })
      .catch((err) => {
        console.error(
          "[PWA] Service worker registration failed:",
          err
        );
      });
  });
}


const launchUrl = new URL(window.location.href);
const viewParam = launchUrl.searchParams.get("view");

if (viewParam) {
  sessionStorage.setItem("tb_launch_view", viewParam);

  launchUrl.searchParams.delete("view");

  window.history.replaceState(
    {},
    "",
    `${launchUrl.pathname}${launchUrl.search}${launchUrl.hash}`
  );
}