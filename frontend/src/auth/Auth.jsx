import { useState, useEffect, useRef } from "react";
import { AuthStorage } from "./authService";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

const GOOGLE_SCRIPT =
  "https://accounts.google.com/gsi/client";


function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }

    let script = document.querySelector(
      `script[src="${GOOGLE_SCRIPT}"]`
    );

    if (script) {
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener(
        "error",
        () => reject(new Error("Unable to load Google authentication.")),
        { once: true }
      );
      return;
    }

    script = document.createElement("script");
    script.src = GOOGLE_SCRIPT;
    script.async = true;
    script.defer = true;

    script.onload = resolve;

    script.onerror = () => {
      reject(new Error("Unable to load Google authentication."));
    };

    document.head.appendChild(script);
  });
}


function encodeWav(samples, sampleRate = 16000) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  function writeString(offset, value) {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  }

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;

  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));

    view.setInt16(
      offset,
      sample < 0 ? sample * 32768 : sample * 32767,
      true
    );

    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}


async function convertToWav(audioBlob) {
  const AudioContextClass =
    window.AudioContext || window.webkitAudioContext;

  const OfflineAudioContextClass =
    window.OfflineAudioContext || window.webkitOfflineAudioContext;

  if (!AudioContextClass || !OfflineAudioContextClass) {
    throw new Error("Your browser does not support audio conversion.");
  }

  const audioContext = new AudioContextClass();

  try {
    const arrayBuffer = await audioBlob.arrayBuffer();

    const decoded = await audioContext.decodeAudioData(arrayBuffer);

    if (decoded.duration < 3 || decoded.duration > 15) {
      throw new Error(
        "Recording duration must be between 3 and 15 seconds."
      );
    }

    const monoBuffer = audioContext.createBuffer(
      1,
      decoded.length,
      decoded.sampleRate
    );

    const monoData = monoBuffer.getChannelData(0);

    for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
      const channelData = decoded.getChannelData(channel);

      for (let i = 0; i < decoded.length; i++) {
        monoData[i] += channelData[i] / decoded.numberOfChannels;
      }
    }

    const targetRate = 16000;
    const targetLength = Math.ceil(decoded.duration * targetRate);

    const offlineContext = new OfflineAudioContextClass(
      1,
      targetLength,
      targetRate
    );

    const source = offlineContext.createBufferSource();

    source.buffer = monoBuffer;
    source.connect(offlineContext.destination);
    source.start();

    const rendered = await offlineContext.startRendering();

    return encodeWav(rendered.getChannelData(0), targetRate);

  } finally {
    await audioContext.close();
  }
}


export default function Auth({
  onAuthenticated,
  initialMode = "login",
}) {
  const [mode, setMode] = useState(initialMode);
  const [loginMethod, setLoginMethod] = useState("password");

  const [form, setForm] = useState({
    email: "",
    password: "",
    display_name: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [fadeIn, setFadeIn] = useState(false);

  const [recording, setRecording] = useState(false);
  const [converting, setConverting] = useState(false);
  const [voiceFile, setVoiceFile] = useState(null);
  const [voiceConsent, setVoiceConsent] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);

  const mediaRecorderRef = useRef(null);
  const audioStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const recordingStartRef = useRef(null);
  const recordingFailedRef = useRef(false);

  const googleButtonRef = useRef(null);
  const onAuthenticatedRef = useRef(onAuthenticated);

  useEffect(() => {
    onAuthenticatedRef.current = onAuthenticated;
  }, [onAuthenticated]);


  // Animation
  useEffect(() => {
    const timeout = setTimeout(() => {
      setFadeIn(true);
    }, 50);

    return () => clearTimeout(timeout);
  }, []);


  // Google Identity Services
  useEffect(() => {
    if (
      mode !== "login" ||
      loginMethod !== "password" ||
      !GOOGLE_CLIENT_ID
    ) {
      return;
    }

    let cancelled = false;

    async function initializeGoogle() {
      try {
        await loadGoogleScript();

        if (cancelled || !googleButtonRef.current) {
          return;
        }

        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,

          callback: async (response) => {
            if (!response?.credential) {
              setError("Google authentication failed.");
              return;
            }

            setError("");
            setLoading(true);

            try {
              const res = await fetch(`${API}/auth/google`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  credential: response.credential,
                }),
              });

              const data = await res.json().catch(() => ({}));

              if (!res.ok) {
                const message = Array.isArray(data.detail)
                  ? data.detail.map(item => item.msg).join(", ")
                  : typeof data.detail === "string"
                    ? data.detail
                    : data.message || `Google authentication failed (${res.status}).`;

                throw new Error(message);
              }

              if (
                !data.access_token ||
                !data.refresh_token ||
                !data.user
              ) {
                throw new Error(
                  "Google authentication response is incomplete."
                );
              }

              AuthStorage.save(
                {
                  access_token: data.access_token,
                  refresh_token: data.refresh_token,
                },
                data.user
              );

              onAuthenticatedRef.current?.(data.user, "login");

            } catch (err) {
              console.error("[Auth] Google authentication error:", err);

              setError(
                err.message ||
                "Could not authenticate with Google."
              );

            } finally {
              setLoading(false);
            }
          },

          auto_select: false,
          cancel_on_tap_outside: true,
        });

        if (cancelled || !googleButtonRef.current) {
          return;
        }

        googleButtonRef.current.innerHTML = "";

        window.google.accounts.id.renderButton(
          googleButtonRef.current,
          {
            theme: "filled_black",
            size: "large",
            shape: "rectangular",
            text: "continue_with",
            width: Math.min(
              360,
              googleButtonRef.current.clientWidth || 360
            ),
            logo_alignment: "center",
          }
        );

      } catch (err) {
        console.error("[Auth] Google initialization error:", err);

        if (!cancelled) {
          setError(err.message);
        }
      }
    }

    initializeGoogle();

    return () => {
      cancelled = true;
    };

  }, [mode, loginMethod]);


  // Nettoyage de l'enregistrement vocal
  useEffect(() => {
    return () => {
      clearInterval(recordingTimerRef.current);

      const recorder = mediaRecorderRef.current;

      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;

        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }

      audioStreamRef.current?.getTracks().forEach(track => {
        track.stop();
      });
    };
  }, []);


  const update = (key, value) => {
    setForm(current => ({
      ...current,
      [key]: value,
    }));
  };


  function changeMode(newMode) {
    setMode(newMode);
    setError("");
    setVoiceFile(null);
    setRecordingDuration(0);
    setVoiceConsent(false);
  }


  async function startRecording() {
    setError("");
    setVoiceFile(null);
    setRecordingDuration(0);

    recordingFailedRef.current = false;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Microphone access is not supported by this browser."
        );
      }

      if (!window.MediaRecorder) {
        throw new Error(
          "Audio recording is not supported by this browser."
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      audioStreamRef.current = stream;

      const supportedTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ];

      const mimeType = supportedTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = event => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        recordingFailedRef.current = true;

        setError("An error occurred during audio recording.");

        stopRecording();
      };

      recorder.onstop = async () => {
        clearInterval(recordingTimerRef.current);

        setRecording(false);

        stream.getTracks().forEach(track => track.stop());
        audioStreamRef.current = null;

        if (recordingFailedRef.current) {
          setConverting(false);
          return;
        }

        const duration =
          (performance.now() - recordingStartRef.current) / 1000;

        setRecordingDuration(Math.floor(duration));

        setConverting(true);

        try {
          const audioBlob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || mimeType || "audio/webm",
          });

          if (!audioBlob.size) {
            throw new Error("The recording is empty.");
          }

          const wavBlob = await convertToWav(audioBlob);

          const file = new File(
            [wavBlob],
            "voice_recording.wav",
            {
              type: "audio/wav",
            }
          );

          setVoiceFile(file);

        } catch (err) {
          setVoiceFile(null);

          setError(
            err.message || "Unable to process the recording."
          );

        } finally {
          setConverting(false);
        }
      };

      recorder.start();

      recordingStartRef.current = performance.now();

      setRecording(true);

      recordingTimerRef.current = setInterval(() => {
        const elapsed =
          (performance.now() - recordingStartRef.current) / 1000;

        setRecordingDuration(Math.floor(elapsed));

        if (elapsed >= 14.8) {
          stopRecording();
        }
      }, 100);

    } catch (err) {
      audioStreamRef.current?.getTracks().forEach(track => {
        track.stop();
      });

      audioStreamRef.current = null;

      setRecording(false);

      setError(
        err.name === "NotAllowedError"
          ? "Microphone permission was denied."
          : err.message || "Unable to access the microphone."
      );
    }
  }


  function stopRecording() {
    clearInterval(recordingTimerRef.current);

    const recorder = mediaRecorderRef.current;

    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }


  async function submit() {
    setError("");

    const voiceLogin =
      mode === "login" && loginMethod === "voice";

    if (!form.email.trim()) {
      setError("Email is required.");
      return;
    }

    if (!voiceLogin && !form.password) {
      setError("Password is required.");
      return;
    }

    if (mode === "register" && !form.display_name.trim()) {
      setError("Please enter your name.");
      return;
    }

    if (mode === "register" && form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (voiceLogin && !voiceFile) {
      setError("Please record your voice first.");
      return;
    }

    if (recording) {
      setError("Please stop your voice recording first.");
      return;
    }

    if (converting) {
      setError("Please wait while your recording is processed.");
      return;
    }

    if (mode === "register" && voiceFile && !voiceConsent) {
      setError("Please provide your consent for voice enrollment.");
      return;
    }

    setLoading(true);

    try {
      let endpoint;
      let options;

      // Connexion classique
      if (mode === "login" && !voiceLogin) {
        endpoint = "/auth/login";

        options = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: form.email.trim(),
            password: form.password,
          }),
        };
      }

      // Connexion vocale
      else if (voiceLogin) {
        endpoint = "/auth/verify-voice";

        const formData = new FormData();
        formData.append("email", form.email.trim());
        formData.append("audio", voiceFile);

        options = {
          method: "POST",
          body: formData,
        };
      }

      // Inscription classique
      else if (mode === "register" && !voiceFile) {
        endpoint = "/auth/register";

        options = {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: form.email.trim(),
            password: form.password,
            display_name: form.display_name.trim(),
          }),
        };
      }

      // Inscription avec empreinte vocale
      else {
        endpoint = "/auth/register-with-voice";

        const formData = new FormData();

        formData.append("email", form.email.trim());
        formData.append("password", form.password);
        formData.append("display_name", form.display_name.trim());
        formData.append("voice_consent", "true");
        formData.append("audio", voiceFile);

        options = {
          method: "POST",
          body: formData,
        };
      }

      const res = await fetch(`${API}${endpoint}`, options);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const msg = Array.isArray(data.detail)
          ? data.detail.map(e => e.msg).join(", ")
          : typeof data.detail === "string"
            ? data.detail
            : data.message || `Request failed (${res.status})`;

        setError(msg);
        return;
      }

      if (voiceLogin && data.verified !== true) {
        setError(
          "Voice not recognized. Please try again with your registered voice."
        );
        return;
      }

      if (!data.access_token || !data.refresh_token || !data.user) {
        setError("Authentication response is incomplete.");
        return;
      }

      AuthStorage.save(
        {
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        },
        data.user
      );

      onAuthenticated(data.user, mode);

    } catch (err) {
      console.error("[Auth] Authentication error:", err);

      setError(
        err.message || "Could not reach the authentication server."
      );

    } finally {
      setLoading(false);
    }
  }


  const showVoicePanel =
    mode === "register" ||
    (mode === "login" && loginMethod === "voice");


  return (
    <div style={{
      minHeight: "100dvh",
      background: "#0f0e0b",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'EB Garamond', Georgia, serif",
      position: "relative",
      overflow: "hidden",
      padding: "16px",
      boxSizing: "border-box",
    }}>

      <div style={{
        position: "absolute",
        inset: 0,
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E")`,
        opacity: 0.6,
        pointerEvents: "none",
      }} />


      <div style={{
        position: "absolute",
        width: 600,
        height: 600,
        background: "radial-gradient(circle, rgba(180,140,80,0.06) 0%, transparent 70%)",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
        pointerEvents: "none",
      }} />


      <div style={{
        width: "min(440px, 100%)",
        boxSizing: "border-box",
        padding: "clamp(28px, 6vw, 48px) clamp(20px, 6vw, 40px)",
        background: "rgba(20,18,14,0.95)",
        border: "1px solid rgba(180,140,80,0.2)",
        borderRadius: 4,
        boxShadow: "0 32px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(180,140,80,0.1)",
        opacity: fadeIn ? 1 : 0,
        transform: fadeIn ? "translateY(0)" : "translateY(16px)",
        transition: "opacity 0.5s ease, transform 0.5s ease",
      }}>


        <div style={{
          textAlign: "center",
          marginBottom: 40,
        }}>

          <div style={{
            width: 48,
            height: 48,
            borderRadius: "50%",
            border: "1.5px solid rgba(180,140,80,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px",
            fontSize: 20,
          }}>
            ◎
          </div>

          <div style={{
            color: "#c8a96e",
            fontSize: 22,
            letterSpacing: "0.08em",
            fontStyle: "italic",
          }}>
            Thought Biography
          </div>

          <div style={{
            color: "rgba(200,169,110,0.45)",
            fontSize: 13,
            marginTop: 6,
            letterSpacing: "0.12em",
          }}>
            {mode === "login"
              ? "CONTINUE YOUR RECORD"
              : "BEGIN YOUR RECORD"}
          </div>
        </div>


        {/* Choix entre connexion et inscription */}
        <div style={{
          display: "flex",
          marginBottom: 24,
          borderBottom: "1px solid rgba(180,140,80,0.15)",
        }}>

          {["login", "register"].map(m => (
            <button
              key={m}
              type="button"
              onClick={() => changeMode(m)}
              disabled={recording || converting || loading}
              style={{
                flex: 1,
                padding: "10px 0",
                minHeight: 44,
                background: "none",
                border: "none",
                cursor: recording || converting || loading
                  ? "not-allowed"
                  : "pointer",
                color: mode === m
                  ? "#c8a96e"
                  : "rgba(200,169,110,0.35)",
                fontSize: 12,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                borderBottom: mode === m
                  ? "1px solid #c8a96e"
                  : "1px solid transparent",
                marginBottom: -1,
                transition: "color 0.2s",
                fontFamily: "inherit",
              }}
            >
              {m === "login" ? "Sign In" : "Create Account"}
            </button>
          ))}
        </div>


        {/* Méthodes de connexion */}
        {mode === "login" && (
          <div style={{
            display: "flex",
            gap: 10,
            marginBottom: 24,
          }}>

            {[
              { id: "password", label: "Password Login" },
              { id: "voice", label: "Voice Login" },
            ].map(method => (
              <button
                key={method.id}
                type="button"
                onClick={() => {
                  setLoginMethod(method.id);
                  setVoiceFile(null);
                  setRecordingDuration(0);
                  setError("");
                }}
                disabled={recording || converting || loading}
                style={{
                  flex: 1,
                  padding: "11px 6px",
                  background: loginMethod === method.id
                    ? "rgba(180,140,80,0.15)"
                    : "transparent",
                  border: loginMethod === method.id
                    ? "1px solid rgba(180,140,80,0.5)"
                    : "1px solid rgba(180,140,80,0.15)",
                  color: loginMethod === method.id
                    ? "#c8a96e"
                    : "rgba(200,169,110,0.4)",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontSize: 11,
                  letterSpacing: "0.06em",
                }}
              >
                {method.label}
              </button>
            ))}

          </div>
        )}


        {/* Connexion Google */}
        {mode === "login" && loginMethod === "password" && (
          <div style={{
            marginBottom: 24,
          }}>

            {!GOOGLE_CLIENT_ID ? (
              <div style={{
                color: "#e07070",
                fontSize: 12,
                textAlign: "center",
                padding: 10,
              }}>
                Google authentication is not configured.
              </div>
            ) : (
              <>
                <div
                  ref={googleButtonRef}
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    minHeight: 42,
                    width: "100%",
                  }}
                />

                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginTop: 20,
                  color: "rgba(200,169,110,0.35)",
                  fontSize: 11,
                  letterSpacing: "0.12em",
                }}>
                  <div style={{
                    flex: 1,
                    height: 1,
                    background: "rgba(180,140,80,0.2)",
                  }} />

                  OR CONTINUE WITH EMAIL

                  <div style={{
                    flex: 1,
                    height: 1,
                    background: "rgba(180,140,80,0.2)",
                  }} />
                </div>
              </>
            )}

          </div>
        )}


        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}>

          {mode === "register" && (
            <Field
              label="Your name"
              type="text"
              value={form.display_name}
              onChange={v => update("display_name", v)}
              placeholder="How you'll be known here"
            />
          )}


          <Field
            label="Email"
            type="email"
            value={form.email}
            onChange={v => update("email", v)}
            placeholder="your@email.com"
          />


          {(mode === "register" || loginMethod === "password") && (
            <Field
              label="Password"
              type="password"
              value={form.password}
              onChange={v => update("password", v)}
              placeholder={
                mode === "register"
                  ? "At least 8 characters"
                  : "Your password"
              }
              onEnter={submit}
            />
          )}


          {/* Enregistrement vocal */}
          {showVoicePanel && (
            <div style={{
              marginTop: 12,
              padding: 18,
              background: "rgba(180,140,80,0.04)",
              border: "1px solid rgba(180,140,80,0.2)",
              borderRadius: 4,
            }}>

              <div style={{
                color: "#c8a96e",
                fontSize: 13,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                marginBottom: 8,
              }}>
                {mode === "register"
                  ? "Voice enrollment"
                  : "Voice authentication"}
              </div>


              <p style={{
                color: "rgba(200,169,110,0.55)",
                fontSize: 13,
                lineHeight: 1.6,
                margin: "0 0 16px",
              }}>
                {mode === "register"
                  ? "Record your voice to create your biometric identity. Speak naturally for 3 to 15 seconds."
                  : "Verify your identity using your registered voice. Speak naturally for 3 to 15 seconds."}
              </p>


              <div style={{
                textAlign: "center",
                padding: "12px 0",
                color: recording ? "#e07070" : "#c8a96e",
                fontSize: 14,
              }}>
                {recording
                  ? `● Recording... ${recordingDuration}s / 15s`
                  : converting
                    ? "Processing audio..."
                    : voiceFile
                      ? `✓ Voice recording ready (${recordingDuration}s)`
                      : "No voice recording yet"}
              </div>


              <button
                type="button"
                onClick={
                  recording
                    ? stopRecording
                    : startRecording
                }
                disabled={loading || converting}
                style={{
                  width: "100%",
                  padding: 13,
                  marginTop: 8,
                  background: recording
                    ? "rgba(180,60,60,0.12)"
                    : "rgba(180,140,80,0.12)",
                  border: recording
                    ? "1px solid rgba(180,60,60,0.4)"
                    : "1px solid rgba(180,140,80,0.4)",
                  borderRadius: 3,
                  color: recording ? "#e07070" : "#c8a96e",
                  cursor: loading || converting
                    ? "not-allowed"
                    : "pointer",
                  fontFamily: "inherit",
                  fontSize: 13,
                  letterSpacing: "0.08em",
                }}
              >
                {recording
                  ? "■ Stop recording"
                  : voiceFile
                    ? "↻ Record again"
                    : "● Start recording"}
              </button>


              {mode === "register" && (
                <label style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  marginTop: 18,
                  color: "rgba(200,169,110,0.65)",
                  fontSize: 12,
                  lineHeight: 1.6,
                  cursor: "pointer",
                }}>

                  <input
                    type="checkbox"
                    checked={voiceConsent}
                    onChange={e => setVoiceConsent(e.target.checked)}
                    style={{
                      marginTop: 3,
                    }}
                  />

                  <span>
                    I consent to the processing of my voice recording
                    and the encrypted storage of my voice biometric
                    template for identity verification.
                  </span>

                </label>
              )}

            </div>
          )}

        </div>


        {error && (
          <div style={{
            marginTop: 16,
            padding: "10px 14px",
            background: "rgba(180,60,60,0.12)",
            border: "1px solid rgba(180,60,60,0.3)",
            borderRadius: 3,
            color: "#e07070",
            fontSize: 13,
            lineHeight: 1.5,
          }}>
            {error}
          </div>
        )}


        {/* Bouton principal */}
        <button
          type="button"
          onClick={submit}
          disabled={loading || recording || converting}
          style={{
            width: "100%",
            marginTop: 24,
            padding: "14px",
            minHeight: 44,
            background: loading
              ? "rgba(180,140,80,0.12)"
              : "rgba(180,140,80,0.15)",
            border: "1px solid rgba(180,140,80,0.4)",
            borderRadius: 3,
            color: loading
              ? "rgba(200,169,110,0.4)"
              : "#c8a96e",
            fontSize: 13,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            cursor: loading || recording || converting
              ? "not-allowed"
              : "pointer",
            fontFamily: "inherit",
            transition: "all 0.2s",
          }}
        >
          {loading
            ? "..."
            : mode === "login"
              ? loginMethod === "voice"
                ? "Verify My Voice"
                : "Enter"
              : "Create Account"}
        </button>


        {mode === "login" && (
          <div style={{
            marginTop: 20,
            textAlign: "center",
            color: "rgba(200,169,110,0.3)",
            fontSize: 12,
            letterSpacing: "0.06em",
          }}>
            Your thoughts are encrypted locally. We cannot read them.
          </div>
        )}

      </div>
    </div>
  );
}


function Field({
  label,
  type,
  value,
  onChange,
  placeholder,
  onEnter,
}) {
  return (
    <div>

      <label style={{
        display: "block",
        marginBottom: 6,
        color: "rgba(200,169,110,0.55)",
        fontSize: 11,
        letterSpacing: "0.14em",
        textTransform: "uppercase",
      }}>
        {label}
      </label>

      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === "Enter" && onEnter?.()}
        placeholder={placeholder}
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "11px 14px",
          minHeight: 44,
          background: "rgba(255,255,255,0.03)",
          border: "1px solid rgba(180,140,80,0.2)",
          borderRadius: 3,
          color: "#e8dcc8",
          fontSize: 15,
          fontFamily: "'EB Garamond', Georgia, serif",
          outline: "none",
          transition: "border-color 0.2s",
        }}
        onFocus={e => {
          e.target.style.borderColor = "rgba(180,140,80,0.5)";
        }}
        onBlur={e => {
          e.target.style.borderColor = "rgba(180,140,80,0.2)";
        }}
      />

    </div>
  )};