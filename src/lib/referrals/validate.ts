import { supabase } from "@/integrations/supabase/client";

export async function validateReferral(code: string) {
  const { data, error } = await supabase.rpc("classfy_valid_referral", { p_code: code });
  if (error) throw new Error("Não foi possível validar a indicação. Tente novamente.");
  return data === true;
}
