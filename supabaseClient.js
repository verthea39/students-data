import { createClient } from '@supabase/supabase-js';

// Replace these with your actual Supabase project URL and ANON KEY
// You can also put these in a .env file as VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Helper to check if Supabase is properly configured
export const isSupabaseConfigured = () => {
    return supabaseUrl !== '' && supabaseUrl !== 'YOUR_SUPABASE_URL_HERE' && 
           supabaseKey !== '' && supabaseKey !== 'YOUR_SUPABASE_ANON_KEY_HERE';
};

// Only create the client if keys are provided to prevent Invalid URL crashes
export const supabase = isSupabaseConfigured() ? createClient(supabaseUrl, supabaseKey) : null;
