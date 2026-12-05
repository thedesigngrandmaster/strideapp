import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "@/App";
import { Providers } from "@/components/providers";
import "katex/dist/katex.min.css";
import "@/styles.css";

const container = document.getElementById("root");

if (!container) {
  throw new Error("StrideApp could not find its root element.");
}

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <Providers>
        <App />
      </Providers>
    </BrowserRouter>
  </StrictMode>,
);
