import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';

export interface ShopSettings {
  shopName: string;
  tagline: string;
  logoUrl?: string;
  address: string;
  contactNumber: string;
  email: string;
  gstin: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  currency: string;
  defaultTaxPercent: number;
  allowNegativeStock: boolean;
  lowStockDefaultThreshold: number;
  paymentMethods: string[];
  whatsapp: {
    enabled: boolean;
    configured: boolean;
    hasAccessToken: boolean;
    hasAppSecret: boolean;
    phoneNumberId: string;
    businessAccountId: string;
    appId: string;
    verifyToken: string;
    templateName: string;
    templateLanguage: string;
    autoRemindersEnabled: boolean;
    firstReminderDaysAfterDue: number;
    secondReminderDaysAfterFirst: number;
    thirdReminderDaysAfterSecond: number;
  };
}

interface SettingsContextValue {
  settings: ShopSettings | null;
  unreadNotifications: number;
  refreshSettings: () => Promise<void>;
  refreshNotificationCount: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<ShopSettings | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshSettings = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.get('/settings');
      setSettings(res.data.data);
    } catch {
      // ignore
    }
  }, [user]);

  const refreshNotificationCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.get('/notifications');
      setUnreadNotifications(res.data.data?.unreadCount || 0);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshSettings();
      refreshNotificationCount();
    } else {
      setSettings(null);
      setUnreadNotifications(0);
    }
  }, [user, refreshSettings, refreshNotificationCount]);

  return (
    <SettingsContext.Provider
      value={{ settings, unreadNotifications, refreshSettings, refreshNotificationCount }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
