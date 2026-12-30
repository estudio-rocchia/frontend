"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { ApiError } from "@/lib/api/client";
import {
  cancelCita,
  createCita,
  fetchUsuarios,
  updateCita,
} from "@/lib/api/index";
import type { CitaDetail, CitaEstado, CitaTipo, UsuarioRecord } from "@/lib/api/types";
import { combineDateAndTime, splitProgramadaEn } from "@/lib/calendar/month";
import { findAssigneeConflict } from "@/lib/calendar/overlap";
import { normalizeCitaTime } from "@/lib/calendar/time-slots";

interface UseCitaFormOptions {
  open: boolean;
  token: string;
  userId: number;
  dateKey: string;
  citas: CitaDetail[];
  cita?: CitaDetail | null;
  onSaved: () => void;
  onClose: () => void;
}

export function useCitaForm({
  open,
  token,
  userId,
  dateKey,
  citas,
  cita,
  onSaved,
  onClose,
}: UseCitaFormOptions) {
  const isEdit = Boolean(cita);
  const [tipo, setTipo] = useState<CitaTipo>("reunion");
  const [time, setTime] = useState("10:00");
  const [duracionMinutos, setDuracionMinutos] = useState(60);
  const [inmuebleIds, setInmuebleIds] = useState<number[]>([]);
  const [showInmuebleOtro, setShowInmuebleOtro] = useState(false);
  const [inmuebleOtro, setInmuebleOtro] = useState("");
  const [asignadoUsuarioId, setAsignadoUsuarioId] = useState(String(userId));
  const [titulo, setTitulo] = useState("");
  const [visitanteNombre, setVisitanteNombre] = useState("");
  const [visitanteTelefono, setVisitanteTelefono] = useState("");
  const [notas, setNotas] = useState("");
  const [estado, setEstado] = useState<CitaEstado>("programada");
  const [scheduledDateKey, setScheduledDateKey] = useState(dateKey);
  const [usuarios, setUsuarios] = useState<UsuarioRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const readOnly = cita?.estado === "realizada";
  const isCancelled = cita?.estado === "cancelada";

  useEffect(() => {
    if (!open) return;
    void fetchUsuarios(token).then((usuariosRes) => {
      setUsuarios(usuariosRes.items.filter((u) => u.activo));
    });
  }, [open, token]);

  useEffect(() => {
    if (!open) return;
    if (cita) {
      const parts = splitProgramadaEn(cita.programadaEn);
      setScheduledDateKey(parts.dateKey);
      setTipo(cita.tipo);
      setTime(normalizeCitaTime(parts.time));
      setDuracionMinutos(cita.duracionMinutos);
      setInmuebleIds(cita.inmuebleIds ?? (cita.inmuebleId ? [cita.inmuebleId] : []));
      setInmuebleOtro(cita.inmuebleOtro ?? "");
      setShowInmuebleOtro(Boolean(cita.inmuebleOtro?.trim()));
      setAsignadoUsuarioId(cita.asignadoUsuarioId ? String(cita.asignadoUsuarioId) : String(userId));
      setTitulo(cita.titulo ?? "");
      setVisitanteNombre(cita.visitanteNombre ?? "");
      setVisitanteTelefono(cita.visitanteTelefono ?? "");
      setNotas(cita.notas ?? "");
      setEstado(cita.estado === "cancelada" ? "programada" : cita.estado);
    } else {
      setScheduledDateKey(dateKey);
      setTipo("reunion");
      setTime("10:00");
      setDuracionMinutos(60);
      setInmuebleIds([]);
      setInmuebleOtro("");
      setShowInmuebleOtro(false);
      setAsignadoUsuarioId(String(userId));
      setTitulo("");
      setVisitanteNombre("");
      setVisitanteTelefono("");
      setNotas("");
      setEstado("programada");
    }
    setError(null);
  }, [open, cita, userId, dateKey]);

  const resolvedAsignadoId = asignadoUsuarioId ? Number(asignadoUsuarioId) : userId;
  const assigneeName =
    usuarios.find((user) => user.id === resolvedAsignadoId)?.username ?? "Responsable";

  const programadaEn = useMemo(
    () => combineDateAndTime(scheduledDateKey, time),
    [scheduledDateKey, time],
  );

  const scheduleConflict = useMemo(() => {
    if (readOnly) return undefined;
    return findAssigneeConflict(citas, {
      asignadoUsuarioId: resolvedAsignadoId,
      programadaEn,
      duracionMinutos,
      excludeCitaId: cita?.id,
    });
  }, [
    citas,
    cita?.id,
    duracionMinutos,
    programadaEn,
    readOnly,
    resolvedAsignadoId,
  ]);

  const hasScheduleConflict = Boolean(scheduleConflict);
  const hasContext = Boolean(titulo.trim() || visitanteNombre.trim());

  const resetVisitaInmuebles = useCallback(() => {
    setInmuebleIds([]);
    setInmuebleOtro("");
    setShowInmuebleOtro(false);
  }, []);

  const buildPayload = useCallback(() => ({
    tipo,
    programadaEn,
    duracionMinutos,
    inmuebleIds: tipo === "visita_inmueble" ? inmuebleIds : [],
    inmuebleOtro:
      tipo === "visita_inmueble" && showInmuebleOtro && inmuebleOtro.trim()
        ? inmuebleOtro.trim()
        : null,
    asignadoUsuarioId: asignadoUsuarioId ? Number(asignadoUsuarioId) : null,
    titulo: titulo.trim() || null,
    visitanteNombre: visitanteNombre.trim() || null,
    visitanteTelefono: visitanteTelefono.trim() || null,
    notas: notas.trim() || null,
  }), [
    asignadoUsuarioId,
    duracionMinutos,
    inmuebleIds,
    inmuebleOtro,
    notas,
    programadaEn,
    showInmuebleOtro,
    tipo,
    titulo,
    visitanteNombre,
    visitanteTelefono,
  ]);

  const handleSubmit = useCallback(async () => {
    if (!titulo.trim() && !visitanteNombre.trim()) {
      setError("Completá al menos un título o el nombre de la persona.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      if (hasScheduleConflict) {
        setSaving(false);
        return;
      }

      const payload = buildPayload();

      if (isEdit && cita) {
        const nextEstado = cita.estado === "cancelada" ? "programada" : estado;
        await updateCita(token, cita.id, { ...payload, estado: nextEstado });
      } else {
        await createCita(token, payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar la cita");
    } finally {
      setSaving(false);
    }
  }, [
    buildPayload,
    cita,
    estado,
    hasScheduleConflict,
    isEdit,
    onClose,
    onSaved,
    titulo,
    token,
    visitanteNombre,
  ]);

  const handleCancelCita = useCallback(async () => {
    if (!cita) return;
    setSaving(true);
    setError(null);
    try {
      await cancelCita(token, cita.id);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cancelar la cita");
    } finally {
      setSaving(false);
    }
  }, [cita, onClose, onSaved, token]);

  return {
    isEdit,
    readOnly,
    isCancelled,
    cita,
    tipo,
    setTipo,
    time,
    setTime,
    duracionMinutos,
    setDuracionMinutos,
    inmuebleIds,
    setInmuebleIds,
    showInmuebleOtro,
    setShowInmuebleOtro,
    inmuebleOtro,
    setInmuebleOtro,
    resetVisitaInmuebles,
    asignadoUsuarioId,
    setAsignadoUsuarioId,
    titulo,
    setTitulo,
    visitanteNombre,
    setVisitanteNombre,
    visitanteTelefono,
    setVisitanteTelefono,
    notas,
    setNotas,
    estado,
    setEstado,
    scheduledDateKey,
    setScheduledDateKey,
    usuarios,
    error,
    saving,
    assigneeName,
    programadaEn,
    scheduleConflict,
    hasScheduleConflict,
    hasContext,
    resolvedAsignadoId,
    handleSubmit,
    handleCancelCita,
  };
}