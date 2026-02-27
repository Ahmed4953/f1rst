import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Ticker from './components/Ticker';
import About from './components/About';
import Services from './components/Services';
import TechnicalAnatomy from './components/TechnicalAnatomy';
import Gallery from './components/Gallery';
import Reviews from './components/Reviews';
import Location from './components/Location';
import Booking from './components/Booking';
import Admin from './src/pages/Admin';
import { LanguageProvider } from './context/LanguageContext';

const AppContent: React.FC = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const location = useLocation();
  const isAdmin = location.pathname === '/admin';

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-black text-white selection:bg-zinc-700 selection:text-white">
      {!isAdmin && <Navbar isScrolled={isScrolled} />}
      <Routes>
        <Route
          path="/"
          element={
            <main>
              <Hero />
              <Ticker />
              <About />
              <Services />
              <TechnicalAnatomy />
              <Gallery />
              <Reviews />
              <Location />
            </main>
          }
        />
        <Route path="/book" element={<Booking />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
};

const App: React.FC = () => {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
};

export default App;
