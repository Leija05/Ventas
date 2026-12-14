import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Receipt,
  Store,
  UtensilsCrossed,
  BarChart3,
  ScanLine,
  Plus,
  ShoppingBag,
  Sun,
  Moon,
  Settings,
  Wallet,
  LogOut,
  Sparkles
} from 'lucide-react';
import { BackendStatusBanner } from './BackendStatusBanner';
import { Button } from '../ui/Button';
import { useBusiness } from '../../context/BusinessContext';
import { BusinessSettingsModal } from './BusinessSettingsModal';

interface NavbarProps {
  activeTab: 'dashboard' | 'orders' | 'expenses' | 'cookies' | 'analytics';
  onTabChange: (tab: 'dashboard' | 'orders' | 'expenses' | 'cookies' | 'analytics') => void;
  isBackendOnline: boolean;
  isMockMode: boolean;
  onToggleMockMode: () => void;
  onRefreshBackend: () => void;
  onOpenNewExpense: () => void;
  onOpenScanner: () => void;
  onOpenCashRegister: () => void;
  onOpenSalesLanding: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  isBackendOnline,
  isMockMode,
  onToggleMockMode,
  onRefreshBackend,
  onOpenNewExpense,
  onOpenScanner,
  onOpenCashRegister,
  onOpenSalesLanding,
  theme,
  onToggleTheme
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const { business, currentUser, logout } = useBusiness();
  const role = currentUser?.role || 'admin';

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 25) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header className={`nav-island-wrapper ${isScrolled ? 'scrolled' : 'at-top'}`}>
      <nav className="nav-island">
        {/* Brand logo & title */}
        <div className="nav-brand" onClick={() => onTabChange(role === 'kitchen' ? 'orders' : 'dashboard')}>
          <div className="brand-icon-wrapper">
            {business.logo ? <img src={business.logo} alt="" style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }} /> : <Store size={20} />}
          </div>
          <div className="brand-title">
            {business.name} <span className="brand-badge">{business.slogan}</span>
          </div>
        </div>

        {/* Role-aware navigation tabs */}
        <div className="nav-tabs">
          {role !== 'kitchen' && (
            <button
              className={`nav-tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => onTabChange('dashboard')}
              title="Resumen general de tu negocio"
            >
              <LayoutDashboard size={16} />
              <span>Resumen</span>
            </button>
          )}
          <button
            className={`nav-tab-btn ${activeTab === 'orders' ? 'active' : ''}`}
            onClick={() => onTabChange('orders')}
            title="Pedidos de clientes y preparación"
          >
            <ShoppingBag size={16} />
            <span>Pedidos</span>
          </button>
          {role !== 'kitchen' && (
            <button
              className={`nav-tab-btn ${activeTab === 'expenses' ? 'active' : ''}`}
              onClick={() => onTabChange('expenses')}
              title="Registro de compras y gastos"
            >
              <Receipt size={16} />
              <span>Gastos</span>
            </button>
          )}
          <button
            className={`nav-tab-btn ${activeTab === 'cookies' ? 'active' : ''}`}
            onClick={() => onTabChange('cookies')}
            title="Tus productos e inventario de insumos"
          >
            <UtensilsCrossed size={16} />
            <span>Catálogo & Almacén</span>
          </button>
          {role === 'admin' && (
            <button
              className={`nav-tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
              onClick={() => onTabChange('analytics')}
              title="Gráficas y ganancias"
            >
              <BarChart3 size={16} />
              <span>Reportes</span>
            </button>
          )}
        </div>

        {/* Action pills & status */}
        <div className="nav-actions">
          <BackendStatusBanner
            isMockMode={isMockMode}
            isOnline={isBackendOnline}
            onToggleMockMode={onToggleMockMode}
            onRefresh={onRefreshBackend}
          />

          <button
            className="theme-toggle-btn"
            onClick={onOpenSalesLanding}
            title="Vista comercial: qué ofrece MiPuesto y planes"
            aria-label="Ver planes y beneficios"
          >
            <Sparkles size={16} />
          </button>

          <button
            className="theme-toggle-btn"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            aria-label="Cambiar tema de color"
          >
            {theme === 'dark' ? <Sun size={17} color="#FDE047" /> : <Moon size={17} />}
          </button>

          {role === 'admin' && (
            <button className="theme-toggle-btn" onClick={() => setIsSettingsOpen(true)} title="Mi negocio y equipo" aria-label="Datos de mi negocio">
              <Settings size={17} />
            </button>
          )}

          {role !== 'kitchen' && (
            <>
              <Button
                variant="secondary"
                icon={<Wallet size={15} />}
                onClick={onOpenCashRegister}
                style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
              >
                Caja
              </Button>

              <Button
                variant="secondary"
                icon={<ScanLine size={15} />}
                onClick={onOpenScanner}
                style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
              >
                Escanear
              </Button>

              <Button
                variant="primary"
                icon={<Plus size={15} />}
                onClick={onOpenNewExpense}
                style={{ padding: '0.45rem 0.9rem', fontSize: '0.8rem' }}
              >
                Gasto
              </Button>
            </>
          )}

          {currentUser && (
            <button
              className="theme-toggle-btn"
              onClick={logout}
              title={`Cerrar sesión (${currentUser.full_name} · ${currentUser.role})`}
              aria-label="Cerrar sesión"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </nav>
      <BusinessSettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </header>
  );
};
