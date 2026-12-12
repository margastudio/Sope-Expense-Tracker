import React, { useState } from 'react';
import { X, Cloud, LogOut, RefreshCw, Upload, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const {
    supabaseConfigured,
    configLoaded,
    user,
    signInWithPassword,
    signUpWithPassword,
    signOut,
  } = useAuth();
  const {
    syncStatus,
    lastSyncedAt,
    syncError,
    lastSyncMessage,
    needsInitialUpload,
    syncFromSupabase,
    uploadLocalToSupabase,
  } = useFinance();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formMessage, setFormMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password || submitting) return;
    setSubmitting(true);
    setFormMessage(null);

    const res =
      mode === 'login'
        ? await signInWithPassword(email, password)
        : await signUpWithPassword(email, password);

    setSubmitting(false);
    if (!res.ok) {
      setFormMessage({ ok: false, text: res.error || 'No se pudo autenticar' });
      return;
    }

    if (res.needsEmailConfirmation) {
      setFormMessage({
        ok: true,
        text: 'Cuenta creada. Revisa tu correo para confirmar y luego inicia sesión.',
      });
    } else {
      setPassword('');
      setFormMessage({
        ok: true,
        text: 'Sesión iniciada. Sincronizando datos con Supabase...',
      });
    }
  };

  const handleUploadLocal = async () => {
    setSubmitting(true);
    const res = await uploadLocalToSupabase();
    setSubmitting(false);
    setFormMessage({ ok: res.ok, text: res.message });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
      <div
        className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl shadow-2xl p-6 relative"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <div className="flex items-center justify-between pb-4 border-b border-[#663A29]/10">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-serif-display font-semibold text-[#46261A]">
              Cuenta Supabase y Sincronización
            </h2>
            <p className="text-xs text-[#8E6554]">
              Conecta tu cuenta para leer y guardar tus datos en Supabase
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de cuenta"
            className="p-1.5 rounded-full text-[#8E6554] hover:bg-[#663A29]/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {!configLoaded ? (
            <p className="text-xs text-[#8E6554]">Verificando configuración de Supabase...</p>
          ) : !supabaseConfigured ? (
            <div className="p-4 rounded-2xl bg-[#FFF7E8] border border-[#D4A359]/35 text-xs text-[#6A4712] space-y-2">
              <p className="font-semibold">Supabase aún no está configurado en el servidor</p>
              <p>
                Para activar el login y la sincronización directa, configura{' '}
                <code>SUPABASE_URL</code>, <code>SUPABASE_ANON_KEY</code> y{' '}
                <code>SUPABASE_SERVICE_ROLE_KEY</code> en tus variables de entorno (`.env` o Vercel).
              </p>
              <p>Mientras tanto, Sope y Gemini siguen funcionando en tu sesión local.</p>
            </div>
          ) : user ? (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-[#FAF4E4]/80 border border-[#663A29]/12 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8E6554]">
                    Sesión activa
                  </span>
                  <span className="font-semibold text-[#2B4B27]">
                    {syncStatus === 'syncing'
                      ? 'Sincronizando...'
                      : syncStatus === 'error'
                      ? 'Error de sincronización'
                      : 'Conectado'}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#46261A]">{user.email}</p>
                {lastSyncedAt && (
                  <p className="text-[11px] text-[#8E6554]">
                    Última sincronización: {new Date(lastSyncedAt).toLocaleTimeString()}
                  </p>
                )}
              </div>

              {(lastSyncMessage || syncError || formMessage) && (
                <div
                  role={syncError || (formMessage && !formMessage.ok) ? 'alert' : 'status'}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    syncError || (formMessage && !formMessage.ok)
                      ? 'bg-[#FDF0EE] border-[#B96B74]/30 text-[#6B282F]'
                      : 'bg-[#F0F7ED] border-[#7CA677]/30 text-[#2B4B27]'
                  }`}
                >
                  {syncError || (formMessage && !formMessage.ok) ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{syncError || formMessage?.text || lastSyncMessage}</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={submitting || syncStatus === 'syncing'}
                  onClick={() => void syncFromSupabase()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#663A29] hover:bg-[#46261A] disabled:opacity-50 text-[#FBF5DB] rounded-xl font-semibold transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Sincronizar desde Supabase</span>
                </button>

                <button
                  type="button"
                  disabled={submitting || syncStatus === 'syncing'}
                  onClick={handleUploadLocal}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold border transition-colors whitespace-nowrap ${
                    needsInitialUpload
                      ? 'bg-[#FFF7E8] border-[#D4A359] text-[#6A4712] hover:bg-[#F5EEDC]'
                      : 'bg-[#FAF4E4] border-[#663A29]/20 text-[#46261A] hover:bg-[#F4ECE1]'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>Subir datos locales a Supabase (sin duplicar)</span>
                </button>

                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-[#8E6554] hover:text-[#6B282F] font-semibold transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5EEDC] rounded-xl border border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setFormMessage(null);
                  }}
                  className={`py-1.5 rounded-lg font-semibold transition-colors ${
                    mode === 'login' ? 'bg-[#663A29] text-[#FBF5DB]' : 'text-[#663A29]'
                  }`}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setFormMessage(null);
                  }}
                  className={`py-1.5 rounded-lg font-semibold transition-colors ${
                    mode === 'signup' ? 'bg-[#663A29] text-[#FBF5DB]' : 'text-[#663A29]'
                  }`}
                >
                  Crear cuenta
                </button>
              </div>

              <div>
                <label htmlFor="auth-modal-email" className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Correo electrónico
                </label>
                <input
                  id="auth-modal-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="w-full px-3.5 py-2.5 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-sm text-[#46261A] focus:outline-none focus:ring-2 focus:ring-[#663A29]"
                />
              </div>

              <div>
                <label htmlFor="auth-modal-password" className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Contraseña
                </label>
                <input
                  id="auth-modal-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tu contraseña de Supabase"
                  className="w-full px-3.5 py-2.5 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-sm text-[#46261A] focus:outline-none focus:ring-2 focus:ring-[#663A29]"
                />
              </div>

              {formMessage && (
                <div
                  role={formMessage.ok ? 'status' : 'alert'}
                  className={`p-3 rounded-xl border ${
                    formMessage.ok
                      ? 'bg-[#F0F7ED] border-[#7CA677]/30 text-[#2B4B27]'
                      : 'bg-[#FDF0EE] border-[#B96B74]/30 text-[#6B282F]'
                  }`}
                >
                  {formMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#663A29] hover:bg-[#46261A] disabled:opacity-50 text-[#FBF5DB] py-2.5 px-4 rounded-xl text-xs font-semibold shadow-xs transition-colors"
              >
                <Cloud className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Conectando...'
                    : mode === 'login'
                    ? 'Iniciar sesión con Supabase'
                    : 'Registrar cuenta en Supabase'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
