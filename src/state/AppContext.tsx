import { createContext, useContext, type ReactNode } from "react";

import { useTodagiApp, type TodagiApp } from "./useTodagiApp";

const AppContext = createContext<TodagiApp | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const app = useTodagiApp();
  return <AppContext.Provider value={app}>{children}</AppContext.Provider>;
}

export function useAppContext(): TodagiApp {
  const app = useContext(AppContext);
  if (!app) throw new Error("useAppContext must be used inside <AppProvider>.");
  return app;
}
