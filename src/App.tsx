import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { DashboardPage } from './pages/DashboardPage';
import { CustomersPage } from './pages/CustomersPage';
import { CustomerProfilePage } from './pages/CustomerProfilePage';
import { SuppliersPage } from './pages/SuppliersPage';
import { ProductsPage } from './pages/ProductsPage';
import { InventoryPage } from './pages/InventoryPage';
import { SalesPage } from './pages/SalesPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { LedgerPage } from './pages/LedgerPage';
import { OverduePaymentsPage } from './pages/OverduePaymentsPage';
import { LabourPage } from './pages/LabourPage';
import { DeliveriesPage } from './pages/DeliveriesPage';
import { SitesPage } from './pages/SitesPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ReportsPage } from './pages/ReportsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SettingsProvider>
          <Toaster position="top-right" richColors closeButton />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="customers" element={<CustomersPage />} />
              <Route path="customers/:id" element={<CustomerProfilePage />} />
              <Route
                path="suppliers"
                element={
                  <ProtectedRoute roles={['owner', 'manager', 'accountant']}>
                    <SuppliersPage />
                  </ProtectedRoute>
                }
              />
              <Route path="products" element={<ProductsPage />} />
              <Route path="inventory" element={<InventoryPage />} />
              <Route path="sales" element={<SalesPage />} />
              <Route
                path="purchases"
                element={
                  <ProtectedRoute roles={['owner', 'manager', 'accountant']}>
                    <PurchasesPage />
                  </ProtectedRoute>
                }
              />
              <Route path="payments" element={<PaymentsPage />} />
              <Route path="ledger" element={<LedgerPage />} />
              <Route path="overdue" element={<OverduePaymentsPage />} />
              <Route
                path="labour"
                element={
                  <ProtectedRoute roles={['owner', 'manager', 'accountant']}>
                    <LabourPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="deliveries"
                element={
                  <ProtectedRoute roles={['owner', 'manager', 'billing_staff']}>
                    <DeliveriesPage />
                  </ProtectedRoute>
                }
              />
              <Route path="sites" element={<SitesPage />} />
              <Route
                path="expenses"
                element={
                  <ProtectedRoute roles={['owner', 'manager', 'accountant']}>
                    <ExpensesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="reports"
                element={
                  <ProtectedRoute roles={['owner', 'manager', 'accountant']}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </SettingsProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
