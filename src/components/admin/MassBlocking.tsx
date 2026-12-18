"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Trash2, Loader2, Lock, CalendarX, ShieldOff, ShieldCheck, History, ChevronDown, CalendarClock } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getBlockedDates, addBlockedDate, removeBlockedDate } from "@/lib/actions/admin-actions";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { InternalDatePicker } from "@/components/ui/InternalDatePicker";
import { BlockedDate } from "@/types/database";

function getLocalTodayStr(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function normalizeDateStr(dateStr: string): string {
  return dateStr.split("T")[0];
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = normalizeDateStr(dateStr).split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDateBR(dateStr: string, currentYear: number): string {
  const [y, m, d] = normalizeDateStr(dateStr).split("-").map(Number);
  const ddmm = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
  return y !== currentYear ? `${ddmm}/${y}` : ddmm;
}

function getDurationDays(startStr: string, endStr: string): number {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

function getUpcomingStatus(startStr: string, endStr: string, todayStr: string): {
  label: string;
  isOngoing: boolean;
} {
  if (startStr <= todayStr && endStr >= todayStr) {
    return { label: "Em andamento", isOngoing: true };
  }
  const today = parseLocalDate(todayStr);
  const start = parseLocalDate(startStr);
  const diffDays = Math.round((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 1) return { label: "Amanhã", isOngoing: false };
  if (diffDays > 1 && diffDays <= 14) return { label: `Em ${diffDays} dias`, isOngoing: false };
  return { label: "Programado", isOngoing: false };
}

export function MassBlockingSection({ onEditingChange }: { onEditingChange?: (editing: boolean) => void }) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [blocks, setBlocks] = useState<BlockedDate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showPastBlocks, setShowPastBlocks] = useState(false);

  // System Modal State for Errors
  const [errorConfig, setErrorConfig] = useState<{
    isOpen: boolean,
    title: string,
    message: string,
    onConfirm: () => void
  } | null>(null);

  const showError = (title: string, message: string) => {
    setErrorConfig({ isOpen: true, title, message, onConfirm: () => setErrorConfig(null) });
  };

  // Notify parent if we are filling the form or delete modal is open
  useEffect(() => {
    if (onEditingChange) {
      const isFillingForm = !!(startDate || endDate || reason);
      onEditingChange(isFillingForm || !!confirmDeleteId || !!errorConfig);
    }
  }, [startDate, endDate, reason, confirmDeleteId, errorConfig, onEditingChange]);

  async function loadBlocks() {
    setIsLoading(true);
    const data = await getBlockedDates();
    setBlocks(data.blocks || []);
    setIsLoading(false);
  }

  useEffect(() => {
    loadBlocks();
  }, []);

  const todayStr = getLocalTodayStr();
  const currentYear = Number(todayStr.slice(0, 4));

  const { upcomingBlocks, pastBlocks } = useMemo(() => {
    const upcoming: BlockedDate[] = [];
    const past: BlockedDate[] = [];

    for (const block of blocks) {
      const endStr = normalizeDateStr(block.end_date);
      if (endStr >= todayStr) {
        upcoming.push(block);
      } else {
        past.push(block);
      }
    }

    // Futuros: mais próximo primeiro (ordem crescente por start_date)
    upcoming.sort((a, b) => {
      const startCmp = normalizeDateStr(a.start_date).localeCompare(normalizeDateStr(b.start_date));
      if (startCmp !== 0) return startCmp;
      return normalizeDateStr(a.end_date).localeCompare(normalizeDateStr(b.end_date));
    });

    // Passados: mais recente primeiro (ordem decrescente por end_date)
    past.sort((a, b) => {
      const endCmp = normalizeDateStr(b.end_date).localeCompare(normalizeDateStr(a.end_date));
      if (endCmp !== 0) return endCmp;
      return normalizeDateStr(b.start_date).localeCompare(normalizeDateStr(a.start_date));
    });

    return { upcomingBlocks: upcoming, pastBlocks: past };
  }, [blocks, todayStr]);

  const handleStartDateChange = (date: string) => {
    setStartDate(date);
    if (!endDate || endDate < date) {
      setEndDate(date);
    }
  };

  const handleCreateBlock = async () => {
    if (!startDate || !endDate) return;
    if (endDate < startDate) {
      showError("Período Inválido", "A data final não pode ser anterior à data inicial.");
      return;
    }

    setIsSaving(true);
    const result = await addBlockedDate(startDate, endDate, reason || "Bloqueio Manual do Sistema");

    if (result.success) {
      await loadBlocks();
      setStartDate("");
      setEndDate("");
      setReason("");
    } else {
      showError("Erro de Sistema", "Não foi possível criar o bloqueio: " + result.error);
    }

    setIsSaving(false);
  };

  const handleRemoveBlock = async (id: string) => {
    setIsSaving(true);
    try {
      const result = await removeBlockedDate(id);
      if (result.success) {
        await loadBlocks();
        setConfirmDeleteId(null);
      } else {
        showError("Erro de Sistema", "Não foi possível remover o bloqueio: " + result.error);
      }
    } catch (e) {
      console.error(e);
      showError("Erro Crítico", "Ocorreu um erro inesperado ao tentar remover o bloqueio.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-12 pb-20 animate-in fade-in slide-in-from-bottom-8 duration-1000 ease-out">
      
      {/* ─── Security Protocol Header ─── */}
      <div className="bg-[var(--color-admin-bg)] border border-[var(--color-admin-border)] rounded-[2.5rem] p-10 lg:p-14 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-red-500/50 to-transparent opacity-0" />
        <div className="absolute -right-20 -bottom-20 w-80 h-80 bg-red-500 opacity-[0.02] blur-[100px] rounded-full" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-12 relative z-10">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center border border-red-500/20 shadow-inner">
                <Lock size={28} />
              </div>
              <div>
                <h4 className="text-[20px] font-bold text-[var(--color-admin-text)] tracking-tight leading-none">Bloqueio de Agenda</h4>
                <p className="text-[11px] text-[var(--color-admin-text-muted)] font-medium mt-2">Bloqueie períodos específicos para novos agendamentos</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col xl:flex-row items-stretch xl:items-end gap-6 flex-1 w-full max-w-5xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 flex-[2]">
              <InternalDatePicker
                label="Data Inicial"
                value={startDate}
                onChange={handleStartDateChange}
                className="w-full"
              />
              
              <InternalDatePicker
                label="Data Final"
                value={endDate}
                onChange={setEndDate}
                className="w-full"
              />
            </div>

            <div className="flex-[2] space-y-3">
               <label className="text-[11px] font-bold text-[var(--color-admin-text-muted)] tracking-wide ml-2">Motivo do Bloqueio</label>
              <div className="relative">
                <input 
                  type="text" 
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex: Férias, Manutenção..."
                  className="w-full bg-[var(--color-admin-bg)] border border-[var(--color-admin-border)] rounded-2xl px-6 py-4 text-[13px] font-bold text-[var(--color-admin-text)] outline-none focus:border-red-500 transition-all shadow-inner placeholder:text-slate-300 h-[60px]"
                />
              </div>
            </div>

            <button 
               onClick={handleCreateBlock}
               disabled={isSaving || !startDate || !endDate}
               className="bg-[var(--color-admin-accent)] text-white px-8 py-5 rounded-2xl text-[12px] font-bold tracking-tight flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-20 shadow-sm h-[60px] whitespace-nowrap min-w-[200px]"
             >
               {isSaving ? <Loader2 size={20} className="animate-spin" /> : <ShieldCheck size={20} strokeWidth={2.5} />}
               Confirmar bloqueio
             </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="py-40 flex flex-col items-center justify-center gap-6">
          <div className="relative">
            <Loader2 className="animate-spin text-red-500" size={52} strokeWidth={2.5} />
            <div className="absolute inset-0 blur-3xl bg-red-500 opacity-20 animate-pulse" />
          </div>
          <p className="text-[13px] font-bold text-[var(--color-admin-text-muted)] tracking-tight animate-pulse">
            Carregando bloqueios...
          </p>
        </div>
      ) : (
        <>
          {/* ─── Primary Section: Future & Active Blocks (High Emphasis) ─── */}
          <div className="space-y-6">
            <div className="flex items-center justify-between px-2 lg:px-4">
              <div className="flex items-center gap-3.5">
                <div className="w-1.5 h-7 bg-red-500 rounded-full shadow-[0_0_15px_rgba(239,68,68,0.45)]" />
                <div>
                  <h4 className="text-[16px] lg:text-[17px] font-bold text-[var(--color-admin-text)] tracking-tight leading-none">
                    Bloqueios Futuros e Ativos
                  </h4>
                  <p className="text-[11px] text-[var(--color-admin-text-muted)] font-medium mt-1">
                    Períodos que estão bloqueando novos agendamentos
                  </p>
                </div>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-red-500/10 border border-red-500/20 text-[11px] font-bold text-red-600 tracking-wide">
                {upcomingBlocks.length} {upcomingBlocks.length === 1 ? "bloqueio" : "bloqueios"}
              </span>
            </div>

            {upcomingBlocks.length > 0 ? (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <AnimatePresence initial={false}>
                  {upcomingBlocks.map((block) => {
                    const startStr = normalizeDateStr(block.start_date);
                    const endStr = normalizeDateStr(block.end_date);
                    const isSingleDay = startStr === endStr;
                    const durationDays = getDurationDays(startStr, endStr);
                    const status = getUpcomingStatus(startStr, endStr, todayStr);

                    return (
                      <motion.div
                        key={block.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className={`bg-[var(--color-admin-surface)] p-5 lg:px-6 lg:py-5 border rounded-2xl flex items-center justify-between gap-4 transition-all shadow-sm relative overflow-hidden group ${
                          status.isOngoing
                            ? "border-red-300 ring-1 ring-red-500/15"
                            : "border-[var(--color-admin-border)] hover:border-red-200 hover:shadow-md"
                        }`}
                      >
                        <div className={`absolute left-0 top-0 bottom-0 w-1 ${status.isOngoing ? "bg-red-500" : "bg-red-400/70"}`} />
                        <div className="absolute top-0 right-0 w-28 h-28 bg-red-500/5 rounded-full -mr-14 -mt-14 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity" />

                        <div className="flex items-center gap-4 lg:gap-5 relative z-10 min-w-0 pl-1">
                          <div
                            className={`w-12 h-12 flex items-center justify-center rounded-xl border shrink-0 transition-all ${
                              status.isOngoing
                                ? "bg-red-500 text-white border-red-500 shadow-sm shadow-red-500/20"
                                : "bg-red-50 border-red-100 text-red-500 group-hover:bg-red-500 group-hover:text-white group-hover:border-red-500"
                            }`}
                          >
                            {status.isOngoing ? <CalendarX size={20} /> : <CalendarClock size={20} />}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h5 className="text-[15px] lg:text-[16px] font-bold text-[var(--color-admin-text)] tracking-tight leading-none flex items-center gap-2">
                                {formatDateBR(startStr, currentYear)}
                                {!isSingleDay && (
                                  <>
                                    <span className="text-slate-300 font-medium">→</span>
                                    <span>{formatDateBR(endStr, currentYear)}</span>
                                  </>
                                )}
                              </h5>

                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                                  status.isOngoing
                                    ? "bg-red-500/10 text-red-600 border-red-200"
                                    : "bg-amber-500/10 text-amber-700 border-amber-200/80"
                                }`}
                              >
                                {status.label}
                              </span>

                              {durationDays > 1 && (
                                <span className="text-[10px] font-semibold text-[var(--color-admin-text-muted)] bg-[var(--color-admin-bg)] px-2 py-0.5 rounded-full border border-[var(--color-admin-border)]">
                                  {durationDays} dias
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 mt-2">
                              <div
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  status.isOngoing
                                    ? "bg-red-500 shadow-[0_0_8px_#ef4444] animate-pulse"
                                    : "bg-red-400"
                                }`}
                              />
                              <p className="text-[12px] text-[var(--color-admin-text-secondary)] font-semibold tracking-tight truncate max-w-[200px] sm:max-w-[340px]">
                                {block.reason || "Bloqueio Manual"}
                              </p>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => setConfirmDeleteId(block.id)}
                          title="Remover bloqueio"
                          className="w-10 h-10 lg:w-11 lg:h-11 flex items-center justify-center rounded-xl bg-[var(--color-admin-bg)] border border-[var(--color-admin-border)] text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-all shadow-sm active:scale-90 relative z-10 shrink-0"
                        >
                          <Trash2 size={17} />
                        </button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            ) : (
              <div className="py-16 border-2 border-dashed border-[var(--color-admin-border)] rounded-[2rem] flex flex-col items-center justify-center text-slate-400 gap-4 bg-[var(--color-admin-surface)]/60">
                <div className="w-16 h-16 bg-[var(--color-admin-bg)] rounded-2xl flex items-center justify-center border border-[var(--color-admin-border)]">
                  <ShieldOff size={30} strokeWidth={1.5} className="text-slate-300" />
                </div>
                <div className="text-center space-y-1">
                  <p className="text-[15px] font-bold text-[var(--color-admin-text)]">Nenhum bloqueio futuro</p>
                  <p className="text-[12px] font-medium text-[var(--color-admin-text-muted)]">
                    A agenda está livre para novos agendamentos
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* ─── Secondary Section: Past Blocks (De-emphasized / Collapsible) ─── */}
          {pastBlocks.length > 0 && (
            <div className="pt-8 border-t border-[var(--color-admin-border)]/70 space-y-4">
              <button
                type="button"
                onClick={() => setShowPastBlocks((prev) => !prev)}
                className="w-full flex items-center justify-between px-5 py-3.5 rounded-2xl bg-[var(--color-admin-bg)]/80 hover:bg-slate-100/80 border border-[var(--color-admin-border)]/70 transition-colors text-left group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-200/60 text-slate-400 flex items-center justify-center">
                    <History size={15} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-[var(--color-admin-text-muted)]">
                        Bloqueios passados
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 bg-white/80 px-2 py-0.5 rounded-full border border-slate-200/80">
                        {pastBlocks.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 font-normal">
                      Histórico encerrado (não afeta novos agendamentos)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 group-hover:text-slate-600 transition-colors">
                  <span>{showPastBlocks ? "Ocultar" : "Visualizar"}</span>
                  <ChevronDown
                    size={16}
                    className={`transition-transform duration-200 ${showPastBlocks ? "rotate-180" : ""}`}
                  />
                </div>
              </button>

              <AnimatePresence initial={false}>
                {showPastBlocks && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5 pt-1">
                      {pastBlocks.map((block) => {
                        const startStr = normalizeDateStr(block.start_date);
                        const endStr = normalizeDateStr(block.end_date);
                        const isSingleDay = startStr === endStr;

                        return (
                          <div
                            key={block.id}
                            className="bg-slate-50/70 px-4 py-3 border border-slate-200/60 rounded-xl flex items-center justify-between gap-3 opacity-75 hover:opacity-100 transition-opacity"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-8 h-8 bg-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-400 rounded-lg shrink-0">
                                <CalendarX size={14} />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[13px] font-semibold text-slate-500 tracking-tight leading-none flex items-center gap-1.5">
                                    {formatDateBR(startStr, currentYear)}
                                    {!isSingleDay && (
                                      <>
                                        <span className="text-slate-300">→</span>
                                        <span>{formatDateBR(endStr, currentYear)}</span>
                                      </>
                                    )}
                                  </span>
                                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider bg-slate-200/60 px-1.5 py-0.5 rounded">
                                    Encerrado
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400 font-medium truncate mt-1 max-w-[200px] sm:max-w-[320px]">
                                  {block.reason || "Bloqueio Manual"}
                                </p>
                              </div>
                            </div>

                            <button
                              onClick={() => setConfirmDeleteId(block.id)}
                              title="Excluir do histórico"
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-all shrink-0"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </>
      )}

      <ConfirmModal
        isOpen={!!confirmDeleteId}
        title="Remover Bloqueio"
        message="Esta ação irá remover o bloqueio selecionado. Deseja continuar?"
        confirmLabel="Remover Bloqueio"
        cancelLabel="Cancelar"
        onConfirm={() => confirmDeleteId && handleRemoveBlock(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
        variant="danger"
      />

      <AnimatePresence>
        {errorConfig && (
          <ConfirmModal
            isOpen={errorConfig.isOpen}
            title={errorConfig.title}
            message={errorConfig.message}
            confirmLabel="Entendido"
            cancelLabel=""
            onConfirm={errorConfig.onConfirm}
            onCancel={errorConfig.onConfirm}
            variant="warning"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
