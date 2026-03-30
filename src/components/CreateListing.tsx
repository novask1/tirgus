import { useState, useEffect } from 'react';
import { X, Upload, Video } from 'lucide-react';
import { supabase, CATEGORIES } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface CreateListingProps {
  onClose: () => void;
  onSuccess: () => void;
  editListingId?: string | null;
}

export default function CreateListing({
  onClose,
  onSuccess,
  editListingId = null,
}: CreateListingProps) {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [photos, setPhotos] = useState<File[]>([]);
  const [existingPhotoUrls, setExistingPhotoUrls] = useState<string[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [existingVideoUrl, setExistingVideoUrl] = useState<string | undefined>(undefined);
  const [loadError, setLoadError] = useState('');
  const [loadingListing, setLoadingListing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationSuggestions, setLocationSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const isEdit = Boolean(editListingId);

  useEffect(() => {
    if (!editListingId || !user) return;

    let cancelled = false;
    (async () => {
      setLoadingListing(true);
      setLoadError('');
      try {
        const { data, error: fetchError } = await supabase
          .from('listings')
          .select('*')
          .eq('id', editListingId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (fetchError) throw fetchError;
        if (!data) throw new Error('Anuncio no encontrado');
        if (cancelled) return;

        setTitle(data.title);
        setDescription(data.description);
        setPrice(String(data.price));
        setCategory(data.category);
        setLocation(data.location || '');
        setLatitude(data.latitude || undefined);
        setLongitude(data.longitude || undefined);
        setExistingPhotoUrls(data.photos || []);
        setExistingVideoUrl(data.video_url || undefined);
        setPhotos([]);
        setVideo(null);
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : 'Error al cargar el anuncio');
        }
      } finally {
        if (!cancelled) setLoadingListing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [editListingId, user]);

  const maxNewPhotoSlots = () =>
    Math.max(0, 5 - existingPhotoUrls.length - photos.length);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const cap = maxNewPhotoSlots();
      const newPhotos = Array.from(e.target.files).slice(0, cap);
      setPhotos([...photos, ...newPhotos]);
    }
  };

  const handleVideoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const videoElement = document.createElement('video');
      videoElement.preload = 'metadata';

      videoElement.onloadedmetadata = () => {
        window.URL.revokeObjectURL(videoElement.src);
        if (videoElement.duration > 30) {
          setError('El video debe durar máximo 30 segundos');
        } else {
          setVideo(file);
          setError('');
        }
      };

      videoElement.src = URL.createObjectURL(file);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos(photos.filter((_, i) => i !== index));
  };

  const removeExistingPhoto = (index: number) => {
    setExistingPhotoUrls(existingPhotoUrls.filter((_, i) => i !== index));
  };

  const searchLocation = async (query: string) => {
    if (query.length < 2) {
      setLocationSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&countrycodes=pe&format=json&limit=5`,
        {
          headers: {
            'User-Agent': 'TirgusApp/1.0',
          },
        }
      );

      if (!response.ok) {
        throw new Error('Error al buscar ubicaciones');
      }

      const data = await response.json();
      setLocationSuggestions(data);
      setShowSuggestions(true);
    } catch (err) {
      console.error('Error searching locations:', err);
      setLocationSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleLocationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setLocation(value);
    searchLocation(value);
  };

  const selectLocation = (suggestion: any) => {
    setLocation(suggestion.display_name);
    setLatitude(parseFloat(suggestion.lat));
    setLongitude(parseFloat(suggestion.lon));
    setShowSuggestions(false);
    setLocationSuggestions([]);
  };

  const handleGetLocation = async () => {
    if (!navigator.geolocation) {
      setError('Tu navegador no soporta geolocalización');
      return;
    }

    setLocationLoading(true);
    setError('');

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        });
      });

      const { latitude, longitude } = position.coords;
      
      // Reverse geocoding with OpenStreetMap Nominatim API
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=es`,
        {
          headers: {
            'User-Agent': 'TirgusApp/1.0',
          },
        }
      );

      if (!response.ok) {
        throw new Error('Error al obtener la ubicación');
      }

      const data = await response.json();
      
      // Try to get district or city from address
      const address = data.address;
      let locationName = '';
      
      if (address.suburb || address.district || address.town || address.village) {
        locationName = address.suburb || address.district || address.town || address.village;
      } else if (address.city) {
        locationName = address.city;
      } else if (address.state) {
        locationName = address.state;
      } else {
        locationName = data.display_name.split(',')[0];
      }

      setLocation(locationName);
      setLatitude(latitude);
      setLongitude(longitude);
    } catch (err) {
      setError(
        err instanceof Error 
          ? err.message 
          : 'No se pudo obtener tu ubicación. Por favor, ingrésala manualmente.'
      );
    } finally {
      setLocationLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setLoading(true);
    setError('');

    try {
      const uploadPhotos = async (files: File[]) => {
        const urls: string[] = [];
        for (const photo of files) {
          const fileExt = photo.name.split('.').pop();
          const fileName = `${user.id}/${Date.now()}-${Math.random()}.${fileExt}`;
          const { error: uploadError } = await supabase.storage
            .from('listings')
            .upload(fileName, photo);

          if (uploadError) throw uploadError;

          const {
            data: { publicUrl },
          } = supabase.storage.from('listings').getPublicUrl(fileName);

          urls.push(publicUrl);
        }
        return urls;
      };

      if (isEdit && editListingId) {
        const newUrls = await uploadPhotos(photos);
        const photoUrls = [...existingPhotoUrls, ...newUrls];

        let videoUrl: string | undefined = existingVideoUrl;
        if (video) {
          const fileExt = video.name.split('.').pop();
          const fileName = `${user.id}/${Date.now()}-video.${fileExt}`;
          const { error: uploadError } = await supabase.storage
            .from('listings')
            .upload(fileName, video);

          if (uploadError) throw uploadError;

          const {
            data: { publicUrl },
          } = supabase.storage.from('listings').getPublicUrl(fileName);

          videoUrl = publicUrl;
        }

        const { error: updateError } = await supabase
          .from('listings')
          .update({
            title,
            description,
            price: parseFloat(price),
            category,
            location: location.trim() || null,
            latitude: latitude || null,
            longitude: longitude || null,
            photos: photoUrls,
            video_url: videoUrl,
          })
          .eq('id', editListingId)
          .eq('user_id', user.id);

        if (updateError) throw updateError;
      } else {
        const photoUrls = await uploadPhotos(photos);

        let videoUrl: string | undefined;
        if (video) {
          const fileExt = video.name.split('.').pop();
          const fileName = `${user.id}/${Date.now()}-video.${fileExt}`;
          const { error: uploadError } = await supabase.storage
            .from('listings')
            .upload(fileName, video);

          if (uploadError) throw uploadError;

          const {
            data: { publicUrl },
          } = supabase.storage.from('listings').getPublicUrl(fileName);

          videoUrl = publicUrl;
        }

        const { error: insertError } = await supabase.from('listings').insert([
          {
            user_id: user.id,
            title,
            description,
            price: parseFloat(price),
            category,
            location: location.trim() || null,
            latitude: latitude || null,
            longitude: longitude || null,
            photos: photoUrls,
            video_url: videoUrl,
          },
        ]);

        if (insertError) throw insertError;
      }

      onSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEdit
            ? 'Error al actualizar el anuncio'
            : 'Error al crear el anuncio'
      );
    } finally {
      setLoading(false);
    }
  };

  const totalPhotos = existingPhotoUrls.length + photos.length;
  const canAddMorePhotos = totalPhotos < 5;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex justify-between items-center">
          <h2 className="text-xl font-bold text-gray-900">
            {isEdit ? 'Editar anuncio' : 'Publicar anuncio'}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>

        {isEdit && loadingListing && (
          <div className="flex items-center justify-center py-24">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1B4FD8]" />
          </div>
        )}

        {isEdit && loadError && !loadingListing && (
          <div className="p-6 space-y-4">
            <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">{loadError}</div>
            <button
              type="button"
              onClick={onClose}
              className="w-full px-4 py-2.5 bg-[#1B4FD8] text-white rounded-lg font-medium hover:bg-[#1640b8]"
            >
              Cerrar
            </button>
          </div>
        )}

        {(!isEdit || (!loadingListing && !loadError)) && (
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Título
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
              placeholder="iPhone 13 Pro Max"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Descripción
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              rows={4}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none resize-none"
              placeholder="Describe tu producto..."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Precio (S/)
              </label>
              <input
                type="number"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
                placeholder="100.00"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Categoría
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
              >
                <option value="">Seleccionar...</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Ubicación
            </label>
            <div className="relative">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={location}
                  onChange={handleLocationChange}
                  onFocus={() => setShowSuggestions(locationSuggestions.length > 0)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none"
                  placeholder="Ej: Miraflores, Lima"
                />
                <button
                  type="button"
                  onClick={handleGetLocation}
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
              </div>
              {showSuggestions && locationSuggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 bg-white border border-gray-300 rounded-lg shadow-lg z-10 mt-1 max-h-60 overflow-y-auto">
                  {locationSuggestions.map((suggestion, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => selectLocation(suggestion)}
                      className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                    >
                      <div className="text-sm font-medium text-gray-900">
                        {suggestion.display_name}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Fotos (máx. 5)
            </label>
            <div className="grid grid-cols-5 gap-2">
              {existingPhotoUrls.map((url, index) => (
                <div key={`existing-${url}-${index}`} className="relative aspect-square">
                  <img
                    src={url}
                    alt={`Foto ${index + 1}`}
                    className="w-full h-full object-cover rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => removeExistingPhoto(index)}
                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              {photos.map((photo, index) => (
                <div key={`new-${index}`} className="relative aspect-square">
                  <img
                    src={URL.createObjectURL(photo)}
                    alt={`Preview ${index + 1}`}
                    className="w-full h-full object-cover rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => removePhoto(index)}
                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
              {canAddMorePhotos && (
                <label className="aspect-square border-2 border-dashed border-gray-300 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-[#1B4FD8] hover:bg-blue-50 transition-colors">
                  <Upload size={20} className="text-gray-400" />
                  <span className="text-xs text-gray-500 mt-1">Agregar</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Video (opcional, máx. 30 seg)
            </label>
            {video ? (
              <div className="relative">
                <video
                  src={URL.createObjectURL(video)}
                  controls
                  className="w-full rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setVideo(null)}
                  className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-2 hover:bg-red-600"
                >
                  <X size={16} />
                </button>
              </div>
            ) : isEdit && existingVideoUrl ? (
              <div className="relative">
                <video src={existingVideoUrl} controls className="w-full rounded-lg" />
                <button
                  type="button"
                  onClick={() => setExistingVideoUrl(undefined)}
                  className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-2 hover:bg-red-600"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <label className="border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer hover:border-[#1B4FD8] hover:bg-blue-50 transition-colors">
                <Video size={32} className="text-gray-400 mb-2" />
                <span className="text-sm text-gray-600">Agregar video</span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleVideoChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2.5 bg-[#1B4FD8] text-white rounded-lg font-medium hover:bg-[#1640b8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading
                ? isEdit
                  ? 'Guardando...'
                  : 'Publicando...'
                : isEdit
                  ? 'Guardar'
                  : 'Publicar'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
