import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Loader2,
  Package,
  Plus,
  ShoppingBag,
  TrendingDown,
} from 'lucide-react';
import { formatDisplayDate, formatPKR, getTodayStr } from '../lib/dateUtils';
import {
  createStockItem,
  deleteStockItem,
  fetchStock,
  updateStockItem,
} from '../services/gymService';
import { StockItem, StockTab, UserRole } from '../types/gym';

interface StockPageProps {
  role: UserRole;
  activeTab: StockTab;
  onTabChange: (tab: StockTab) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function StockPage({
  role,
  activeTab,
  onTabChange,
  onNotify,
}: StockPageProps) {
  const todayStr = getTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [items, setItems] = useState<StockItem[]>([]);
  const [monthKey, setMonthKey] = useState<string>(todayStr.slice(0, 7));
  const [loading, setLoading] = useState<boolean>(true);

  // Admin: Add Another Item
  const [newStockName, setNewStockName] = useState<string>('');
  const [newStockCat, setNewStockCat] = useState<string>('Other');
  const [newStockPrice, setNewStockPrice] = useState<string>('');
  const [newStockQty, setNewStockQty] = useState<string>('');
  const [savingStock, setSavingStock] = useState<boolean>(false);

  const effectiveDate =
    activeTab === 'day-wise-sold' ? selectedDate : todayStr;

  const loadStock = useCallback(() => {
    setLoading(true);
    fetchStock(effectiveDate)
      .then((res) => {
        setItems(res.items || []);
        setMonthKey(res.monthKey || effectiveDate.slice(0, 7));
        setLoading(false);
      })
      .catch((err) => {
        setLoading(false);
        onNotify(
          'error',
          'Failed to load stock',
          err instanceof Error ? err.message : String(err)
        );
      });
  }, [effectiveDate, onNotify]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  const handleAddStockItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newStockName.trim();
    if (!name) return;
    setSavingStock(true);
    try {
      await createStockItem({
        itemName: name,
        category: newStockCat,
        unitPrice: Math.max(0, Math.round(Number(newStockPrice) || 0)),
        currentStock: Math.max(0, Math.round(Number(newStockQty) || 0)),
        isCustom: true,
      });
      setNewStockName('');
      setNewStockPrice('');
      setNewStockQty('');
      onNotify('success', 'Item Added', `${name} is now available for sale.`);
      loadStock();
    } catch (err) {
      onNotify('error', 'Failed to Add Item', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingStock(false);
    }
  };

  const summary = useMemo(() => {
    return {
      totalCurrent: items.reduce((s, i) => s + (i.currentStock || 0), 0),
      totalSoldDay: items.reduce((s, i) => s + (i.soldOnDate || 0), 0),
      totalMonthStart: items.reduce((s, i) => s + (i.monthStartStock || 0), 0),
      totalSoldMonth: items.reduce((s, i) => s + (i.soldInMonth || 0), 0),
    };
  }, [items]);

  const tabs: {
    id: StockTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'current-stock', label: 'Current Stock', icon: Package },
    { id: 'today-sold', label: 'Today Sold Stock', icon: ShoppingBag },
    { id: 'day-wise-sold', label: 'Day Wise Sold Stock', icon: CalendarDays },
    { id: 'month-start', label: 'Month Start Stock', icon: Package },
    { id: 'month-end', label: 'Month End Stock', icon: TrendingDown },
  ];

  const soldTodayItems = useMemo(
    () => items.filter((i) => (i.soldOnDate || 0) > 0),
    [items]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Stock Management
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Track live stock, today &amp; day-wise sales, and month start vs month end inventory.
          </p>
        </div>

        <div className="gym-card rounded-xl px-5 py-3 flex items-center gap-3 self-start md:self-auto">
          <Package className="w-5 h-5 text-sky-300" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
              Current Total Stock ({monthKey})
            </p>
            <p className="text-xl font-bold font-mono text-white">
              {summary.totalCurrent} Units
            </p>
          </div>
        </div>
      </div>

      {/* 5 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-blue-400/15 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
                  : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Admin Only: Add Another Item */}
      {role === 'admin' && activeTab === 'current-stock' && (
        <form onSubmit={handleAddStockItem} className="gym-card rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white font-display">
            Add Another Item (Admin Only — e.g. Coke, Juice, Snacks)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs text-zinc-300 mb-1">Item Name *</label>
              <input
                type="text"
                required
                value={newStockName}
                onChange={(e) => setNewStockName(e.target.value)}
                placeholder="e.g. Coke, Juice, Snacks"
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-300 mb-1">Category</label>
              <select
                value={newStockCat}
                onChange={(e) => setNewStockCat(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
              >
                <option value="Other">Other</option>
                <option value="Drinks">Drinks</option>
                <option value="Proteins">Proteins</option>
                <option value="Water">Water</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-300 mb-1">Price (RM) *</label>
              <input
                type="number"
                min={0}
                required
                value={newStockPrice}
                onChange={(e) => setNewStockPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-300 mb-1">Stock Qty *</label>
              <input
                type="number"
                min={0}
                required
                value={newStockQty}
                onChange={(e) => setNewStockQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingStock}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Item</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Day Wise Date Picker */}
      {activeTab === 'day-wise-sold' && (
        <div className="gym-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-4 h-4 text-sky-400" />
            <label htmlFor="stock-day-picker" className="text-xs text-zinc-300">
              Select Date:
            </label>
            <input
              id="stock-day-picker"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-[#060B18] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-amber-300">
              Total Sold: {summary.totalSoldDay} Units
            </span>
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="px-3 py-1.5 text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white rounded-lg cursor-pointer"
            >
              Today
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="gym-card rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading stock from PostgreSQL...</span>
        </div>
      ) : activeTab === 'current-stock' ? (
        <div className="gym-card rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-blue-400/15 text-zinc-400">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Unit Price</th>
                <th className="px-4 py-3">Current Stock</th>
                {role === 'admin' && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-semibold text-white">{item.itemName}</td>
                  <td className="px-4 py-3 text-zinc-400 font-mono">{item.category}</td>
                  <td className="px-4 py-3 font-mono text-emerald-400">{formatPKR(item.unitPrice)}</td>
                  <td className="px-4 py-3 font-mono font-bold text-white">{item.currentStock}</td>
                  {role === 'admin' && (
                    <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={async () => {
                          const next = window.prompt(`New stock qty for ${item.itemName}:`, String(item.currentStock));
                          if (next !== null) {
                            await updateStockItem(item.id, { currentStock: Number(next) });
                            loadStock();
                          }
                        }}
                        className="text-sky-300 hover:underline cursor-pointer"
                      >
                        Restock
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteStockItem(item.id);
                          loadStock();
                        }}
                        className="text-red-400 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'today-sold' || activeTab === 'day-wise-sold' ? (
        (() => {
          const rows = activeTab === 'day-wise-sold' ? items : soldTodayItems;
          return (
            <div className="gym-card rounded-xl overflow-x-auto">
              <div className="px-4 py-3 border-b border-blue-400/15 flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  {activeTab === 'day-wise-sold'
                    ? `Day-Wise Sold & Remaining Stock — ${formatDisplayDate(effectiveDate)}`
                    : `Sold Stock — ${formatDisplayDate(effectiveDate)}`}
                </span>
                <span className="font-mono text-amber-300">
                  Total Sold: {summary.totalSoldDay} Units
                </span>
              </div>
              {rows.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-400">
                  No stock sold on {formatDisplayDate(effectiveDate)}.
                </p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-blue-400/15 text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Qty Sold</th>
                      <th className="px-4 py-3">
                        {activeTab === 'day-wise-sold' ? 'Remaining Stock (On Date)' : 'Remaining Stock'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {rows.map((item) => (
                      <tr key={item.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-semibold text-white">{item.itemName}</td>
                        <td className="px-4 py-3 text-zinc-400 font-mono">{item.category}</td>
                        <td className="px-4 py-3 font-mono font-bold text-amber-300">{item.soldOnDate ?? 0}</td>
                        <td className="px-4 py-3 font-mono text-white">
                          {activeTab === 'day-wise-sold'
                            ? (item.remainingOnDate ?? item.currentStock)
                            : item.currentStock}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          );
        })()
      ) : activeTab === 'month-start' ? (
        <div className="gym-card rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-blue-400/15 flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Month Start Stock ({monthKey})</span>
            <span className="font-mono text-sky-300">Total Start: {summary.totalMonthStart} Units</span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-blue-400/15 text-zinc-400">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Month Start Qty</th>
                {role === 'admin' && <th className="px-4 py-3 text-right">Edit Start</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-semibold text-white">{item.itemName}</td>
                  <td className="px-4 py-3 text-zinc-400 font-mono">{item.category}</td>
                  <td className="px-4 py-3 font-mono font-bold text-sky-300">{item.monthStartStock}</td>
                  {role === 'admin' && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const next = window.prompt(`Month start stock for ${item.itemName}:`, String(item.monthStartStock));
                          if (next !== null) {
                            await updateStockItem(item.id, { monthStartStock: Number(next) });
                            loadStock();
                          }
                        }}
                        className="text-sky-300 hover:underline cursor-pointer"
                      >
                        Update
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="gym-card rounded-xl overflow-x-auto">
          <div className="px-4 py-3 border-b border-blue-400/15 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-white">
              Month End Stock Detail ({monthKey})
            </span>
            <span className="font-mono text-zinc-300">
              Start: {summary.totalMonthStart} · Sold This Month: {summary.totalSoldMonth} · Remaining: {summary.totalCurrent}
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-blue-400/15 text-zinc-400">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Month Start Stock</th>
                <th className="px-4 py-3">Sold This Month</th>
                <th className="px-4 py-3">Month End / Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-semibold text-white">
                    {item.itemName} <span className="text-[10px] font-mono text-zinc-400 ml-1">[{item.category}]</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-sky-300">{item.monthStartStock}</td>
                  <td className="px-4 py-3 font-mono text-amber-300">{item.soldInMonth ?? 0}</td>
                  <td className="px-4 py-3 font-mono font-bold text-emerald-400">{item.currentStock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
