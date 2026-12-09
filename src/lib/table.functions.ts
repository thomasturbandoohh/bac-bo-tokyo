import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { lynxLatest, serverSupabase } from "./robot/lynx.server";

/**
 * Testa uma chave da mesa antes de salvar. Só o administrador pode chamar.
 * A chave não é guardada aqui: quem guarda é o banco, e ela nunca volta inteira.
 */
export const testTableKey = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        key: z.string().trim().min(8).max(300),
        token: z.string().min(10).max(8000),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; message: string }> => {
    const sb = serverSupabase(data.token);
    if (!sb) return { ok: false, message: "O banco de dados ainda não foi conectado." };
    const { error } = await sb.rpc("admin_api_status");
    if (error) return { ok: false, message: "Apenas o administrador pode fazer isso." };

    try {
      const res = await lynxLatest(data.key);
      if (res.status === 200) return { ok: true, message: "" };
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: "A mesa recusou essa chave. Confira e tente de novo." };
      }
      if (res.status === 429) {
        return { ok: false, message: "Muitas tentativas. Espere um minuto e tente de novo." };
      }
      return { ok: false, message: "A mesa não respondeu. Tente de novo em instantes." };
    } catch {
      return { ok: false, message: "Não foi possível falar com a mesa agora." };
    }
  });
