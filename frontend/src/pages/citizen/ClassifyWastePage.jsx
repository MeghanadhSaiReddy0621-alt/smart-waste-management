import React, { useEffect, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, Info, Recycle, Sparkles } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import ImageUploadField from "../../components/ImageUploadField";
import api, { resolveMediaUrl } from "../../services/api";

const CATEGORIES = [
  "Wet Waste",
  "Dry Waste",
  "Plastic Waste",
  "Paper Waste",
  "Metal Waste",
  "Glass Waste",
  "Electronic Waste",
  "Hazardous Waste",
];

export default function ClassifyWastePage() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [correctedCat, setCorrectedCat] = useState("");
  const [correctionMsg, setCorrectionMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const loadHistory = async () => {
    try {
      const { data } = await api.get("/classification/history");
      setHistory(data.classifications || []);
    } catch {}
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleClassify = async () => {
    if (!selectedFile) {
      setError("Please upload or capture a waste photograph first.");
      return;
    }
    setError("");
    setCorrectionMsg("");
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const { data } = await api.post("/classification/predict", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(data.classification);
      setCorrectedCat(data.classification.predicted_category);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.detail || "Classification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleCorrect = async () => {
    if (!result || !correctedCat) return;
    try {
      const { data } = await api.put(`/classification/${result.id}/correct`, {
        corrected_category: correctedCat,
        notes: "User verified/corrected category",
      });
      setResult(data.classification);
      setCorrectionMsg(`Feedback recorded! Category updated to ${correctedCat}.`);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.detail || "Could not submit correction.");
    }
  };

  return (
    <DashboardLayout title="AI Waste Classification">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload & Classify */}
        <div className="card p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-green-100 p-2.5 text-green-700">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-green-900">Scan or Upload Waste Photo</h2>
              <p className="text-xs text-slate-500">Identify recyclability &amp; proper municipal disposal instructions</p>
            </div>
          </div>

          <ImageUploadField
            label="Capture Camera Photo or Select Image"
            autoUpload={false}
            onFileSelected={(file) => {
              setSelectedFile(file);
              setError("");
            }}
          />

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
          )}

          <button onClick={handleClassify} disabled={loading || !selectedFile} className="btn-primary w-full">
            <Sparkles className="h-4 w-4" />
            {loading ? "Classifying Waste..." : "Classify Waste"}
          </button>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
            <span>
              Modular AI Service: Uses a configured trained model when <code className="font-mono">WASTE_MODEL_MODE=sklearn</code> is set, or runs a clearly labelled deterministic demonstration fallback when no model file is attached.
            </span>
          </div>
        </div>

        {/* Result Panel */}
        <div className="card p-5 sm:p-6 space-y-4">
          <h2 className="text-lg font-bold text-green-900">Classification Result</h2>
          {!result ? (
            <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">
              Upload a waste image and click <strong>Classify Waste</strong> to see disposal guidance.
            </div>
          ) : (
            <div className="space-y-4">
              {result.is_demo && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Demonstration Fallback Result</p>
                    <p>{result.model_name}. Connect a trained model via <code className="font-mono">WASTE_MODEL_PATH</code> for production AI inference.</p>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-4 items-start">
                {result.image_url && (
                  <img
                    src={resolveMediaUrl(result.image_url)}
                    alt="Classified waste"
                    className="h-32 w-32 rounded-xl border border-slate-200 object-cover shrink-0"
                  />
                )}
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xl font-bold text-green-900">{result.corrected_category || result.predicted_category}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      result.recyclable ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                    }`}>
                      <Recycle className="h-3.5 w-3.5" />
                      {result.recyclable ? "Recyclable" : "Non-Recyclable"}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600">
                    Confidence: <strong>{Math.round((result.confidence || 0) * 100)}%</strong> &middot; {result.bin_color}
                  </p>
                  <p className="text-xs text-slate-600">{result.explanation}</p>
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5">
                <p className="text-xs font-bold uppercase tracking-wide text-green-900">Disposal Instructions</p>
                <p className="mt-1 text-sm text-slate-700">{result.disposal_instructions}</p>
              </div>

              {/* User Correction */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-semibold text-slate-600">Incorrect category? Help improve classification accuracy:</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select value={correctedCat} onChange={(e) => setCorrectedCat(e.target.value)} className="input-field flex-1">
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <button onClick={handleCorrect} className="btn-secondary shrink-0">
                    <CheckCircle2 className="h-4 w-4 text-green-700" />
                    Submit Correction
                  </button>
                </div>
                {correctionMsg && <p className="text-xs font-semibold text-green-700">{correctionMsg}</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Classification History */}
      <div className="mt-6 card p-5 sm:p-6">
        <h3 className="text-base font-bold text-green-900 mb-3">Recent Classifications</h3>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">No classification history yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {history.slice(0, 6).map((h) => (
              <div key={h.id} className="rounded-xl border border-slate-200 p-3 flex items-center gap-3">
                {h.image_url ? (
                  <img src={resolveMediaUrl(h.image_url)} alt={h.predicted_category} className="h-14 w-14 rounded-lg object-cover shrink-0" />
                ) : (
                  <div className="h-14 w-14 rounded-lg bg-emerald-50 flex items-center justify-center text-green-700 shrink-0">
                    <Recycle className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate">{h.corrected_category || h.predicted_category}</p>
                  <p className="text-xs text-slate-500">{Math.round((h.confidence || 0) * 100)}% &middot; {h.is_demo ? "Demo Fallback" : "ML Model"}</p>
                  <p className="text-[11px] text-slate-400">{new Date(h.created_at).toLocaleDateString()}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
