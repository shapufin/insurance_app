import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { applyTheme, getInitialTheme } from "./lib/theme";
import "./styles/fonts.css";
import "./styles/tokens.css";
import { App } from "./App";
import { AuthProvider } from "./features/auth/AuthProvider";

applyTheme(getInitialTheme());

const container = document.getElementById("root");
if (!container) {
  throw new Error("Missing #root element");
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
