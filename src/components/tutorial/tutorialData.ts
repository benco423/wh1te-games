// Game explanations spoken by the AI guide on hover (Step 2)
export const gameExplanations: Record<string, string> = {
  tictactoe:
    "TicTacToe — ein Klassiker. Drei mal drei Felder. Du und dein Gegner setzen abwechselnd euer Symbol. Wer zuerst drei in einer Reihe hat, gewinnt.",
  pixel:
    "Pixel-Game — Reaktion und Minecraft-Wissen gefragt. Ein Item versteckt sich hinter Pixeln und wird langsam klarer. Wer es zuerst erkennt und eingibt, gewinnt.",
  connect4:
    "Vier Gewinnt — Strategie entscheidet. Lass Steine in ein Raster fallen und versuche vier in einer Reihe zu bekommen — horizontal, vertikal oder diagonal.",
  build:
    "Build-Game — Minecraft-Crafting-Duell. Beide bekommen dasselbe Inventar. Crafte in der vorgegebenen Zeit so viele Items wie möglich. Wer mehr hat, gewinnt.",
  memory:
    "Memory — merke dir die Positionen. Decke abwechselnd zwei Karten auf. Findest du ein Paar, darfst du weitermachen. Wer am Ende mehr Paare hat, gewinnt.",
  replika:
    "Replika — merken und nachbauen. Ein Block-Muster wird kurz gezeigt, dann musst du es in dreißig Sekunden exakt nachbauen. Beide richtig? Nächste Runde mit weniger Zeit.",
  bomb:
    "Bomben-Spiel — Druck und Schnelligkeit. Eine Bombe tickt. Löse deine Aufgabe bevor die Zeit abläuft und gib die Bombe weiter. Wer die Zeit überschreitet, verliert.",
};

export const gameNames: Record<string, string> = {
  tictactoe: "TicTacToe",
  pixel: "Pixel-Game",
  connect4: "Vier Gewinnt",
  build: "Build-Game",
  memory: "Memory",
  replika: "Replika",
  bomb: "Bomben-Spiel",
};

export interface TutorialStep {
  id: number;
  label: string;
  overlay: "full" | "top-panel";
  interactive?: boolean;
  demo?: "deposit" | "withdraw" | "gameplay";
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: 1, label: "Begrüßung", overlay: "full" },
  { id: 2, label: "Spiele entdecken", overlay: "top-panel", interactive: true },
  { id: 3, label: "Einzahlen", overlay: "full", demo: "deposit" },
  { id: 4, label: "Auszahlen", overlay: "full", demo: "withdraw" },
  { id: 5, label: "Spielablauf", overlay: "full", demo: "gameplay" },
];
