import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Landing from '../pages/Landing';
import Login from '../components/auth/Login';
import Signup from '../components/auth/Signup';
import Dashboard from '../pages/Dashboard';
import ProfileForm from '../pages/ProfileForm';
import ChatPage from '../pages/ChatPage';
import History from '../pages/History';
import pricing from '../pages/pricing';
import AuthCallback from '../pages/AuthCallback'; // Add this import
import Pricing from '../pages/pricing';

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/profile" element={<ProfileForm />} />
      <Route path="/chat/:chatType" element={<ChatPage />} />
      <Route path="/history" element={<History />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/auth/callback" element={<AuthCallback />} /> {/* Add this route */}
    </Routes>
  );
};

export default AppRoutes;