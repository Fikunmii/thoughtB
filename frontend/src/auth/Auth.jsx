import { useState, useEffect, useRef } from "react";
import { AuthStorage } from "./authService";
import PasswordReset from "./PasswordReset";
import SocialSignIn from "./SocialSignIn";
import { oauthReturn, OAUTH_ERRORS } from "./oauthReturn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";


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
  const [forgot, setForgot] = useState(false);
  const [voiceSetup, setVoiceSetup] = useState(false);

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

    // Vérification des champs obligatoires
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

    // La voix est obligatoire uniquement pour la connexion vocale.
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

    // Consentement obligatoire uniquement si une voix est enregistrée.
    if (mode === "register" && voiceFile && !voiceConsent) {
      setError("Please provide your consent for voice enrollment.");
      return;
    }

    setLoading(true);

    try {
      let endpoint;
      let options;

      // 1. Connexion classique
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

      // 2. Connexion vocale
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

      // 3. Inscription classique sans voix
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

      // 4. Inscription avec empreinte vocale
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

      // Vérification de la reconnaissance vocale
      if (voiceLogin && data.verified !== true) {
        setError(
          "Voice not recognized. Please try again with your registered voice."
        );
        return;
      }

      // Vérification de la réponse d'authentification
      if (!data.access_token || !data.refresh_token || !data.user) {
        setError("Authentication response is incomplete.");
        return;
      }

      // Sauvegarde de la session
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
    (mode === "register" && voiceSetup) ||
    (mode === "login" && loginMethod === "voice");


  useEffect(() => {
    if (!oauthReturn) return;
    const { oauth, oauth_error } = oauthReturn;
    delete oauthReturn.oauth;
    if (oauth_error) { setError(OAUTH_ERRORS[oauth_error] || OAUTH_ERRORS.failed); return; }
    if (!oauth) return;
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:8000"}/auth/oauth/exchange`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: oauth }),
    })
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then(data => {
        AuthStorage.save({ access_token: data.access_token, refresh_token: data.refresh_token }, data.user);
        onAuthenticated(data.user, data.is_new ? "register" : "login");
      })
      .catch(() => setError(OAUTH_ERRORS.failed));
  }, [onAuthenticated]);

  if (forgot) return <PasswordReset onBack={() => setForgot(false)} />;

  const register = mode === "register";
  const voiceLogin = !register && loginMethod === "voice";
  const busy = loading || recording || converting;

  function chooseMethod(method) {
    setLoginMethod(method);
    setVoiceFile(null);
    setRecordingDuration(0);
    setError("");
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5 py-10 font-sans text-foreground">
      <main className="flex w-full max-w-sm flex-col gap-4">
        <header className="mb-2 text-center">
          <h1 className="font-editorial text-3xl italic leading-tight text-primary">Thought Biography</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {register ? "Create your account" : "Sign in to your journal"}
          </p>
        </header>

        {register && (
          <Field label="Your name" type="text" value={form.display_name}
            onChange={v => update("display_name", v)} placeholder="How you'll be known here" onEnter={submit} />
        )}

        <Field label="Email" type="email" value={form.email}
          onChange={v => update("email", v)} placeholder="your@email.com" onEnter={submit} />

        {!voiceLogin && (
          <Field label="Password" type="password" value={form.password}
            onChange={v => update("password", v)}
            placeholder={register ? "At least 8 characters" : "Your password"} onEnter={submit}
            action={!register && (
              <Button type="button" variant="link" className="h-11 px-0 text-xs" onClick={() => setForgot(true)}>
                Forgot password?
              </Button>
            )} />
        )}

          {showVoicePanel && (
            <div style={{
              marginTop: 12,
              padding: 18,
              background: "color-mix(in srgb, var(--primary) 4%, transparent)",
              border: "1px solid color-mix(in srgb, var(--primary) 20%, transparent)",
              borderRadius: 12,
            }}>

              <div style={{
                color: "var(--primary)",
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
                color: "var(--muted-foreground)",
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
                color: recording ? "var(--destructive)" : "var(--primary)",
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


              <Button
                type="button"
                onClick={
                  recording
                    ? stopRecording
                    : startRecording
                }
                disabled={loading || converting}
              variant={recording ? "destructive" : "outline"} className="mt-2 h-11 w-full"
              >
                {recording
                  ? "■ Stop recording"
                  : voiceFile
                    ? "↻ Record again"
                    : "● Start recording"}
              </Button>


              {/* Consentement demandé uniquement à l'inscription */}
              {mode === "register" && (
                <label style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  marginTop: 18,
                  color: "var(--muted-foreground)",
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

        {error && (
          <div style={{
            marginTop: 16,
            padding: "10px 14px",
            background: "color-mix(in srgb, var(--destructive) 12%, transparent)",
            border: "1px solid color-mix(in srgb, var(--destructive) 30%, transparent)",
            borderRadius: 12,
            color: "var(--destructive)",
            fontSize: 13,
            lineHeight: 1.5,
          }}>
            {error}
          </div>
        )}

        <Button type="button" className="h-11 w-full" onClick={submit} disabled={busy}>
          {loading ? "Please wait…" : register ? "Create account" : voiceLogin ? "Verify my voice" : "Enter"}
        </Button>

        <SocialSignIn />

        {register ? (
          <Button type="button" variant="ghost" className="h-11 w-full" aria-expanded={voiceSetup} disabled={busy}
            onClick={() => { setVoiceSetup(v => !v); setVoiceFile(null); setVoiceConsent(false); }}>
            {voiceSetup ? "Skip voice sign-in" : "Add voice sign-in (optional)"}
          </Button>
        ) : (
          <Button type="button" variant="ghost" className="h-11 w-full" disabled={busy}
            onClick={() => chooseMethod(voiceLogin ? "password" : "voice")}>
            {voiceLogin ? "Use password instead" : "Use voice instead"}
          </Button>
        )}

        <p className="flex items-center justify-center text-sm text-muted-foreground">
          {register ? "Already have an account?" : "New here?"}
          <Button type="button" variant="link" className="h-11 px-2" disabled={busy}
            onClick={() => changeMode(register ? "login" : "register")}>
            {register ? "Sign in" : "Create account"}
          </Button>
        </p>

        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          By continuing, you acknowledge that you understand<br className="hidden sm:block" />{" "}
          and agree to the{" "}
          <a className="underline underline-offset-2 hover:text-foreground" target="_blank" rel="noopener noreferrer"
            href="https://app.notion.com/p/Terms-and-Privacy-4408b406c41280a59cb8d293997023f3">Terms &amp; Conditions</a>{" "}
          and{" "}
          <a className="underline underline-offset-2 hover:text-foreground" target="_blank" rel="noopener noreferrer"
            href="/privacy.html">Privacy Policy</a>
        </p>
      </main>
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
  action,
}) {
  return (
    <div>

      <div className="flex min-h-7 items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
        {action}
      </div>

      <Input
        aria-label={label}
        className="h-11"
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === "Enter" && onEnter?.()}
        placeholder={placeholder}
      />

    </div>
  );
}