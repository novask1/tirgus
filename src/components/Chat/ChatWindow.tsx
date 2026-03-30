import { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Send, User, CheckCircle } from 'lucide-react';
import { supabase, Chat, Message } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import ReviewModal from '../ReviewModal';

interface ChatWindowProps {
  chatId: string;
  onBack: () => void;
  onBackToHome: () => void;
}

export default function ChatWindow({ chatId, onBack, onBackToHome }: ChatWindowProps) {
  const { user } = useAuth();
  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadChat();
    loadMessages();
    checkIfReviewed();
    markChatAsRead();

    const channel = supabase
      .channel(`chat-${chatId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `chat_id=eq.${chatId}`,
        },
        (payload) => {
          const newMessage = payload.new as Message;
          
          // Fetch profile for the new message to show sender info
          const fetchProfileAndAddMessage = async () => {
            if (newMessage.sender_id) {
              const { data: profile } = await supabase
                .from('profiles')
                  .select('id, full_name, avatar_url')
                  .eq('id', newMessage.sender_id)
                  .single();
              
              const messageWithProfile: Message = {
                ...newMessage,
                profiles: profile ? {
                  id: profile.id,
                  full_name: profile.full_name,
                  avatar_url: profile.avatar_url
                } : undefined
              };
              
              setMessages(prev => {
                // Avoid duplicate messages
                const exists = prev.some(msg => msg.id === messageWithProfile.id);
                if (!exists) {
                  return [...prev, messageWithProfile];
                }
                return prev;
              });
              
              setTimeout(() => scrollToBottom(), 100);
            }
          };
          
          fetchProfileAndAddMessage();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [chatId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadChat = async () => {
    try {
      // First load the chat
      const { data: chatData, error: chatError } = await supabase
        .from('chats')
        .select('*')
        .eq('id', chatId)
        .single();

      if (chatError) throw chatError;

      // Then load the listing
      if (chatData?.listing_id) {
        const { data: listingData, error: listingError } = await supabase
          .from('listings')
          .select('id, title, photos, price')
          .eq('id', chatData.listing_id)
          .single();

        if (!listingError) {
          chatData.listings = listingData;
        }
      }

      // Load buyer profile
      if (chatData?.buyer_id) {
        const { data: buyerData, error: buyerError } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url')
          .eq('id', chatData.buyer_id)
          .single();

        if (!buyerError) {
          chatData.buyer = buyerData;
        }
      }

      // Load seller profile
      if (chatData?.seller_id) {
        const { data: sellerData, error: sellerError } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url')
          .eq('id', chatData.seller_id)
          .single();

        if (!sellerError) {
          chatData.seller = sellerData;
        }
      }

      setChat(chatData);
    } catch (error) {
      console.error('Error loading chat:', error);
    }
  };

  const checkIfReviewed = async () => {
    if (!user) return;
    
    try {
      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .eq('reviewer_id', user.id)
        .eq('chat_id', chatId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') throw error;
      setHasReviewed(!!data);
    } catch (error) {
      console.error('Error checking review status:', error);
    }
  };

  const markChatAsRead = async () => {
    if (!user || !chat) return;
    
    try {
      const updateField = user.id === chat.buyer_id ? 'buyer_last_seen' : 'seller_last_seen';
      
      const { error } = await supabase
        .from('chats')
        .update({ [updateField]: new Date().toISOString() })
        .eq('id', chatId);

      if (error) {
        console.error('Error marking chat as read:', error);
      }
    } catch (error) {
      console.error('Error marking chat as read:', error);
    }
  };

  const loadMessages = async () => {
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('chat_id', chatId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      
      // Load profiles for each message separately
      const messagesWithProfiles = await Promise.all(
        (data || []).map(async (message) => {
          if (message.sender_id) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('id, full_name, avatar_url')
              .eq('id', message.sender_id)
              .single();
            
            return {
              ...message,
              profiles: profile ? {
                id: profile.id,
                full_name: profile.full_name,
                avatar_url: profile.avatar_url
              } : undefined
            };
          }
          return message;
        })
      );
      
      setMessages(messagesWithProfiles);
    } catch (error) {
      console.error('Error loading messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user) return;

    try {
      const { error } = await supabase.from('messages').insert([
        {
          chat_id: chatId,
          sender_id: user.id,
          content: newMessage.trim(),
        },
      ]);

      if (error) throw error;

      await supabase
        .from('chats')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', chatId);

      setNewMessage('');
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  if (loading || !chat) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1B4FD8]"></div>
      </div>
    );
  }

  const otherUser = chat.buyer_id === user?.id ? chat.seller : chat.buyer;
  const listing = chat.listings;
  const isSold = chat.status === 'sold';
  const canReview = isSold && !hasReviewed && user;

  return (
    <div className="flex flex-col h-full">
      <div className="bg-white border-b border-gray-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <button
            onClick={onBack}
            className="flex items-center text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft size={20} className="mr-2" />
            Volver
          </button>
          <button
            onClick={onBackToHome}
            className="text-[#1B4FD8] font-medium hover:underline"
          >
            Ir al inicio
          </button>
        </div>
        <div className="flex items-center gap-3">
          {otherUser?.avatar_url ? (
            <img
              src={otherUser.avatar_url}
              alt={otherUser.full_name || 'Usuario'}
              className="w-10 h-10 rounded-full object-cover"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center">
              <User size={20} className="text-gray-400" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-medium text-gray-900">{otherUser?.full_name || 'Usuario'}</p>
            <p className="text-sm text-gray-500 truncate">{listing?.title}</p>
          </div>
          {listing && (
            <div className="text-right">
              <p className="text-sm font-medium text-[#1B4FD8]">
                S/ {listing.price.toFixed(2)}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => {
          const isOwn = message.sender_id === user?.id;
          return (
            <div
              key={message.id}
              className={`flex gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}
            >
              {!isOwn && (
                <div className="flex-shrink-0">
                  {message.profiles?.avatar_url ? (
                    <img
                      src={message.profiles.avatar_url}
                      alt={message.profiles.full_name || 'Usuario'}
                      className="w-8 h-8 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                      <User size={16} className="text-gray-400" />
                    </div>
                  )}
                </div>
              )}
              <div
                className={`max-w-xs lg:max-w-md px-4 py-2 rounded-2xl ${
                  isOwn
                    ? 'bg-[#1B4FD8] text-white'
                    : 'bg-gray-100 text-gray-900'
                }`}
              >
                <p className="break-words">{message.content}</p>
                <p
                  className={`text-xs mt-1 ${
                    isOwn ? 'text-blue-100' : 'text-gray-500'
                  }`}
                >
                  {new Date(message.created_at).toLocaleTimeString('es-PE', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
        
        {/* Review prompt for sold items */}
        {canReview && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
            <CheckCircle className="text-green-600 mx-auto mb-2" size={24} />
            <p className="text-green-800 font-medium mb-2">¡Esta venta ha sido completada!</p>
            <p className="text-green-700 text-sm mb-3">
              Califica a {otherUser?.full_name || 'la otra persona'} para ayudar a la comunidad
            </p>
            <button
              onClick={() => setShowReviewModal(true)}
              className="bg-green-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-green-700 transition-colors"
            >
              Dejar una reseña
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSendMessage} className="bg-white border-t border-gray-200 p-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Escribe un mensaje..."
            className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
          />
          <button
            type="submit"
            disabled={!newMessage.trim()}
            className="bg-[#1B4FD8] text-white p-2 rounded-full hover:bg-[#1640b8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send size={20} />
          </button>
        </div>
      </form>
      
      {/* Review Modal */}
      {showReviewModal && otherUser && (
        <ReviewModal
          isOpen={showReviewModal}
          onClose={() => setShowReviewModal(false)}
          chatId={chatId}
          reviewedUserId={otherUser.id}
          reviewedUserName={otherUser.full_name || 'Usuario'}
          onSuccess={() => {
            setHasReviewed(true);
            setShowReviewModal(false);
          }}
        />
      )}
    </div>
  );
}
