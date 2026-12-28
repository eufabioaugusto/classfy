import { createRoot } from "react-dom/client";
import { Downloads } from "./pages/Downloads";
import { ThemeProvider } from "./contexts/ThemeContext";
import "./index.css";
import "./styles/classfy-v2.css";

const root = createRoot(document.getElementById("root")!);

// Only the library and player are cached. The live application supplies its normal navigation.
function openLibrary() {
  root.render(<ThemeProvider><Downloads /></ThemeProvider>);
}

if (navigator.onLine) {
  import("./App").then(({ default: App }) => root.render(<App />)).catch(openLibrary);
} else {
  openLibrary();
}
