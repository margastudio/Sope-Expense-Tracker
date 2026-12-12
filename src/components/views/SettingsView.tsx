import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { useAuth } from '../../context/AuthContext';
import {
  DollarSign,
  Database,
  Download,
  Upload,
  RefreshCw,
  Check,
  Cloud,
  LogOut,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const {
    exchangeRates,
    updateExchangeRates,
    exportDataJSON,
    importDataJSON,
    resetToDefaults,
    syncStatus,
    lastSyncedAt,
    syncError,
    lastSyncMessage,
    syncFromSupabase,
    uploadLocalToSupabase,
  } = useFinance();
  const {
    supabaseConfigured,
    configLoaded,
    user,
    signInWithPassword,
    signUpWithPassword,
    signOut,
  } = useAuth();

  const [usdRate, setUsdRate] = useState(exchangeRates.USD_TO_CNY.toString());
  const [arsRate, setArsRate] = useState(exchangeRates.CNY_TO_ARS.toString());
  const [rateSavedMessage, setRateSavedMessage] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);

  const handleSupabaseAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || !authPassword || authBusy) return;
    setAuthBusy(true);
    setAuthFeedback(null);
    const res =
      authMode === 'login'
        ? await signInWithPassword(authEmail, authPassword)
        : await signUpWithPassword(authEmail, authPassword);
    setAuthBusy(false);
    if (!res.ok) {
      setAuthFeedback(res.error || 'No se pudo iniciar sesión.');
    } else if (res.needsEmailConfirmation) {
      setAuthFeedback('Cuenta creada. Confirma tu correo para iniciar sesión.');
    } else {
      setAuthPassword('');
      setAuthFeedback('Sesión conectada con Supabase.');
    }
  };

  const handleSaveRates = (e: React.FormEvent) => {
    e.preventDefault();
    const usd = parseFloat(usdRate);
    const ars = parseFloat(arsRate);
    if (usd > 0 && ars > 0) {
      updateExchangeRates({
        USD_TO_CNY: usd,
        CNY_TO_ARS: ars,
      });
      setRateSavedMessage(true);
      setTimeout(() => setRateSavedMessage(false), 2500);
    }
  };

  const handleDownloadBackup = () => {
    const jsonStr = exportDataJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sope_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const success = importDataJSON(content);
      if (success) {
        setImportMessage('¡Copia de seguridad de Sope restaurada con éxito!');
      } else {
        setImportMessage('Error: el archivo no tiene el formato JSON válido de Sope.');
      }
      setTimeout(() => setImportMessage(null), 3000);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
          Ajustes y Configuración del Sistema
        </h2>
        <p className="text-xs text-[#8E6554]">
          Control de cotizaciones multimoneda, persistencia local y copias de seguridad
        </p>
      </div>

      {/* Grid: Exchange Rates & Profile */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Multimoneda: Manual Exchange Rates */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-base font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-[#8E6554]" />
                Cotizaciones Multimoneda
              </h3>
              <span className="text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider">
                Manual / Sin invención
              </span>
            </div>

            <p className="text-xs text-[#8E6554] mt-2">
              Todas las transacciones y patrimonios se consolidan en <strong>CNY</strong>. Puedes ajustar los tipos de cambio según las cotizaciones reales vigentes.
            </p>

            <form onSubmit={handleSaveRates} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  1 USD = ? CNY (Dólar estadounidense a Yuan chino)
                </label>
                <input
                  type="number"
                  step="0.0001"
                  value={usdRate}
                  onChange={(e) => setUsdRate(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold text-[#46261A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  1 CNY = ? ARS (Yuan chino a Peso argentino)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={arsRate}
                  onChange={(e) => setArsRate(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold text-[#46261A]"
                />
              </div>

              <div className="pt-2 flex items-center justify-between">
                {rateSavedMessage ? (
                  <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
                    <Check className="w-4 h-4" /> ¡Tipos de cambio actualizados!
                  </span>
                ) : (
                  <span className="text-[11px] text-[#8E6554]">
                    Base del cálculo: 1 ARS ≈ {(1 / (parseFloat(arsRate) || 1)).toFixed(4)} CNY
                  </span>
                )}

                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs hover:bg-[#46261A] transition-colors"
                >
                  Guardar Cotizaciones
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Supabase Account & Sync Card */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-base font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
                <Cloud className="w-4 h-4 text-[#8E6554]" />
                Cuenta Supabase y Sincronización
              </h3>
              <span className="text-[11px] font-semibold text-[#663A29]">
                {user
                  ? syncStatus === 'syncing'
                    ? 'Sincronizando...'
                    : 'Conectado'
                  : 'Sesión local'}
              </span>
            </div>

            {!configLoaded ? (
              <p className="mt-4 text-xs text-[#8E6554]">Verificando configuración de Supabase...</p>
            ) : !supabaseConfigured ? (
              <div className="mt-4 p-3.5 bg-[#FFF7E8] border border-[#D4A359]/30 rounded-xl text-xs text-[#6A4712] space-y-1.5">
                <p className="font-semibold">Falta configurar variables de Supabase en el servidor</p>
                <p>
                  Define <code>SUPABASE_URL</code>, <code>SUPABASE_ANON_KEY</code> y{' '}
                  <code>SUPABASE_SERVICE_ROLE_KEY</code> en <code>.env</code> o Vercel para activar el login y la sincronización directa.
                </p>
              </div>
            ) : user ? (
              <div className="mt-4 space-y-3 text-xs">
                <div className="p-3 bg-[#FAF4E4]/60 rounded-xl space-y-1">
                  <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                    Usuario autenticado
                  </span>
                  <span className="font-semibold text-sm text-[#46261A] block">
                    {user.email}
                  </span>
                  {lastSyncedAt && (
                    <span className="text-[11px] text-[#8E6554] block">
                      Última sincronización: {new Date(lastSyncedAt).toLocaleTimeString()}
                    </span>
                  )}
                </div>

                {(syncError || lastSyncMessage || authFeedback) && (
                  <p className={`text-[11px] font-medium ${syncError ? 'text-[#B96B74]' : 'text-[#2B4B27]'}`}>
                    {syncError || authFeedback || lastSyncMessage}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={syncStatus === 'syncing'}
                    onClick={() => void syncFromSupabase()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold hover:bg-[#46261A] disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sincronizar ahora</span>
                  </button>
                  <button
                    type="button"
                    disabled={syncStatus === 'syncing'}
                    onClick={async () => {
                      const res = await uploadLocalToSupabase();
                      setAuthFeedback(res.message);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FAF4E4] border border-[#663A29]/20 text-[#46261A] rounded-xl font-semibold hover:bg-[#F4ECE1] disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Subir datos locales</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-[#8E6554] hover:text-[#6B282F] font-semibold whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Salir</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSupabaseAuth} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5EEDC] rounded-xl border border-[#663A29]/10">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`py-1.5 rounded-lg font-semibold ${
                      authMode === 'login' ? 'bg-[#663A29] text-[#FBF5DB]' : 'text-[#663A29]'
                    }`}
                  >
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`py-1.5 rounded-lg font-semibold ${
                      authMode === 'signup' ? 'bg-[#663A29] text-[#FBF5DB]' : 'text-[#663A29]'
                    }`}
                  >
                    Crear cuenta
                  </button>
                </div>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Correo de Supabase"
                  aria-label="Correo de Supabase"
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Contraseña"
                  aria-label="Contraseña de Supabase"
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                />
                {authFeedback && <p className="text-[11px] font-medium text-[#663A29]">{authFeedback}</p>}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2 px-4 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold hover:bg-[#46261A] disabled:opacity-50"
                >
                  {authBusy
                    ? 'Conectando...'
                    : authMode === 'login'
                    ? 'Conectar cuenta Supabase'
                    : 'Registrar cuenta Supabase'}
                </button>
              </form>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[#663A29]/10 text-xs text-[#8E6554]">
            {user
              ? 'Tus cambios se guardan en tu usuario de Supabase con RLS.'
              : 'Mientras no inicies sesión, tus datos permanecen privados en este navegador.'}
          </div>
        </div>
      </div>

      {/* Backup, Restore & Reset Section */}
      <section className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs space-y-4">
        <div className="pb-3 border-b border-[#663A29]/10">
          <h3 className="text-base font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#8E6554]" />
            Copias de Seguridad (Backup & Restore)
          </h3>
          <p className="text-xs text-[#8E6554] mt-0.5">
            Exporta tu base de datos completa en JSON o restáurala en cualquier momento
          </p>
        </div>

        {importMessage && (
          <div className="p-3 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs font-semibold text-[#46261A]">
            {importMessage}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {/* Export JSON */}
          <button
            onClick={handleDownloadBackup}
            className="p-4 rounded-2xl border border-[#663A29]/15 bg-[#FAF4E4]/40 hover:bg-[#FAF4E4] text-left transition-colors flex flex-col justify-between"
          >
            <div>
              <Download className="w-5 h-5 text-[#663A29] mb-2" />
              <span className="font-semibold text-xs text-[#46261A] block">
                Descargar Backup JSON
              </span>
              <p className="text-[11px] text-[#8E6554] mt-1">
                Guarda una copia completa de cuentas, transacciones y presupuestos.
              </p>
            </div>
          </button>

          {/* Import JSON */}
          <label className="p-4 rounded-2xl border border-[#663A29]/15 bg-[#FAF4E4]/40 hover:bg-[#FAF4E4] text-left transition-colors flex flex-col justify-between cursor-pointer">
            <div>
              <Upload className="w-5 h-5 text-[#663A29] mb-2" />
              <span className="font-semibold text-xs text-[#46261A] block">
                Restaurar Backup JSON
              </span>
              <p className="text-[11px] text-[#8E6554] mt-1">
                Importa un archivo .json previamente exportado.
              </p>
            </div>
            <input
              type="file"
              accept=".json"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>

          {/* Reset to Initial Seed Data (Two-step inline confirmation) */}
          <div className="p-4 rounded-2xl border border-[#B96B74]/20 bg-[#FFF9F9] text-left flex flex-col justify-between">
            <div>
              <RefreshCw className="w-5 h-5 text-[#B96B74] mb-2" />
              <span className="font-semibold text-xs text-[#6B282F] block">
                Restablecer Datos Iniciales
              </span>
              <p className="text-[11px] text-[#8E6554] mt-1">
                Recarga los datos iniciales exactos de tu presupuesto (¥10.000 CNY y UDE).
              </p>
            </div>

            <div className="mt-3 pt-2 border-t border-[#B96B74]/15">
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetToDefaults();
                      setConfirmReset(false);
                      setImportMessage('Datos restablecidos a la configuración inicial.');
                      setTimeout(() => setImportMessage(null), 3000);
                    }}
                    className="px-3 py-1.5 bg-[#B96B74] text-white rounded-lg text-[11px] font-semibold"
                  >
                    Sí, restablecer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1.5 text-[11px] text-[#8E6554] hover:text-[#46261A]"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="text-xs font-semibold text-[#B96B74] hover:underline"
                >
                  Restablecer valores
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
