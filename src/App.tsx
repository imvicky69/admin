import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { WorkspaceProvider } from '@/context/WorkspaceContext';

import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import Testers from './pages/Testers';
import Pipeline from './pages/Pipeline';
import Tasks from './pages/Tasks';
import Settings from './pages/Settings';
import Wallpapers from './pages/Wallpapers';
import AppConfigs from './pages/AppConfigs';
import Notifications from './pages/Notifications';
import AuthPage from './pages/Auth';

function Layout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function App() {
  return (
    <WorkspaceProvider>
      <Router>
        <Routes>
          {/* Standalone Auth Routes (Upwork Style) */}
          <Route path="/login" element={<AuthPage initialMode="login" />} />
          <Route path="/signup" element={<AuthPage initialMode="signup" />} />

          {/* Main App Workspace */}
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="leads" element={<Leads />} />
            <Route path="testers" element={<Testers />} />
            <Route path="pipeline" element={<Pipeline />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="wallpapers" element={<Wallpapers />} />
            <Route path="apps" element={<AppConfigs />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Routes>
      </Router>
    </WorkspaceProvider>
  );
}

export default App;
