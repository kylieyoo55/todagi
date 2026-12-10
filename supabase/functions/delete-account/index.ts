import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  const headers = { ...corsHeaders, "Content-Type": "application/json" };
  if (!url || !serviceKey || !token) {
    return new Response(JSON.stringify({ error: "Server configuration or authentication is missing." }), {
      status: 401,
      headers,
    });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) {
    return new Response(JSON.stringify({ error: "Your session is invalid." }), {
      status: 401,
      headers,
    });
  }

  const user = authData.user;
  const { error: anonymizeError } = await admin
    .from("reports")
    .update({ reporter_id: null, reporter_email: null })
    .eq("reporter_id", user.id);
  if (anonymizeError) {
    console.error("Report anonymization failed", anonymizeError.message);
    return new Response(JSON.stringify({ error: "Could not anonymize report records." }), {
      status: 500,
      headers,
    });
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    console.error("Account deletion failed", deleteError.message);
    return new Response(JSON.stringify({ error: "Could not delete the account." }), {
      status: 500,
      headers,
    });
  }
  return new Response(JSON.stringify({ ok: true }), { headers });
});
