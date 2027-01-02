import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, History, Loader2, RotateCcw, Shield, Users } from 'lucide-react';
import { formatDisplayDate, getTodayStr } from '../lib/dateUtils';
import { fetchAuditLogs, undoAuditLog } from '../services/gymService';
import { AuditLogRecord } from '../types/gym';

interface ChangesMadeTodayPageProps {
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function ChangesMadeTodayPage({ onNotify }: ChangesMadeTodayPageProps) {
  const todayStr = getTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<'sharwan' | 'staff'>('sharwan');
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [undoingId, setUndoingId] = useState<number | null>(null);

  const loadLogs = useCallback(() => {
    setLoading(true);
    fetchAuditLogs(selectedDate, activeTab)
      .then((rows) => setLogs(rows))
      .catch((err) => {
        onNotify('error', 'Failed to load changes', err instanceof Error ? err.message : String(err));
      })
      .finally(() => setLoading(false));
  }, [selectedDate, activeTab, onNotify]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleUndo = async (id: number) => {
    setUndoingId(id);
    try {
      await undoAuditLog(id);
      onNotify('success', 'Change Undone', 'The record has been reverted to its previous state.');
      loadLogs();
    } catch (err) {
      onNotify('error', 'Undo Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setUndoingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Changes Made Today
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Review every action performed by Sharwan and Staff, with one-click Admin Undo.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[#0B1224] border border-blue-400/20 rounded-xl px-3 py-2 self-start sm:self-auto">
          <CalendarDays className="w-4 h-4 text-sky-400" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || todayStr)}
            className="bg-transparent text-xs font-mono text-white focus:outline-none"
          />
        </div>
      </div>

      {/* 2 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-blue-400/15 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('sharwan')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'sharwan'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Changes Made by Sharwan</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('staff')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'staff'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Changes Made by Staff</span>
        </button>
      </div>

      {/* Logs List */}
      <div className="gym-card rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-sky-400" />
            <span>Loading changes...</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <History className="w-10 h-10 text-zinc-600 mx-auto" />
            <p className="text-sm font-medium text-white">
              No changes by {activeTab === 'sharwan' ? 'Sharwan' : 'Staff'} on {formatDisplayDate(selectedDate)}
            </p>
            <p className="text-xs text-zinc-400">
              All edits, approvals, and submissions appear here in real time.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {logs.map((log) => (
              <div
                key={log.id}
                className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded ${
                        log.action === 'delete'
                          ? 'bg-red-500/20 text-red-300'
                          : log.action === 'create'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {log.action}
                    </span>
                    <span className="text-xs font-mono text-zinc-400">{log.entityType}</span>
                    {log.undone && (
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/20 text-amber-300">
                        Undone
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-white break-words">{log.summary}</p>
                  <p className="text-[11px] font-mono text-zinc-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    disabled={log.undone || undoingId === log.id}
                    onClick={() => handleUndo(log.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-35 disabled:cursor-not-allowed rounded-lg cursor-pointer"
                  >
                    {undoingId === log.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3.5 h-3.5" />
                    )}
                    <span>{log.undone ? 'Undone' : 'Undo'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
