import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { LandingPage } from './pages/LandingPage';
import { PlanTripPage } from './pages/PlanTripPage';
import { RiskResultPage } from './pages/RiskResultPage';
import { StormMapPage } from './pages/StormMapPage';
import { AuthPage } from './pages/AuthPage';
import { Module3Page } from './pages/Module3Page';
import { TeamModulesPage } from './pages/TeamModulesPage';

function AppShell() {
  const location = useLocation();

  return (
    <AuthProvider>
      {location.pathname !== '/team-modules' && <Navbar />}
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/plan" element={<PlanTripPage />} />
        <Route path="/risk" element={<RiskResultPage />} />
        <Route path="/map" element={<StormMapPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/module3" element={<Module3Page />} />
        <Route path="/team-modules" element={<TeamModulesPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;
