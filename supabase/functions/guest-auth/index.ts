import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !anonKey || !serviceKey) {
    return response({ error: "Konfigurasi server belum lengkap." }, 500);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const body = await req.json();
    const action = String(body?.action || "");

    if (action === "resolve_username") {
      const username = String(body?.username || "").trim().toLowerCase();
      if (!/^[a-z0-9_]{3,16}$/.test(username)) {
        return response({ error: "Username atau password salah." }, 401);
      }

      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("id")
        .eq("username", username)
        .maybeSingle();

      if (profileError || !profile) {
        return response({ error: "Username atau password salah." }, 401);
      }

      const { data: userData, error: userError } =
        await admin.auth.admin.getUserById(profile.id);

      const internalEmail = userData?.user?.email;
      if (userError || !internalEmail?.endsWith("@guest.ingetin.app")) {
        return response({ error: "Username atau password salah." }, 401);
      }

      return response({ email: internalEmail });
    }

    if (action === "set_password") {
      const authorization = req.headers.get("Authorization") || "";
      const token = authorization.replace(/^Bearer\s+/i, "").trim();
      if (!token) return response({ error: "Sesi tidak valid." }, 401);

      const caller = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: authData, error: authError } = await caller.auth.getUser(token);
      const user = authData?.user;
      if (authError || !user) return response({ error: "Sesi tidak valid." }, 401);

      const password = String(body?.password || "");
      if (password.length < 8 || password.length > 128) {
        return response({ error: "Password harus 8–128 karakter." }, 400);
      }

      if (!user.is_anonymous) {
        return response({ error: "Fitur ini hanya untuk akun tamu yang belum diamankan." }, 403);
      }

      const { data: profile, error: profileError } = await admin
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError || !profile?.username) {
        console.error("guest-auth profile lookup failed:", {
          authUserId: user.id,
          isAnonymous: user.is_anonymous,
          metadataUsername: user.user_metadata?.username ?? null,
          profileError: profileError
            ? {
                code: profileError.code,
                message: profileError.message,
                details: profileError.details,
                hint: profileError.hint,
              }
            : null,
          profileFound: Boolean(profile),
          profileUsername: profile?.username ?? null,
        });
        return response(
          {
            error: "Profil akun tidak ditemukan untuk sesi ini.",
            code: profileError?.code ?? "PROFILE_NOT_FOUND",
          },
          409
        );
      }

      const username = String(profile.username).toLowerCase();
      if (!/^[a-z0-9_]{3,16}$/.test(username)) {
        return response({ error: "Username akun belum valid. Perbarui username terlebih dahulu." }, 400);
      }

      const internalEmail = `guest_${user.id}@guest.ingetin.app`;
      const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
        email: internalEmail,
        email_confirm: true,
        password,
        user_metadata: {
          ...user.user_metadata,
          is_guest: false,
          guest_account: true,
        },
      });

      if (updateError) {
        console.error("guest-auth updateUserById:", updateError);
        return response({ error: "Tidak bisa mengamankan akun saat ini." }, 400);
      }

      return response({ success: true, username });
    }

    return response({ error: "Aksi tidak dikenal." }, 400);
  } catch (error) {
    console.error("guest-auth:", error);
    return response({ error: "Terjadi kesalahan server." }, 500);
  }
});
