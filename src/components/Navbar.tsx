import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import logo from "@/assets/wh1te-games-logo.png";
import { playSound } from "@/lib/sound";
import type { Profile } from "@/hooks/useAuth";
import { Shield, LogOut, LayoutDashboard, MessageSquare, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useWallet } from "@/hooks/useWallet";
import { formatUsd } from "@/lib/money";
import { BotStatusBadge } from "@/components/BotStatusBadge";

interface Props {
  onLogin: () => void;
  profile: Profile | null;
  isAdmin: boolean;
  onSignOut: () => void;
}

export const Navbar = ({ onLogin, profile, isAdmin, onSignOut }: Props) => {
  const [online, setOnline] = useState(0);
  const [activeGames, setActiveGames] = useState(0);
  const [menu, setMenu] = useState(false);
  const { balance } = useWallet();

  // Real online count from online_presence table (heartbeat-driven)
  useEffect(() => {
    const fetchCount = async () => {
      const since = new Date(Date.now() - 60_000).toISOString();
      const { count } = await supabase
        .from("online_presence")
        .select("*", { count: "exact", head: true })
        .gte("last_seen", since);
      setOnline(count ?? 0);
    };
    fetchCount();
    const id = setInterval(fetchCount, 8000);
    return () => clearInterval(id);
  }, []);

  // Active games count — game_lobbies that are currently playing + active TTT matches.
  // Live-updated via realtime so the navbar reacts instantly to new matches.
  useEffect(() => {
    const fetchGames = async () => {
      const [lobbies, ttt] = await Promise.all([
        supabase
          .from("game_lobbies")
          .select("*", { count: "exact", head: true })
          .in("status", ["playing", "active", "in_progress"]),
        supabase
          .from("tictactoe_matches")
          .select("*", { count: "exact", head: true })
          .eq("status", "active"),
      ]);
      setActiveGames((lobbies.count ?? 0) + (ttt.count ?? 0));
    };
    void fetchGames();
    const id = setInterval(fetchGames, 8000);
    const ch = supabase
      .channel("nav-active-games")
      .on("postgres_changes", { event: "*", schema: "public", table: "game_lobbies" }, () => void fetchGames())
      .on("postgres_changes", { event: "*", schema: "public", table: "tictactoe_matches" }, () => void fetchGames())
      .subscribe();
    return () => { clearInterval(id); void supabase.removeChannel(ch); };
  }, []);

  // Heartbeat for current user
  useEffect(() => {
    if (!profile?.id) return;
    const ping = () => {
      void supabase
        .from("online_presence")
        .upsert({ user_id: profile.id, last_seen: new Date().toISOString() }, { onConflict: "user_id" });
    };
    ping();
    const id = setInterval(ping, 20_000);
    return () => clearInterval(id);
  }, [profile?.id]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <header className="fixed top-0 inset-x-0 z-40">
      <div className="glass-strong border-b border-white/10">
        <nav className="container mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-4 py-3">
          {/* LEFT: logo */}
          <Link
            to="/"
            onMouseEnter={() => playSound("hover")}
            className="group flex items-center gap-2 justify-self-start"
            aria-label="Zur Startseite"
          >
            <img
              src={logo}
              alt="WH1TE GAMES"
              className="h-10 w-10 rounded-lg object-cover ring-1 ring-white/20 group-hover:ring-white/60 transition"
              style={{ boxShadow: "0 0 18px rgba(255,255,255,0.25)" }}
            />
          </Link>

          {/* CENTER: nav links — perfectly centered in the page */}
          <div className="hidden md:flex items-center justify-center gap-1 font-pixel text-[10px] justify-self-center">
            <NavBtn label="Startseite" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
            <NavBtn label="Spiele" onClick={() => scrollTo("games")} />
            <NavBtn label="News" onClick={() => scrollTo("news")} />
            <NavBtn label="Hilfe" onClick={() => scrollTo("help")} />
          </div>

          {/* RIGHT: status + wallet + profile */}
          <div className="flex items-center gap-2 justify-self-end">
            <div className="hidden lg:flex items-center gap-2">
              <BotStatusBadge />
              <span className="inline-flex items-center gap-3 text-[11px] font-pixel text-white/85 px-3 py-1.5 rounded-full glass leading-none whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-game-cyan animate-live-dot"
                    style={{ boxShadow: "0 0 10px hsl(var(--game-cyan))" }} />
                  {online} ONLINE
                </span>
                <span className="text-white/25">|</span>
                <span className="inline-flex items-center gap-1.5" title="Aktive Spiele">
                  <span aria-hidden>🎮</span>
                  {activeGames} SPIELE
                </span>
              </span>
            </div>
            {profile && (
              <Link
                to="/wallet"
                onMouseEnter={() => playSound("hover")}
                className="hidden sm:inline-flex items-center gap-2 text-[11px] font-pixel px-3 py-1.5 rounded-full glass hover:bg-white/10 transition leading-none"
                style={{ boxShadow: "0 0 14px hsl(var(--game-green) / 0.4)", color: "hsl(var(--game-green))" }}
                title="Wallet öffnen"
              >
                <Wallet className="h-3.5 w-3.5" />
                {formatUsd(balance)}
              </Link>
            )}

            {profile ? (
              <div className="relative">
                <button
                  onClick={() => { playSound("click"); setMenu((v) => !v); }}
                  onMouseEnter={() => playSound("hover")}
                  className="flex items-center gap-2 pl-1 pr-3 py-1.5 rounded-full glass hover:bg-white/10 transition"
                >
                  <img
                    src={profile.avatar_url ?? `https://mc-heads.net/avatar/${profile.minecraft_ign}/40`}
                    alt={profile.username}
                    className="h-7 w-7 rounded-md"
                    style={{ imageRendering: "pixelated" }}
                  />
                  <span className="font-pixel text-[10px] text-white">{profile.username}</span>
                  {isAdmin && (
                    <Shield className="h-3.5 w-3.5" style={{ color: "hsl(var(--game-gold))" }} />
                  )}
                </button>
                {menu && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                    <div className="absolute right-0 top-12 w-56 glass-strong rounded-lg border border-white/10 py-1 z-40 shadow-xl">
                      <Link
                        to="/dashboard"
                        onClick={() => setMenu(false)}
                        className="w-full text-left px-4 py-2.5 text-sm text-white/85 hover:bg-white/10 flex items-center gap-2"
                      >
                        <LayoutDashboard className="h-4 w-4" /> Dashboard
                      </Link>
                      <Link
                        to="/wallet"
                        onClick={() => setMenu(false)}
                        className="w-full text-left px-4 py-2.5 text-sm text-white/85 hover:bg-white/10 flex items-center gap-2"
                      >
                        <Wallet className="h-4 w-4" /> Wallet
                      </Link>
                      <Link
                        to="/support"
                        onClick={() => setMenu(false)}
                        className="w-full text-left px-4 py-2.5 text-sm text-white/85 hover:bg-white/10 flex items-center gap-2"
                      >
                        <MessageSquare className="h-4 w-4" /> Support / Tickets
                      </Link>
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setMenu(false)}
                          className="w-full text-left px-4 py-2.5 text-sm hover:bg-white/10 flex items-center gap-2"
                          style={{ color: "hsl(var(--game-gold))" }}
                        >
                          <Shield className="h-4 w-4" /> Admin Panel
                        </Link>
                      )}
                      <button
                        onClick={() => { setMenu(false); onSignOut(); }}
                        className="w-full text-left px-4 py-2.5 text-sm text-white/85 hover:bg-white/10 flex items-center gap-2 border-t border-white/5 mt-1 pt-2.5"
                      >
                        <LogOut className="h-4 w-4" /> Abmelden
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                onClick={() => { playSound("click"); onLogin(); }}
                onMouseEnter={() => playSound("hover")}
                className="font-pixel text-[10px] px-4 py-2.5 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.35)]"
              >
                LOGIN
              </button>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
};

const NavBtn = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    onClick={() => { playSound("click"); onClick(); }}
    onMouseEnter={() => playSound("hover")}
    className="px-3 py-2 rounded-md text-white/75 hover:text-white hover:bg-white/5 transition"
  >
    {label}
  </button>
);
