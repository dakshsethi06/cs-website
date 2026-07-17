"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { Upload, Mic, Send, ChevronRight, CheckCircle, Loader2, Phone, Clock } from "lucide-react";
import { useShell } from "@/components/layout/ShellContext";

export default function Support() {
  const { isMobile } = useShell();
  const [subject, setSubject] = useState("General Query");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState("00:00");
  const [audioBlob, setAudioBlob] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const secondsRef = useRef(0);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    setFiles((prev) => [...prev, ...droppedFiles]);
  };

  const handleFileSelect = (e) => {
    const selectedFiles = Array.from(e.target.files);
    setFiles((prev) => [...prev, ...selectedFiles]);
  };

  const formatTime = (totalSeconds) => {
    const mins = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const secs = String(totalSeconds % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];
      secondsRef.current = 0;
      setRecordingTime("00:00");

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setAudioBlob(blob);
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(timerRef.current);
      };

      mediaRecorder.start();
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setRecordingTime(formatTime(secondsRef.current));
      }, 1000);
    } catch {
      setError("Microphone access denied. Please allow microphone access to record.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleSubmit = async () => {
    if (!description.trim()) {
      setError("Please provide a description of your issue.");
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("subject", subject);
      formData.append("description", description.trim());

      files.forEach((file) => {
        formData.append("images", file);
      });

      if (audioBlob) {
        formData.append("voiceMemo", audioBlob, "voice-memo.webm");
      }

      const res = await fetch("/api/support", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to submit support request.");
      }

      setSubmitted(true);
      setSubject("General Query");
      setDescription("");
      setFiles([]);
      setAudioBlob(null);
      setRecordingTime("00:00");
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 400, gap: 16 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: "#E8F5E9", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <CheckCircle style={{ width: 32, height: 32, color: "#2D5A27" }} />
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 700, color: "#111827" }}>Request Submitted!</h2>
        <p style={{ fontSize: 14, color: "#6B7280", textAlign: "center", maxWidth: 400 }}>
          Your support request has been received. You will be notified once it is resolved.
        </p>
        <button
          type="button"
          onClick={() => setSubmitted(false)}
          className="app-focus-ring transition-colors"
          style={{
            padding: "10px 24px",
            borderRadius: 10,
            backgroundColor: "#2D5A27",
            color: "#FFFFFF",
            fontSize: 14,
            fontWeight: 600,
            border: "none",
            cursor: "pointer",
            marginTop: 8,
          }}
        >
          Submit Another Request
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Breadcrumb */}
      <div>
        <div className="flex items-center" style={{ gap: 6, marginBottom: 8 }}>
          <span style={{ fontSize: 12, color: "#6B7280", fontWeight: 500 }}>Support Center</span>
          <ChevronRight style={{ width: 14, height: 14, color: "#9CA3AF" }} />
          <span style={{ fontSize: 12, color: "#2D5A27", fontWeight: 600 }}>Support</span>
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827" }}>Support</h1>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl text-red-700" style={{ padding: "12px 16px", fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Main Card */}
      <div
        className="bg-white rounded-xl border border-gray-200 shadow-sm"
        style={{ padding: isMobile ? "20px 16px" : "32px 36px" }}
      >
        {/* Subject Dropdown */}
        <div style={{ marginBottom: 24 }}>
          <label
            style={{
              display: "block",
              fontSize: 11,
              fontWeight: 700,
              color: "#374151",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              marginBottom: 12,
            }}
          >
            Subject
          </label>
          <select
            id="support-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="app-focus-ring"
            style={{
              width: "100%",
              padding: "14px 18px",
              fontSize: 14,
              color: "#374151",
              backgroundColor: "#F9FAFB",
              border: "1.5px solid #E5E7EB",
              borderRadius: 14,
              fontFamily: "inherit",
              appearance: "none",
              WebkitAppearance: "none",
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236B7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`,
              backgroundRepeat: "no-repeat",
              backgroundPosition: "right 16px center",
              cursor: "pointer",
            }}
          >
            <option value="General Query">General Query</option>
            <option value="Technical Issue">Technical Issue</option>
            <option value="Report a Bug">Report a Bug</option>
            <option value="Feature Request">Feature Request</option>
            <option value="Feedback">Feedback</option>
            <option value="Other">Other</option>
          </select>
        </div>

        {/* Description */}
        <div style={{ marginBottom: 32 }}>
          <label
            style={{
              display: "block",
              fontSize: 11,
              fontWeight: 700,
              color: "#374151",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              marginBottom: 12,
            }}
          >
            Detailed Explanation
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the issue in detail, including timestamps or specific unit numbers if applicable..."
            className="app-focus-ring"
            style={{
              width: "100%",
              minHeight: 140,
              padding: "16px 18px",
              fontSize: 14,
              color: "#374151",
              backgroundColor: "#F9FAFB",
              border: "1.5px solid #E5E7EB",
              borderRadius: 14,
              resize: "vertical",
              lineHeight: 1.65,
              fontFamily: "inherit",
            }}
          />
        </div>

        {/* Evidence + Voice Memo grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
            gap: isMobile ? 20 : 28,
          }}
        >
          {/* Visual Evidence */}
          <div>
            <label
              style={{
                display: "block",
                fontSize: 11,
                fontWeight: 700,
                color: "#374151",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                marginBottom: 12,
              }}
            >
              Visual Evidence
            </label>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minHeight: 180,
                padding: "28px 20px",
                border: `2px dashed ${isDragging ? "#2D5A27" : "#D1D5DB"}`,
                borderRadius: 14,
                backgroundColor: isDragging ? "#F0FDF4" : "#FAFBFC",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  backgroundColor: "#E8F5E9",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 14,
                }}
              >
                <Upload style={{ width: 22, height: 22, color: "#2D5A27" }} />
              </div>
              <span style={{ fontSize: 14, fontWeight: 600, color: "#374151", marginBottom: 4 }}>
                Drag & drop images here
              </span>
              <span style={{ fontSize: 12, color: "#9CA3AF" }}>(Max 5MB)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileSelect}
                style={{ display: "none" }}
              />
            </div>

            {/* Uploaded file list */}
            {files.length > 0 && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                {files.map((file, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between bg-gray-50 rounded-lg"
                    style={{ padding: "8px 12px", fontSize: 12, color: "#374151" }}
                  >
                    <span className="truncate" style={{ maxWidth: "80%" }}>{file.name}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setFiles((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      style={{ fontSize: 11, color: "#EF4444", fontWeight: 600, background: "none", border: "none", cursor: "pointer" }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Voice Memo */}
          <div>
            <label
              style={{
                display: "block",
                fontSize: 11,
                fontWeight: 700,
                color: "#374151",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                marginBottom: 12,
              }}
            >
              Voice Memo
            </label>
            <div
              style={{
                minHeight: 180,
                padding: "24px 20px",
                border: "1.5px solid #E5E7EB",
                borderRadius: 14,
                backgroundColor: "#FAFBFC",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 16,
              }}
            >
              {/* Waveform visual */}
              <div className="flex items-end justify-center" style={{ gap: 3, height: 36 }}>
                {[14, 22, 10, 28, 18, 32, 12, 26, 16, 24, 20, 30, 14, 22, 18].map((h, i) => (
                  <div
                    key={i}
                    style={{
                      width: 3,
                      height: h,
                      borderRadius: 2,
                      backgroundColor: isRecording ? "#2D5A27" : "#C6CDD5",
                      transition: "background-color 0.3s ease",
                    }}
                  />
                ))}
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: isRecording ? "#2D5A27" : "#9CA3AF",
                    marginLeft: 10,
                  }}
                >
                  {recordingTime}
                </span>
              </div>

              {/* Recorded audio playback */}
              {audioBlob && !isRecording && (
                <audio controls src={URL.createObjectURL(audioBlob)} style={{ width: "100%", maxWidth: 260, height: 36 }} />
              )}

              {/* Record button */}
              <button
                type="button"
                onClick={isRecording ? stopRecording : startRecording}
                className="app-focus-ring flex items-center gap-2 transition-colors"
                style={{
                  padding: "10px 22px",
                  borderRadius: 10,
                  border: "1.5px solid #E5E7EB",
                  backgroundColor: isRecording ? "#FEE2E2" : "#FFFFFF",
                  color: isRecording ? "#B42318" : "#374151",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <Mic style={{ width: 16, height: 16 }} />
                {isRecording ? "Stop Recording" : "Record Audio Note"}
              </button>

              <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center", lineHeight: 1.5 }}>
                Quickly record a verbal explanation for our support engineers.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="app-focus-ring flex items-center gap-2 transition-colors"
          style={{
            padding: "12px 28px",
            borderRadius: 12,
            backgroundColor: submitting ? "#6F9270" : "#2D5A27",
            color: "#FFFFFF",
            fontSize: 14,
            fontWeight: 600,
            border: "none",
            cursor: submitting ? "not-allowed" : "pointer",
            opacity: submitting ? 0.8 : 1,
          }}
        >
          {submitting ? (
            <>
              <Loader2 style={{ width: 16, height: 16, animation: "spin 1s linear infinite" }} />
              Submitting...
            </>
          ) : (
            <>
              Submit Request
              <Send style={{ width: 16, height: 16 }} />
            </>
          )}
        </button>
      </div>

      {/* Support Footer */}
      <div
        style={{
          backgroundColor: "#1B3A1A",
          borderRadius: 16,
          padding: isMobile ? "24px 16px" : "32px 36px",
          color: "#FFFFFF",
        }}
      >
        {/* Top Row — Info Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
            gap: isMobile ? 16 : 24,
            marginBottom: 28,
          }}
        >
          {/* Emergency Hotline */}
          <div
            style={{
              display: "flex",
              gap: 14,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                backgroundColor: "rgba(255,255,255,0.1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Phone style={{ width: 18, height: 18, color: "#86EFAC" }} />
            </div>
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4, color: "#FFFFFF" }}>Emergency Hotline</h3>
              <p style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", lineHeight: 1.6, margin: 0 }}>
                For critical issues such as temperature fluctuations or fire hazards, contact our 24/7 priority line at{" "}
                <span style={{ fontWeight: 700, color: "#86EFAC" }}>1800-FROST</span>.
              </p>
            </div>
          </div>

          {/* Standard Response Time */}
          <div
            style={{
              display: "flex",
              gap: 14,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                backgroundColor: "rgba(255,255,255,0.1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Clock style={{ width: 18, height: 18, color: "#86EFAC" }} />
            </div>
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4, color: "#FFFFFF" }}>Standard Response Time</h3>
              <p style={{ fontSize: 12, color: "rgba(255,255,255,0.7)", lineHeight: 1.6, margin: 0 }}>
                Most technical inquiries are addressed by our facility engineers within{" "}
                <span style={{ fontWeight: 700, color: "#86EFAC" }}>4 working hours</span>.
              </p>
            </div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: 1, backgroundColor: "rgba(255,255,255,0.12)", marginBottom: 20 }} />

        {/* Bottom Bar */}
        <div
          className="flex items-center"
          style={{
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div className="flex items-center" style={{ gap: 10 }}>
            <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: "0.04em", color: "#FFFFFF" }}>ANNSETU</span>
          </div>
          <p style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", margin: 0 }}>
            © {new Date().getFullYear()} Annsetu. All rights reserved.{" "}
            <Link href="/privacy-policy" style={{ color: "rgba(255,255,255,0.7)", textDecoration: "none", fontWeight: 700 }}>Privacy Policy</Link>
            {" | "}
            <Link href="/terms-and-conditions" style={{ color: "rgba(255,255,255,0.7)", textDecoration: "none", fontWeight: 700 }}>Terms</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
