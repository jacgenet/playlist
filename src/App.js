import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Login from './components/Login';
import Homepage from './components/Homepage';
import Dashboard from './components/Dashboard';
import Calendar from './components/Calendar';
import PlaylistEditor from './components/PlaylistEditor';
import PublicPlaylist from './components/PublicPlaylist';
import Layout from './components/Layout';
import FolderSync from './components/FolderSync';
import Team from './components/Team';
import { AboutPage, NewsletterPage } from './components/rider/InfoPages';
import { SongPage, ArtistPage } from './components/rider/LibraryPages';

function Spinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
    </div>
  );
}

// Admin-only pages. Riders never need to sign in; only admins managing
// playlists are sent to the login page.
function AdminRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Spinner />;
  return isAuthenticated ? <Layout>{children}</Layout> : <Navigate to="/login" replace />;
}

// If an admin is already signed in, skip the login form.
function LoginRoute() {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <Spinner />;
  return isAuthenticated ? <Navigate to="/admin" replace /> : <Login />;
}

// Old admin links (/playlist/:id, /calendar) moved under /admin.
function RedirectPlaylist() {
  const { id } = useParams();
  return <Navigate to={`/admin/playlist/${id}`} replace />;
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="App">
          <Routes>
            {/* Public: no login needed */}
            <Route path="/" element={<Homepage />} />
            <Route path="/public/playlist/:id" element={<PublicPlaylist />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/newsletter" element={<NewsletterPage />} />
            <Route path="/songs/:slug" element={<SongPage />} />
            <Route path="/artists/:slug" element={<ArtistPage />} />
            <Route path="/home" element={<Navigate to="/" replace />} />

            {/* Admin sign in */}
            <Route path="/login" element={<LoginRoute />} />
            <Route path="/admin/login" element={<Navigate to="/login" replace />} />

            {/* Admin: login required */}
            <Route path="/admin" element={<AdminRoute><Dashboard /></AdminRoute>} />
            <Route path="/admin/calendar" element={<AdminRoute><Calendar /></AdminRoute>} />
            <Route path="/admin/playlist/new" element={<AdminRoute><PlaylistEditor /></AdminRoute>} />
            <Route path="/admin/playlist/:id" element={<AdminRoute><PlaylistEditor /></AdminRoute>} />
            <Route path="/admin/folder-sync" element={<AdminRoute><FolderSync /></AdminRoute>} />
            <Route path="/admin/team" element={<AdminRoute><Team /></AdminRoute>} />

            {/* Old admin paths */}
            <Route path="/calendar" element={<Navigate to="/admin/calendar" replace />} />
            <Route path="/playlist/new" element={<Navigate to="/admin/playlist/new" replace />} />
            <Route path="/playlist/:id" element={<RedirectPlaylist />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
