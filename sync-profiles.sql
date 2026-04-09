-- ===============================================
-- SYNC SCRIPT: Fix Missing Profiles (Foreign Key Error)
-- ===============================================

-- When you logged in using Google, the trigger that copies your account
-- from the Auth system into the public.profiles table must have missed 
-- you (maybe the table didn't exist yet when you first logged in!).

-- This script forcefully copies ALL users from the hidden 'auth.users' 
-- table directly into your 'public.profiles' table and makes them verified admins!

INSERT INTO public.profiles (id, full_name, role, verification_status)
SELECT 
    id, 
    COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', 'Test User'), 
    'admin', 
    'verified'
FROM auth.users
WHERE id NOT IN (SELECT id FROM public.profiles);
