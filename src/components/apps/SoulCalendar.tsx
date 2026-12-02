import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalIcon,
  Plus,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  Download,
  Clock,
  CheckCircle2,
  Share2,
  Repeat,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface CalEvent {
  id: string;
  title: string;
  description: string;
  start_iso: string;
  end_iso: string;
  color: string;
  recurrence: string;
  reminder_minutes: number;
  timezone: string;
  attendees: string[];
  shared_public: boolean;
  calendar_name: string;
  rsvp_status: string;
}

interface CalOccurrence extends CalEvent {
  occId: string;
  sourceEvent: CalEvent;
}

interface TaskDeadline {
  id: string;
  title: string;
  due_date: string;
  status: string;
  priority: string;
  project: string;
}

const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 07:00 .. 20:00
const NAMED_CALENDARS = [
  { name: 'Primary', hex: '#2563eb' },
  { name: 'Work', hex: '#059669' },
  { name: 'Engineering', hex: '#d97706' },
  { name: 'Personal', hex: '#7c3aed' },
];

function expandEventsInRange(events: CalEvent[], rangeStart: Date, rangeEnd: Date): CalOccurrence[] {
  const out: CalOccurrence[] = [];
  const startMs = rangeStart.getTime();
  const endMs = rangeEnd.getTime();

  for (const ev of events) {
    const evStart = new Date(ev.start_iso);
    const evEnd = new Date(ev.end_iso);
    const duration = Math.max(15 * 60000, evEnd.getTime() - evStart.getTime());

    if (!ev.recurrence || ev.recurrence === 'none') {
      if (evStart.getTime() >= startMs && evStart.getTime() <= endMs) {
        out.push({ ...ev, occId: ev.id, sourceEvent: ev });
      }
      continue;
    }

    const cursor = new Date(evStart);
    let safety = 0;
    while (cursor.getTime() <= endMs && safety < 400) {
      safety++;
      if (cursor.getTime() >= startMs) {
        const occStart = new Date(cursor);
        const occEnd = new Date(cursor.getTime() + duration);
        out.push({
          ...ev,
          occId: `${ev.id}::${occStart.toISOString().slice(0, 10)}`,
          start_iso: occStart.toISOString(),
          end_iso: occEnd.toISOString(),
          sourceEvent: ev,
        });
      }
      if (ev.recurrence === 'daily') cursor.setDate(cursor.getDate() + 1);
      else if (ev.recurrence === 'weekly') cursor.setDate(cursor.getDate() + 7);
      else if (ev.recurrence === 'monthly') cursor.setMonth(cursor.getMonth() + 1);
      else break;
    }
  }
  return out;
}

export function SoulCalendar() {
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [tasks, setTasks] = useState<TaskDeadline[]>([]);
  const [showTasks, setShowTasks] = useState(true);
  const [view, setView] = useState<'day' | 'week' | 'month' | 'year' | 'agenda'>('week');
  const [cursorDate, setCursorDate] = useState(new Date());
  const [search, setSearch] = useState('');
  const [enabledCalendars, setEnabledCalendars] = useState<string[]>(['Primary', 'Work', 'Engineering', 'Personal']);
  const [timezone, setTimezone] = useState('UTC');
  const [dragEventId, setDragEventId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startIso, setStartIso] = useState('');
  const [endIso, setEndIso] = useState('');
  const [color, setColor] = useState('#2563eb');
  const [calendarName, setCalendarName] = useState('Primary');
  const [rsvpStatus, setRsvpStatus] = useState('accepted');
  const [recurrence, setRecurrence] = useState('none');
  const [reminder, setReminder] = useState('15');
  const [attendees, setAttendees] = useState('');
  const [sharedPublic, setSharedPublic] = useState(false);

  const loadData = async () => {
    const [calRes, taskRes] = await Promise.all([
      apiFetch<{ events: CalEvent[] }>('/api/calendar'),
      apiFetch<{ tasks: TaskDeadline[] }>('/api/tasks').catch(() => ({ tasks: [] })),
    ]);
    setEvents(calRes.events || []);
    setTasks((taskRes.tasks || []).filter((t) => Boolean(t.due_date)));
  };

  useEffect(() => {
    loadData();
  }, []);

  const openNewEvent = (dateStr?: string, hour = 9) => {
    const d = dateStr || cursorDate.toISOString().slice(0, 10);
    const hStart = String(hour).padStart(2, '0');
    const hEnd = String(Math.min(23, hour + 1)).padStart(2, '0');
    setEditingId(null);
    setTitle('');
    setDescription('');
    setStartIso(`${d}T${hStart}:00`);
    setEndIso(`${d}T${hEnd}:00`);
    setColor('#2563eb');
    setCalendarName('Primary');
    setRsvpStatus('accepted');
    setRecurrence('none');
    setReminder('15');
    setAttendees('');
    setSharedPublic(false);
    setModalOpen(true);
  };

  const openEditEvent = (ev: CalEvent) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description);
    setStartIso(ev.start_iso.slice(0, 16));
    setEndIso(ev.end_iso.slice(0, 16));
    setColor(ev.color);
    setCalendarName(ev.calendar_name || 'Primary');
    setRsvpStatus(ev.rsvp_status || 'accepted');
    setRecurrence(ev.recurrence || 'none');
    setReminder(String(ev.reminder_minutes ?? 15));
    setAttendees((ev.attendees || []).join(', '));
    setSharedPublic(Boolean(ev.shared_public));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title,
      description,
      start_iso: new Date(startIso).toISOString(),
      end_iso: new Date(endIso).toISOString(),
      color,
      calendar_name: calendarName,
      rsvp_status: rsvpStatus,
      recurrence,
      reminder_minutes: Number(reminder),
      timezone,
      attendees: attendees.split(',').map((s) => s.trim()).filter(Boolean),
      shared_public: sharedPublic,
    };
    if (editingId) {
      await apiFetch(`/api/calendar/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/calendar', { method: 'POST', body: JSON.stringify(payload) });
    }
    setModalOpen(false);
    loadData();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/calendar/${id}`, { method: 'DELETE' });
    setModalOpen(false);
    loadData();
  };

  const handleDropOnSlot = async (targetDateStr: string, targetHour?: number) => {
    if (!dragEventId) return;
    const ev = events.find((e) => e.id === dragEventId);
    setDragEventId(null);
    if (!ev) return;
    const origStart = new Date(ev.start_iso);
    const origEnd = new Date(ev.end_iso);
    const dur = Math.max(30 * 60000, origEnd.getTime() - origStart.getTime());

    const [y, m, d] = targetDateStr.split('-').map(Number);
    const newStart = new Date(y, (m || 1) - 1, d || 1, targetHour ?? origStart.getHours(), origStart.getMinutes(), 0);
    const newEnd = new Date(newStart.getTime() + dur);

    await apiFetch(`/api/calendar/${ev.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        start_iso: newStart.toISOString(),
        end_iso: newEnd.toISOString(),
      }),
    });
    setNotice(`Rescheduled "${ev.title}" to ${newStart.toLocaleString()}.`);
    setTimeout(() => setNotice(''), 2500);
    loadData();
  };

  const stepCursor = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (view === 'year') next.setFullYear(next.getFullYear() + dir);
    else if (view === 'month') next.setMonth(next.getMonth() + dir);
    else if (view === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursorDate(next);
  };

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();

  // Determine range bounds for recurring event expansion
  const [rangeStart, rangeEnd] = useMemo(() => {
    if (view === 'year') {
      return [new Date(year, 0, 1), new Date(year, 11, 31, 23, 59, 59)];
    }
    const s = new Date(year, month - 1, 1);
    const e = new Date(year, month + 2, 0, 23, 59, 59);
    return [s, e];
  }, [view, year, month]);

  const occurrences = useMemo(() => {
    const base = events.filter((ev) => {
      if (!enabledCalendars.includes(ev.calendar_name || 'Primary')) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!ev.title.toLowerCase().includes(q) && !ev.description.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    return expandEventsInRange(base, rangeStart, rangeEnd);
  }, [events, enabledCalendars, search, rangeStart, rangeEnd]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(cursorDate.getDate() - cursorDate.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const exportIcs = () => {
    const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SOUL WORKSPACE//Calendar//EN',
      ...events.flatMap((ev) => [
        'BEGIN:VEVENT',
        `UID:${ev.id}@soul.workspace`,
        `DTSTART:${fmt(ev.start_iso)}`,
        `DTEND:${fmt(ev.end_iso)}`,
        `SUMMARY:${ev.title.replace(/\n/g, ' ')}`,
        `DESCRIPTION:${(ev.description || '').replace(/\n/g, '\\n')}`,
        'END:VEVENT',
      ]),
      'END:VCALENDAR',
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'soul-calendar.ics';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const quickFocusBlock = async () => {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    await apiFetch('/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Deep Focus Block',
        description: 'Protected focus session',
        start_iso: start.toISOString(),
        end_iso: end.toISOString(),
        color: '#059669',
        calendar_name: 'Work',
        rsvp_status: 'accepted',
        recurrence: 'none',
        reminder_minutes: 10,
        timezone,
        attendees: [],
      }),
    });
    loadData();
  };

  const toggleCalendar = (name: string) => {
    setEnabledCalendars((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name]
    );
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Outlook Calendar Sidebar */}
      <aside className="w-full lg:w-60 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-4 shrink-0 overflow-y-auto">
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => openNewEvent()}
            className="w-full py-2 px-3 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] text-white text-xs font-medium flex items-center justify-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" /> New Event
          </button>
          <button
            type="button"
            onClick={quickFocusBlock}
            className="w-full py-1.5 px-3 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center justify-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5" /> +1h Focus Block
          </button>
        </div>

        {/* Mini Month Navigator */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-[11px]">
          <div className="font-semibold text-center mb-2">
            {cursorDate.toLocaleString('en-US', { month: 'short', year: 'numeric' })}
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-slate-400 mb-1">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
              <span key={idx}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center tabular-nums">
            {Array.from({ length: firstDay }, (_, i) => (
              <span key={`m-e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const d = i + 1;
              const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
              const isSelected = iso === cursorDate.toISOString().slice(0, 10);
              const isToday = iso === todayIso;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setCursorDate(new Date(year, month, d))}
                  className={`w-6 h-6 mx-auto rounded flex items-center justify-center ${
                    isToday
                      ? 'bg-[#0078D4] text-white font-bold'
                      : isSelected
                      ? 'bg-blue-100 dark:bg-blue-900/40 text-[#0078D4] font-semibold'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>

        {/* Named Calendars + Tasks Toggle */}
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
            My Calendars
          </div>
          {NAMED_CALENDARS.map((cal) => {
            const active = enabledCalendars.includes(cal.name);
            return (
              <label
                key={cal.name}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleCalendar(cal.name)}
                />
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cal.hex }} />
                <span className="truncate">{cal.name}</span>
              </label>
            );
          })}
          <label className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            <input type="checkbox" checked={showTasks} onChange={(e) => setShowTasks(e.target.checked)} />
            <CheckCircle2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">SOUL Tasks ({tasks.length})</span>
          </label>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-2 bg-slate-50/70 dark:bg-[#0D1017]/60">
          <div className="font-semibold flex items-center gap-1.5">
            <CalIcon className="w-3.5 h-3.5 text-[#0078D4]" /> Summary
          </div>
          <div className="text-slate-500 tabular-nums">{events.length} events · {tasks.length} task due dates</div>
          <button
            type="button"
            onClick={exportIcs}
            className="w-full py-1.5 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] hover:border-[#0078D4] flex items-center justify-center gap-1.5 text-[11px] font-medium"
          >
            <Download className="w-3.5 h-3.5" /> Export .ICS
          </button>
        </div>
      </aside>

      {/* Main Calendar Stage */}
      <div className="flex-1 flex flex-col p-5 space-y-4 overflow-y-auto min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Today
            </button>
            <button type="button" onClick={() => stepCursor(-1)} aria-label="Previous period" className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821]">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold min-w-[160px] text-center">
              {view === 'year'
                ? `${year}`
                : cursorDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h1>
            <button type="button" onClick={() => stepCursor(1)} aria-label="Next period" className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821]">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search events..." className="pl-8 pr-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]" />
            </div>
            <select value={timezone} onChange={(e) => setTimezone(e.target.value)} aria-label="Timezone" className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821]">
              <option value="UTC">UTC</option>
              <option value="America/Los_Angeles">Pacific (PT)</option>
              <option value="America/New_York">Eastern (ET)</option>
              <option value="Asia/Kolkata">India (IST)</option>
            </select>
            <div className="flex p-0.5 rounded-md bg-slate-200 dark:bg-[#141821] border border-slate-200 dark:border-slate-800">
              {(['day', 'week', 'month', 'year', 'agenda'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)} className={`px-2.5 py-1 rounded capitalize ${view === v ? 'bg-white dark:bg-slate-800 font-semibold text-[#0078D4] dark:text-blue-400' : ''}`}>
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>

        {notice && (
          <div className="px-3 py-1.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-xs text-[#0078D4] dark:text-blue-300">
            {notice}
          </div>
        )}

        {/* YEAR VIEW */}
        {view === 'year' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 12 }, (_, mIdx) => {
              const mStartDay = new Date(year, mIdx, 1).getDay();
              const mDays = new Date(year, mIdx + 1, 0).getDate();
              const mName = new Date(year, mIdx, 1).toLocaleString('en-US', { month: 'long' });
              return (
                <div key={mIdx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setCursorDate(new Date(year, mIdx, 1));
                      setView('month');
                    }}
                    className="font-display font-bold text-xs mb-2 hover:text-[#0078D4]"
                  >
                    {mName}
                  </button>
                  <div className="grid grid-cols-7 gap-0.5 text-center text-slate-400 mb-1">
                    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => <span key={idx}>{d}</span>)}
                  </div>
                  <div className="grid grid-cols-7 gap-0.5 text-center tabular-nums">
                    {Array.from({ length: mStartDay }, (_, i) => <span key={`ye-${i}`} />)}
                    {Array.from({ length: mDays }, (_, i) => {
                      const d = i + 1;
                      const iso = `${year}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                      const hasEv = occurrences.some((ev) => ev.start_iso.slice(0, 10) === iso);
                      const isToday = iso === todayIso;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setCursorDate(new Date(year, mIdx, d));
                            setView('day');
                          }}
                          className={`relative w-6 h-6 mx-auto rounded flex items-center justify-center ${
                            isToday ? 'bg-[#0078D4] text-white font-bold' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {d}
                          {hasEv && !isToday && (
                            <span className="w-1 h-1 rounded-full bg-[#0078D4] absolute bottom-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MONTH VIEW with Drag-and-Drop & Task Deadlines */}
        {view === 'month' && (
          <div className="grid grid-cols-7 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-[#141821]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="px-2 py-2 text-xs font-semibold text-slate-500 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181C26]">
                {d}
              </div>
            ))}
            {Array.from({ length: firstDay }, (_, i) => (
              <div key={`empty-${i}`} className="min-h-[96px] border-b border-r border-slate-100 dark:border-slate-800/80 bg-slate-50/40 dark:bg-[#0D1017]/40" />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayEvents = occurrences.filter((ev) => ev.start_iso.slice(0, 10) === dateStr);
              const dayTasks = showTasks ? tasks.filter((t) => t.due_date === dateStr) : [];
              const isToday = dateStr === todayIso;
              return (
                <div
                  key={day}
                  onClick={() => openNewEvent(dateStr)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnSlot(dateStr)}
                  className="min-h-[104px] p-1.5 border-b border-r border-slate-100 dark:border-slate-800/80 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30 space-y-1"
                >
                  <div className={`text-xs font-mono w-6 h-6 rounded-full flex items-center justify-center ${isToday ? 'bg-[#0078D4] text-white font-bold' : 'text-slate-500'}`}>
                    {day}
                  </div>
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.occId}
                      type="button"
                      draggable
                      onDragStart={() => setDragEventId(ev.sourceEvent.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditEvent(ev.sourceEvent);
                      }}
                      style={{ backgroundColor: ev.color }}
                      className={`w-full text-left px-1.5 py-0.5 rounded text-[11px] text-white truncate flex items-center gap-1 ${ev.rsvp_status === 'declined' ? 'opacity-50 line-through' : ''}`}
                    >
                      {ev.recurrence && ev.recurrence !== 'none' && <Repeat className="w-2.5 h-2.5 shrink-0" />}
                      <span className="truncate">{ev.title}</span>
                    </button>
                  ))}
                  {dayTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full px-1.5 py-0.5 rounded text-[10px] bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 truncate flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{t.title}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {/* WEEK VIEW with Drag-and-Drop */}
        {view === 'week' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-x-auto">
            <div className="min-w-[760px]">
              <div className="grid grid-cols-8 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181C26]">
                <div className="px-2 py-2 text-[11px] font-mono text-slate-400 border-r border-slate-200 dark:border-slate-800">Time</div>
                {weekDays.map((d) => {
                  const iso = d.toISOString().slice(0, 10);
                  const isToday = iso === todayIso;
                  return (
                    <div key={iso} className="px-2 py-2 text-center border-r border-slate-200 dark:border-slate-800 last:border-r-0">
                      <div className="text-[10px] uppercase text-slate-500">{d.toLocaleDateString('en-US', { weekday: 'short' })}</div>
                      <div className={`text-xs font-bold tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-full mt-0.5 ${isToday ? 'bg-[#0078D4] text-white' : ''}`}>
                        {d.getDate()}
                      </div>
                    </div>
                  );
                })}
              </div>

              {HOURS.map((hr) => (
                <div key={hr} className="grid grid-cols-8 border-b border-slate-100 dark:border-slate-800/70 min-h-[46px]">
                  <div className="px-2 py-1 text-[11px] font-mono text-slate-400 border-r border-slate-200 dark:border-slate-800 tabular-nums">
                    {String(hr).padStart(2, '0')}:00
                  </div>
                  {weekDays.map((d) => {
                    const dateStr = d.toISOString().slice(0, 10);
                    const slotEvents = occurrences.filter((ev) => {
                      const evDate = ev.start_iso.slice(0, 10);
                      const evHour = new Date(ev.start_iso).getHours();
                      return evDate === dateStr && evHour === hr;
                    });
                    const slotTasks = hr === 9 && showTasks ? tasks.filter((t) => t.due_date === dateStr) : [];
                    return (
                      <div
                        key={dateStr}
                        onClick={() => openNewEvent(dateStr, hr)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropOnSlot(dateStr, hr)}
                        className="p-1 border-r border-slate-100 dark:border-slate-800/70 last:border-r-0 hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer space-y-1"
                      >
                        {slotEvents.map((ev) => (
                          <button
                            key={ev.occId}
                            type="button"
                            draggable
                            onDragStart={() => setDragEventId(ev.sourceEvent.id)}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditEvent(ev.sourceEvent);
                            }}
                            style={{ backgroundColor: ev.color }}
                            className={`w-full text-left px-1.5 py-0.5 rounded text-[11px] text-white font-medium truncate flex items-center gap-1 ${ev.rsvp_status === 'declined' ? 'opacity-50 line-through' : ''}`}
                          >
                            {ev.recurrence && ev.recurrence !== 'none' && <Repeat className="w-2.5 h-2.5 shrink-0" />}
                            <span className="truncate">{ev.title}</span>
                          </button>
                        ))}
                        {slotTasks.map((t) => (
                          <div key={t.id} onClick={(e) => e.stopPropagation()} className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 truncate">
                            Task: {t.title}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DAY VIEW */}
        {view === 'day' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181C26] text-xs font-semibold flex items-center justify-between">
              <span>{cursorDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</span>
              {showTasks && (
                <span className="text-amber-600 dark:text-amber-400">
                  {tasks.filter((t) => t.due_date === cursorDate.toISOString().slice(0, 10)).length} task(s) due
                </span>
              )}
            </div>
            {HOURS.map((hr) => {
              const dateStr = cursorDate.toISOString().slice(0, 10);
              const slotEvents = occurrences.filter(
                (ev) => ev.start_iso.slice(0, 10) === dateStr && new Date(ev.start_iso).getHours() === hr
              );
              return (
                <div
                  key={hr}
                  onClick={() => openNewEvent(dateStr, hr)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnSlot(dateStr, hr)}
                  className="flex border-b border-slate-100 dark:border-slate-800/70 min-h-[48px] hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer"
                >
                  <div className="w-20 px-3 py-2 text-xs font-mono text-slate-400 border-r border-slate-200 dark:border-slate-800 tabular-nums shrink-0">
                    {String(hr).padStart(2, '0')}:00
                  </div>
                  <div className="flex-1 p-1.5 flex flex-wrap gap-2">
                    {slotEvents.map((ev) => (
                      <button
                        key={ev.occId}
                        type="button"
                        draggable
                        onDragStart={() => setDragEventId(ev.sourceEvent.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditEvent(ev.sourceEvent);
                        }}
                        style={{ backgroundColor: ev.color }}
                        className="px-3 py-1 rounded-md text-xs text-white font-medium"
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* AGENDA VIEW */}
        {view === 'agenda' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] divide-y divide-slate-100 dark:divide-slate-800">
            {occurrences.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No events match your active filters.</div>
            ) : (
              occurrences.map((ev) => (
                <button
                  key={ev.occId}
                  type="button"
                  onClick={() => openEditEvent(ev.sourceEvent)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ev.color }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {ev.title} · <span className="text-slate-400 font-normal">{ev.calendar_name} · RSVP: {ev.rsvp_status}</span>
                      </div>
                      {ev.description && <div className="text-[11px] text-slate-500 truncate">{ev.description}</div>}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums shrink-0 text-right">
                    <div>{new Date(ev.start_iso).toLocaleDateString()}</div>
                    <div>
                      {new Date(ev.start_iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                      {new Date(ev.end_iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Event Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <form onSubmit={handleSave} className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">{editingId ? 'Edit Event' : 'Create Event'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close event modal"><X className="w-4 h-4" /></button>
            </div>
            <input type="text" required placeholder="Event title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm" />
            <textarea rows={2} placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
            <div className="grid grid-cols-2 gap-2">
              <label>
                Start
                <input type="datetime-local" required value={startIso} onChange={(e) => setStartIso(e.target.value)} className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              </label>
              <label>
                End
                <input type="datetime-local" required value={endIso} onChange={(e) => setEndIso(e.target.value)} className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label>
                Calendar
                <select
                  value={calendarName}
                  onChange={(e) => {
                    const name = e.target.value;
                    setCalendarName(name);
                    const found = NAMED_CALENDARS.find((c) => c.name === name);
                    if (found) setColor(found.hex);
                  }}
                  className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                >
                  {NAMED_CALENDARS.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label>
                RSVP Status
                <select value={rsvpStatus} onChange={(e) => setRsvpStatus(e.target.value)} className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                  <option value="accepted">Accepted</option>
                  <option value="tentative">Tentative</option>
                  <option value="declined">Declined</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label>
                Color
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-full mt-1 h-8 rounded" />
              </label>
              <label>
                Recurrence
                <select value={recurrence} onChange={(e) => setRecurrence(e.target.value)} className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]">
                  <option value="none">None</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
              <label>
                Reminder (min)
                <input type="number" value={reminder} onChange={(e) => setReminder(e.target.value)} className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
              </label>
            </div>
            <input type="text" placeholder="Invitees (comma-separated emails)" value={attendees} onChange={(e) => setAttendees(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={sharedPublic} onChange={(e) => setSharedPublic(e.target.checked)} />
              <Share2 className="w-3.5 h-3.5 text-[#0078D4]" />
              <span>Share this event on public calendar feed</span>
            </label>
            <div className="flex items-center justify-between pt-2">
              {editingId ? (
                <button type="button" onClick={() => handleDelete(editingId)} className="px-3 py-1.5 rounded bg-red-600/10 text-red-600 flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              ) : <span />}
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#0078D4] text-white font-medium">
                Save Event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
