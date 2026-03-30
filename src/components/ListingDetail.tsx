import { useState, useEffect } from 'react';
import { ArrowLeft, MessageCircle, User, Pencil, Trash2, Tag, X, Star } from 'lucide-react';
import { supabase, Listing } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface ListingDetailProps {
  listingId: string;
  refreshToken?: number;
  onBack: () => void;
  onStartChat: (
    listingId: string,
    sellerId: string,
    initialMessage?: string
  ) => Promise<boolean>;
  onEditListing: (listingId: string) => void;
  onSelectProfile: (userId: string) => void;
}

export default function ListingDetail({
  listingId,
  refreshToken = 0,
  onBack,
  onStartChat,
  onEditListing,
  onSelectProfile,
}: ListingDetailProps) {
  const { user } = useAuth();
  const [listing, setListing] = useState<Listing | null>(null);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerPrice, setOfferPrice] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [offerSubmitting, setOfferSubmitting] = useState(false);
  const [offerError, setOfferError] = useState('');
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);

  useEffect(() => {
    loadListing();
  }, [listingId, refreshToken]);

  const loadListing = async () => {
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*, profiles(id, full_name, avatar_url, email)')
        .eq('id', listingId)
        .maybeSingle();

      if (error) throw error;
      setListing(data);

      // Load seller ratings
      if (data?.profiles?.id) {
        const { data: reviewsData, error: reviewsError } = await supabase
          .from('reviews')
          .select('rating')
          .eq('reviewed_user_id', data.profiles.id);

        if (!reviewsError && reviewsData) {
          const avgRating = reviewsData.length > 0 
            ? Math.round((reviewsData.reduce((sum, review) => sum + review.rating, 0) / reviewsData.length) * 10) / 10
            : 0;
          setAverageRating(avgRating);
          setTotalReviews(reviewsData.length);
        }
      }
    } catch (error) {
      console.error('Error loading listing:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteListing = async () => {
    if (!listing || !user) return;
    const ok = window.confirm(
      '¿Eliminar este anuncio? Esta acción no se puede deshacer.'
    );
    if (!ok) return;

    setDeleting(true);
    try {
      const { error } = await supabase
        .from('listings')
        .update({ status: 'deleted' })
        .eq('id', listing.id)
        .eq('user_id', user.id);

      if (error) throw error;
      onBack();
    } catch (error) {
      console.error('Error deleting listing:', error);
    } finally {
      setDeleting(false);
    }
  };

  const openOfferModal = () => {
    if (listing) {
      setOfferPrice(listing.price.toFixed(2));
      setOfferMessage('');
    }
    setOfferError('');
    setShowOfferModal(true);
  };

  const handleSubmitOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing || !user) return;

    const priceNum = parseFloat(offerPrice);
    if (Number.isNaN(priceNum) || priceNum <= 0) return;

    const parts = [`Oferta: S/ ${priceNum.toFixed(2)}`];
    if (offerMessage.trim()) {
      parts.push('', offerMessage.trim());
    }
    const initialMessage = parts.join('\n');

    setOfferSubmitting(true);
    setOfferError('');
    try {
      const ok = await onStartChat(listing.id, listing.user_id, initialMessage);
      if (ok) {
        setShowOfferModal(false);
        setOfferMessage('');
      } else {
        setOfferError('No se pudo iniciar el chat. Inténtalo de nuevo.');
      }
    } finally {
      setOfferSubmitting(false);
    }
  };

  const renderStars = (rating: number, size: number = 16) => {
    return (
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={size}
            className={star <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}
          />
        ))}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1B4FD8]"></div>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <button
          onClick={onBack}
          className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
        >
          <ArrowLeft size={20} className="mr-2" />
          Volver
        </button>
        <p className="text-center text-gray-500">Anuncio no encontrado</p>
      </div>
    );
  }

  const isOwnListing = user?.id === listing.user_id;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <button
        onClick={onBack}
        className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
      >
        <ArrowLeft size={20} className="mr-2" />
        Volver
      </button>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="grid md:grid-cols-2 gap-6 p-6">
          <div>
            <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden mb-4">
              {listing.photos && listing.photos.length > 0 ? (
                <img
                  src={listing.photos[selectedPhotoIndex]}
                  alt={listing.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-400">
                  Sin foto
                </div>
              )}
            </div>

            {listing.photos && listing.photos.length > 1 && (
              <div className="grid grid-cols-5 gap-2">
                {listing.photos.map((photo, index) => (
                  <button
                    key={index}
                    onClick={() => setSelectedPhotoIndex(index)}
                    className={`aspect-square rounded-lg overflow-hidden ${
                      selectedPhotoIndex === index
                        ? 'ring-2 ring-[#1B4FD8]'
                        : 'opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={photo}
                      alt={`${listing.title} ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {listing.video_url && (
              <div className="mt-4">
                <h3 className="font-medium text-gray-900 mb-2">Video</h3>
                <video
                  src={listing.video_url}
                  controls
                  className="w-full rounded-lg"
                />
              </div>
            )}
          </div>

          <div>
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-gray-900 mb-2">{listing.title}</h1>
              <p className="text-3xl font-bold text-[#1B4FD8]">
                S/ {listing.price.toFixed(2)}
              </p>
              {listing.location && (
                <p className="text-sm text-gray-600 mt-2 flex items-center gap-1">
                  <span className="text-gray-400">📍</span>
                  <span>{listing.location}</span>
                </p>
              )}
              <span className="inline-block mt-2 px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded-full">
                {listing.category}
              </span>
            </div>

            <div className="mb-6">
              <h2 className="font-semibold text-gray-900 mb-2">Descripción</h2>
              <p className="text-gray-600 whitespace-pre-wrap">{listing.description}</p>
            </div>

            <div className="border-t border-gray-200 pt-6">
              <h2 className="font-semibold text-gray-900 mb-3">Vendedor</h2>
              <div className="flex items-center gap-3 mb-4">
                <button
                  onClick={() => onSelectProfile && onSelectProfile(listing.profiles?.id || '')}
                  className="flex-shrink-0 hover:opacity-80 transition-opacity"
                >
                  {listing.profiles?.avatar_url ? (
                    <img
                      src={listing.profiles.avatar_url}
                      alt={listing.profiles.full_name || 'Usuario'}
                      className="w-12 h-12 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
                      <User size={24} className="text-gray-400" />
                    </div>
                  )}
                </button>
                <div className="flex-1">
                  <button
                    onClick={() => onSelectProfile && onSelectProfile(listing.profiles?.id || '')}
                    className="font-medium text-gray-900 hover:text-[#1B4FD8] hover:underline text-left"
                  >
                    {listing.profiles?.full_name || 'Usuario'}
                  </button>
                  <div className="flex items-center gap-2 mt-1">
                    {averageRating > 0 && (
                      <>
                        {renderStars(averageRating, 14)}
                        <span className="text-xs text-gray-500">
                          {averageRating} ({totalReviews} {totalReviews === 1 ? 'reseña' : 'reseñas'})
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-gray-500">
                    Miembro desde {new Date(listing.created_at).toLocaleDateString('es-PE')}
                  </p>
                </div>
              </div>

              {!isOwnListing && (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onStartChat(listing.id, listing.user_id)}
                    className="w-full bg-[#1B4FD8] text-white py-3 rounded-lg font-medium hover:bg-[#1640b8] transition-colors flex items-center justify-center gap-2"
                  >
                    <MessageCircle size={20} />
                    Contactar al vendedor
                  </button>
                  <button
                    type="button"
                    onClick={openOfferModal}
                    className="w-full border-2 border-[#1B4FD8] text-[#1B4FD8] py-3 rounded-lg font-medium hover:bg-blue-50 transition-colors flex items-center justify-center gap-2"
                  >
                    <Tag size={20} />
                    Hacer una oferta
                  </button>
                </div>
              )}

              {isOwnListing && (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onEditListing(listing.id)}
                    className="w-full bg-[#1B4FD8] text-white py-3 rounded-lg font-medium hover:bg-[#1640b8] transition-colors flex items-center justify-center gap-2"
                  >
                    <Pencil size={20} />
                    Editar anuncio
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteListing}
                    disabled={deleting}
                    className="w-full border-2 border-red-600 text-red-600 py-3 rounded-lg font-medium hover:bg-red-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Trash2 size={20} />
                    {deleting ? 'Eliminando…' : 'Eliminar anuncio'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showOfferModal && listing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div
            className="absolute inset-0"
            aria-hidden
            onClick={() => !offerSubmitting && setShowOfferModal(false)}
          />
          <div className="relative bg-white rounded-xl shadow-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Hacer una oferta</h3>
              <button
                type="button"
                onClick={() => !offerSubmitting && setShowOfferModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
                aria-label="Cerrar"
              >
                <X size={22} />
              </button>
            </div>
            <form onSubmit={handleSubmitOffer} className="space-y-4">
              {offerError && (
                <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{offerError}</div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tu oferta (S/)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Mensaje
                </label>
                <textarea
                  value={offerMessage}
                  onChange={(e) => setOfferMessage(e.target.value)}
                  rows={3}
                  placeholder="Nota opcional para el vendedor…"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none resize-none"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOfferModal(false)}
                  disabled={offerSubmitting}
                  className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={offerSubmitting}
                  className="flex-1 px-4 py-2.5 bg-[#1B4FD8] text-white rounded-lg font-medium hover:bg-[#1640b8] disabled:opacity-50"
                >
                  {offerSubmitting ? 'Enviando…' : 'Enviar oferta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
