import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const dynamic = "force-dynamic";

/* Nota fiscal do retorno bancário — bucket privado, link assinado temporário */
const BUCKET = "bank-return-nf";
const TIPOS_ACEITOS = ["application/pdf", "text/xml", "application/xml", "image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;

/* ── GET — abre a NF (redireciona para link assinado de 5 min) ── */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { data: row } = await supabaseAdmin.from("bank_returns").select("nf_path").eq("id", id).single();
  if (!row?.nf_path) return NextResponse.json({ error: "Nenhuma nota fiscal anexada" }, { status: 404 });

  const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(row.nf_path, 300);
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Erro ao abrir a nota" }, { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}

/* ── POST — anexa ou substitui a NF ── */
export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const id   = formData.get("id") as string | null;
  const file = formData.get("file") as File | null;
  if (!id || !file) return NextResponse.json({ error: "id e file são obrigatórios" }, { status: 400 });
  if (!TIPOS_ACEITOS.includes(file.type)) {
    return NextResponse.json({ error: "Envie a nota em PDF, XML ou imagem (JPG, PNG)" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Arquivo maior que 10 MB" }, { status: 400 });

  const { data: row, error: rowErr } = await supabaseAdmin
    .from("bank_returns").select("store_id, nf_path").eq("id", id).single();
  if (rowErr || !row) return NextResponse.json({ error: "Retorno não encontrado" }, { status: 404 });

  const safeName = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_");
  const path = `${row.store_id}/${id}/${Date.now()}-${safeName}`;

  const { error: upErr } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });

  const { data, error } = await supabaseAdmin
    .from("bank_returns")
    .update({ nf_path: path, nf_nome: file.name, nf_enviada_em: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (row.nf_path) await supabaseAdmin.storage.from(BUCKET).remove([row.nf_path]);
  return NextResponse.json(data);
}

/* ── DELETE — remove a NF anexada ── */
export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const { data: row } = await supabaseAdmin.from("bank_returns").select("nf_path").eq("id", id).single();
  if (row?.nf_path) await supabaseAdmin.storage.from(BUCKET).remove([row.nf_path]);

  const { error } = await supabaseAdmin
    .from("bank_returns")
    .update({ nf_path: null, nf_nome: null, nf_enviada_em: null })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
