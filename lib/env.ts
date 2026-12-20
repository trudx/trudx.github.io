//* Libraries Imports
import * as z from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .trim()
    .pipe(z.url({ protocol: /^https?$/ })),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().trim().min(1),
});

const result = envSchema.safeParse({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});

if (!result.success) {
  const fields = result.error.issues.map((issue) => issue.path.join(".")).join(", ");

  throw new Error(
    `Configuração do Supabase ausente ou inválida (${fields}). ` +
      "Abra Connect no painel do projeto, copie a URL HTTP(S) e a chave publicável para o .env e reinicie o Next.js.",
  );
}

const env = result.data;

export default env;
