import React, { useEffect, useMemo, useState } from 'react';
import {
  Hash,
  MessageSquare,
  Plus,
  Send,
  Search,
  Video,
  Paperclip,
  Pin,
  X,
  FileText,
  Reply,
  Code,
  Pencil,
  Trash2,
  ExternalLink,
  CalendarPlus,
  Check,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { SharedFilePickerModal, type SharedFileItem } from '../common/SharedFilePickerModal';

interface Channel {
  id: string;
  workspace_name: string;
  name: string;
  channel_type: 'channel' | 'dm';
}

interface Message {
  id: string;
  channel_id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  attachment_name: string;
  reply_to_id?: string;
  meeting_url?: string;
  edited_at?: string;
  pinned?: boolean;
  reactions?: Record<string, number>;
  created_at: string;
}

interface Member {
  id: string;
  display_name: string;
  username: string;
  role: string;
  presence_status?: string;
}

const WORKSPACES = ['SOUL Core', 'Engineering', 'Executive'];

const PRESENCE_DOT: Record<string, string> = {
  online: 'bg-emerald-500',
  busy: 'bg-red-500',
  away: 'bg-amber-500',
  dnd: 'bg-rose-600',
};

export function SoulConnect() {
  const { user } = useAuth();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<string>('All');
  const [activeChanId, setActiveChanId] = useState('');
  const [channelTab, setChannelTab] = useState<'posts' | 'files' | 'pinned'>('posts');
  const [presence, setPresence] = useState<'online' | 'busy' | 'away' | 'dnd'>(
    (user?.presence_status as 'online' | 'busy' | 'away' | 'dnd') || 'online'
  );
  const [newChannelName, setNewChannelName] = useState('');
  const [messageText, setMessageText] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');

  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('Team Sync');
  const [meetingRoomUrl, setMeetingRoomUrl] = useState('');
  const [addToCalendar, setAddToCalendar] = useState(true);

  const loadConnect = async () => {
    const res = await apiFetch<{ channels: Channel[]; messages: Message[]; members: Member[] }>('/api/connect');
    setChannels(res.channels);
    setMessages(res.messages);
    setMembers(res.members);
    if (!activeChanId && res.channels[0]) setActiveChanId(res.channels[0].id);
  };

  useEffect(() => {
    loadConnect();

    // Connect live SSE stream with credentials + resilient fallback polling
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/connect/stream', { withCredentials: true });
      es.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse((ev as MessageEvent).data) as Message;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        } catch {
          // ignore parse issue
        }
      });
      es.addEventListener('refresh', () => {
        loadConnect();
      });
    } catch {
      // fallback polling handles updates
    }
    const timer = window.setInterval(loadConnect, 15000);
    return () => {
      window.clearInterval(timer);
      es?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePresenceChange = async (nextStatus: typeof presence) => {
    setPresence(nextStatus);
    await apiFetch('/api/connect/presence', {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    loadConnect();
  };

  const handleCreateChannel = async (type: 'channel' | 'dm', nameOverride?: string) => {
    const targetName = nameOverride || newChannelName.trim();
    if (!targetName) return;
    const ws = activeWorkspace === 'All' ? 'SOUL Core' : activeWorkspace;
    const res = await apiFetch<{ channel: Channel }>('/api/connect/channels', {
      method: 'POST',
      body: JSON.stringify({ name: targetName, channel_type: type, workspace_name: ws }),
    });
    setNewChannelName('');
    setChannels((prev) => [...prev, res.channel]);
    setActiveChanId(res.channel.id);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChanId || !messageText.trim()) return;
    const res = await apiFetch<{ message: Message }>('/api/connect/messages', {
      method: 'POST',
      body: JSON.stringify({
        channel_id: activeChanId,
        body: messageText,
        attachment_name: attachmentName,
        reply_to_id: replyingTo?.id || '',
      }),
    });
    setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
    setMessageText('');
    setAttachmentName('');
    setReplyingTo(null);
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!editingMsgText.trim()) return;
    await apiFetch(`/api/connect/messages/${msgId}`, {
      method: 'PATCH',
      body: JSON.stringify({ body: editingMsgText }),
    });
    setEditingMsgId(null);
    setEditingMsgText('');
    loadConnect();
  };

  const handleDeleteMsg = async (msgId: string) => {
    await apiFetch(`/api/connect/messages/${msgId}`, { method: 'DELETE' });
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
  };

  const handleTogglePin = async (msg: Message) => {
    await apiFetch(`/api/connect/messages/${msg.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ pinned: !msg.pinned }),
    });
    loadConnect();
  };

  const handleAddReaction = async (msgId: string, emoji: string) => {
    await apiFetch(`/api/connect/messages/${msgId}`, {
      method: 'PATCH',
      body: JSON.stringify({ reaction: emoji }),
    });
    loadConnect();
  };

  const handleWorkspacePick = (item: SharedFileItem) => {
    setAttachmentName(`${item.title} (SOUL ${item.app})`);
  };

  const openMeetingModal = () => {
    const slug = `soul-${(activeChan?.name || 'room').replace(/[^a-z0-9]/gi, '').toLowerCase()}-${Math.random().toString(36).slice(2, 7)}`;
    setMeetingRoomUrl(`https://meet.jit.si/${slug}`);
    setMeetingTitle(`${activeChan?.name || 'Team'} Huddle`);
    setMeetingModalOpen(true);
  };

  const handleLaunchMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChanId || !meetingRoomUrl.trim()) return;
    await apiFetch('/api/connect/messages', {
      method: 'POST',
      body: JSON.stringify({
        channel_id: activeChanId,
        body: `Started meeting: ${meetingTitle}`,
        meeting_url: meetingRoomUrl.trim(),
      }),
    });
    if (addToCalendar) {
      const start = new Date();
      const end = new Date(start.getTime() + 30 * 60000);
      await apiFetch('/api/calendar', {
        method: 'POST',
        body: JSON.stringify({
          title: meetingTitle,
          description: `Meeting room: ${meetingRoomUrl.trim()}`,
          start_iso: start.toISOString(),
          end_iso: end.toISOString(),
          color: '#4B53BC',
          calendar_name: 'Work',
        }),
      }).catch(() => {});
    }
    setMeetingModalOpen(false);
    loadConnect();
  };

  const visibleChannels = useMemo(() => {
    return channels.filter((c) => activeWorkspace === 'All' || c.workspace_name === activeWorkspace);
  }, [channels, activeWorkspace]);

  const activeChan = channels.find((c) => c.id === activeChanId);
  const chanMessages = messages
    .filter((m) => m.channel_id === activeChanId)
    .filter((m) => !search.trim() || m.body.toLowerCase().includes(search.toLowerCase()) || m.sender_name.toLowerCase().includes(search.toLowerCase()));
  const sharedFiles = chanMessages.filter((m) => Boolean(m.attachment_name));
  const pinnedMessages = chanMessages.filter((m) => Boolean(m.pinned));

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Teams Channels & Members Sidebar */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-3 shrink-0">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded bg-[#4B53BC] text-white flex items-center justify-center">
              <MessageSquare className="w-3 h-3" />
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              SOUL Connect
            </span>
          </div>
          <select
            aria-label="My presence status"
            value={presence}
            onChange={(e) => handlePresenceChange(e.target.value as typeof presence)}
            className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-[11px] capitalize"
          >
            <option value="online">Online</option>
            <option value="busy">Busy</option>
            <option value="away">Away</option>
            <option value="dnd">DND</option>
          </select>
        </div>

        {/* Workspace Filter */}
        <select
          aria-label="Workspace filter"
          value={activeWorkspace}
          onChange={(e) => setActiveWorkspace(e.target.value)}
          className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs font-medium"
        >
          <option value="All">All Workspaces</option>
          {WORKSPACES.map((ws) => (
            <option key={ws} value={ws}>{ws}</option>
          ))}
        </select>

        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-1">Channels</div>
          <div className="space-y-0.5 max-h-48 overflow-y-auto">
            {visibleChannels.filter((c) => c.channel_type === 'channel').map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveChanId(c.id)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium ${
                  activeChanId === c.id ? 'bg-indigo-50 text-[#4B53BC] dark:bg-indigo-950/40 dark:text-indigo-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Hash className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-1">
            <input
              type="text"
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder="New channel..."
              className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
            />
            <button type="button" onClick={() => handleCreateChannel('channel')} aria-label="Create channel" className="p-1.5 rounded bg-[#4B53BC] text-white shrink-0">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-1">Direct Messages</div>
          <div className="space-y-0.5">
            {members.map((m) => {
              const dot = PRESENCE_DOT[m.presence_status || 'online'] || 'bg-emerald-500';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    const existing = channels.find((c) => c.channel_type === 'dm' && c.name === m.display_name);
                    if (existing) setActiveChanId(existing.id);
                    else handleCreateChannel('dm', m.display_name);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
                    <span className="truncate">{m.display_name}</span>
                  </span>
                  <span className="text-[10px] text-slate-400">{m.role.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Teams Main Chat Stage */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div className="font-display font-bold text-sm flex items-center gap-2">
              {activeChan?.channel_type === 'dm' ? <MessageSquare className="w-4 h-4 text-[#4B53BC]" /> : <Hash className="w-4 h-4 text-[#4B53BC]" />}
              <span>{activeChan?.name || 'Select a channel'}</span>
            </div>
            <div className="flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setChannelTab('posts')}
                className={`px-2.5 py-1 rounded font-medium ${channelTab === 'posts' ? 'bg-indigo-50 text-[#4B53BC] dark:bg-indigo-950/40 dark:text-indigo-300' : 'text-slate-500'}`}
              >
                Posts
              </button>
              <button
                type="button"
                onClick={() => setChannelTab('files')}
                className={`px-2.5 py-1 rounded font-medium ${channelTab === 'files' ? 'bg-indigo-50 text-[#4B53BC] dark:bg-indigo-950/40 dark:text-indigo-300' : 'text-slate-500'}`}
              >
                Files ({sharedFiles.length})
              </button>
              <button
                type="button"
                onClick={() => setChannelTab('pinned')}
                className={`px-2.5 py-1 rounded font-medium ${channelTab === 'pinned' ? 'bg-indigo-50 text-[#4B53BC] dark:bg-indigo-950/40 dark:text-indigo-300' : 'text-slate-500'}`}
              >
                Pinned ({pinnedMessages.length})
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search messages..." className="pl-8 pr-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
            </div>
            <button
              type="button"
              onClick={openMeetingModal}
              className="px-2.5 py-1.5 rounded-md bg-[#4B53BC] hover:bg-[#3F46A6] text-white text-xs font-medium flex items-center gap-1"
            >
              <Video className="w-3.5 h-3.5" /> Meet Now
            </button>
          </div>
        </div>

        {channelTab === 'files' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-2">
            {sharedFiles.length === 0 ? (
              <div className="text-center text-xs text-slate-500 py-10">No files referenced in this channel yet.</div>
            ) : (
              sharedFiles.map((f) => (
                <div key={f.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] px-4 py-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[#4B53BC]" />
                    <span className="font-semibold">{f.attachment_name}</span>
                  </div>
                  <span className="text-slate-500">Shared by {f.sender_name} · {new Date(f.created_at).toLocaleDateString()}</span>
                </div>
              ))
            )}
          </div>
        ) : channelTab === 'pinned' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {pinnedMessages.length === 0 ? (
              <div className="text-center text-xs text-slate-500 py-10">No pinned messages in this channel.</div>
            ) : (
              pinnedMessages.map((msg) => (
                <div key={msg.id} className="rounded-xl border border-[#4B53BC]/50 bg-white dark:bg-[#141821] p-4 space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold">{msg.sender_name}</span>
                    <button type="button" onClick={() => handleTogglePin(msg)} className="text-[#4B53BC] hover:underline">Unpin</button>
                  </div>
                  <div className="text-sm whitespace-pre-wrap">{msg.body}</div>
                </div>
              ))
            )}
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {chanMessages.length === 0 ? (
                <div className="text-center text-xs text-slate-500 py-10">No messages in this conversation yet.</div>
              ) : (
                chanMessages.map((msg) => {
                  const isPinned = Boolean(msg.pinned);
                  const msgReacts = msg.reactions || {};
                  const parentMsg = msg.reply_to_id ? messages.find((m) => m.id === msg.reply_to_id) : null;
                  const isMine = msg.sender_id === user?.id;
                  return (
                    <div
                      key={msg.id}
                      className={`rounded-xl border bg-white dark:bg-[#141821] px-4 py-3 space-y-1.5 ${
                        isPinned ? 'border-[#4B53BC] ring-1 ring-[#4B53BC]/30' : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{msg.sender_name}</span>
                          {isPinned && <span className="text-[10px] font-semibold text-[#4B53BC]">Pinned</span>}
                          {msg.edited_at && <span className="text-[10px] text-slate-400">(edited)</span>}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-400 tabular-nums">{new Date(msg.created_at).toLocaleTimeString()}</span>
                          <button type="button" aria-label="Reply to message" onClick={() => setReplyingTo(msg)} className="p-1 rounded text-slate-400 hover:text-[#4B53BC]">
                            <Reply className="w-3 h-3" />
                          </button>
                          <button type="button" aria-label="Pin message" onClick={() => handleTogglePin(msg)} className={`p-1 rounded ${isPinned ? 'text-[#4B53BC]' : 'text-slate-400 hover:text-slate-700'}`}>
                            <Pin className="w-3 h-3" />
                          </button>
                          {isMine && (
                            <>
                              <button
                                type="button"
                                aria-label="Edit message"
                                onClick={() => { setEditingMsgId(msg.id); setEditingMsgText(msg.body); }}
                                className="p-1 rounded text-slate-400 hover:text-[#4B53BC]"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete message"
                                onClick={() => handleDeleteMsg(msg.id)}
                                className="p-1 rounded text-slate-400 hover:text-red-500"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {parentMsg && (
                        <div className="px-2.5 py-1 rounded bg-slate-100 dark:bg-[#0D1017] text-[11px] text-slate-500 truncate">
                          Replying to <strong>{parentMsg.sender_name}</strong>: {parentMsg.body}
                        </div>
                      )}

                      {editingMsgId === msg.id ? (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={editingMsgText}
                            onChange={(e) => setEditingMsgText(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
                          />
                          <button type="button" onClick={() => handleSaveEdit(msg.id)} className="p-1.5 rounded bg-[#4B53BC] text-white"><Check className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => setEditingMsgId(null)} className="p-1.5 rounded border border-slate-300 dark:border-slate-700"><X className="w-3.5 h-3.5" /></button>
                        </div>
                      ) : (
                        <div className="text-sm whitespace-pre-wrap">{msg.body}</div>
                      )}

                      {msg.meeting_url && (
                        <div className="mt-2 p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <Video className="w-4 h-4 text-[#4B53BC]" />
                            <span className="font-semibold">Live Meeting Room Ready</span>
                          </div>
                          <a
                            href={msg.meeting_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1 rounded bg-[#4B53BC] text-white font-medium flex items-center gap-1"
                          >
                            Join Call <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}

                      {msg.attachment_name && (
                        <div className="mt-1 text-xs text-[#4B53BC] dark:text-indigo-400 flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> {msg.attachment_name}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 pt-1">
                        {['👍', '✅', '🚀'].map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleAddReaction(msg.id, emoji)}
                            className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            {emoji} {msgReacts[emoji] ? <span className="tabular-nums font-semibold">{msgReacts[emoji]}</span> : null}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {attachmentName && (
              <div className="px-4 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-indigo-50/70 dark:bg-indigo-950/30 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5"><Paperclip className="w-3.5 h-3.5 text-[#4B53BC]" /> Attached: {attachmentName}</span>
                <button type="button" onClick={() => setAttachmentName('')}><X className="w-3.5 h-3.5" /></button>
              </div>
            )}

            {replyingTo && (
              <div className="px-4 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#181C26] flex items-center justify-between text-xs">
                <span className="truncate text-slate-600 dark:text-slate-300">
                  Replying to <strong>{replyingTo.sender_name}</strong>: &ldquo;{replyingTo.body.slice(0, 70)}&rdquo;
                </span>
                <button type="button" aria-label="Cancel reply" onClick={() => setReplyingTo(null)}><X className="w-3.5 h-3.5" /></button>
              </div>
            )}

            <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] space-y-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setMessageText((p) => (p ? `${p}\n` : '') + 'Daily Standup — Done: ... | Next: ... | Blockers: None')}
                  className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500"
                >
                  + Standup
                </button>
                <button
                  type="button"
                  onClick={() => setMessageText((p) => `${p}\`\`\`\n// snippet\n\`\`\``)}
                  className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 flex items-center gap-1"
                >
                  <Code className="w-3 h-3" /> Code Block
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder={`Message ${activeChan?.name || 'channel'}...`}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm"
                />
                <button
                  type="button"
                  aria-label="Share workspace file"
                  onClick={() => setPickerOpen(true)}
                  className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#4B53BC] hover:bg-[#3F46A6] text-white text-xs font-medium flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Meet Now Modal */}
      {meetingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <form onSubmit={handleLaunchMeeting} className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Video className="w-4 h-4 text-[#4B53BC]" /> Launch SOUL Meeting
              </h3>
              <button type="button" onClick={() => setMeetingModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <label className="block">
              Meeting Title
              <input type="text" required value={meetingTitle} onChange={(e) => setMeetingTitle(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm" />
            </label>
            <label className="block">
              Meeting Room URL
              <input type="url" required value={meetingRoomUrl} onChange={(e) => setMeetingRoomUrl(e.target.value)} className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono" />
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={addToCalendar} onChange={(e) => setAddToCalendar(e.target.checked)} />
              <CalendarPlus className="w-3.5 h-3.5 text-[#4B53BC]" />
              <span>Also add 30-minute event to SOUL Calendar</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setMeetingModalOpen(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#4B53BC] text-white font-medium">Post Meeting Card</button>
            </div>
          </form>
        </div>
      )}

      <SharedFilePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={handleWorkspacePick}
        title="Share Workspace File in Channel"
      />
    </div>
  );
}
