import { playSound } from "@/lib/sound";
import { useAuth } from "@/hooks/useAuth";

export const Hero = ({ onLogin }: { onLogin: () => void }) => {
  const { user } = useAuth();
  return (
    <section className="relative z-10 pt-36 pb-20 sm:pt-44 sm:pb-28">
      <div className="container mx-auto text-center">
        <div className="inline-flex items-center gap-2 font-pixel text-[10px] tracking-widest text-game-cyan glass px-4 py-2 rounded-full mb-8 animate-fade-up"
          style={{ borderColor: "hsl(var(--game-cyan) / 0.4)", boxShadow: "0 0 24px hsl(var(--game-cyan) / 0.25)" }}>
          <span className="h-2 w-2 rounded-full bg-game-cyan animate-live-dot" style={{ boxShadow: "0 0 10px hsl(var(--game-cyan))" }} />
          LIVE AUF HUGOSMP.NET
        </div>

        <h1
          className="pixel-3d text-4xl sm:text-6xl lg:text-7xl leading-[1.25] animate-logo-breath animate-fade-up"
          style={{ animationDelay: "0.05s" }}
        >
          <span className="block">WH1TE</span>
          <span className="block">GAMES</span>
        </h1>

        <p className="mt-8 max-w-2xl mx-auto text-white/70 text-base sm:text-lg leading-relaxed animate-fade-up" style={{ animationDelay: "0.15s" }}>
          Die offizielle Minigames-Plattform vom WH1TE Clan. Echtzeit-PvP, 2-Spieler-Lobbys, Ingame-Coins und Leaderboards. Log dich mit deinem Minecraft Account ein und leg los.
        </p>

        <div className="mt-10 flex justify-center gap-3 animate-fade-up" style={{ animationDelay: "0.25s" }}>
          <button
            onClick={() => {
              playSound("click");
              document.getElementById("games")?.scrollIntoView({ behavior: "smooth" });
            }}
            onMouseEnter={() => playSound("hover")}
            className="font-pixel text-[11px] px-6 py-4 rounded-xl bg-white text-black hover:bg-white/90 transition shadow-[0_0_30px_rgba(255,255,255,0.35)]"
          >
            SPIELE ENTDECKEN →
          </button>
          {!user && (
            <button
              onClick={() => {
                playSound("click");
                onLogin();
              }}
              onMouseEnter={() => playSound("hover")}
              className="font-pixel text-[11px] px-6 py-4 rounded-xl border border-white/30 text-white hover:bg-white/10 transition"
            >
              JETZT ANMELDEN
            </button>
          )}
        </div>

        <p className="mt-10 font-pixel text-[10px] text-white/40 tracking-widest animate-fade-up" style={{ animationDelay: "0.35s" }}>
          ECHTZEIT-MATCHES · 2-SPIELER-LOBBYS · INGAME-GELD
        </p>
      </div>
    </section>
  );
};
