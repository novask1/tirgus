-- Add location field to listings

ALTER TABLE public.listings
ADD COLUMN IF NOT EXISTS location text;

