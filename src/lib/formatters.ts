import {CHURCH_CONFIG} from '@/src/config/church.config';

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateSpanish(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Sin fecha';
  // Evitar desfase de zona horaria cuando es YYYY-MM-DD
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  const date = dateOnlyMatch
    ? new Date(
        Number(dateOnlyMatch[1]),
        Number(dateOnlyMatch[2]) - 1,
        Number(dateOnlyMatch[3])
      )
    : new Date(isoDate);

  if (Number.isNaN(date.getTime())) return isoDate;

  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeSpanish(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return 'Sin fecha';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function cleanPhoneDigits(phone: string | null | undefined): string {
  if (!phone) return '';
  return phone.replace(/[^\d]/g, '');
}

export function buildWhatsAppUrl(phone: string | null | undefined): string | null {
  let digits = cleanPhoneDigits(phone);
  if (digits.length < 7) return null;

  const defaultCC = CHURCH_CONFIG.defaultPhoneCountryCode.replace(/[^\d]/g, '');
  if (defaultCC && digits.length <= 10 && !digits.startsWith(defaultCC)) {
    digits = `${defaultCC}${digits}`;
  }

  return `https://wa.me/${digits}`;
}

export function buildTelUrl(phone: string | null | undefined): string | null {
  const raw = (phone ?? '').trim();
  const digits = cleanPhoneDigits(raw);
  if (digits.length < 7) return null;
  const hasPlus = raw.startsWith('+');
  return `tel:${hasPlus ? '+' : ''}${digits}`;
}

export function slugifySpanish(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
