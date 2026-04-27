import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ArrowLeft, Plus, MessageSquare } from "lucide-react";
import { toast } from "sonner";

interface Ticket {
  id: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  created_at: string;
  replied_at: string | null;
}

export default function SupportPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await (supabase.from("support_tickets" as never) as any)
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    setTickets((data ?? []) as Ticket[]);
    setLoading(false);
  };

  useEffect(() => {
    if (!user) return;
    void load();
    const ch = supabase
      .channel(`tickets-self-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets", filter: `user_id=eq.${user.id}` },
        () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const submit = async () => {
    if (!user) return;
    if (!subject.trim() || !message.trim()) {
      toast.error("Betreff und Nachricht sind Pflicht.");
      return;
    }
    setCreating(true);
    const { error } = await (supabase.from("support_tickets" as never) as any).insert({
      user_id: user.id,
      subject: subject.trim(),
      message: message.trim(),
    });
    setCreating(false);
    if (error) {
      toast.error("Konnte Ticket nicht erstellen.");
      return;
    }
    toast.success("Ticket erstellt! Wir melden uns.");
    setSubject(""); setMessage(""); setShowForm(false);
    void load();
  };

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-white/60" /></div>;
  }

  if (!user || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-center px-6">
        <div>
          <h1 className="font-pixel text-lg text-glow-sm mb-3">🚫 NICHT EINGELOGGT</h1>
          <Link to="/" className="font-pixel text-[10px] px-4 py-3 rounded-lg bg-white text-black inline-block">← STARTSEITE</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative z-10 container mx-auto px-6 py-10 pt-24 max-w-3xl">
      <Link to="/" className="text-white/60 hover:text-white text-sm flex items-center gap-2 mb-8">
        <ArrowLeft className="h-4 w-4" /> Zurück
      </Link>

      <div className="text-center mb-8">
        <h1 className="font-pixel text-2xl md:text-3xl text-glow-sm mb-2">SUPPORT</h1>
        <p className="text-white/60">Stelle eine Frage oder melde ein Problem.</p>
      </div>

      {!showForm ? (
        <button onClick={() => setShowForm(true)}
          className="mb-6 font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black hover:bg-white/90 transition shadow-[0_0_22px_rgba(255,255,255,0.3)] flex items-center gap-2 mx-auto">
          <Plus className="h-4 w-4" /> NEUES TICKET
        </button>
      ) : (
        <div className="glass-strong rounded-2xl p-6 border border-white/10 mb-6">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120}
            placeholder="Betreff"
            className="w-full mb-3 px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white text-sm" />
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000}
            placeholder="Beschreibe dein Anliegen…" rows={5}
            className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/15 focus:border-white/60 focus:outline-none text-white text-sm resize-y" />
          <div className="flex gap-2 mt-3">
            <button onClick={submit} disabled={creating}
              className="font-pixel text-[10px] px-5 py-3 rounded-lg bg-white text-black hover:bg-white/90 transition disabled:opacity-40">
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "ABSENDEN"}
            </button>
            <button onClick={() => { setShowForm(false); setSubject(""); setMessage(""); }}
              className="font-pixel text-[10px] px-5 py-3 rounded-lg border border-white/20 text-white/80 hover:bg-white/10 transition">
              ABBRECHEN
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-white/60" /></div>
      ) : tickets.length === 0 ? (
        <div className="text-center py-16 text-white/40">
          <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p className="text-sm">Noch keine Tickets. Erstelle eins!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div key={t.id} className="glass-strong rounded-xl p-5 border border-white/10">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-pixel text-[12px] text-white">{t.subject}</h3>
                <StatusBadge status={t.status} />
              </div>
              <p className="text-sm text-white/70 mb-3 whitespace-pre-wrap">{t.message}</p>
              {t.admin_reply && (
                <div className="mt-3 pt-3 border-t border-white/10">
                  <p className="font-pixel text-[10px] mb-1" style={{ color: "hsl(var(--game-gold))" }}>👑 ADMIN ANTWORT</p>
                  <p className="text-sm text-white/85 whitespace-pre-wrap">{t.admin_reply}</p>
                </div>
              )}
              <p className="text-[10px] text-white/30 mt-3">{new Date(t.created_at).toLocaleString("de-DE")}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const StatusBadge = ({ status }: { status: string }) => {
  const map: Record<string, { label: string; color: string }> = {
    open: { label: "OFFEN", color: "var(--game-cyan)" },
    answered: { label: "BEANTWORTET", color: "var(--game-green)" },
    closed: { label: "GESCHLOSSEN", color: "var(--game-red)" },
  };
  const s = map[status] ?? map.open;
  return (
    <span className="font-pixel text-[9px] px-2 py-1 rounded"
      style={{ background: `hsl(${s.color} / 0.18)`, color: `hsl(${s.color})` }}>
      {s.label}
    </span>
  );
};
