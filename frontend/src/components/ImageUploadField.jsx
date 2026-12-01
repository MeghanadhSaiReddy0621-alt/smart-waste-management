import React, { useRef, useState } from "react";
import { Camera, Upload, X } from "lucide-react";
import api, { resolveMediaUrl } from "../services/api";

export default function ImageUploadField({
  label = "Upload Photograph (Optional)",
  folder = "general",
  value,
  onChange,
  onFileSelected,
  autoUpload = true,
}) {
  const uploadInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const [preview, setPreview] = useState(value ? resolveMediaUrl(value) : "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const handleFile = async (file) => {
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must be under 5 MB.");
      return;
    }

    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl);
    if (onFileSelected) {
      onFileSelected(file, localUrl);
    }

    if (!autoUpload) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const { data } = await api.post(`/uploads/image?folder=${folder}`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onChange?.(data.url);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to upload image");
    } finally {
      setUploading(false);
    }
  };

  const clearImage = () => {
    setPreview("");
    setError("");
    onChange?.("");
    onFileSelected?.(null, "");
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-700">{label}</label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => uploadInputRef.current?.click()}
          className="btn-secondary flex-1 sm:flex-none"
        >
          <Upload className="h-4 w-4 text-green-700" />
          Choose Image
        </button>
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          className="btn-secondary flex-1 sm:flex-none"
        >
          <Camera className="h-4 w-4 text-green-700" />
          Take Photo
        </button>
      </div>

      <input
        ref={uploadInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {uploading && <p className="text-xs font-medium text-green-700">Uploading image...</p>}
      {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

      {preview && (
        <div className="relative mt-2 inline-block overflow-hidden rounded-xl border border-slate-200">
          <img src={preview} alt="Preview" className="h-36 w-auto max-w-full object-cover" />
          <button
            type="button"
            onClick={clearImage}
            aria-label="Remove image"
            className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/70 p-1 text-white hover:bg-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
