import { useState, useEffect } from 'react';
import { ArrowLeft, Upload, Star, MapPin, Package, ShoppingCart, Calendar } from 'lucide-react';
import { supabase, Listing, Review, Profile } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface ProfilePageProps {
  userId: string;
  onBack: () => void;
  onSelectListing: (listingId: string) => void;
}

export default function ProfilePage({ userId, onBack, onSelectListing }: ProfilePageProps) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [stats, setStats] = useState({
    activeListings: 0,
    totalSales: 0,
    totalPurchases: 0,
  });

  useEffect(() => {
    loadProfileData();
  }, [userId]);

  const loadProfileData = async () => {
    setLoading(true);
    try {
      // Load profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (profileError) throw profileError;
      setProfile(profileData);

      // Load user's active listings
      const { data: listingsData, error: listingsError } = await supabase
        .from('listings')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (listingsError) throw listingsError;
      setListings(listingsData || []);

      // Load reviews for this user
      const { data: reviewsData, error: reviewsError } = await supabase
        .from('reviews')
        .select('*, reviewer:profiles!reviews_reviewer_id_fkey(*)')
        .eq('reviewed_user_id', userId)
        .order('created_at', { ascending: false });

      if (reviewsError) throw reviewsError;
      setReviews(reviewsData || []);

      // Calculate average rating
      if (reviewsData && reviewsData.length > 0) {
        const avgRating = reviewsData.reduce((sum, review) => sum + review.rating, 0) / reviewsData.length;
        setAverageRating(Math.round(avgRating * 10) / 10);
      }

      // Calculate stats
      const { data: salesData } = await supabase
        .from('chats')
        .select('status')
        .eq('seller_id', userId)
        .eq('status', 'sold');

      const { data: purchasesData } = await supabase
        .from('chats')
        .select('status')
        .eq('buyer_id', userId)
        .eq('status', 'sold');

      setStats({
        activeListings: listingsData?.length || 0,
        totalSales: salesData?.length || 0,
        totalPurchases: purchasesData?.length || 0,
      });
    } catch (error) {
      console.error('Error loading profile data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0] || !user) return;

    const file = e.target.files[0];
    setUploadingAvatar(true);

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/avatar.${fileExt}`;
      
      // Upload avatar
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      // Update profile
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      // Reload profile data
      await loadProfileData();
    } catch (error) {
      console.error('Error uploading avatar:', error);
      alert('Error al subir la foto de perfil');
    } finally {
      setUploadingAvatar(false);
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

  if (!profile) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <button
          onClick={onBack}
          className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
        >
          <ArrowLeft size={20} className="mr-2" />
          Volver
        </button>
        <p className="text-center text-gray-500">Perfil no encontrado</p>
      </div>
    );
  }

  const isOwnProfile = user?.id === profile.id;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <button
        onClick={onBack}
        className="flex items-center text-gray-600 hover:text-gray-900 mb-4"
      >
        <ArrowLeft size={20} className="mr-2" />
        Volver
      </button>

      {/* Profile Header */}
      <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="relative">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name || 'Usuario'}
                className="w-20 h-20 rounded-full object-cover"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-gray-200 flex items-center justify-center">
                <Package size={32} className="text-gray-400" />
              </div>
            )}
            {isOwnProfile && (
              <label className="absolute bottom-0 right-0 bg-[#1B4FD8] text-white rounded-full p-2 cursor-pointer hover:bg-[#1640b8] transition-colors">
                <Upload size={16} />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  disabled={uploadingAvatar}
                  className="hidden"
                />
              </label>
            )}
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-bold text-gray-900">{profile.full_name || 'Usuario'}</h1>
            <div className="flex items-center gap-4 text-sm text-gray-600 mt-1">
              <div className="flex items-center gap-1">
                <Calendar size={16} />
                Miembro desde {new Date(profile.created_at).toLocaleDateString('es-PE')}
              </div>
              {profile.location && (
                <div className="flex items-center gap-1">
                  <MapPin size={16} />
                  {profile.location}
                </div>
              )}
            </div>
            {reviews.length > 0 && (
              <div className="flex items-center gap-2 mt-2">
                {renderStars(averageRating)}
                <span className="text-sm text-gray-600">
                  {averageRating} ({reviews.length} {reviews.length === 1 ? 'reseña' : 'reseñas'})
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-gray-200">
          <div className="text-center">
            <div className="text-2xl font-bold text-[#1B4FD8]">{stats.activeListings}</div>
            <div className="text-sm text-gray-600">Anuncios activos</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-[#1B4FD8]">{stats.totalSales}</div>
            <div className="text-sm text-gray-600">Ventas totales</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-[#1B4FD8]">{stats.totalPurchases}</div>
            <div className="text-sm text-gray-600">Compras totales</div>
          </div>
        </div>
      </div>

      {/* Active Listings */}
      {listings.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Anuncios activos</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {listings.map((listing) => (
              <button
                key={listing.id}
                onClick={() => onSelectListing(listing.id)}
                className="bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow text-left border border-gray-200"
              >
                <div className="aspect-square bg-gray-100">
                  {listing.photos && listing.photos.length > 0 ? (
                    <img
                      src={listing.photos[0]}
                      alt={listing.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-400">
                      Sin foto
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <h3 className="font-medium text-gray-900 truncate">{listing.title}</h3>
                  <p className="text-[#1B4FD8] font-bold text-lg mt-1">
                    S/ {listing.price.toFixed(2)}
                  </p>
                  {listing.location && (
                    <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
                      <span className="text-gray-400">📍</span>
                      <span className="truncate">{listing.location}</span>
                    </p>
                  )}
                  {reviews.length > 0 && (
                    <div className="flex items-center gap-1 mt-1">
                      {renderStars(averageRating, 14)}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Reviews */}
      {reviews.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Reseñas</h2>
          <div className="space-y-4">
            {reviews.map((review) => (
              <div key={review.id} className="border-b border-gray-200 pb-4 last:border-b-0">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-900">
                      {review.reviewer?.full_name || 'Usuario'}
                    </span>
                    {renderStars(review.rating, 16)}
                  </div>
                  <span className="text-sm text-gray-500">
                    {new Date(review.created_at).toLocaleDateString('es-PE')}
                  </span>
                </div>
                {review.comment && (
                  <p className="text-gray-600 text-sm">{review.comment}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {listings.length === 0 && reviews.length === 0 && (
        <div className="bg-white rounded-xl shadow-sm p-12 text-center">
          <Package size={48} className="text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500">Este usuario aún no tiene anuncios activos ni reseñas</p>
        </div>
      )}
    </div>
  );
}
