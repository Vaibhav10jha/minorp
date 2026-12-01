/**
 * All monetary values are stored in integer paise (1 INR = 100 paise)
 * to completely eliminate IEEE-754 floating point rounding errors.
 */

export function toPaise(rupees: number | string | undefined | null): number {
  if (rupees === undefined || rupees === null || rupees === '') return 0;
  const num = typeof rupees === 'string' ? Number(rupees) : rupees;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise: number | undefined | null): number {
  if (!paise || !Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

export function formatINRFromPaise(paise: number): string {
  const rupees = fromPaise(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function calcItemLinePaise(params: {
  quantity: number;
  unitPricePaise: number;
  discountPercent?: number;
  taxPercent?: number;
  labourRatePaise?: number;
  labourOverridePaise?: number | null;
}) {
  const qty = Math.max(0, Number(params.quantity) || 0);
  const unitPrice = Math.max(0, Math.round(params.unitPricePaise || 0));
  const gross = Math.round(qty * unitPrice);
  const discountPct = Math.min(100, Math.max(0, Number(params.discountPercent) || 0));
  const discountPaise = Math.round((gross * discountPct) / 100);
  const taxablePaise = Math.max(0, gross - discountPaise);
  const taxPct = Math.min(100, Math.max(0, Number(params.taxPercent) || 0));
  const taxPaise = Math.round((taxablePaise * taxPct) / 100);

  const computedLabour = Math.round(qty * Math.max(0, Math.round(params.labourRatePaise || 0)));
  const labourPaise =
    params.labourOverridePaise !== undefined && params.labourOverridePaise !== null
      ? Math.max(0, Math.round(params.labourOverridePaise))
      : computedLabour;

  const lineTotalPaise = taxablePaise + taxPaise + labourPaise;

  return {
    grossPaise: gross,
    discountPaise,
    taxablePaise,
    taxPaise,
    labourPaise,
    lineTotalPaise,
  };
}
