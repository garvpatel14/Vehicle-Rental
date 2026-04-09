-- Fix for infinite recursion in profiles policy
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
DECLARE
  user_role TEXT;
BEGIN
  -- Security definer bypasses RLS to prevent infinite recursion
  SELECT role INTO user_role FROM public.profiles WHERE id = auth.uid();
  RETURN user_role = 'admin';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Drop all old policies that were causing recursion
DROP POLICY IF EXISTS "Admins can read all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admins can read all documents" ON public.documents;
DROP POLICY IF EXISTS "Admins can update vehicles" ON public.vehicles;
DROP POLICY IF EXISTS "Admins can read all bookings" ON public.bookings;
DROP POLICY IF EXISTS "Admins can update all bookings" ON public.bookings;
DROP POLICY IF EXISTS "Admins can read all trip locations" ON public.trip_locations;

-- Recreate policies using the new is_admin() function
CREATE POLICY "Admins can read all profiles" ON public.profiles FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can update all profiles" ON public.profiles FOR UPDATE USING (public.is_admin());

CREATE POLICY "Admins can read all documents" ON public.documents FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can update vehicles" ON public.vehicles FOR ALL USING (public.is_admin());

CREATE POLICY "Admins can read all bookings" ON public.bookings FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can update all bookings" ON public.bookings FOR UPDATE USING (public.is_admin());

CREATE POLICY "Admins can read all trip locations" ON public.trip_locations FOR SELECT USING (public.is_admin());
