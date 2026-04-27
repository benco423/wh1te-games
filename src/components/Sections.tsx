const news = [
  {
    date: "24. APR",
    tag: "RELEASE",
    color: "hsl(var(--game-green))",
    title: "Bomben-Spiel ist live",
    body: "Unser neues PvP-Quiz mit Countdown ist ab sofort verfügbar. Beweise schnelle Reflexe und Wissen.",
  },
  {
    date: "21. APR",
    tag: "UPDATE",
    color: "hsl(var(--game-cyan))",
    title: "Neue Lobby-UI",
    body: "Schnellerer Match-Beitritt, Live-Vorschau der Gegner und animierte Player Heads.",
  },
  {
    date: "18. APR",
    tag: "EVENT",
    color: "hsl(var(--game-gold))",
    title: "Tägliche Challenges",
    body: "Erfülle täglich neue Aufgaben und sichere dir Bonus-Coins fürs Leaderboard.",
  },
];

export const NewsSection = () => (
  <section id="news" className="relative z-10 py-20">
    <div className="container mx-auto">
      <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-3">AKTUELL</p>
      <h2 className="font-pixel text-3xl sm:text-4xl text-glow mb-10">NEWS</h2>

      <div className="grid md:grid-cols-3 gap-5">
        {news.map((n, i) => (
          <article
            key={i}
            className="glass card-hover rounded-2xl p-6 animate-fade-up"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="flex items-center justify-between mb-4">
              <span className="font-pixel text-[9px] text-white/45">{n.date}</span>
              <span
                className="font-pixel text-[9px] px-2 py-1 rounded-full"
                style={{ color: n.color, background: `${n.color}1A`, border: `1px solid ${n.color}55` }}
              >
                {n.tag}
              </span>
            </div>
            <h3 className="font-pixel text-base mb-3 text-glow-sm">{n.title}</h3>
            <p className="text-sm text-white/65 leading-relaxed">{n.body}</p>
          </article>
        ))}
      </div>
    </div>
  </section>
);

export const HelpSection = () => (
  <section id="help" className="relative z-10 py-20">
    <div className="container mx-auto max-w-3xl text-center">
      <p className="font-pixel text-[10px] tracking-widest text-white/55 mb-3">SUPPORT</p>
      <h2 className="font-pixel text-3xl sm:text-4xl text-glow mb-6">HILFE</h2>
      <p className="text-white/65 mb-8 leading-relaxed">
        Du hast eine Frage zu einem Spiel, deinem Account oder einer Transaktion? Logge dich ein und stelle dein Ticket — unser Mod-Team antwortet live im Postfach.
      </p>
      <div className="glass rounded-2xl p-6 text-left">
        <p className="font-pixel text-[10px] text-white/55 mb-3">SO GEHT&apos;S</p>
        <ol className="space-y-3 text-sm text-white/80">
          <li><span className="font-pixel text-game-cyan mr-2">01</span> Mit Minecraft IGN anmelden</li>
          <li><span className="font-pixel text-game-cyan mr-2">02</span> Bot-Code in <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-white/10">/msg wh1tegames</code> auf hugosmp.net schicken</li>
          <li><span className="font-pixel text-game-cyan mr-2">03</span> Ticket im Hilfe-Bereich verfassen</li>
          <li><span className="font-pixel text-game-cyan mr-2">04</span> Live-Status: offen → in Bearbeitung → beantwortet</li>
        </ol>
      </div>
    </div>
  </section>
);

export const Footer = () => (
  <footer className="relative z-10 border-t border-white/10 py-10 mt-10">
    <div className="container mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/45">
      <span className="font-pixel text-[10px]">© WH1TE CLAN · HUGOSMP.NET</span>
      <span>Nicht offiziell mit Mojang/Microsoft verbunden.</span>
    </div>
  </footer>
);
