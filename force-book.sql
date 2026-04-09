-- ===============================================
-- EMERGENCY FIX: Completely Unblock Booking 
-- ===============================================

-- Drop the overly strict booking rule
DROP POLICY IF EXISTS "Users can create bookings" ON public.bookings;

-- Replace it with a relaxed rule that just checks if you are logged in
-- (This ignores the tricky KYC verification check entirely!)
CREATE POLICY "Users can create bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (auth.uid() = user_id);
