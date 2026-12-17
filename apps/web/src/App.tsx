import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CustomerPrintPage } from './pages/CustomerPrintPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboardLayout } from './pages/AdminDashboardLayout';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { AdminJobsPage } from './pages/AdminJobsPage';
import { AdminPrintersPage } from './pages/AdminPrintersPage';
import { AdminPricingPage } from './pages/AdminPricingPage';
import { AdminQrPage } from './pages/AdminQrPage';
import { AdminReportsPage } from './pages/AdminReportsPage';
import { QrStartPage } from './pages/QrStartPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<QrStartPage />} />
        <Route path="/upload" element={<CustomerPrintPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin" element={<AdminDashboardLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="jobs" element={<AdminJobsPage />} />
          <Route path="printers" element={<AdminPrintersPage />} />
          <Route path="pricing" element={<AdminPricingPage />} />
          <Route path="qr" element={<AdminQrPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
