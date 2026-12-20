import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatMoney } from '../utils/finance';
import {
  buildWeChatNote,
  parseWeChatPayCsv,
  WECHAT_CATEGORY_PRESETS,
  WeChatCsvParseResult,
  WeChatParsedRow,
} from '../utils/wechatCsvParser';

interface WeChatCsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported?: (count: number) => void;
}

export const WeChatCsvImportModal: React.FC<WeChatCsvImportModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const { accounts, transactions, importTransactionsBatch } = useFinance();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const defaultAccountId = useMemo(() => {
    const wx = accounts.find((a) => /wechat|alipay/i.test(a.name));
    return wx?.id || accounts[0]?.id || 'acc-alipay';
  }, [accounts]);

  const [selectedAccountId, setSelectedAccountId] = useState<string>(defaultAccountId);
  const [fileName, setFileName] = useState<string>('');
  const [parseResult, setParseResult] = useState<WeChatCsvParseResult | null>(null);
  const [editableRows, setEditableRows] = useState<WeChatParsedRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setParseResult(null);
    setEditableRows([]);
    setImportFeedback(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFile = async (file: File) => {
    setImportFeedback(null);
    setFileName(file.name);
    try {
      const text = await file.text();
      const result = parseWeChatPayCsv(text, transactions);
      setParseResult(result);
      setEditableRows(result.rows);
    } catch {
      setParseResult({
        ok: false,
        error: 'No se pudo leer el archivo seleccionado.',
        headerRowIndex: -1,
        detectedHeaders: [],
        rows: [],
        totalDetected: 0,
        newCount: 0,
        duplicateCount: 0,
        ignoredCount: 0,
      });
      setEditableRows([]);
    }
  };

  const handleCategoryChange = (rowIndex: number, presetValue: string) => {
    const [group, name] = presetValue.split('::');
    setEditableRows((prev) =>
      prev.map((row) =>
        row.rowIndex === rowIndex
          ? { ...row, categoryGroup: group, categoryName: name }
          : row
      )
    );
  };

  const rowsToImport = editableRows.filter(
    (r) => !r.isDuplicate && r.skipReason !== 'neutral_or_invalid'
  );

  const handleConfirmImport = () => {
    if (rowsToImport.length === 0) return;
    const payload = rowsToImport.map((r) => ({
      description: r.description,
      amount: r.amount,
      currency: 'CNY' as const,
      categoryGroup: r.categoryGroup,
      categoryName: r.categoryName,
      date: r.date,
      accountId: selectedAccountId || defaultAccountId,
      type: r.type,
      status: 'pagado' as const,
      notes: buildWeChatNote(
        r.paymentMethod ? `WeChat Pay (${r.paymentMethod})` : 'Importado desde WeChat Pay',
        r.transactionId
      ),
      externalId: r.transactionId,
      source: 'wechat_csv' as const,
    }));

    const outcome = importTransactionsBatch(payload);
    setImportFeedback({
      ok: true,
      message: `Se importaron ${outcome.importedCount} movimientos${
        outcome.skippedDuplicates > 0
          ? ` (${outcome.skippedDuplicates} omitidos por duplicado)`
          : ''
      }.`,
    });
    if (outcome.importedCount > 0 && onImported) {
      onImported(outcome.importedCount);
    }
    setParseResult((prev) =>
      prev
        ? {
            ...prev,
            newCount: 0,
            duplicateCount: prev.duplicateCount + outcome.importedCount,
          }
        : null
    );
    setEditableRows((prev) =>
      prev.map((row) =>
        !row.skipReason ? { ...row, isDuplicate: true, skipReason: 'duplicate' } : row
      )
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/45 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wechat-import-title"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#663A29]/10 shrink-0">
          <div>
            <h2
              id="wechat-import-title"
              className="text-xl font-serif-display font-semibold text-[#46261A]"
            >
              Importar CSV de WeChat Pay
            </h2>
            <p className="text-xs text-[#8E6554] mt-0.5">
              Detecta encabezados en chino o inglés, evita duplicados por Transaction ID y categoriza automáticamente
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar importador CSV"
            className="p-1.5 rounded-full text-[#8E6554] hover:bg-[#663A29]/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Upload dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            className={`border-2 border-dashed rounded-2xl p-6 text-center transition-colors ${
              isDragging
                ? 'border-[#663A29] bg-[#F5EEDC]'
                : 'border-[#663A29]/20 bg-[#FAF4E4]/55'
            }`}
          >
            <FileSpreadsheet className="w-8 h-8 text-[#663A29] mx-auto" />
            <p className="text-sm font-semibold text-[#46261A] mt-2">
              {fileName ? fileName : 'Arrastrá tu archivo .csv de WeChat Pay o seleccionalo'}
            </p>
            <p className="text-xs text-[#8E6554] mt-1">
              Ignora automáticamente las filas de resumen superiores hasta encontrar 交易时间 o Transaction Time
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <input
                ref={fileInputRef}
                id="wechat-csv-file-input"
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
              <label
                htmlFor="wechat-csv-file-input"
                className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{fileName ? 'Elegir otro archivo' : 'Seleccionar CSV'}</span>
              </label>

              {accounts.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <label htmlFor="wechat-target-account" className="text-[#8E6554] font-medium">
                    Cuenta destino:
                  </label>
                  <select
                    id="wechat-target-account"
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="px-2.5 py-1.5 bg-[#FFFDF8] border border-[#663A29]/20 rounded-lg text-[#46261A] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#663A29]"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Feedback banner */}
          {importFeedback && (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-[#ECF5EF] border border-[#2F6B4F]/30 text-[#215A3E] text-xs flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="font-medium">{importFeedback.message}</span>
            </div>
          )}

          {/* Error state */}
          {parseResult && !parseResult.ok && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-[#FBEEEF] border border-[#B96B74]/35 text-[#6B282F] text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseResult.error}</span>
            </div>
          )}

          {/* Preview Summary + Compact Editable Table */}
          {parseResult && parseResult.ok && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#FAF4E4]/70 border border-[#663A29]/10">
                  <span className="text-[11px] text-[#8E6554] block">Detectadas</span>
                  <span className="text-lg font-serif-display font-bold text-[#46261A] tabular-nums">
                    {parseResult.totalDetected}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#ECF5EF] border border-[#2F6B4F]/20">
                  <span className="text-[11px] text-[#215A3E] block">Listas para importar</span>
                  <span className="text-lg font-serif-display font-bold text-[#215A3E] tabular-nums">
                    {rowsToImport.length}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#FFF7E8] border border-[#C78A3B]/25">
                  <span className="text-[11px] text-[#6A4712] block">Omitidas (duplicadas)</span>
                  <span className="text-lg font-serif-display font-bold text-[#6A4712] tabular-nums">
                    {parseResult.duplicateCount}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F2EC] border border-[#663A29]/10">
                  <span className="text-[11px] text-[#8E6554] block">Neutras / reembolso</span>
                  <span className="text-lg font-serif-display font-bold text-[#663A29] tabular-nums">
                    {parseResult.ignoredCount}
                  </span>
                </div>
              </div>

              {editableRows.length === 0 ? (
                <p className="text-xs text-[#8E6554] text-center py-6">
                  Se encontraron encabezados válidos, pero no hay movimientos con montos mayores a 0.
                </p>
              ) : (
                <div className="border border-[#663A29]/12 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto max-h-[300px]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#FAF4E4] sticky top-0 z-10 border-b border-[#663A29]/12">
                        <tr className="text-[11px] font-semibold text-[#663A29]">
                          <th className="py-2.5 px-3">Fecha</th>
                          <th className="py-2.5 px-3">Comercio / Detalle</th>
                          <th className="py-2.5 px-3">Categoría (editable)</th>
                          <th className="py-2.5 px-3 text-right">Monto</th>
                          <th className="py-2.5 px-3 text-right">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#663A29]/8">
                        {editableRows.slice(0, 100).map((row) => {
                          const isSkipped = Boolean(row.skipReason);
                          const currentPreset = `${row.categoryGroup}::${row.categoryName}`;
                          return (
                            <tr
                              key={`${row.rowIndex}-${row.transactionId}`}
                              className={isSkipped ? 'opacity-50 bg-[#F9F6F0]' : 'hover:bg-[#FAF4E4]/40'}
                            >
                              <td className="py-2 px-3 whitespace-nowrap tabular-nums text-[#663A29]">
                                {row.date}
                              </td>
                              <td className="py-2 px-3 max-w-[220px]">
                                <span className="font-medium text-[#46261A] block truncate">
                                  {row.description}
                                </span>
                                <span className="text-[10px] text-[#8E6554] tabular-nums block truncate">
                                  ID: {row.transactionId}
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                {isSkipped ? (
                                  <span className="text-[#8E6554]">
                                    {row.categoryGroup} · {row.categoryName}
                                  </span>
                                ) : (
                                  <select
                                    aria-label={`Categoría para ${row.description}`}
                                    value={
                                      WECHAT_CATEGORY_PRESETS.some(
                                        (p) => `${p.group}::${p.name}` === currentPreset
                                      )
                                        ? currentPreset
                                        : 'PERSONAL::Otros'
                                    }
                                    onChange={(e) =>
                                      handleCategoryChange(row.rowIndex, e.target.value)
                                    }
                                    className="w-full min-w-[165px] px-2 py-1 bg-[#FFFDF8] border border-[#663A29]/20 rounded-lg text-[11px] text-[#46261A] focus:outline-none focus:ring-1 focus:ring-[#663A29]"
                                  >
                                    {WECHAT_CATEGORY_PRESETS.map((preset) => (
                                      <option
                                        key={`${preset.group}::${preset.name}`}
                                        value={`${preset.group}::${preset.name}`}
                                      >
                                        {preset.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </td>
                              <td
                                className={`py-2 px-3 text-right whitespace-nowrap font-semibold tabular-nums ${
                                  row.type === 'ingreso' ? 'text-[#215A3E]' : 'text-[#46261A]'
                                }`}
                              >
                                {row.type === 'ingreso' ? '+' : '-'}
                                {formatMoney(row.amount, 'CNY')}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap text-[11px] font-medium">
                                {row.skipReason === 'duplicate' ? (
                                  <span className="text-[#6A4712]">Duplicada</span>
                                ) : row.skipReason === 'neutral_or_invalid' ? (
                                  <span className="text-[#8E6554]">Omitida</span>
                                ) : (
                                  <span className="text-[#215A3E]">Nueva</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {editableRows.length > 100 && (
                    <p className="px-3 py-2 text-[11px] text-[#8E6554] bg-[#FAF4E4]/50 border-t border-[#663A29]/10">
                      Mostrando las primeras 100 filas de {editableRows.length}. Se importarán todas las nuevas al confirmar.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 bg-[#FAF4E4]/60 border-t border-[#663A29]/10 shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-xs font-semibold text-[#663A29] hover:text-[#46261A] transition-colors"
          >
            {importFeedback ? 'Listo' : 'Cancelar'}
          </button>
          <button
            type="button"
            disabled={rowsToImport.length === 0}
            onClick={handleConfirmImport}
            className="px-5 py-2.5 bg-[#663A29] hover:bg-[#46261A] disabled:opacity-45 disabled:cursor-not-allowed text-[#FBF5DB] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {rowsToImport.length > 0
              ? `Confirmar importación (${rowsToImport.length})`
              : 'Sin movimientos nuevos'}
          </button>
        </div>
      </div>
    </div>
  );
};
