import { useEffect, useRef } from "react";
import { SiteBackground } from "@/components/SiteBackground";
import { Navbar } from "@/components/Navbar";
import { Hero } from "@/components/Hero";
import { GamesSection } from "@/components/GamesSection";
import { NewsSection, HelpSection, Footer } from "@/components/Sections";
import { AuthModal } from "@/components/AuthModal";
import { Tutorial } from "@/components/tutorial/Tutorial";
import { useTutorial } from "@/components/tutorial/TutorialContext";
import { MaintenanceBanner } from "@/components/MaintenanceBanner";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useState } from "react";

const Index = () => {
  const [loginOpen, setLoginOpen] = useState(false);
  const { user, profile, isAdmin, signOut } = useAuth();
  const { active: tutorialActive, start: startTutorial, finish: finishTutorial } = useTutorial();
  const prevUserId = useRef<string | null>(null);

  // Track visit ONCE per session
  useEffect(() => {
    const tracked = sessionStorage.getItem("wh1te_visit_tracked");
    if (tracked) return;
    sessionStorage.setItem("wh1te_visit_tracked", "1");
    void supabase
      .from("site_visitors" as never)
      .insert({ path: window.location.pathname } as never);
  }, []);

  useEffect(() => {
    if (user && profile && user.id !== prevUserId.current) {
      prevUserId.current = user.id;
      setLoginOpen(false);
      const key = `tutorial_done_${profile.minecraft_ign || user.id}`;
      if (!localStorage.getItem(key)) {
        // Slight delay so the login modal closes cleanly first
        const t = setTimeout(() => startTutorial(), 600);
        return () => clearTimeout(t);
      }
    }
    if (!user) prevUserId.current = null;
  }, [user, profile, startTutorial]);

  const onTutorialClose = () => {
    finishTutorial();
    if (profile) {
      const key = `tutorial_done_${profile.minecraft_ign || profile.id}`;
      localStorage.setItem(key, "1");
    }
  };

  return (
    <div className="relative min-h-screen">
      <SiteBackground />
      <MaintenanceBanner />
      <Navbar
        onLogin={() => setLoginOpen(true)}
        profile={profile}
        isAdmin={isAdmin}
        onSignOut={signOut}
      />
      <main className="relative z-10">
        <Hero onLogin={() => setLoginOpen(true)} />
        <GamesSection onLogin={() => setLoginOpen(true)} />
        <NewsSection />
        <HelpSection />
      </main>
      <Footer />
      <AuthModal open={loginOpen} onClose={() => setLoginOpen(false)} />
      {tutorialActive && profile && (
        <Tutorial profile={profile} onClose={onTutorialClose} />
      )}
    </div>
  );
};

export default Index;
