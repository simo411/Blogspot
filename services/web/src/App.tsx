import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { GuestOnly, ProtectedRoute } from './components/ProtectedRoute';
import Feed from './pages/Feed';
import Landing from './pages/Landing';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';

// Less-visited pages load on demand to keep the first download small.
const Article = lazy(() => import('./pages/Article'));
const Write = lazy(() => import('./pages/Write'));
const Profile = lazy(() => import('./pages/Profile'));

export default function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route element={<GuestOnly />}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
        {/* The emailed link: works whether or not someone is logged in. */}
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/home" element={<Feed />} />
            <Route path="/blogs/:id" element={<Article />} />
            <Route path="/write" element={<Write />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
        </Route>
        {/* v1 URL */}
        <Route path="/create" element={<Navigate to="/write" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
