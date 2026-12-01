import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// Ephemeral fallback JWT secret in memory when JWT_SECRET is not provided in env
const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');

function cleanEnv(val: string | undefined, fallback = ''): string {
  if (!val) return fallback;
  const trimmed = val.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  return trimmed || fallback;
}

export const env = {
  NODE_ENV: cleanEnv(process.env.NODE_ENV, 'development'),
  PORT: Number(cleanEnv(process.env.PORT, '3000')) || 3000,
  MONGODB_URI: cleanEnv(process.env.MONGODB_URI),
  JWT_SECRET: cleanEnv(process.env.JWT_SECRET, ephemeralJwtSecret),
  JWT_EXPIRES_IN: '7d',
  APP_URL: cleanEnv(process.env.APP_URL, 'http://localhost:3000'),
  CORS_ORIGIN: cleanEnv(process.env.CORS_ORIGIN),
  WHATSAPP_ACCESS_TOKEN: cleanEnv(process.env.WHATSAPP_ACCESS_TOKEN),
  WHATSAPP_PHONE_NUMBER_ID: cleanEnv(process.env.WHATSAPP_PHONE_NUMBER_ID),
  WHATSAPP_BUSINESS_ACCOUNT_ID: cleanEnv(process.env.WHATSAPP_BUSINESS_ACCOUNT_ID),
  WHATSAPP_APP_ID: cleanEnv(process.env.WHATSAPP_APP_ID),
  WHATSAPP_APP_SECRET: cleanEnv(process.env.WHATSAPP_APP_SECRET),
  WHATSAPP_VERIFY_TOKEN: cleanEnv(process.env.WHATSAPP_VERIFY_TOKEN),
  WHATSAPP_TEMPLATE_NAME: cleanEnv(process.env.WHATSAPP_TEMPLATE_NAME, 'payment_reminder_udhaar'),
  WHATSAPP_TEMPLATE_LANGUAGE: cleanEnv(process.env.WHATSAPP_TEMPLATE_LANGUAGE, 'en'),
};
