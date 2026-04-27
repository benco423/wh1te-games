import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { initTTSKeepAlive } from "./lib/tts";

initTTSKeepAlive();

createRoot(document.getElementById("root")!).render(<App />);
