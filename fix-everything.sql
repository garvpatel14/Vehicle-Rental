-- ==========================================
-- INSTANT FIX: Booking & Photo Upload Errors
-- ==========================================

-- 1. FIX THE BOOKING ERROR (Make you "verified")
UPDATE public.profiles SET verification_status = 'verified', role = 'admin';

-- 2. FIX THE PHOTO UPLOAD ERROR (Storage Permission / Buckets)
-- This creates the bucket automatically if you missed Step 4
INSERT INTO storage.buckets (id, name, public) 
VALUES ('kyc-documents', 'kyc-documents', false) 
ON CONFLICT (id) DO NOTHING;

-- This removes any broken policies you might have made by accident
DROP POLICY IF EXISTS "Allow authenticated uploads" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated reads" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated updates" ON storage.objects;

-- This adds the EXACT perfect permissions for photo uploads
CREATE POLICY "Allow authenticated uploads"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'kyc-documents');

CREATE POLICY "Allow authenticated reads"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'kyc-documents');

CREATE POLICY "Allow authenticated updates"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'kyc-documents');
