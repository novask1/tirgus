import { useState, useEffect } from 'react';
import { MessageCircle, User } from 'lucide-react';
import { supabase, Chat } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';

interface ChatListProps {
  onSelectChat: (chatId: string) => void;
}

export default function ChatList({ onSelectChat }: ChatListProps) {
  const { user } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      loadChats();

      const channel = supabase
        .channel('chatlist-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, () => {
          loadChats();
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
          loadChats();
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [user]);

  const loadChats = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('chats')
        .select(`
          *,
          listings(id, title, photos, price),
          buyer:profiles!chats_buyer_id_fkey(id, full_name, avatar_url),
          seller:profiles!chats_seller_id_fkey(id, full_name, avatar_url)
        `)
        .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`)
        .order('updated_at', { ascending: false });

      if (error) throw error;
      setChats(data || []);

      // Load unread counts for each chat
      if (data && data.length > 0) {
        const counts: Record<string, number> = {};
        for (const chat of data) {
          // Get last seen for this user
          const { data: readData } = await supabase
            .from('chat_reads')
            .select('last_seen')
            .eq('chat_id', chat.id)
            .eq('user_id', user.id)
            .maybeSingle();

          const lastSeen = readData?.last_seen || '1970-01-01';

          // Count messages sent by other user after last_seen
          const { count } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('chat_id', chat.id)
            .neq('sender_id', user.id)
            .gt('created_at', lastSeen);

          counts[chat.id] = count || 0;
        }
        setUnreadCounts(counts);
      }
    } catch (error) {
      console.error('Error loading chats:', error);
    } finally {
      setLoading(false);
    }
  };

  const totalUnread = Object.values(unreadCounts).reduce((a, b) => a + b, 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1B4FD8]"></div>
      </div>
    );
  }

  if (chats.length === 0) {
    return (
      <div className="text-center py-12">
        <MessageCircle size={48} className="mx-auto text-gray-400 mb-4" />
        <p className="text-gray-500">No tienes conversaciones</p>
        <p className="text-sm text-gray-400 mt-2">
          Inicia una conversación contactando a un vendedor
        </p>
      </div>
    );
  }

  return (
    <div>
      {totalUnread > 0 && (
        <div className="px-4 py-2 bg-blue-50 border-b border-blue-100">
          <p className="text-sm text-[#1B4FD8] font-medium">
            {totalUnread} mensaje{totalUnread > 1 ? 's' : ''} sin leer
          </p>
        </div>
      )}
      <div className="divide-y divide-gray-200">
        {chats.map((chat) => {
          const otherUser = chat.buyer_id === user?.id ? chat.seller : chat.buyer;
          const listing = chat.listings;
          const unread = unreadCounts[chat.id] || 0;

          return (
            <button
              key={chat.id}
              onClick={() => onSelectChat(chat.id)}
              className="w-full p-4 hover:bg-gray-50 transition-colors text-left flex gap-3"
            >
              <div className="flex-shrink-0">
                {listing?.photos && listing.photos.length > 0 ? (
                  <img
                    src={listing.photos[0]}
                    alt={listing.title}
                    className="w-16 h-16 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-gray-200 flex items-center justify-center">
                    <MessageCircle size={24} className="text-gray-400" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  {otherUser?.avatar_url ? (
                    <img
                      src={otherUser.avatar_url}
                      alt={otherUser.full_name || 'Usuario'}
                      className="w-6 h-6 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center">
                      <User size={14} className="text-gray-400" />
                    </div>
                  )}
                  <p className="font-medium text-gray-900 truncate">
                    {otherUser?.full_name || 'Usuario'}
                  </p>
                </div>
                <p className="text-sm text-gray-600 truncate">{listing?.title}</p>
                <p className="text-sm font-medium text-[#1B4FD8] mt-1">
                  S/ {listing?.price?.toFixed(2)}
                </p>
              </div>

              {/* Unread badge */}
              {unread > 0 && (
                <div className="flex-shrink-0 flex items-center">
                  <span className="bg-[#1B4FD8] text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center">
                    {unread > 9 ? '9+' : unread}
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
