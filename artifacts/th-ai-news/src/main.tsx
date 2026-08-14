import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { HelmetProvider } from "react-helmet-async";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    },
  },
});

async function renderApplication(): Promise<void> {
  let application = (
    <ThemeProvider attribute="class" defaultTheme="light">
      <App />
    </ThemeProvider>
  );

  const fixtureModeEnabled =
    import.meta.env.DEV &&
    (import.meta.env.VITE_FIXTURE_MODE === "true" ||
      import.meta.env.VITE_FIXTURE_MODE === "1");
  if (fixtureModeEnabled) {
    const { FixtureProvider } = await import("./dev/fixtureProvider");
    application = <FixtureProvider>{application}</FixtureProvider>;
  }

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <HelmetProvider>
        <QueryClientProvider client={queryClient}>
          {application}
        </QueryClientProvider>
      </HelmetProvider>
    </StrictMode>,
  );
}

void renderApplication();
