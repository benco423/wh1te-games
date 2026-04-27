import { createContext, useContext, useState, ReactNode, useCallback } from "react";

interface TutorialContextValue {
  active: boolean;
  step: number;
  hoveredGames: string[];   // legacy alias for clickedGames (UI text reuse)
  clickedGames: string[];
  start: () => void;
  finish: () => void;
  setStep: (step: number) => void;
  trackHover: (gameKey: string) => void;
  trackClick: (gameKey: string) => void;
}

const Ctx = createContext<TutorialContextValue | null>(null);

export const TutorialProvider = ({ children }: { children: ReactNode }) => {
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(1);
  const [clickedGames, setClickedGames] = useState<string[]>([]);

  const start = useCallback(() => {
    setStep(1);
    setClickedGames([]);
    setActive(true);
  }, []);

  const finish = useCallback(() => {
    setActive(false);
  }, []);

  const trackClick = useCallback((gameKey: string) => {
    setClickedGames((prev) =>
      prev.includes(gameKey) ? prev : [...prev, gameKey],
    );
  }, []);
  // Back-compat: keep `trackHover` exported but make it a no-op.
  const trackHover = useCallback((_gameKey: string) => {}, []);

  return (
    <Ctx.Provider
      value={{ active, step, hoveredGames: clickedGames, clickedGames, start, finish, setStep, trackHover, trackClick }}
    >
      {children}
    </Ctx.Provider>
  );
};

export const useTutorial = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTutorial must be inside TutorialProvider");
  return v;
};
