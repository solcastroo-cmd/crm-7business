"use client";

import { useEffect, useState } from "react";

export type Gestao = {
  id: string;
  nome: string;
  inicio: string;
  fim: string | null;
  socios: string[];
  responsavel: string | null;
  observacao: string | null;
};

export type GestaoRange = { from: string; to: string; gestao: Gestao | null };

const hoje = () => new Date().toISOString().split("T")[0];
const fmt = (iso: string) => iso.split("-").reverse().join("/");

/* Seletor de gestão: abre na gestão atual e devolve o período (from/to) escolhido */
export function GestaoBar({ onChange }: { onChange: (r: GestaoRange) => void }) {
  const [gestoes, setGestoes] = useState<Gestao[]>([]);
  const [sel, setSel] = useState<string>("");

  useEffect(() => {
    fetch("/api/gestoes").then(r => (r.ok ? r.json() : [])).then((list: Gestao[]) => {
      setGestoes(list);
      const atual = list.find(g => !g.fim) ?? list[0];
      if (atual) {
        setSel(atual.id);
        onChange({ from: atual.inicio, to: hoje(), gestao: atual });
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (gestoes.length === 0) return null;

  function pick(id: string) {
    setSel(id);
    if (id === "tudo") {
      const inicio = gestoes.reduce((m, g) => (g.inicio < m ? g.inicio : m), gestoes[0].inicio);
      onChange({ from: inicio, to: hoje(), gestao: null });
      return;
    }
    const g = gestoes.find(x => x.id === id);
    if (g) onChange({ from: g.inicio, to: g.fim ?? hoje(), gestao: g });
  }

  const atual = gestoes.find(g => g.id === sel);

  return (
    <div className="rounded-2xl px-4 py-3 mb-4 flex flex-wrap items-center gap-2"
      style={{ background: "#111827", border: "1px solid #1f2937" }}>
      <span className="text-[10px] font-bold uppercase tracking-wider mr-1" style={{ color: "#6b7280" }}>Gestão</span>
      {gestoes.map(g => {
        const on = sel === g.id;
        return (
          <button key={g.id} type="button" onClick={() => pick(g.id)} aria-pressed={on}
            className="rounded-full px-3 py-1.5 text-xs font-semibold"
            style={{
              background: on ? (g.fim ? "#374151" : "#e63946") : "#1f2937",
              color: on ? "#fff" : "#9ca3af",
              border: `1px solid ${on ? (g.fim ? "#4b5563" : "#e63946") : "#374151"}`,
            }}>
            {g.fim ? "🔒 " : ""}{g.nome} · {fmt(g.inicio)}{g.fim ? ` a ${fmt(g.fim)}` : " em diante"}
          </button>
        );
      })}
      <button type="button" onClick={() => pick("tudo")} aria-pressed={sel === "tudo"}
        className="rounded-full px-3 py-1.5 text-xs font-semibold"
        style={{ background: sel === "tudo" ? "#374151" : "#1f2937", color: sel === "tudo" ? "#fff" : "#9ca3af", border: "1px solid #374151" }}>
        Desde o início
      </button>
      {atual?.fim && (
        <span className="text-[11px] w-full mt-1" style={{ color: "#f59e0b" }}>
          🔒 Somente consulta: lançamentos desta gestão não podem ser criados, editados nem excluídos.
        </span>
      )}
      {atual && !atual.fim && atual.responsavel && (
        <span className="text-[11px] w-full mt-1" style={{ color: "#9ca3af" }}>
          Sócios: {atual.socios.join(" e ")} · Responsável: {atual.responsavel}
        </span>
      )}
    </div>
  );
}
