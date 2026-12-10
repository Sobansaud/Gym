import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Loader2,
  X,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import {
  buildMonthCalendarCells,
  formatDisplayDate,
  getMonthKey,
  getMonthLabel,
  getTodayStr,
} from '../lib/dateUtils';
import {
  clearMemberAttendance,
  markMemberAttendance,
  subscribeMemberMonthAttendance,
} from '../services/gymService';
import { AttendanceRecord, AttendanceStatus } from '../types/gym';

interface MemberAttendanceCalendarProps {
  memberId: string;
  memberName: string;
  adminUid: string;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function MemberAttendanceCalendar({
  memberId,
  memberName,
  adminUid,
  onNotify,
}: MemberAttendanceCalendarProps) {
  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [monthIndex0, setMonthIndex0] = useState<number>(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [noteInput, setNoteInput] = useState<string>('');

  const monthKey = getMonthKey(year, monthIndex0);
  const monthLabel = getMonthLabel(year, monthIndex0);
  const cells = useMemo(() => buildMonthCalendarCells(year, monthIndex0), [year, monthIndex0]);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeMemberMonthAttendance(
      memberId,
      monthKey,
      (items) => {
        setRecords(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        onNotify('error', 'Failed to load attendance', err.message);
      }
    );
    return () => unsub();
  }, [memberId, monthKey]);

  const recordByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    records.forEach((r) => map.set(r.date, r));
    return map;
  }, [records]);

  useEffect(() => {
    const rec = recordByDate.get(selectedDate);
    setNoteInput(rec?.note || '');
  }, [selectedDate, recordByDate]);

  const stats = useMemo(() => {
    const totalDaysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
    let present = 0;
    let absent = 0;
    records.forEach((r) => {
      if (r.status === 'Present') present++;
      else if (r.status === 'Absent') absent++;
    });
    const unmarked = Math.max(0, totalDaysInMonth - present - absent);
    const markedTotal = present + absent;
    const percentage = markedTotal > 0 ? Math.round((present / markedTotal) * 100) : 0;
    return { present, absent, unmarked, totalDaysInMonth, percentage };
  }, [records, year, monthIndex0]);

  const handlePrevMonth = () => {
    let nextYear = year;
    let nextMonth = monthIndex0 - 1;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear--;
    }
    setYear(nextYear);
    setMonthIndex0(nextMonth);
    setSelectedDate(`${getMonthKey(nextYear, nextMonth)}-01`);
  };

  const handleNextMonth = () => {
    let nextYear = year;
    let nextMonth = monthIndex0 + 1;
    if (nextMonth > 11) {
      nextMonth = 0;
      nextYear++;
    }
    setYear(nextYear);
    setMonthIndex0(nextMonth);
    setSelectedDate(`${getMonthKey(nextYear, nextMonth)}-01`);
  };

  const handleJumpCurrentMonth = () => {
    const today = new Date();
    setYear(today.getFullYear());
    setMonthIndex0(today.getMonth());
    setSelectedDate(getTodayStr());
  };

  const handleMarkStatus = async (status: AttendanceStatus) => {
    if (!selectedDate) return;
    const previousRecords = records;
    const existed = recordByDate.has(selectedDate);
    const targetMonthKey = selectedDate.slice(0, 7);

    // Optimistic instant update in calendar
    if (targetMonthKey === monthKey) {
      const optimistic: AttendanceRecord = {
        id: `${memberId}__${selectedDate}`,
        memberId,
        date: selectedDate,
        monthKey: targetMonthKey,
        memberMonthKey: `${memberId}__${targetMonthKey}`,
        status,
        note: noteInput.trim(),
        markedBy: adminUid,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };
      setRecords((prev) => {
        const filtered = prev.filter((r) => r.date !== selectedDate);
        return [...filtered, optimistic];
      });
    }

    setSaving(true);
    try {
      await markMemberAttendance(memberId, selectedDate, status, noteInput, adminUid, existed);
      onNotify(
        'success',
        `Marked ${status}`,
        `${memberName} marked ${status.toLowerCase()} for ${formatDisplayDate(selectedDate)}.`
      );
    } catch (err) {
      setRecords(previousRecords);
      onNotify('error', 'Could not save attendance', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleClearStatus = async () => {
    if (!selectedDate || !recordByDate.has(selectedDate)) return;
    const previousRecords = records;
    setRecords((prev) => prev.filter((r) => r.date !== selectedDate));
    setSaving(true);
    try {
      await clearMemberAttendance(memberId, selectedDate);
      setNoteInput('');
      onNotify('info', 'Attendance cleared', `Cleared record for ${formatDisplayDate(selectedDate)}.`);
    } catch (err) {
      setRecords(previousRecords);
      onNotify('error', 'Could not clear attendance', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const selectedRecord = recordByDate.get(selectedDate);

  return (
    <div className="bg-[#12141A] border border-white/10 rounded-xl p-5 sm:p-6 space-y-6">
      {/* Header & Month Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-white font-display flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-orange-400" />
            <span>Monthly Attendance Calendar</span>
          </h3>
          <p className="text-xs text-gray-400">
            Select any date to mark or update attendance exclusively for{' '}
            <span className="text-gray-200 font-medium">{memberName}</span>.
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-2 text-xs font-medium text-gray-200 bg-[#1B1E26] hover:bg-[#252A35] border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Previous Month</span>
            <span className="sm:hidden">Prev</span>
          </button>
          <button
            type="button"
            onClick={handleJumpCurrentMonth}
            className="inline-flex items-center justify-center px-2.5 sm:px-3 py-2 text-xs font-medium text-orange-400 bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Today
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-2 text-xs font-medium text-gray-200 bg-[#1B1E26] hover:bg-[#252A35] border border-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="hidden sm:inline">Next Month</span>
            <span className="sm:hidden">Next</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>

      {/* Month Statistics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-lg bg-[#0B0C10] border border-white/8">
          <p className="text-xs text-gray-400">Total Present Days</p>
          <p className="text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-1">
            {stats.present}
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-[#0B0C10] border border-white/8">
          <p className="text-xs text-gray-400">Total Absent Days</p>
          <p className="text-2xl font-bold text-red-400 font-mono tabular-nums mt-1">
            {stats.absent}
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-[#0B0C10] border border-white/8">
          <p className="text-xs text-gray-400">Total Unmarked Days</p>
          <p className="text-2xl font-bold text-gray-300 font-mono tabular-nums mt-1">
            {stats.unmarked}
          </p>
        </div>
        <div className="p-3.5 rounded-lg bg-[#0B0C10] border border-white/8">
          <p className="text-xs text-gray-400">Attendance Percentage</p>
          <p className="text-2xl font-bold text-orange-400 font-mono tabular-nums mt-1">
            {stats.percentage}%
          </p>
        </div>
      </div>

      {/* Month Title + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <h4 className="text-base font-semibold text-white font-display">{monthLabel}</h4>
        <div className="flex items-center gap-4 text-xs text-gray-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-emerald-500/80 inline-block" />
            <span>Present</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-red-500/80 inline-block" />
            <span>Absent</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-zinc-700 inline-block" />
            <span>No Record</span>
          </span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 bg-[#12141A]/70 flex items-center justify-center rounded-lg">
            <Loader2 className="w-6 h-6 text-orange-400 animate-spin" />
          </div>
        )}

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1.5">
          {WEEKDAYS.map((day) => (
            <div key={day} className="text-center text-[11px] sm:text-xs font-medium text-gray-500 py-1.5">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {cells.map((cell, index) => {
            if (!cell.dateStr || !cell.dayNumber) {
              return (
                <div
                  key={`empty-${index}`}
                  className="h-12 sm:h-16 rounded-lg bg-[#0B0C10]/40 border border-white/4"
                />
              );
            }

            const rec = recordByDate.get(cell.dateStr);
            const isSelected = selectedDate === cell.dateStr;

            let colorStyle = 'bg-[#191C24] text-gray-300 border-white/8 hover:border-white/25';
            let statusWord = 'Unmarked';
            let shortWord = '—';

            if (rec?.status === 'Present') {
              colorStyle =
                'bg-emerald-500/20 text-emerald-300 border-emerald-500/45 hover:bg-emerald-500/30';
              statusWord = 'Present';
              shortWord = 'P';
            } else if (rec?.status === 'Absent') {
              colorStyle = 'bg-red-500/20 text-red-300 border-red-500/45 hover:bg-red-500/30';
              statusWord = 'Absent';
              shortWord = 'A';
            }

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDate(cell.dateStr!)}
                className={`h-12 sm:h-16 rounded-lg border p-1 sm:p-1.5 flex flex-col justify-between text-left transition-all cursor-pointer ${colorStyle} ${
                  isSelected ? 'ring-2 ring-orange-500 ring-offset-1 ring-offset-[#12141A]' : ''
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs sm:text-sm font-mono tabular-nums font-semibold leading-none">
                    {cell.dayNumber}
                  </span>
                  {cell.isToday && (
                    <span className="hidden sm:inline text-[10px] font-medium text-orange-400 leading-none">
                      Today
                    </span>
                  )}
                </div>
                <span className="hidden sm:block text-[11px] font-medium truncate opacity-90">
                  {statusWord}
                </span>
                <span className="sm:hidden text-[10px] font-mono font-semibold opacity-90 leading-none">
                  {shortWord}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Date Action Bar */}
      <div className="p-4 rounded-xl bg-[#0B0C10] border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs text-gray-400">Selected Date</p>
            <p className="text-sm font-semibold text-white font-mono">
              {formatDisplayDate(selectedDate)}
              {selectedRecord ? ` · Currently ${selectedRecord.status}` : ' · No attendance record'}
            </p>
          </div>
          {selectedRecord && (
            <button
              type="button"
              disabled={saving}
              onClick={handleClearStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-300 bg-[#1B1E24] hover:bg-[#262A33] border border-white/10 rounded-lg transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Clear Record</span>
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            maxLength={200}
            placeholder="Optional note (e.g. Morning shift, Personal training)"
            className="flex-1 px-3.5 py-2 text-sm bg-[#14171E] border border-white/10 rounded-lg text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-orange-500"
          />
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleMarkStatus('Present')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>Mark Present</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleMarkStatus('Absent')}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
              <span>Mark Absent</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
