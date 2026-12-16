import { AppShell } from "./src/AppShell";
import { AppProvider } from "./src/state/AppContext";

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
