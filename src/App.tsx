import { useState, useEffect } from 'react';
import { useAuth } from './contexts/AuthContext';
import Login from './components/Auth/Login';
import Register from './components/Auth/Register';
import Header from './components/Header';
import BrowseListings from './components/BrowseListings';
import ListingDetail from './components/ListingDetail';
import CreateListing from './components/CreateListing';
import Profile from './components/Profile';
import ChatList from './components/Chat/ChatList';
import ChatWindow from './components/Chat/ChatWindow';
import { supabase } from './lib/supabase';

type View = 'browse' | 'listing' | 'chats' | 'chat' | 'profile' | 'profile';

function App() {
  const { user, loading } = useAuth();
  const [authView, setAuthView] = useState<'login' | 'register'>('login');
  const [view, setView] = useState<View>('browse');
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [showCreateListing, setShowCreateListing] = useState(false);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [listingRefreshToken, setListingRefreshToken] = useState(0);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);

  useEffect(() => {
    if (!loading && user) {
      setView('browse');
    }
  }, [user, loading]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1B4FD8]"></div>
      </div>
    );
  }

  if (!user) {
    return authView === 'login' ? (
      <Login onSwitchToRegister={() => setAuthView('register')} />
    ) : (
      <Register onSwitchToLogin={() => setAuthView('login')} />
    );
  }

  const handleSelectListing = (listingId: string) => {
    setSelectedListingId(listingId);
    setView('listing');
  };

  const handleBackToBrowse = () => {
    setSelectedListingId(null);
    setView('browse');
  };

  const handleGoHome = () => {
    setSelectedListingId(null);
    setSelectedChatId(null);
    setView('browse');
  };

  const handleShowChats = () => {
    setView('chats');
    setSelectedChatId(null);
  };

  const handleSelectChat = (chatId: string) => {
    setSelectedChatId(chatId);
    setView('chat');
  };

  const handleBackToChats = () => {
    setSelectedChatId(null);
    setView('chats');
  };

  const handleSelectProfile = (userId: string) => {
    setSelectedProfileId(userId);
    setView('profile');
  };

  const handleBackFromProfile = () => {
    setSelectedProfileId(null);
    setView('browse');
  };

  const handleStartChat = async (
    listingId: string,
    sellerId: string,
    initialMessage?: string
  ): Promise<boolean> => {
    if (!user) return false;

    try {
      const { data: existingChat } = await supabase
        .from('chats')
        .select('id')
        .eq('listing_id', listingId)
        .eq('buyer_id', user.id)
        .maybeSingle();

      let chatId: string | null = existingChat?.id ?? null;

      if (!chatId) {
        const { data: newChat, error } = await supabase
          .from('chats')
          .insert([
            {
              listing_id: listingId,
              buyer_id: user.id,
              seller_id: sellerId,
            },
          ])
          .select()
          .single();

        if (error) throw error;
        chatId = newChat?.id ?? null;
      }

      if (chatId && initialMessage?.trim()) {
        const { error: msgError } = await supabase.from('messages').insert([
          {
            chat_id: chatId,
            sender_id: user.id,
            content: initialMessage.trim(),
          },
        ]);
        if (msgError) throw msgError;

        await supabase
          .from('chats')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', chatId);
      }

      if (chatId) {
        setSelectedChatId(chatId);
        setView('chat');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error starting chat:', error);
      return false;
    }
  };

  const handleCreateListingSuccess = () => {
    setShowCreateListing(false);
    const wasEdit = editingListingId !== null;
    setEditingListingId(null);
    if (!wasEdit) {
      setView('browse');
    } else {
      setListingRefreshToken((t) => t + 1);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <Header
        onCreateListing={() => {
          setEditingListingId(null);
          setShowCreateListing(true);
        }}
        onShowChats={handleShowChats}
        onGoHome={handleGoHome}
        currentView={view === 'chat' ? 'chats' : view}
        onUnreadCountChange={setTotalUnreadCount}
      />

      <main>
        {view === 'browse' && (
          <BrowseListings 
            onSelectListing={handleSelectListing} 
            onSelectProfile={handleSelectProfile}
          />
        )}

        {view === 'listing' && selectedListingId && (
          <ListingDetail
            listingId={selectedListingId}
            refreshToken={listingRefreshToken}
            onBack={handleBackToBrowse}
            onStartChat={handleStartChat}
            onEditListing={(id) => {
              setEditingListingId(id);
              setShowCreateListing(true);
            }}
            onSelectProfile={handleSelectProfile}
          />
        )}

        {view === 'chats' && (
          <div className="max-w-4xl mx-auto px-4 py-6">
            <div className="bg-white rounded-xl shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-200">
                <h2 className="text-xl font-bold text-gray-900">Mensajes</h2>
              </div>
              <ChatList onSelectChat={handleSelectChat} />
            </div>
          </div>
        )}

        {view === 'profile' && selectedProfileId && (
          <Profile
            userId={selectedProfileId}
            onBack={handleBackFromProfile}
            onSelectListing={handleSelectListing}
          />
        )}

        {view === 'chat' && selectedChatId && (
          <div className="max-w-4xl mx-auto px-4 py-6 h-[calc(100vh-80px)]">
            <div className="bg-white rounded-xl shadow-sm overflow-hidden h-full">
              <ChatWindow
                chatId={selectedChatId}
                onBack={handleBackToChats}
                onBackToHome={handleGoHome}
              />
            </div>
          </div>
        )}

        {view === 'profile' && selectedProfileId && (
          <Profile
            userId={selectedProfileId}
            onBack={handleBackFromProfile}
            onSelectListing={handleSelectListing}
          />
        )}
      </main>

      {showCreateListing && (
        <CreateListing
          editListingId={editingListingId}
          onClose={() => {
            setShowCreateListing(false);
            setEditingListingId(null);
          }}
          onSuccess={handleCreateListingSuccess}
        />
      )}
    </div>
  );
}

export default App;
