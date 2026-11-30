-- Nota fiscal anexada ao retorno bancário (bucket privado bank-return-nf)
alter table public.bank_returns
  add column if not exists nf_path text,
  add column if not exists nf_nome text,
  add column if not exists nf_enviada_em timestamptz;

insert into storage.buckets (id, name, public, file_size_limit)
values ('bank-return-nf', 'bank-return-nf', false, 10485760)
on conflict (id) do nothing;
