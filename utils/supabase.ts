import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

// 1. Masukkan Project URL (pakai 20 huruf ID project, BUKAN sb_publishable)
const supabaseUrl = "https://mxsrifuhpierljrkkxxk.supabase.co";

// 2. Masukkan Publishable Key di sini
const supabaseAnonKey = "sb_publishable_vErKjdXXgwpxQ24GK3tr9A__K2URA5i";

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});