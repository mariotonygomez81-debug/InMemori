"use client";

import { useState } from "react";

type GraveLocationCaptureProps = {
  latitude: string;
  longitude: string;
  onChange: (latitude: string, longitude: string) => void;
  disabled?: boolean;
};

export function GraveLocationCapture({ latitude, longitude, onChange, disabled = false }: GraveLocationCaptureProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function captureLocation() {
    setMessage("");
    if (!navigator.geolocation) {
      setMessage("Este dispositivo o navegador no permite obtener la ubicación. Podés ingresar las coordenadas manualmente.");
      return;
    }

    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      position => {
        onChange(position.coords.latitude.toFixed(6), position.coords.longitude.toFixed(6));
        setMessage("Ubicación obtenida. Guardá los cambios para conservar estas coordenadas en el borrador.");
        setBusy(false);
      },
      error => {
        const explanation = error.code === error.PERMISSION_DENIED
          ? "No se concedió permiso de ubicación. Revisá los permisos del navegador o ingresá las coordenadas manualmente."
          : error.code === error.POSITION_UNAVAILABLE
            ? "El dispositivo no pudo determinar la ubicación. Intentá nuevamente o ingresá las coordenadas manualmente."
            : "La solicitud de ubicación demoró demasiado. Intentá nuevamente.";
        setMessage(explanation);
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={captureLocation} disabled={disabled || busy} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60 sm:w-auto">
        <span aria-hidden="true">⌖</span>{busy ? "Obteniendo ubicación..." : "Usar mi ubicación actual"}
      </button>
      <p className="text-xs leading-5 text-slate-500">El navegador solicitará permiso. La ubicación solo se guarda cuando confirmás Guardar cambios.</p>
      {message && <p role="status" aria-live="polite" className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-700">{message}</p>}
      <span className="sr-only">Coordenadas actuales: {latitude || "sin latitud"}, {longitude || "sin longitud"}</span>
    </div>
  );
}
