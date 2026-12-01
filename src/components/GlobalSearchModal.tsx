import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { formatINR, formatDate } from '../utils/format';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const debounced = useDebounce(query, 250);
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults(null);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!debounced.trim()) {
      setResults(null);
      return;
    }
    let active = true;
    setLoading(true);
    api
      .get('/reports/search', { params: { q: debounced.trim() } })
      .then((res) => {
        if (active) setResults(res.data.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debounced, open]);

  if (!open) return null;

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const hasAny =
    results &&
    (results.customers?.length ||
      results.suppliers?.length ||
      results.products?.length ||
      results.sales?.length ||
      results.purchases?.length ||
      results.payments?.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 backdrop-blur-[2px] pt-16 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Customer ID, Name, Phone, Invoice #, Product, Supplier, or Payment TXN..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-4 space-y-4">
          {!query.trim() && (
            <p className="text-xs text-slate-500 text-center py-6">
              Type a customer name, phone, ID (e.g., CUST-1001), invoice number (MX-INV-1001), or material name.
            </p>
          )}

          {loading && (
            <p className="text-xs text-slate-500 text-center py-6">Searching records...</p>
          )}

          {!loading && query.trim() && results && !hasAny && (
            <p className="text-xs text-slate-500 text-center py-6">
              No matching customers, suppliers, products, invoices, or transactions found.
            </p>
          )}

          {results?.customers?.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Customers</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {results.customers.map((c: any) => (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => go(`/customers/${c._id}`)}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">{c.name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {c.customerId} · {c.phone}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-700">
                      <span>Bal: {formatINR(c.currentBalancePaise)}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results?.products?.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Products</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {results.products.map((p: any) => (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => go('/products')}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        {p.productId} · {p.category} · Stock: {p.currentStock} {p.unit}
                      </div>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      {formatINR(p.sellingPricePaise)}/{p.unit}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results?.sales?.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Sales & Invoices</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {results.sales.map((s: any) => (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => go('/sales')}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900 font-mono">
                        {s.invoiceNumber} · <span className="font-sans">{s.customerName}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDate(s.invoiceDate)} · {s.paymentStatus}
                      </div>
                    </div>
                    <div className="text-xs font-mono tabular-nums font-medium text-slate-900">
                      {formatINR(s.grandTotalPaise)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results?.suppliers?.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Suppliers</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {results.suppliers.map((sup: any) => (
                  <button
                    key={sup._id}
                    type="button"
                    onClick={() => go('/suppliers')}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900">{sup.name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {sup.supplierId} · {sup.phone}
                      </div>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      Payable: {formatINR(sup.currentBalancePaise)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results?.purchases?.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Purchases</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {results.purchases.map((pur: any) => (
                  <button
                    key={pur._id}
                    type="button"
                    onClick={() => go('/purchases')}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900 font-mono">
                        {pur.purchaseId} · <span className="font-sans">{pur.supplierName}</span>
                      </div>
                      <div className="text-xs text-slate-500">{formatDate(pur.purchaseDate)}</div>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-900">
                      {formatINR(pur.grandTotalPaise)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results?.payments?.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-500 mb-1.5">Payments</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {results.payments.map((pay: any) => (
                  <button
                    key={pay._id}
                    type="button"
                    onClick={() => go('/payments')}
                    className="w-full flex items-center justify-between px-3 py-2.5 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900 font-mono">
                        {pay.transactionId} · <span className="font-sans">{pay.partyName}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {pay.paymentMethod} · {formatDate(pay.paymentDate)}
                      </div>
                    </div>
                    <div className="text-xs font-mono tabular-nums text-emerald-700 font-medium">
                      {formatINR(pay.amountPaise)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
