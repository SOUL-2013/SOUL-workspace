import React, { useEffect, useMemo, useState } from 'react';
import { Calendar as CalIcon, Plus, Trash2, Search, ChevronLeft, ChevronRight, X, Download, Clock } from 'lucide-react';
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
}

const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 07:00 .. 20:00
const CATEGORY_COLORS = [
  { label: 'All Calendars', hex: '' },
  { label: 'Work / Meetings', hex: '#2563eb' },
  { label: 'Focus Time', hex: '#059669' },
  { label: 'Deadlines', hex: '#dc2626' },
  { label: 'Personal', hex: '#7c3aed' },
];

export function SoulCalendar() {
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [view, setView] = useState<'month' | 'week' | 'day' | 'agenda'>('week');
  const [cursorDate, setCursorDate] = useState(new Date());
  const [search, setSearch] = useState('');
  const [colorFilter, setColorFilter] = useState('');
  const [timezone, setTimezone] = useState('UTC');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startIso, setStartIso] = useState('');
  const [endIso, setEndIso] = useState('');
  const [color, setColor] = useState('#2563eb');
  const [recurrence, setRecurrence] = useState('none');
  const [reminder, setReminder] = useState('15');
  const [attendees, setAttendees] = useState('');

  const loadEvents = async () => {
    const res = await apiFetch<{ events: CalEvent[] }>('/api/calendar');
    setEvents(res.events);
  };

  useEffect(() => {
    loadEvents();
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
    setRecurrence('none');
    setReminder('15');
    setAttendees('');
    setModalOpen(true);
  };

  const openEditEvent = (ev: CalEvent) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setDescription(ev.description);
    setStartIso(ev.start_iso.slice(0, 16));
    setEndIso(ev.end_iso.slice(0, 16));
    setColor(ev.color);
    setRecurrence(ev.recurrence);
    setReminder(String(ev.reminder_minutes));
    setAttendees(ev.attendees.join(', '));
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
      recurrence,
      reminder_minutes: Number(reminder),
      timezone,
      attendees: attendees.split(',').map((s) => s.trim()).filter(Boolean),
    };
    if (editingId) {
      await apiFetch(`/api/calendar/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/calendar', { method: 'POST', body: JSON.stringify(payload) });
    }
    setModalOpen(false);
    loadEvents();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/calendar/${id}`, { method: 'DELETE' });
    setModalOpen(false);
    loadEvents();
  };

  const stepCursor = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (view === 'month') next.setMonth(next.getMonth() + dir);
    else if (view === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursorDate(next);
  };

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      if (colorFilter && ev.color.toLowerCase() !== colorFilter.toLowerCase()) return false;
      if (!search.trim()) return true;
      return (
        ev.title.toLowerCase().includes(search.toLowerCase()) ||
        ev.description.toLowerCase().includes(search.toLowerCase())
      );
    });
  }, [events, search, colorFilter]);

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();

  // Compute 7-day week array starting Sunday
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
      ...filtered.flatMap((ev) => [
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
        recurrence: 'none',
        reminder_minutes: 10,
        timezone,
        attendees: [],
      }),
    });
    loadEvents();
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

        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
            Calendars
          </div>
          {CATEGORY_COLORS.map((cat) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => setColorFilter(cat.hex)}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium ${
                colorFilter === cat.hex ? 'bg-[#EFF6FC] text-[#0078D4] dark:bg-blue-500/15 dark:text-blue-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: cat.hex || '#64748b' }}
              />
              <span className="truncate">{cat.label}</span>
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-2 bg-slate-50/70 dark:bg-[#0D1017]/60">
          <div className="font-semibold flex items-center gap-1.5">
            <CalIcon className="w-3.5 h-3.5 text-[#0078D4]" /> Summary
          </div>
          <div className="text-slate-500 tabular-nums">{events.length} total scheduled events</div>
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
              {cursorDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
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
              {(['day', 'week', 'month', 'agenda'] as const).map((v) => (
                <button key={v} type="button" onClick={() => setView(v)} className={`px-2.5 py-1 rounded capitalize ${view === v ? 'bg-white dark:bg-slate-800 font-semibold text-[#0078D4] dark:text-blue-400' : ''}`}>
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>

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
              const dayEvents = filtered.filter((ev) => ev.start_iso.slice(0, 10) === dateStr);
              const isToday = dateStr === todayIso;
              return (
                <div
                  key={day}
                  onClick={() => openNewEvent(dateStr)}
                  className="min-h-[96px] p-1.5 border-b border-r border-slate-100 dark:border-slate-800/80 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30 space-y-1"
                >
                  <div className={`text-xs font-mono w-6 h-6 rounded-full flex items-center justify-center ${isToday ? 'bg-[#0078D4] text-white font-bold' : 'text-slate-500'}`}>
                    {day}
                  </div>
                  {dayEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditEvent(ev);
                      }}
                      style={{ backgroundColor: ev.color }}
                      className="w-full text-left px-1.5 py-0.5 rounded text-[11px] text-white truncate block"
                    >
                      {ev.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}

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
                    const slotEvents = filtered.filter((ev) => {
                      const evDate = ev.start_iso.slice(0, 10);
                      const evHour = new Date(ev.start_iso).getHours();
                      return evDate === dateStr && evHour === hr;
                    });
                    return (
                      <div
                        key={dateStr}
                        onClick={() => openNewEvent(dateStr, hr)}
                        className="p-1 border-r border-slate-100 dark:border-slate-800/70 last:border-r-0 hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer space-y-1"
                      >
                        {slotEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditEvent(ev);
                            }}
                            style={{ backgroundColor: ev.color }}
                            className="w-full text-left px-1.5 py-0.5 rounded text-[11px] text-white font-medium truncate block"
                          >
                            {ev.title}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'day' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#181C26] text-xs font-semibold">
              {cursorDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </div>
            {HOURS.map((hr) => {
              const dateStr = cursorDate.toISOString().slice(0, 10);
              const slotEvents = filtered.filter(
                (ev) => ev.start_iso.slice(0, 10) === dateStr && new Date(ev.start_iso).getHours() === hr
              );
              return (
                <div
                  key={hr}
                  onClick={() => openNewEvent(dateStr, hr)}
                  className="flex border-b border-slate-100 dark:border-slate-800/70 min-h-[48px] hover:bg-slate-50 dark:hover:bg-slate-800/30 cursor-pointer"
                >
                  <div className="w-20 px-3 py-2 text-xs font-mono text-slate-400 border-r border-slate-200 dark:border-slate-800 tabular-nums shrink-0">
                    {String(hr).padStart(2, '0')}:00
                  </div>
                  <div className="flex-1 p-1.5 flex flex-wrap gap-2">
                    {slotEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditEvent(ev);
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

        {view === 'agenda' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No events match your active filters.</div>
            ) : (
              filtered.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => openEditEvent(ev)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ev.color }} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{ev.title}</div>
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
