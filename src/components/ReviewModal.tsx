import { useState } from 'react';
import { Star, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  chatId: string;
  reviewedUserId: string;
  reviewedUserName: string;
  onSuccess: () => void;
}

export default function ReviewModal({
  isOpen,
  onClose,
  chatId,
  reviewedUserId,
  reviewedUserName,
  onSuccess,
}: ReviewModalProps) {
  const { user } = useAuth();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || rating === 0) return;

    setSubmitting(true);
    setError('');

    try {
      // Check if review already exists
      const { data: existingReview } = await supabase
        .from('reviews')
        .select('*')
        .eq('reviewer_id', user.id)
        .eq('reviewed_user_id', reviewedUserId)
        .eq('chat_id', chatId)
        .single();

      if (existingReview) {
        setError('Ya has dejado una reseña para esta transacción');
        return;
      }

      // Create review
      const { error: insertError } = await supabase.from('reviews').insert({
        reviewer_id: user.id,
        reviewed_user_id: reviewedUserId,
        chat_id: chatId,
        rating,
        comment: comment.trim() || null,
      });

      if (insertError) throw insertError;

      onSuccess();
      onClose();
      setRating(0);
      setComment('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Error al enviar la reseña'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderStars = (interactive: boolean = false) => {
    return (
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => interactive && setRating(star)}
            disabled={!interactive}
            className={`transition-colors ${
              interactive
                ? 'hover:scale-110 cursor-pointer'
                : 'cursor-default'
            }`}
          >
            <Star
              size={32}
              className={
                star <= rating
                  ? 'fill-yellow-400 text-yellow-400'
                  : 'text-gray-300'
              }
            />
          </button>
        ))}
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div
        className="absolute inset-0"
        aria-hidden
        onClick={() => !submitting && onClose()}
      />
      <div className="relative bg-white rounded-xl shadow-lg max-w-md w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Calificar a {reviewedUserName}
          </h3>
          <button
            type="button"
            onClick={() => !submitting && onClose()}
            className="text-gray-400 hover:text-gray-600 p-1"
            aria-label="Cerrar"
          >
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Calificación *
            </label>
            {renderStars(true)}
            {rating === 0 && (
              <p className="text-xs text-gray-500 mt-1">
                Selecciona una calificación de 1 a 5 estrellas
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Comentario (opcional)
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="Cuéntanos tu experiencia..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#1B4FD8] focus:border-transparent outline-none resize-none"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => onClose()}
              disabled={submitting}
              className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || rating === 0}
              className="flex-1 px-4 py-2.5 bg-[#1B4FD8] text-white rounded-lg font-medium hover:bg-[#1640b8] disabled:opacity-50"
            >
              {submitting ? 'Enviando...' : 'Enviar reseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
