import React, { useEffect, useState } from 'react';
import { Hash, MessageSquare, Plus, Send, Search, Video, Paperclip, Pin, X, FileText, Reply, Code } from 'lucide-react';
import { apiFetch } from '../../lib/api';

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
  created_at: string;
}

interface Member {
  id: string;
  display_name: string;
  username: string;
  role: string;
}

interface DriveItem {
  id: string;
  name: string;
  item_type: string;
}

export function SoulConnect() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [activeChanId, setActiveChanId] = useState('');
  const [channelTab, setChannelTab] = useState<'posts' | 'files'>('posts');
  const [presence, setPresence] = useState<'Available' | 'Focus' | 'Away'>('Available');
  const [newChannelName, setNewChannelName] = useState('');
  const [messageText, setMessageText] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveItem[]>([]);
  const [reactions, setReactions] = useState<Record<string, Record<string, number>>>({});
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [meetingNotice, setMeetingNotice] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);

  const loadConnect = async () => {
    const res = await apiFetch<{ channels: Channel[]; messages: Message[]; members: Member[] }>('/api/connect');
    setChannels(res.channels);
    setMessages(res.messages);
    setMembers(res.members);
    if (!activeChanId && res.channels[0]) setActiveChanId(res.channels[0].id);
  };

  useEffect(() => {
    loadConnect();
    const timer = window.setInterval(loadConnect, 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreateChannel = async (type: 'channel' | 'dm', nameOverride?: string) => {
    const targetName = nameOverride || newChannelName.trim();
    if (!targetName) return;
    const res = await apiFetch<{ channel: Channel }>('/api/connect/channels', {
      method: 'POST',
      body: JSON.stringify({ name: targetName, channel_type: type }),
    });
    setNewChannelName('');
    setChannels((prev) => [...prev, res.channel]);
    setActiveChanId(res.channel.id);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChanId || !messageText.trim()) return;
    const composedBody = replyingTo
      ? `> @${replyingTo.sender_name}: "${replyingTo.body.slice(0, 90)}${replyingTo.body.length > 90 ? '...' : ''}"\n${messageText}`
      : messageText;
    const res = await apiFetch<{ message: Message }>('/api/connect/messages', {
      method: 'POST',
      body: JSON.stringify({
        channel_id: activeChanId,
        body: composedBody,
        attachment_name: attachmentName,
      }),
    });
    setMessages((prev) => [...prev, res.message]);
    setMessageText('');
    setAttachmentName('');
    setReplyingTo(null);
  };

  const openDrivePicker = async () => {
    setDrivePickerOpen((v) => !v);
    if (driveFiles.length === 0) {
      const res = await apiFetch<{ items: DriveItem[] }>('/api/drive');
      setDriveFiles(res.items.filter((i) => i.item_type === 'file'));
    }
  };

  const toggleReaction = (msgId: string, emoji: string) => {
    setReactions((prev) => {
      const cur = prev[msgId] || {};
      return {
        ...prev,
        [msgId]: { ...cur, [emoji]: (cur[emoji] || 0) + 1 },
      };
    });
  };

  const togglePin = (msgId: string) => {
    setPinnedIds((prev) => (prev.includes(msgId) ? prev.filter((id) => id !== msgId) : [...prev, msgId]));
  };

  const activeChan = channels.find((c) => c.id === activeChanId);
  const chanMessages = messages
    .filter((m) => m.channel_id === activeChanId)
    .filter((m) => !search.trim() || m.body.toLowerCase().includes(search.toLowerCase()) || m.sender_name.toLowerCase().includes(search.toLowerCase()));
  const sharedFiles = chanMessages.filter((m) => Boolean(m.attachment_name));

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Teams Channels & Members Sidebar */}
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-4 shrink-0">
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
            onChange={(e) => setPresence(e.target.value as typeof presence)}
            className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-[11px]"
          >
            <option value="Available">Available</option>
            <option value="Focus">Focus</option>
            <option value="Away">Away</option>
          </select>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-1">Channels</div>
          <div className="space-y-0.5">
            {channels.filter((c) => c.channel_type === 'channel').map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveChanId(c.id)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium ${
                  activeChanId === c.id ? 'bg-indigo-50 text-[#4B53BC] dark:bg-indigo-950/40 dark:text-indigo-300 font-semibold' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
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
              className="flex-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs"
            />
            <button type="button" onClick={() => handleCreateChannel('channel')} aria-label="Create channel" className="p-1.5 rounded bg-[#4B53BC] text-white">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-1">Direct Messages</div>
          <div className="space-y-0.5">
            {members.map((m) => (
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
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">{m.display_name}</span>
                </span>
                <span className="text-[10px] text-slate-400">{m.role.split(' ')[0]}</span>
              </button>
            ))}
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
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search messages..." className="pl-8 pr-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-xs" />
            </div>
            <button
              type="button"
              onClick={() => setMeetingNotice('WebRTC / LiveKit room adapter ready. Configure SFU endpoint to launch live video calls.')}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1"
            >
              <Video className="w-3.5 h-3.5 text-[#4B53BC]" /> Meet Now
            </button>
          </div>
        </div>

        {meetingNotice && (
          <div className="px-5 py-2 bg-indigo-50 dark:bg-indigo-950/50 border-b border-indigo-200 dark:border-indigo-900 text-xs text-indigo-700 dark:text-indigo-200 flex justify-between">
            <span>{meetingNotice}</span>
            <button type="button" onClick={() => setMeetingNotice('')} className="underline">Dismiss</button>
          </div>
        )}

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
                  <span className="text-slate-500">Shared by {f.sender_name}</span>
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
                  const isPinned = pinnedIds.includes(msg.id);
                  const msgReacts = reactions[msg.id] || {};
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
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-400 tabular-nums">{new Date(msg.created_at).toLocaleTimeString()}</span>
                          <button type="button" aria-label="Reply to message" onClick={() => setReplyingTo(msg)} className="p-1 rounded text-slate-400 hover:text-[#4B53BC]">
                            <Reply className="w-3 h-3" />
                          </button>
                          <button type="button" aria-label="Pin message" onClick={() => togglePin(msg.id)} className={`p-1 rounded ${isPinned ? 'text-[#4B53BC]' : 'text-slate-400 hover:text-slate-700'}`}>
                            <Pin className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="text-sm whitespace-pre-wrap">{msg.body}</div>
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
                            onClick={() => toggleReaction(msg.id, emoji)}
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

            {drivePickerOpen && (
              <div className="mx-4 mb-2 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] shadow-lg max-h-40 overflow-y-auto space-y-1 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-500">
                  <span>Attach File from SOUL Drive</span>
                  <button type="button" onClick={() => setDrivePickerOpen(false)}><X className="w-3.5 h-3.5" /></button>
                </div>
                {driveFiles.length === 0 ? (
                  <div className="text-slate-400 py-2">No files uploaded to SOUL Drive yet.</div>
                ) : (
                  driveFiles.map((df) => (
                    <button
                      key={df.id}
                      type="button"
                      onClick={() => {
                        setAttachmentName(df.name);
                        setDrivePickerOpen(false);
                      }}
                      className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <Paperclip className="w-3 h-3 text-[#4B53BC]" /> {df.name}
                    </button>
                  ))
                )}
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
                  aria-label="Attach Drive file"
                  onClick={openDrivePicker}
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
    </div>
  );
}
