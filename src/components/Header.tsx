import { useState, useEffect } from 'react';
import { Plus, MessageCircle, User, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

interface HeaderProps {
  onCreateListing: () => void;
  onShowChats: () => void;
  onGoHome: () => void;
  currentView: 'browse' | 'chats' | 'listing';
}

export default function Header({
  onCreateListing,
  onShowChats,
  onGoHome,
  currentView,
}: HeaderProps) {
  const { user, profile, signOut } = useAuth();
  const [totalUnread, setTotalUnread] = useState(0);

  useEffect(() => {
    if (user) {
      loadUnreadCount();

      const channel = supabase
        .channel('header-messages')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
          loadUnreadCount();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reads' }, () => {
          loadUnreadCount();
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [user]);

  const loadUnreadCount = async () => {
    if (!user) return;

    try {
      // Get all chats for this user
      const { data: chats } = await supabase
        .from('chats')
        .select('id')
        .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`);

      if (!chats || chats.length === 0) {
        setTotalUnread(0);
        return;
      }

      let total = 0;

      for (const chat of chats) {
        const { data: readData } = await supabase
          .from('chat_reads')
          .select('last_seen')
          .eq('chat_id', chat.id)
          .eq('user_id', user.id)
          .maybeSingle();

        const lastSeen = readData?.last_seen || '1970-01-01';

        const { count } = await supabase
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .eq('chat_id', chat.id)
          .neq('sender_id', user.id)
          .gt('created_at', lastSeen);

        total += count || 0;
      }

      setTotalUnread(total);
    } catch (error) {
      console.error('Error loading unread count:', error);
    }
  };

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
      <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
        <button
          type="button"
          onClick={onGoHome}
          className="text-2xl font-bold text-[#1B4FD8] hover:opacity-90 transition-opacity"
        >
          Tirgus
        </button>

        <div className="flex items-center gap-3">
          <button
            onClick={onCreateListing}
            className="bg-[#1B4FD8] text-white px-4 py-2 rounded-lg font-medium hover:bg-[#1640b8] transition-colors flex items-center gap-2"
          >
            <Plus size={20} />
            <span className="hidden sm:inline">Publicar</span>
          </button>

          <button
            onClick={onShowChats}
            className={`p-2 rounded-lg transition-colors relative ${
              currentView === 'chats'
                ? 'bg-[#1B4FD8] text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <MessageCircle size={24} />
            {totalUnread > 0 && (
              <div className="absolute -bottom-1 -right-1 bg-red-500
              text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">
                {totalUnread > 99 ? '99+' : totalUnread}
              </div>
            )}
          </button>

          <div className="relative group">
            <button className="p-2 rounded-lg text-gray-600 hover:bg-gray-100 transition-colors">
              <User size={24} />
            </button>
            <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
              <div className="p-3 border-b border-gray-200">
                <p className="font-medium text-gray-900 truncate">
                  {profile?.full_name || 'Usuario'}
                </p>
                <p className="text-sm text-gray-500 truncate">{profile?.email}</p>
              </div>
              <button
                onClick={signOut}
                className="w-full px-3 py-2 text-left text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
              >
                <LogOut size={16} />
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}