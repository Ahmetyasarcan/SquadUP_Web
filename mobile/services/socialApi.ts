import { supabase } from '../lib/supabase';
import { DeviceEventEmitter } from 'react-native';

const API_BASE = 'http://172.20.10.2:5000/api';

// Memory cache for mobile chatbot history
let mobileAIChatHistory: any[] = [];

// Try to use AsyncStorage if available, fallback to memory
let AsyncStorage: any = null;
try {
  AsyncStorage = require('@react-native-async-storage/async-storage').default;
} catch (e) {
  // Fallback if not installed
}

async function getAIChatHistory(): Promise<any[]> {
  if (AsyncStorage) {
    try {
      const raw = await AsyncStorage.getItem('chat_history_squad_ai');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return mobileAIChatHistory;
    }
  }
  return mobileAIChatHistory;
}

async function saveAIChatHistory(history: any[]) {
  mobileAIChatHistory = history;
  if (AsyncStorage) {
    try {
      await AsyncStorage.setItem('chat_history_squad_ai', JSON.stringify(history));
    } catch {
      // ignore
    }
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

async function getCurrentUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  return user;
}

function displayName(user: any): string {
  return user?.user_metadata?.name || user?.email || 'Kullanıcı';
}

// ─────────────────────────────────────────────────────────────────────────────
// USERS / SEARCH
// ─────────────────────────────────────────────────────────────────────────────

export async function searchUsers(query: string) {
  const { data, error } = await supabase
    .from('users')
    .select('id, name, email, interests, competition_level, reliability_score')
    .or(`name.ilike.%${query}%,email.ilike.%${query}%`)
    .limit(10);

  if (error) throw error;
  return data ?? [];
}

export async function getRealUserSuggestions() {
  const user = await getCurrentUser().catch(() => null);
  let query = supabase
    .from('users')
    .select('id, name, email, interests, competition_level, reliability_score')
    .limit(10);

  if (user) query = query.neq('id', user.id);

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

// ─────────────────────────────────────────────────────────────────────────────
// FRIENDS
// ─────────────────────────────────────────────────────────────────────────────

export async function sendFriendRequest(friendId: string) {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('friendships')
    .insert({
      user_id: user.id,
      friend_id: friendId,
      status: 'pending',
    })
    .select()
    .single();

  if (error) throw error;

  await supabase.from('notifications').insert({
    user_id: friendId,
    type: 'friend_request',
    title: 'Yeni Arkadaşlık İsteği',
    message: `${displayName(user)} sana arkadaşlık isteği gönderdi`,
    related_id: user.id,
  });

  return data;
}

export async function acceptFriendRequest(requestId: string) {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('friendships')
    .update({ status: 'accepted', updated_at: new Date().toISOString() })
    .eq('id', requestId)
    .select()
    .single();

  if (error) throw error;

  if (data?.user_id) {
    await supabase.from('notifications').insert({
      user_id: data.user_id,
      type: 'friend_accepted',
      title: 'Arkadaşlık İsteği Kabul Edildi',
      message: `${displayName(user)} arkadaşlık isteğini kabul etti`,
      related_id: user.id,
    });
  }

  return data;
}

export async function rejectFriendRequest(requestId: string) {
  const { data, error } = await supabase
    .from('friendships')
    .update({ status: 'rejected' })
    .eq('id', requestId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function removeFriend(friendshipId: string) {
  const { error } = await supabase
    .from('friendships')
    .delete()
    .eq('id', friendshipId);

  if (error) throw error;
}

export async function getFriends() {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('friendships')
    .select(
      `id, status, created_at,
       friend:friend_id ( id, name, email, interests, competition_level, reliability_score )`
    )
    .eq('user_id', user.id)
    .eq('status', 'accepted');

  if (error) throw error;
  return data ?? [];
}

export async function getFriendRequests() {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('friendships')
    .select(
      `id, created_at,
       requester:user_id ( id, name, email, interests, reliability_score )`
    )
    .eq('friend_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
}

// ─────────────────────────────────────────────────────────────────────────────
// NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────────────────

export async function getNotifications() {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) throw error;
  return data ?? [];
}

export async function markNotificationAsRead(notificationId: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', notificationId);

  if (error) throw error;
}

export async function markAllNotificationsAsRead() {
  const user = await getCurrentUser();

  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', user.id)
    .eq('read', false);

  if (error) throw error;
}

// ─────────────────────────────────────────────────────────────────────────────
// MESSAGES
// ─────────────────────────────────────────────────────────────────────────────

export async function sendMessage(receiverId: string, message: string) {
  const user = await getCurrentUser();

  if (receiverId === 'squad-ai-bot') {
    const userMsg = {
      id: `ai-user-${Date.now()}`,
      sender_id: user.id,
      receiver_id: 'squad-ai-bot',
      message: message,
      created_at: new Date().toISOString(),
      read: true,
    };
    
    // Save user message to history
    let history = await getAIChatHistory();
    if (history.length === 0) {
      // Add initial welcome message first if history was empty
      history.push({
        id: 'ai-welcome-msg',
        sender_id: 'squad-ai-bot',
        receiver_id: user.id,
        message: 'Merhaba! Ben SquadAI Asistanı. 🤖✨ SquadUp uygulamasında aktif aktiviteleri bulmana, yeni arkadaşlar edinmene veya oyun/spor ilanları aramana yardımcı olabilirim. Ne arıyorsun? (Örn: "Spor etkinliklerini listele")',
        created_at: new Date(Date.now() - 60000).toISOString(),
        read: true,
      });
    }
    history.push(userMsg);
    await saveAIChatHistory(history);

    // Call backend API for reply
    try {
      const response = await fetch(`${API_BASE}/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message }),
      });
      if (response.ok) {
        const resData = await response.json();
        const aiReplyMsg = {
          id: `ai-reply-${Date.now()}`,
          sender_id: 'squad-ai-bot',
          receiver_id: user.id,
          message: resData.reply,
          created_at: new Date().toISOString(),
          read: true,
        };
        history.push(aiReplyMsg);
        await saveAIChatHistory(history);
        
        // Trigger DeviceEventEmitter event so mobile app re-renders messages
        DeviceEventEmitter.emit('squad_ai_message_received', aiReplyMsg);
      }
    } catch (err) {
      console.error('SquadAI chatbot endpoint call failed:', err);
    }
    
    return userMsg;
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      sender_id: user.id,
      receiver_id: receiverId,
      message,
    })
    .select()
    .single();

  if (error) throw error;

  await supabase.from('notifications').insert({
    user_id: receiverId,
    type: 'message',
    title: 'Yeni Mesaj',
    message: `${displayName(user)} sana mesaj gönderdi`,
    related_id: user.id,
  });

  return data;
}

export interface Conversation {
  partnerId: string;
  partnerName: string;
  partnerEmail: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  isOwn: boolean;
}

export async function getConversations(): Promise<Conversation[]> {
  const user = await getCurrentUser();

  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const map = new Map<string, Conversation>();
  for (const msg of data ?? []) {
    const partnerId =
      msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;
    if (!map.has(partnerId)) {
      map.set(partnerId, {
        partnerId,
        partnerName: '',
        partnerEmail: '',
        lastMessage: msg.message,
        lastMessageAt: msg.created_at,
        unreadCount: 0,
        isOwn: msg.sender_id === user.id,
      });
    }
    if (!msg.read && msg.receiver_id === user.id) {
      map.get(partnerId)!.unreadCount++;
    }
  }

  const conversations = Array.from(map.values());
  if (conversations.length > 0) {
    const ids = conversations.map((c) => c.partnerId);
    const { data: users } = await supabase
      .from('users')
      .select('id, name, email')
      .in('id', ids);

    const userMap = new Map((users ?? []).map((u: any) => [u.id, u]));
    conversations.forEach((c) => {
      const u = userMap.get(c.partnerId) as any;
      if (u) {
        c.partnerName = u.name;
        c.partnerEmail = u.email;
      }
    });
  }

  // Prepend SquadAI conversation
  const aiHistory = await getAIChatHistory();
  const lastMsg = aiHistory.length > 0 ? aiHistory[aiHistory.length - 1] : null;
  const aiConv: Conversation = {
    partnerId: 'squad-ai-bot',
    partnerName: 'SquadAI Asistanı 🤖',
    partnerEmail: 'squadai@squadup.com',
    lastMessage: lastMsg ? lastMsg.message : 'Merhaba! Ben SquadAI. Sana uygun etkinlikleri bulmamı ister misin?',
    lastMessageAt: lastMsg ? lastMsg.created_at : new Date().toISOString(),
    unreadCount: 0,
    isOwn: lastMsg ? lastMsg.sender_id === user.id : false,
  };

  return [aiConv, ...conversations];
}

export async function getMessages(partnerId: string) {
  const user = await getCurrentUser();

  if (partnerId === 'squad-ai-bot') {
    const history = await getAIChatHistory();
    if (history.length === 0) {
      const defaultWelcome = {
        id: 'ai-welcome-msg',
        sender_id: 'squad-ai-bot',
        receiver_id: user.id,
        message: 'Merhaba! Ben SquadAI Asistanı. 🤖✨ SquadUp uygulamasında aktif aktiviteleri bulmana, yeni arkadaşlar edinmene veya oyun/spor ilanları aramana yardımcı olabilirim. Ne arıyorsun? (Örn: "Spor etkinliklerini listele")',
        created_at: new Date(Date.now() - 60000).toISOString(),
        read: true,
      };
      return [defaultWelcome];
    }
    return history;
  }

  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .or(
      `and(sender_id.eq.${user.id},receiver_id.eq.${partnerId}),` +
      `and(sender_id.eq.${partnerId},receiver_id.eq.${user.id})`
    )
    .order('created_at', { ascending: true });

  if (error) throw error;

  await supabase
    .from('messages')
    .update({ read: true })
    .eq('sender_id', partnerId)
    .eq('receiver_id', user.id)
    .eq('read', false);

  return data ?? [];
}

// ─────────────────────────────────────────────────────────────────────────────
// REALTIME SUBSCRIPTIONS
// ─────────────────────────────────────────────────────────────────────────────

export function subscribeToNotifications(
  userId: string,
  callback: (notification: any) => void
) {
  const topic = `notifications:${userId}`;
  supabase.getChannels().forEach((c) => {
    if (c.topic === `realtime:${topic}` || c.topic === topic) {
      supabase.removeChannel(c);
    }
  });

  return supabase
    .channel(topic)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      },
      (payload) => callback(payload.new)
    )
    .subscribe();
}

export function subscribeToMessages(
  userId: string,
  callback: (message: any) => void
) {
  const topic = `messages:${userId}`;
  supabase.getChannels().forEach((c) => {
    if (c.topic === `realtime:${topic}` || c.topic === topic) {
      supabase.removeChannel(c);
    }
  });

  return supabase
    .channel(topic)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `receiver_id=eq.${userId}`,
      },
      (payload) => callback(payload.new)
    )
    .subscribe();
}
