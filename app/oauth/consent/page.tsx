"use client";

//* Components Imports
import Button from "@/components/ui/button";

//* Libraries Imports
import { useEffect, useState } from "react";

//* Services Imports
import { supabase } from "@/hooks/supabase";

//* Types Imports
import type { OAuthAuthorizationDetails } from "@supabase/supabase-js";

const clientId = process.env.NEXT_PUBLIC_MCP_OAUTH_CLIENT_ID;
const invalidRequest = "Esta solicitação de conexão é inválida ou expirou.";

function isChatGptRedirect(value: string) {
  try {
    const url = new URL(value);
    return url.origin === "https://chatgpt.com" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export default function OAuthConsentPage() {
  const [details, setDetails] = useState<OAuthAuthorizationDetails>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const id = new URLSearchParams(window.location.search).get("authorization_id") ?? "";
      if (
        !clientId ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
      ) {
        setError(invalidRequest);
        return;
      }

      const { data: session } = await supabase.auth.getSession();
      if (!active) return;
      if (!session.session) {
        window.location.replace(`/login?authorization_id=${encodeURIComponent(id)}`);
        return;
      }

      const { data } = await supabase.auth.oauth.getAuthorizationDetails(id);
      if (!active) return;
      if (data && "redirect_url" in data && isChatGptRedirect(data.redirect_url)) {
        window.location.replace(data.redirect_url);
      } else if (
        data &&
        "authorization_id" in data &&
        data.client.id === clientId &&
        isChatGptRedirect(data.redirect_uri) &&
        data.user.id === session.session.user.id
      ) {
        setDetails(data);
      } else {
        setError(invalidRequest);
      }
    }
    void load().catch(() => {
      if (active)
        setError("Não foi possível abrir a solicitação. Inicie a conexão novamente no ChatGPT.");
    });
    return () => {
      active = false;
    };
  }, []);

  async function decide(approve: boolean) {
    if (!details || saving) return;
    setSaving(true);
    setError("");
    try {
      const { data: session } = await supabase.auth.getSession();
      if (session.session?.user.id !== details.user.id) {
        setError("A conta ativa mudou. Inicie a conexão novamente no ChatGPT.");
        setDetails(undefined);
        return;
      }
      const result = approve
        ? await supabase.auth.oauth.approveAuthorization(details.authorization_id, {
            skipBrowserRedirect: true,
          })
        : await supabase.auth.oauth.denyAuthorization(details.authorization_id, {
            skipBrowserRedirect: true,
          });
      if (!result.data || !isChatGptRedirect(result.data.redirect_url)) {
        setError(invalidRequest);
        return;
      }
      window.location.replace(result.data.redirect_url);
    } catch {
      setError("Não foi possível concluir a solicitação. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <section className="w-full max-w-md space-y-5 rounded-lg border bg-card p-6">
        <h1 className="font-display text-xl font-bold">Conectar ChatGPT ao Trudx</h1>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!details && !error && (
          <p role="status" className="text-sm">
            Carregando solicitação…
          </p>
        )}
        {details && (
          <>
            <p className="break-words text-sm text-muted-foreground">
              Conta <strong>{details.user.email}</strong>
            </p>
            <p className="text-sm">
              O ChatGPT poderá consultar, criar, editar e excluir tarefas desta conta.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={saving} onClick={() => void decide(false)}>
                Negar
              </Button>
              <Button disabled={saving} onClick={() => void decide(true)}>
                Autorizar
              </Button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
