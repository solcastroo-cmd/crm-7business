-- ═══════════════════════════════════════════════════════════════════════════
-- Gestões da loja — recomeço sem apagar histórico.
-- A gestão aberta define a data de corte: lançamentos financeiros com data
-- anterior ficam só para consulta. A implantação inteira fica só para consulta.
-- Correções excepcionais: SET LOCAL app.gestao_bypass = 'on' na transação.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.gestoes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome         text NOT NULL,
  inicio       date NOT NULL,
  fim          date,
  socios       text[] NOT NULL DEFAULT '{}',
  responsavel  text,
  observacao   text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gestoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gestoes_leitura ON public.gestoes;
CREATE POLICY gestoes_leitura ON public.gestoes FOR SELECT USING (auth.role() = 'authenticated');

INSERT INTO public.gestoes (nome, inicio, fim, socios, responsavel, observacao)
SELECT 'Gestão anterior', DATE '2026-01-01', DATE '2026-11-29',
       ARRAY['Paulo Henrique','Eduardo Maia','Barbara Maia'], 'Eduardo Maia',
       'Sociedade com Eduardo e Barbara. Despesas pagas pelo Eduardo até 29/11/2026. Somente consulta.'
WHERE NOT EXISTS (SELECT 1 FROM public.gestoes);

INSERT INTO public.gestoes (nome, inicio, fim, socios, responsavel, observacao)
SELECT 'Gestão Paulo e Soraya', DATE '2026-11-30', NULL,
       ARRAY['Paulo Henrique','Soraya de Castro'], 'Paulo Henrique',
       'Começa com saldo zero. Estoque herdado sob responsabilidade do Paulo. Despesas do Paulo a partir de 01/12/2026. '
       || 'Vendas trazidas para esta gestão com data de 30/11/2026: Onix Plus (venda real em 18/11/2026) e Golf (venda real em 28/11/2026).'
WHERE (SELECT count(*) FROM public.gestoes) = 1;

-- início da gestão aberta (data de corte)
CREATE OR REPLACE FUNCTION public.gestao_corte() RETURNS date
LANGUAGE sql STABLE AS $$
  SELECT max(inicio) FROM public.gestoes WHERE fim IS NULL
$$;

-- bloqueia escrita em linhas com data anterior ao corte (antes e depois da alteração)
CREATE OR REPLACE FUNCTION public.trava_gestao_fechada() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  col   text := TG_ARGV[0];
  corte date := public.gestao_corte();
  d_old date;
  d_new date;
BEGIN
  IF corte IS NULL OR current_setting('app.gestao_bypass', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP IN ('UPDATE','DELETE') THEN
    EXECUTE format('SELECT ($1).%I::date', col) INTO d_old USING OLD;
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    EXECUTE format('SELECT ($1).%I::date', col) INTO d_new USING NEW;
  END IF;
  IF (d_old IS NOT NULL AND d_old < corte) OR (d_new IS NOT NULL AND d_new < corte) THEN
    RAISE EXCEPTION 'Gestão anterior fechada: lançamentos com data antes de % são somente consulta.', to_char(corte, 'DD/MM/YYYY')
      USING ERRCODE = 'P0001';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

-- implantação inteira somente consulta
CREATE OR REPLACE FUNCTION public.trava_somente_consulta() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.gestao_bypass', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'A implantação é da gestão anterior e está disponível só para consulta.' USING ERRCODE = 'P0001';
END $$;

DROP TRIGGER IF EXISTS trava_gestao ON public.store_expenses;
CREATE TRIGGER trava_gestao BEFORE INSERT OR UPDATE OR DELETE ON public.store_expenses
  FOR EACH ROW EXECUTE FUNCTION public.trava_gestao_fechada('date');
DROP TRIGGER IF EXISTS trava_gestao ON public.store_income;
CREATE TRIGGER trava_gestao BEFORE INSERT OR UPDATE OR DELETE ON public.store_income
  FOR EACH ROW EXECUTE FUNCTION public.trava_gestao_fechada('date');
DROP TRIGGER IF EXISTS trava_gestao ON public.vehicle_expenses;
CREATE TRIGGER trava_gestao BEFORE INSERT OR UPDATE OR DELETE ON public.vehicle_expenses
  FOR EACH ROW EXECUTE FUNCTION public.trava_gestao_fechada('date');
DROP TRIGGER IF EXISTS trava_gestao ON public.sales;
CREATE TRIGGER trava_gestao BEFORE INSERT OR UPDATE OR DELETE ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.trava_gestao_fechada('closing_date');
DROP TRIGGER IF EXISTS trava_gestao ON public.despesas_implantacao;
CREATE TRIGGER trava_gestao BEFORE INSERT OR UPDATE OR DELETE ON public.despesas_implantacao
  FOR EACH ROW EXECUTE FUNCTION public.trava_somente_consulta();
DROP TRIGGER IF EXISTS trava_gestao ON public.implantacao_entradas;
CREATE TRIGGER trava_gestao BEFORE INSERT OR UPDATE OR DELETE ON public.implantacao_entradas
  FOR EACH ROW EXECUTE FUNCTION public.trava_somente_consulta();
