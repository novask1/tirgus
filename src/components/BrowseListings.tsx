import { useState, useEffect } from 'react';
import { Search } from 'lucide-react';
import { supabase, Listing, CATEGORIES } from '../lib/supabase';

interface BrowseListingsProps {
  onSelectListing: (listingId: string) => void;
  onSelectProfile: (userId: string) => void;
}

export default function BrowseListings({ onSelectListing, onSelectProfile }: BrowseListingsProps) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [filteredListings, setFilteredListings] = useState<Listing[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [userLatitude, setUserLatitude] = useState<number | null>(null);
  const [userLongitude, setUserLongitude] = useState<number | null>(null);
  const [selectedDistance, setSelectedDistance] = useState<number>(10);
  const [locationLoading, setLocationLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadListings();
  }, []);

  useEffect(() => {
    filterListings();
  }, [searchQuery, selectedCategory, userLatitude, userLongitude, selectedDistance, listings]);

  const loadListings = async () => {
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*, profiles(id, full_name, avatar_url)')
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setListings(data || []);
    } catch (error) {
      console.error('Error loading listings:', error);
    } finally {
      setLoading(false);
    }
  };

  // Haversine formula to calculate distance between two coordinates
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const handleGetUserLocation = async () => {
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta geolocalización');
      return;
    }

    setLocationLoading(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        });
      });

      setUserLatitude(position.coords.latitude);
      setUserLongitude(position.coords.longitude);
    } catch (err) {
      alert('No se pudo obtener tu ubicación. Inténtalo de nuevo.');
    } finally {
      setLocationLoading(false);
    }
  };

  const filterListings = () => {
    let filtered = [...listings];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (listing) =>
          listing.title.toLowerCase().includes(query) ||
          listing.description.toLowerCase().includes(query)
      );
    }

    if (selectedCategory) {
      filtered = filtered.filter((listing) => listing.category === selectedCategory);
    }

    // Distance filtering
    if (userLatitude !== null && userLongitude !== null) {
      filtered = filtered.filter((listing) => {
        if (!listing.latitude || !listing.longitude) return false;
        const distance = calculateDistance(
          userLatitude,
          userLongitude,
          listing.latitude,
          listing.longitude
        );
        return distance <= selectedDistance;
      });
    }

    setFilteredListings(filtered);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1B4FD8]"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="mb-6 space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar productos..."
            className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
          />
        </div>

        <div>
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-2">
              <button
                onClick={handleGetUserLocation}
                disabled={locationLoading}
                className="px-4 py-2 bg-[#1B4FD8] text-white rounded-lg font-medium hover:bg-[#1640b8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {locationLoading ? (
                  <div className="flex items-center gap-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    <span>Obteniendo...</span>
                  </div>
                ) : (
                  'Usar mi ubicación'
                )}
              </button>
              {userLatitude && userLongitude && (
                <span className="text-sm text-gray-600">
                  📍 Ubicación detectada
                </span>
              )}
            </div>
            {userLatitude && userLongitude && (
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">Distancia:</label>
                <select
                  value={selectedDistance}
                  onChange={(e) => setSelectedDistance(Number(e.target.value))}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
                >
                  <option value={5}>5 km</option>
                  <option value={10}>10 km</option>
                  <option value={20}>20 km</option>
                  <option value={50}>50 km</option>
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2">
          <button
            onClick={() => setSelectedCategory('')}
            className={`px-4 py-2 rounded-full whitespace-nowrap transition-colors ${
              selectedCategory === ''
                ? 'bg-[#1B4FD8] text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Todas
          </button>
          {CATEGORIES.map((category) => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`px-4 py-2 rounded-full whitespace-nowrap transition-colors ${
                selectedCategory === category
                  ? 'bg-[#1B4FD8] text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {filteredListings.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500">No se encontraron anuncios</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredListings.map((listing) => (
            <button
              key={listing.id}
              onClick={() => onSelectListing(listing.id)}
              className="bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow text-left"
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
                <div className="flex items-center justify-between mt-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (listing.profiles && onSelectProfile) {
                        onSelectProfile(listing.profiles.id);
                      }
                    }}
                    className="text-xs text-[#1B4FD8] hover:underline font-medium"
                  >
                    {listing.profiles?.full_name || 'Usuario'}
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-1">{listing.category}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
