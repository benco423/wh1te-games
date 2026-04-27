import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TutorialProvider } from "@/components/tutorial/TutorialContext";
import Index from "./pages/Index.tsx";
import NotFound from "./pages/NotFound.tsx";
import AdminPage from "./pages/Admin.tsx";
import DashboardPage from "./pages/Dashboard.tsx";
import LeaderboardPage from "./pages/Leaderboard.tsx";
import SupportPage from "./pages/Support.tsx";
import PlayTicTacToe from "./pages/PlayTicTacToe.tsx";
import PlayReplika from "./pages/PlayReplika.tsx";
import LobbiesPage from "./pages/Lobbies.tsx";
import PlayGame from "./pages/PlayGame.tsx";

import CreatorsPage from "./pages/Creators.tsx";
import WalletPage from "./pages/Wallet.tsx";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <TutorialProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/wallet" element={<WalletPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/creators" element={<CreatorsPage />} />
            
            <Route path="/lobbies/:game" element={<LobbiesPage />} />
            <Route path="/play/tictactoe" element={<PlayTicTacToe />} />
            <Route path="/play/tictactoe/:matchId" element={<PlayTicTacToe />} />
            <Route path="/play/replika/:lobbyId" element={<PlayReplika />} />
            <Route path="/play/:game/:lobbyId" element={<PlayGame />} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TutorialProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
