"use client";

import { useState, useEffect, useCallback } from "react";
import type { ClinicDayStatus } from "@/lib/types";

interface NurseSession {
  clinicId: string;
  clinicName: string;
}

interface TokenSummary {
  total: number;
  waiting: number;
  finished: number;
}

export default function NurseDashboardPage() {
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [authenticated, setAuthenticated] = useState(false);

  const [clinics, setClinics] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedClinic, setSelectedClinic] = useState<NurseSession | null>(null);
  const [dayStatus, setDayStatus] = useState<ClinicDayStatus | null>(null);
  const [tokenSummary, setTokenSummary] = useState<TokenSummary | null>(null);

  const [loading, setLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [avgConsultInput, setAvgConsultInput] = useState(10);

  // Fetch clinics on load
  useEffect(() => {
    fetch("/api/clinics")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.clinics) {
          setClinics(
            data.clinics.map((c: { id: string; name: string }) => ({
              id: c.id,
              name: c.name,
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  // Fetch day status for selected clinic
  const fetchDayStatus = useCallback(async () => {
    if (!selectedClinic) return;

    try {
      // We need a separate API, but we can use the tokens/active approach
      // For now, use the health-like direct query through our nurse APIs
      const res = await fetch("/api/tokens/active");
      // The day status is embedded in each token, but we need direct access
      // We'll rely on the nurse finish-token response for status updates
    } catch {
      // Silently fail
    }
  }, [selectedClinic]);

  const handlePinSubmit = () => {
    if (pin.length < 4) {
      setPinError("PIN must be at least 4 digits");
      return;
    }
    setAuthenticated(true);
    setPinError(null);
  };

  const handleSelectClinic = (clinicId: string, clinicName: string) => {
    setSelectedClinic({ clinicId, clinicName });
    setActionMsg(null);
  };

  const callNurseApi = async (
    endpoint: string,
    extraBody: Record<string, unknown>
  ) => {
    if (!selectedClinic) return;
    setLoading(true);
    setActionMsg(null);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinic_id: selectedClinic.clinicId,
          pin,
          ...extraBody,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setActionMsg(`❌ ${data.error || "Action failed"}`);
        return;
      }

      return data;
    } catch (err: unknown) {\n      setActionMsg(\n        `❌ ${err instanceof Error ? err.message : \"Network error\"}`\n      );\n    } finally {\n      setLoading(false);\n    }\n  };\n\n  const handleFinishToken = async () => {\n    const data = await callNurseApi(\"/api/nurse/finish-token\", {});\n    if (data?.ok) {\n      setActionMsg(\n        `✅ Token #${data.finished_token_no} finished. Now serving #${data.new_current_token_no}`\n      );\n    }\n  };\n\n  const handleToggleDoctorStatus = async (notArrived: boolean) => {\n    const data = await callNurseApi(\"/api/nurse/doctor-status\", {\n      doctor_not_arrived: notArrived,\n    });\n    if (data?.ok) {\n      setActionMsg(\n        notArrived\n          ? \"✅ Marked: Doctor has NOT arrived\"\n          : \"✅ Marked: Doctor has arrived\"\n      );\n    }\n  };\n\n  const handleUpdateAvgConsult = async () => {\n    const data = await callNurseApi(\"/api/nurse/avg-consult\", {\n      avg_consult_minutes: avgConsultInput,\n    });\n    if (data?.ok) {\n      setActionMsg(\n        `✅ Avg consultation time updated to ${data.avg_consult_minutes} minutes`\n      );\n    }\n  };\n\n  // ── PIN Entry Screen ──\n  if (!authenticated) {\n    return (\n      <div className=\"py-12\">\n        <div className=\"bg-white border border-slate-200 rounded-xl p-6 shadow-sm max-w-sm mx-auto\">\n          <div className=\"text-center mb-6\">\n            <div className=\"w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-3 text-xl\">\n              🩺\n            </div>\n            <h1 className=\"text-xl font-bold text-slate-900\">Nurse Dashboard</h1>\n            <p className=\"text-sm text-slate-500 mt-1\">\n              Enter your clinic PIN to access nurse controls\n            </p>\n          </div>\n\n          {pinError && (\n            <div className=\"mb-4 p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-200\">\n              {pinError}\n            </div>\n          )}\n\n          <div className=\"space-y-4\">\n            <input\n              type=\"password\"\n              inputMode=\"numeric\"\n              maxLength={8}\n              value={pin}\n              onChange={(e) => setPin(e.target.value.replace(/\\D/g, \"\"))}\n              placeholder=\"Enter 4-digit PIN\"\n              className=\"w-full px-4 py-3 rounded-lg border border-slate-300 text-center text-lg tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500\"\n              onKeyDown={(e) => e.key === \"Enter\" && handlePinSubmit()}\n            />\n            <button\n              type=\"button\"\n              onClick={handlePinSubmit}\n              className=\"w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg shadow-sm transition cursor-pointer\"\n            >\n              Access Dashboard\n            </button>\n          </div>\n        </div>\n      </div>\n    );\n  }\n\n  // ── Clinic Selection ──\n  if (!selectedClinic) {\n    return (\n      <div className=\"py-6 space-y-5\">\n        <div>\n          <h1 className=\"text-xl font-bold text-slate-900\">Select Your Clinic</h1>\n          <p className=\"text-xs text-slate-500 mt-1\">\n            Choose the clinic to manage today&apos;s queue\n          </p>\n        </div>\n\n        {clinics.length === 0 ? (\n          <div className=\"py-8 text-center bg-white border border-slate-200 rounded-xl p-6\">\n            <p className=\"text-sm text-slate-500\">No clinics registered</p>\n          </div>\n        ) : (\n          <div className=\"space-y-3\">\n            {clinics.map((c) => (\n              <button\n                key={c.id}\n                type=\"button\"\n                onClick={() => handleSelectClinic(c.id, c.name)}\n                className=\"w-full text-left p-4 bg-white border border-slate-200 rounded-xl hover:border-blue-300 hover:shadow-sm transition cursor-pointer\"\n              >\n                <div className=\"font-semibold text-slate-900\">{c.name}</div>\n                <div className=\"text-xs text-slate-400 mt-0.5\">\n                  Tap to manage queue →\n                </div>\n              </button>\n            ))}\n          </div>\n        )}\n      </div>\n    );\n  }\n\n  // ── Main Dashboard ──\n  return (\n    <div className=\"py-6 space-y-5\">\n      {/* Header */}\n      <div className=\"flex items-center justify-between\">\n        <div>\n          <h1 className=\"text-xl font-bold text-slate-900\">\n            {selectedClinic.clinicName}\n          </h1>\n          <p className=\"text-xs text-slate-500 mt-0.5\">Nurse Dashboard</p>\n        </div>\n        <button\n          type=\"button\"\n          onClick={() => setSelectedClinic(null)}\n          className=\"text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer\"\n        >\n          ← Switch Clinic\n        </button>\n      </div>\n\n      {/* Action messages */}\n      {actionMsg && (\n        <div\n          className={`p-3 text-xs rounded-xl border ${\n            actionMsg.startsWith(\"✅\")\n              ? \"bg-emerald-50 border-emerald-200 text-emerald-800\"\n              : \"bg-red-50 border-red-200 text-red-700\"\n          }`}\n        >\n          {actionMsg}\n        </div>\n      )}\n\n      {/* Finish Token */}\n      <div className=\"bg-white border border-slate-200 rounded-xl p-5 shadow-xs\">\n        <h2 className=\"text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3\">\n          Queue Control\n        </h2>\n        <button\n          type=\"button\"\n          onClick={handleFinishToken}\n          disabled={loading}\n          className=\"w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-lg shadow-sm transition disabled:opacity-50 cursor-pointer\"\n        >\n          {loading ? \"Processing...\" : \"✅ Finish Current Token → Next\"}\n        </button>\n        <p className=\"text-[11px] text-slate-400 mt-2 text-center\">\n          Marks the current patient as finished and advances the queue\n        </p>\n      </div>\n\n      {/* Doctor Status */}\n      <div className=\"bg-white border border-slate-200 rounded-xl p-5 shadow-xs\">\n        <h2 className=\"text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3\">\n          Doctor Status\n        </h2>\n        <div className=\"grid grid-cols-2 gap-3\">\n          <button\n            type=\"button\"\n            onClick={() => handleToggleDoctorStatus(false)}\n            disabled={loading}\n            className=\"py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold text-xs rounded-lg border border-emerald-200 transition disabled:opacity-50 cursor-pointer\"\n          >\n            ✅ Doctor Arrived\n          </button>\n          <button\n            type=\"button\"\n            onClick={() => handleToggleDoctorStatus(true)}\n            disabled={loading}\n            className=\"py-2.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-700 font-semibold text-xs rounded-lg border border-amber-200 transition disabled:opacity-50 cursor-pointer\"\n          >\n            ⏳ Not Arrived\n          </button>\n        </div>\n      </div>\n\n      {/* Average Consult Time */}\n      <div className=\"bg-white border border-slate-200 rounded-xl p-5 shadow-xs\">\n        <h2 className=\"text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3\">\n          Average Consultation Time\n        </h2>\n        <div className=\"flex items-center gap-3\">\n          <input\n            type=\"number\"\n            min={1}\n            max={120}\n            value={avgConsultInput}\n            onChange={(e) => setAvgConsultInput(Number(e.target.value))}\n            className=\"flex-1 px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500\"\n          />\n          <span className=\"text-xs text-slate-500 shrink-0\">minutes</span>\n          <button\n            type=\"button\"\n            onClick={handleUpdateAvgConsult}\n            disabled={loading}\n            className=\"px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-lg transition disabled:opacity-50 cursor-pointer\"\n          >\n            Update\n          </button>\n        </div>\n        <p className=\"text-[11px] text-slate-400 mt-2\">\n          Used to predict wait times for patients in the queue\n        </p>\n      </div>\n    </div>\n  );\n}\n