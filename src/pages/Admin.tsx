import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  Loader2, ArrowLeft, Plus, Trash2, Power, Coins, Newspaper, MessageSquare, Settings,
  AlertTriangle, BarChart3, Pin,
} from "lucide-react";
import { toast } from "sonner";

type Tab = "overview" | "tickets" | "transactions" | "news" | "settings" | "creators";

export default function AdminPage() {
  const { user, profile, isAdmin, loading, signOut } = useAuth();
  const [tab, setTab] = useState<Tab>("overview");

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-white/60" /></div>;
  }

  if (!user || !profile || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center text-center px-6">
        <div>
          <h1 className="font-pixel text-lg text-glow-sm mb-3">🚫 KEIN ZUGRIFF</h1>
          <p className="text-white/60 mb-5">Du bist nicht als Admin eingeloggt.</p>
          <Link to="/" className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black inline-block">← STARTSEITE</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24">
      <div className="flex items-center justify-between mb-8">
        <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2">
          <ArrowLeft className="h-4 w-4" /> Zurück
        </Link>
        <div className="flex items-center gap-3">
          <Link to="/dashboard" className="font-pixel text-[10px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition">
            📊 DASHBOARD
          </Link>
          <button onClick={signOut} className="text-white/60 hover:text-red-400 text-sm">Abmelden →</button>
        </div>
      </div>

      <div className="text-center mb-8 animate-fade-up">
        <div className="inline-block px-3 py-1 rounded-full font-pixel text-[10px] mb-3"
          style={{ background: "hsl(var(--game-gold))", color: "#000", boxShadow: "0 0 18px hsl(var(--game-gold) / 0.5)" }}>
          👑 ADMIN
        </div>
        <h1 className="font-pixel text-2xl md:text-3xl text-glow-sm mb-2">ADMIN DASHBOARD</h1>
        <p className="text-white/60">Hi <b>{profile.username}</b> — alles im Griff.</p>
      </div>

      <div className="flex justify-center gap-2 mb-8 flex-wrap">
        <TabBtn active={tab === "overview"} onClick={() => setTab("overview")}>Übersicht</TabBtn>
        <TabBtn active={tab === "tickets"} onClick={() => setTab("tickets")}>Tickets</TabBtn>
        <TabBtn active={tab === "transactions"} onClick={() => setTab("transactions")}>Transaktionen</TabBtn>
        <TabBtn active={tab === "news"} onClick={() => setTab("news")}>News</TabBtn>
        <TabBtn active={tab === "settings"} onClick={() => setTab("settings")}>Settings</TabBtn>
        <TabBtn active={tab === "creators"} onClick={() => setTab("creators")}>Creator Codes</TabBtn>
      </div>

      {tab === "overview" && <OverviewPanel onPick={setTab} />}
      {tab === "tickets" && <TicketsPanel />}
      {tab === "transactions" && <TransactionsPanel />}
      {tab === "news" && <NewsPanel userId={user.id} />}
      {tab === "settings" && <SettingsPanel userId={user.id} />}
      {tab === "creators" && <CreatorCodesPanel />}
    </div>
  );
}

const TabBtn = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick}
    className={`font-pixel text-[10px] px-4 py-2 rounded-lg transition ${
      active ? "bg-white text-black shadow-[0_0_22px_rgba(255,255,255,0.3)]" : "bg-white/5 text-white/60 hover:bg-white/10"
    }`}>{children}</button>
);

/* -------------- OVERVIEW -------------- */
const OverviewPanel = ({ onPick }: { onPick: (t: Tab) => void }) => {
  const [stats, setStats] = useState({ tickets: 0, openTickets: 0, txPending: 0, news: 0, visitors24h: 0, online: 0 });

  useEffect(() => {
    const load = async () => {
      const since24 = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const since1m = new Date(Date.now() - 60_000).toISOString();
      const [tAll, tOpen, txPending, news, visitors, online] = await Promise.all([
        (supabase.from("support_tickets" as never) as any).select("id", { count: "exact", head: true }),
        (supabase.from("support_tickets" as never) as any).select("id", { count: "exact", head: true }).eq("status", "open"),
        (supabase.from("transactions" as never) as any).select("id", { count: "exact", head: true }).eq("status", "pending"),
        (supabase.from("news_posts" as never) as any).select("id", { count: "exact", head: true }),
        (supabase.from("site_visitors" as never) as any).select("id", { count: "exact", head: true }).gte("visited_at", since24),
        supabase.from("online_presence").select("user_id", { count: "exact", head: true }).gte("last_seen", since1m),
      ]);
      setStats({
        tickets: tAll.count ?? 0,
        openTickets: tOpen.count ?? 0,
        txPending: txPending.count ?? 0,
        news: news.count ?? 0,
        visitors24h: visitors.count ?? 0,
        online: online.count ?? 0,
      });
    };
    void load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, []);

  const tiles = [
    { icon: MessageSquare, title: "Tickets", desc: `${stats.openTickets} offen / ${stats.tickets} gesamt`, color: "var(--game-purple)", tab: "tickets" as const },
    { icon: Coins, title: "Transaktionen", desc: `${stats.txPending} ausstehend`, color: "var(--game-green)", tab: "transactions" as const },
    { icon: Newspaper, title: "News", desc: `${stats.news} Beiträge`, color: "var(--game-cyan)", tab: "news" as const },
    { icon: Settings, title: "Settings", desc: "Maintenance, Site-Titel", color: "var(--game-blue)", tab: "settings" as const },
    { icon: BarChart3, title: "Besucher 24h", desc: `${stats.visitors24h} Visits`, color: "var(--game-pink)", tab: "overview" as const },
    { icon: BarChart3, title: "Online", desc: `${stats.online} Spieler live`, color: "var(--game-gold)", tab: "overview" as const },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 animate-fade-up">
      {tiles.map((t) => {
        const Icon = t.icon;
        return (
          <button key={t.title} onClick={() => onPick(t.tab)}
            className="text-left glass-strong rounded-xl p-6 border border-white/10 hover:border-white/30 transition cursor-pointer group hover-scale"
            style={{ boxShadow: `0 0 30px hsl(${t.color} / 0.15)` }}>
            <div className="h-12 w-12 rounded-lg flex items-center justify-center mb-4 transition group-hover:scale-110"
              style={{ background: `hsl(${t.color} / 0.15)`, boxShadow: `0 0 20px hsl(${t.color} / 0.4)` }}>
              <Icon className="h-6 w-6" style={{ color: `hsl(${t.color})` }} />
            </div>
            <h3 className="font-pixel text-[12px] text-white mb-2">{t.title}</h3>
            <p className="text-sm text-white/55">{t.desc}</p>
          </button>
        );
      })}
    </div>
  );
};

/* -------------- TICKETS -------------- */
interface TicketRow {
  id: string; user_id: string; subject: string; message: string;
  status: string; admin_reply: string | null; created_at: string;
}
const TicketsPanel = () => {
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [replies, setReplies] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    const { data } = await (supabase.from("support_tickets" as never) as any)
      .select("*").order("created_at", { ascending: false });
    const list = (data ?? []) as TicketRow[];
    setTickets(list);
    const ids = [...new Set(list.map((t) => t.user_id))];
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id,username").in("id", ids);
      const map: Record<string, string> = {};
      profs?.forEach((p: any) => { map[p.id] = p.username; });
      setProfiles(map);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const ch = supabase.channel("admin-tickets")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, []);

  const reply = async (t: TicketRow) => {
    const txt = replies[t.id]?.trim();
    if (!txt) { toast.error("Antwort darf nicht leer sein."); return; }
    const { error } = await (supabase.from("support_tickets" as never) as any)
      .update({ admin_reply: txt, status: "answered", replied_at: new Date().toISOString() })
      .eq("id", t.id);
    if (error) toast.error("Fehler beim Antworten.");
    else { toast.success("Geantwortet."); setReplies((r) => ({ ...r, [t.id]: "" })); }
  };

  const close = async (t: TicketRow) => {
    await (supabase.from("support_tickets" as never) as any).update({ status: "closed" }).eq("id", t.id);
    toast.success("Geschlossen.");
  };

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-white/60" /></div>;
  if (tickets.length === 0) return <p className="text-center text-white/40 py-16 text-sm">Keine Tickets.</p>;

  return (
    <div className="space-y-3 animate-fade-up">
      {tickets.map((t) => (
        <div key={t.id} className="glass-strong rounded-xl p-5 border border-white/10">
          <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
            <div>
              <h3 className="font-pixel text-[12px] text-white">{t.subject}</h3>
              <p className="text-[10px] text-white/40 mt-0.5">von <b>{profiles[t.user_id] ?? "—"}</b> · {new Date(t.created_at).toLocaleString("de-DE")}</p>
            </div>
            <span className="font-pixel text-[9px] px-2 py-1 rounded"
              style={{ background: "hsl(var(--game-cyan) / 0.18)", color: "hsl(var(--game-cyan))" }}>
              {t.status.toUpperCase()}
            </span>
          </div>
          <p className="text-sm text-white/75 mb-3 whitespace-pre-wrap">{t.message}</p>
          {t.admin_reply && (
            <div className="mt-3 p-3 rounded-lg bg-white/5 border border-white/10">
              <p className="font-pixel text-[9px] mb-1" style={{ color: "hsl(var(--game-gold))" }}>DEINE ANTWORT</p>
              <p className="text-sm text-white/85 whitespace-pre-wrap">{t.admin_reply}</p>
            </div>
          )}
          {t.status !== "closed" && (
            <div className="mt-3 flex gap-2">
              <input value={replies[t.id] ?? ""} onChange={(e) => setReplies((r) => ({ ...r, [t.id]: e.target.value }))}
                placeholder={t.admin_reply ? "Neue Antwort…" : "Antwort schreiben…"}
                className="flex-1 px-3 py-2 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white text-sm" />
              <button onClick={() => reply(t)} className="font-pixel text-[10px] px-4 py-2 rounded-lg bg-white text-black hover:bg-white/90">SENDEN</button>
              <button onClick={() => close(t)} className="font-pixel text-[10px] px-4 py-2 rounded-lg border border-white/20 text-white/70 hover:bg-white/10">SCHLIESSEN</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

/* -------------- TRANSACTIONS -------------- */
interface TxRow { id: string; user_id: string; type: string; amount: number; status: string; note: string | null; created_at: string; }
const TransactionsPanel = () => {
  const [txs, setTxs] = useState<TxRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await (supabase.from("transactions" as never) as any)
      .select("*").order("created_at", { ascending: false }).limit(200);
    const list = (data ?? []) as TxRow[];
    setTxs(list);
    const ids = [...new Set(list.map((t) => t.user_id))];
    if (ids.length) {
      const { data: profs } = await supabase.from("profiles").select("id,username").in("id", ids);
      const map: Record<string, string> = {};
      profs?.forEach((p: any) => { map[p.id] = p.username; });
      setProfiles(map);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const ch = supabase.channel("admin-tx")
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions" }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, []);

  const setStatus = async (id: string, status: "approved" | "rejected") => {
    const { error } = await (supabase.from("transactions" as never) as any)
      .update({ status, processed_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error("Fehler.");
    else toast.success(status === "approved" ? "Genehmigt." : "Abgelehnt.");
  };

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-white/60" /></div>;
  if (txs.length === 0) return <p className="text-center text-white/40 py-16 text-sm">Keine Transaktionen.</p>;

  return (
    <div className="glass-strong rounded-2xl border border-white/10 overflow-hidden animate-fade-up">
      <table className="w-full text-sm">
        <thead className="bg-white/5">
          <tr className="text-left font-pixel text-[10px] text-white/60">
            <th className="px-4 py-3">Spieler</th>
            <th className="px-4 py-3">Typ</th>
            <th className="px-4 py-3 text-right">Betrag</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Datum</th>
            <th className="px-4 py-3 text-right">Aktion</th>
          </tr>
        </thead>
        <tbody>
          {txs.map((t) => (
            <tr key={t.id} className="border-t border-white/5">
              <td className="px-4 py-3 text-white/85">{profiles[t.user_id] ?? "—"}</td>
              <td className="px-4 py-3 text-white/70">{t.type}</td>
              <td className="px-4 py-3 text-right font-mono" style={{ color: t.amount >= 0 ? "hsl(var(--game-green))" : "hsl(var(--game-red))" }}>
                {t.amount > 0 ? "+" : ""}{t.amount}
              </td>
              <td className="px-4 py-3">
                <span className="font-pixel text-[9px] px-2 py-1 rounded"
                  style={{
                    background: t.status === "approved" ? "hsl(var(--game-green) / 0.2)" : t.status === "rejected" ? "hsl(var(--game-red) / 0.2)" : "hsl(var(--game-gold) / 0.2)",
                    color: t.status === "approved" ? "hsl(var(--game-green))" : t.status === "rejected" ? "hsl(var(--game-red))" : "hsl(var(--game-gold))",
                  }}>
                  {t.status.toUpperCase()}
                </span>
              </td>
              <td className="px-4 py-3 text-white/50 text-xs">{new Date(t.created_at).toLocaleString("de-DE")}</td>
              <td className="px-4 py-3 text-right">
                {t.status === "pending" && (
                  <div className="flex gap-1 justify-end">
                    <button onClick={() => setStatus(t.id, "approved")} className="px-2 py-1 rounded text-[10px] font-pixel bg-green-500/20 text-green-300 hover:bg-green-500/30">✓</button>
                    <button onClick={() => setStatus(t.id, "rejected")} className="px-2 py-1 rounded text-[10px] font-pixel bg-red-500/20 text-red-300 hover:bg-red-500/30">✕</button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/* -------------- NEWS -------------- */
interface NewsRow { id: string; title: string; body: string; pinned: boolean; created_at: string; }
const NewsPanel = ({ userId }: { userId: string }) => {
  const [news, setNews] = useState<NewsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data } = await (supabase.from("news_posts" as never) as any)
      .select("*").order("pinned", { ascending: false }).order("created_at", { ascending: false });
    setNews((data ?? []) as NewsRow[]);
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const create = async () => {
    if (!title.trim() || !body.trim()) { toast.error("Titel & Body Pflicht."); return; }
    const { error } = await (supabase.from("news_posts" as never) as any).insert({
      title: title.trim(), body: body.trim(), pinned, author_id: userId,
    });
    if (error) toast.error("Fehler.");
    else { toast.success("Veröffentlicht!"); setTitle(""); setBody(""); setPinned(false); void load(); }
  };

  const togglePin = async (n: NewsRow) => {
    await (supabase.from("news_posts" as never) as any).update({ pinned: !n.pinned }).eq("id", n.id);
    void load();
  };

  const remove = async (n: NewsRow) => {
    if (!confirm(`"${n.title}" löschen?`)) return;
    await (supabase.from("news_posts" as never) as any).delete().eq("id", n.id);
    void load();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="glass-strong rounded-2xl p-6 border border-white/10">
        <h3 className="font-pixel text-[12px] text-white mb-4 flex items-center gap-2"><Plus className="h-4 w-4" /> NEUE NEWS</h3>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titel"
          className="w-full mb-3 px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white" />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Inhalt…" rows={4}
          className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white text-sm resize-y" />
        <div className="flex items-center gap-3 mt-3">
          <label className="flex items-center gap-2 text-sm text-white/70 cursor-pointer">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="accent-yellow-400" />
            Anpinnen
          </label>
          <button onClick={create}
            className="ml-auto font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.3)]">
            VERÖFFENTLICHEN
          </button>
        </div>
      </div>

      <div className="glass-strong rounded-2xl p-6 border border-white/10">
        <h3 className="font-pixel text-[12px] text-white mb-4">ALLE NEWS ({news.length})</h3>
        {loading ? <Loader2 className="h-6 w-6 animate-spin text-white/60 mx-auto" /> : news.length === 0 ? (
          <p className="text-center text-white/40 py-8 text-sm">Noch keine News.</p>
        ) : (
          <div className="space-y-3">
            {news.map((n) => (
              <div key={n.id} className="p-4 rounded-lg bg-white/5 border border-white/10">
                <div className="flex items-center justify-between mb-2 gap-2">
                  <h4 className="font-pixel text-[11px] text-white flex items-center gap-2">
                    {n.pinned && <Pin className="h-3 w-3" style={{ color: "hsl(var(--game-gold))" }} />}
                    {n.title}
                  </h4>
                  <div className="flex gap-1">
                    <button onClick={() => togglePin(n)} className="h-8 w-8 rounded-md flex items-center justify-center bg-white/5 hover:bg-white/10 text-white/70">
                      <Pin className="h-3.5 w-3.5" style={{ color: n.pinned ? "hsl(var(--game-gold))" : undefined }} />
                    </button>
                    <button onClick={() => remove(n)} className="h-8 w-8 rounded-md flex items-center justify-center bg-white/5 hover:bg-red-500/20 text-white/70 hover:text-red-400">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-sm text-white/70 whitespace-pre-wrap">{n.body}</p>
                <p className="text-[10px] text-white/30 mt-2">{new Date(n.created_at).toLocaleString("de-DE")}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------- SETTINGS -------------- */
const SettingsPanel = ({ userId }: { userId: string }) => {
  const [maintEnabled, setMaintEnabled] = useState(false);
  const [maintMsg, setMaintMsg] = useState("");
  const [siteTitle, setSiteTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data } = await (supabase.from("app_settings" as never) as any).select("*");
      const m = data?.find((r: any) => r.key === "maintenance");
      const t = data?.find((r: any) => r.key === "site_title");
      if (m?.value) { setMaintEnabled(!!m.value.enabled); setMaintMsg(String(m.value.message ?? "")); }
      if (t?.value) setSiteTitle(String(t.value));
      setLoading(false);
    };
    void load();
  }, []);

  const save = async () => {
    setSaving(true);
    const { error } = await (supabase.from("app_settings" as never) as any).upsert([
      { key: "maintenance", value: { enabled: maintEnabled, message: maintMsg }, updated_by: userId, updated_at: new Date().toISOString() },
      { key: "site_title", value: siteTitle, updated_by: userId, updated_at: new Date().toISOString() },
    ]);
    setSaving(false);
    if (error) toast.error("Speichern fehlgeschlagen.");
    else toast.success("Gespeichert.");
  };

  if (loading) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-white/60" /></div>;

  return (
    <div className="space-y-6 animate-fade-up max-w-xl mx-auto">
      <div className="glass-strong rounded-2xl p-6 border border-white/10">
        <h3 className="font-pixel text-[12px] text-white mb-4 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" style={{ color: "hsl(var(--game-red))" }} /> WARTUNGSMODUS
        </h3>
        <label className="flex items-center gap-3 cursor-pointer mb-3">
          <input type="checkbox" checked={maintEnabled} onChange={(e) => setMaintEnabled(e.target.checked)} className="h-5 w-5 accent-red-500" />
          <span className="text-white">Aktivieren — zeigt rotes Banner für alle Besucher</span>
        </label>
        <input value={maintMsg} onChange={(e) => setMaintMsg(e.target.value)} placeholder="Nachricht im Banner"
          className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white" />
      </div>

      <div className="glass-strong rounded-2xl p-6 border border-white/10">
        <h3 className="font-pixel text-[12px] text-white mb-4">SITE-TITEL</h3>
        <input value={siteTitle} onChange={(e) => setSiteTitle(e.target.value)} placeholder="z.B. WH1TE GAMES"
          className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white" />
      </div>

      <button onClick={save} disabled={saving}
        className="w-full font-pixel text-[10px] px-5 py-4 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.3)] disabled:opacity-40">
        {saving ? <Loader2 className="h-4 w-4 animate-spin mx-auto" /> : "💾 SPEICHERN"}
      </button>
    </div>
  );
};

/* -------------- CREATOR CODES (existing) -------------- */
interface CreatorCode {
  id: string; code: string; display_name: string; active: boolean; fee_share: number;
  owner_user_id: string | null; created_at: string;
}
const CreatorCodesPanel = () => {
  const [codes, setCodes] = useState<CreatorCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [creatorIgn, setCreatorIgn] = useState("");
  const [creating, setCreating] = useState(false);

  async function load() {
    setLoading(true);
    const { data } = await (supabase.from("creator_codes" as never) as any).select("*").order("created_at", { ascending: false });
    if (data) setCodes(data as CreatorCode[]);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  async function createCode() {
    if (!code.trim() || !displayName.trim() || !creatorIgn.trim()) { toast.error("Alle Felder ausfüllen."); return; }
    setCreating(true);
    try {
      const ign = creatorIgn.trim().toLowerCase();
      const { data: prof } = await supabase.from("profiles").select("id").eq("minecraft_ign", ign).maybeSingle();
      if (!prof) { toast.error(`IGN "${ign}" nicht gefunden. Spieler muss sich erst einloggen.`); return; }
      const { error } = await (supabase.from("creator_codes" as never) as any).insert({
        code: code.trim().toUpperCase(),
        display_name: displayName.trim(),
        owner_user_id: prof.id,
        active: true,
        fee_share: 0.005,
      });
      if (error) toast.error(error.message?.includes("duplicate") ? "Code existiert schon." : "Fehler.");
      else { toast.success("Erstellt!"); setCode(""); setDisplayName(""); setCreatorIgn(""); void load(); }
    } finally { setCreating(false); }
  }

  async function toggleActive(c: CreatorCode) {
    await (supabase.from("creator_codes" as never) as any).update({ active: !c.active }).eq("id", c.id);
    void load();
  }

  async function remove(c: CreatorCode) {
    if (!confirm(`Code "${c.code}" löschen?`)) return;
    await (supabase.from("creator_codes" as never) as any).delete().eq("id", c.id);
    void load();
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="glass-strong rounded-2xl p-6 border border-white/10">
        <h3 className="font-pixel text-[12px] text-white mb-4 flex items-center gap-2"><Plus className="h-4 w-4" /> NEUER CODE</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <input value={creatorIgn} onChange={(e) => setCreatorIgn(e.target.value)} placeholder="IGN (z.B. wh1tegames)"
            className="font-pixel text-[11px] px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none placeholder:text-white/30" />
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Anzeigename"
            className="font-pixel text-[11px] px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none placeholder:text-white/30" />
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CODE"
            className="font-pixel text-[11px] px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none placeholder:text-white/30" />
        </div>
        <button onClick={createCode} disabled={creating}
          className="mt-4 font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black hover:bg-white/90 transition disabled:opacity-40 shadow-[0_0_22px_rgba(255,255,255,0.3)]">
          {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "ERSTELLEN"}
        </button>
      </div>

      <div className="glass-strong rounded-2xl p-6 border border-white/10">
        <h3 className="font-pixel text-[12px] text-white mb-4">ALLE CODES ({codes.length})</h3>
        {loading ? <Loader2 className="h-6 w-6 animate-spin text-white/60 mx-auto" /> : codes.length === 0 ? (
          <p className="text-center text-white/40 py-8 text-sm">Noch keine Creator Codes.</p>
        ) : (
          <div className="space-y-2">
            {codes.map((c) => (
              <div key={c.id} className="flex items-center gap-3 p-3 rounded-lg bg-white/5 border border-white/10">
                <div className="flex-1">
                  <code className="font-pixel text-[12px]" style={{ color: "hsl(var(--game-cyan))" }}>{c.code}</code>
                  <span className="text-[10px] text-white/40 mx-2">→</span>
                  <span className="text-sm text-white">{c.display_name}</span>
                  {!c.active && <span className="ml-2 font-pixel text-[9px] px-2 py-0.5 rounded bg-red-500/20 text-red-300">INAKTIV</span>}
                </div>
                <button onClick={() => toggleActive(c)} className="h-9 w-9 rounded-md flex items-center justify-center bg-white/5 hover:bg-white/10">
                  <Power className="h-4 w-4" style={{ color: c.active ? "hsl(var(--game-green))" : undefined }} />
                </button>
                <button onClick={() => remove(c)} className="h-9 w-9 rounded-md flex items-center justify-center bg-white/5 hover:bg-red-500/20 text-white/70 hover:text-red-400">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
