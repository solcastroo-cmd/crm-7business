import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

/* ── GET — gestões da loja, da mais recente para a mais antiga ── */
export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("gestoes")
    .select("id, nome, inicio, fim, socios, responsavel, observacao")
    .order("inicio", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}
