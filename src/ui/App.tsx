import { lazy, Suspense } from "react";
import { List } from "@phosphor-icons/react";
import { NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { unavailable } from "./ScreenUnavailable";
import { AccountMenu } from "./components/AccountMenu";
import { HomePage } from "./pages/HomePage";
import { LeaderboardPage } from "./pages/LeaderboardPage";
import { MatchesPage } from "./pages/MatchesPage";

// Keep simulation and multiplayer code off the menu's critical path.
const GamePage = lazy(() => import("./pages/GamePage").then(page => ({default:page.GamePage})).catch(unavailable));
const LivePage = lazy(() => import("./pages/LivePage").then(page => ({default:page.LivePage})).catch(unavailable));
const ReplayPage = lazy(() => import("./pages/ReplayPage").then(page => ({default:page.ReplayPage})).catch(unavailable));
const OnlineStartPage = lazy(() => import("./pages/OnlinePage").then(page => ({default:page.OnlineStartPage})).catch(unavailable));
const SharedFlightPage = lazy(() => import("./pages/SharedFlightPage").then(page => ({default:page.SharedFlightPage})).catch(unavailable));
const OnlineRoomPage = lazy(() => import("./pages/OnlinePage").then(page => ({default:page.OnlineRoomPage})).catch(unavailable));

const pages = [
  ["/", "Hangar"], ["/leaderboard", "Leaderboard"], ["/matches", "Replays"], ["/lab", "Lab"],
] as const;

export function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const home = location.pathname === "/";
  // In flight the screen belongs to the HUD; the pause menu is the way out.
  const inFlight = location.pathname === "/fly" || location.pathname.startsWith("/online") || location.pathname.startsWith("/together");

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {inFlight ? null : (
        <header className={`topbar${home ? " topbar-home" : ""}`}>
          <NavLink to="/" className="brand" aria-label="Dogfight, home">
            Dogfight
          </NavLink>
          <nav className="nav" aria-label="Main">
            {pages.map(([url,name]) => <NavLink key={url} to={url} end>{name}</NavLink>)}
            <label>
              <List size={23} aria-hidden/>
              <select aria-label="Navigation" value={location.pathname}
                onChange={e=>navigate(e.target.value)}>
                {location.pathname.startsWith("/replay") && <option disabled value={location.pathname}>Watching replay</option>}
                {pages.map(([url,name]) => <option key={url} value={url}>{name}</option>)}
              </select>
            </label>
          </nav>
          <AccountMenu />
        </header>
      )}

      <div id="main" tabIndex={-1} className="route">
        <Suspense fallback={<div className="route-loading" role="status">Loading…</div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/fly" element={<GamePage />} />
            <Route path="/online" element={<OnlineStartPage />} />
            <Route path="/online/:code" element={<OnlineRoomPage />} />
            <Route path="/together/:code" element={<SharedFlightPage />} />
            <Route path="/lab" element={<LivePage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/matches" element={<MatchesPage />} />
            <Route path="/replay" element={<ReplayPage />} />
            <Route path="/replay/:id" element={<ReplayPage />} />
          </Routes>
        </Suspense>
      </div>
    </>
  );
}
