import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface Profile {
  id: string;
  email: string;
  full_name?: string;
  phone?: string;
  avatar_url?: string;
  location?: string;
  created_at: string;
  updated_at: string;
}

export interface Listing {
  id: string;
  user_id: string;
  title: string;
  description: string;
  price: number;
  category: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  photos: string[];
  video_url?: string;
  status: 'active' | 'sold' | 'deleted';
  created_at: string;
  updated_at: string;
  profiles?: Profile;
}

export interface Chat {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  status: 'active' | 'sold' | 'deleted';
  created_at: string;
  updated_at: string;
  listings?: Listing;
  buyer?: Profile;
  seller?: Profile;
  lastMessage?: {
    content: string;
    created_at: string;
  };
  buyer_last_seen?: string;
  seller_last_seen?: string;
  unreadCount?: number;
}

export interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  profiles?: {
    id: string;
    full_name?: string;
    avatar_url?: string;
  };
}

export interface Review {
  id: string;
  reviewer_id: string;
  reviewed_user_id: string;
  chat_id: string;
  rating: number; // 1-5 stars
  comment?: string;
  created_at: string;
  reviewer?: Profile;
  reviewed_user?: Profile;
  chat?: Chat;
}

export const CATEGORIES = [
  'Electronics',
  'Vehicles',
  'Books',
  'Furniture',
  'Sports',
  'Fashion',
  'Home',
] as const;

export type Category = typeof CATEGORIES[number];
