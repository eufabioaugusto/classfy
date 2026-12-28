import { billingEnvironment } from "../_shared/classfy-release.ts";

// Only the protected tab can check the authenticated membership.
Deno.serve(request => {
  try { billingEnvironment(name => Deno.env.get(name)); }
  catch { return new Response(null, { status: 503 }); }
  if (request.method !== "GET") return new Response(null, { status: 405 });
  const canceled = new URL(request.url).searchParams.get("checkout") === "canceled";
  const message = canceled
    ? "Checkout cancelado. Volte à aba da Classfy para escolher um plano."
    : "Volte à aba da Classfy para acompanhar a confirmação da sua assinatura.";
  return new Response(message, { headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
  } });
});
