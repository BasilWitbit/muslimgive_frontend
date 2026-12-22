'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, Loader2, FileSpreadsheet, Upload, X, AlertTriangle } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { listCharitiesAction } from '@/app/actions/charities'
import {
  updateAssessmentSheetAction,
  importFinancialLedgerAction,
  type UpdateAssessmentSheetPayload,
  type FinancialLedgerImportResult,
} from '@/app/actions/assessment-sheet'
import {
  mapCharityToSheetRow,
  type AssessmentSheetRow,
  type SheetColumn,
} from '@/lib/assessment-sheet/columns'
import { deriveAssessmentMetrics } from '@/lib/assessment-sheet/financial'
import { AssessmentSheetGrid } from './AssessmentSheetGrid'
import { SheetToolbar, type SaveState } from './SheetToolbar'
import { usePageNavigationDismiss } from '@/hooks/use-page-navigation'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const toSheetRow = (charity: Record<string, unknown>): AssessmentSheetRow => {
  const row = mapCharityToSheetRow(charity)
  return { ...row, ...deriveAssessmentMetrics(row) }
}

function buildPayload(
  column: SheetColumn,
  value: string | number | null,
  row: AssessmentSheetRow,
): UpdateAssessmentSheetPayload {
  const payload: UpdateAssessmentSheetPayload = { syncToAirtable: false }

  if (column.field === 'taxReturnUrl') {
    const country = row.countryCode
    if (country === 'united-kingdom' || country === 'uk') {
      payload.ukCharityCommissionUrl = value as string | null
    } else if (country === 'canada' || country === 'ca') {
      payload.caCraUrl = value as string | null
    } else {
      payload.usIrsUrl = value as string | null
    }
    return payload
  }

  ;(payload as Record<string, string | number | null | boolean | undefined>)[column.field] =
    value
  return payload
}

export default function AssessmentSheetPageComponent() {
  const [rows, setRows] = useState<AssessmentSheetRow[]>([])
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [search, setSearch] = useState('')
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [isExportingLedger, setIsExportingLedger] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState<FinancialLedgerImportResult | null>(null)
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  usePageNavigationDismiss(loading)

  const load = useCallback(async (q?: string) => {
    setLoading(true)
    try {
      const res = await listCharitiesAction({
        page: 1,
        limit: 100,
        search: q?.trim() || undefined,
        sortBy: 'name',
        order: 'ASC',
      })
      if (!res.ok) {
        toast.error(res.message || 'Failed to load charities')
        return
      }
      const raw = res.payload?.data?.data?.charities ?? res.payload?.data?.charities ?? []
      setRows(Array.isArray(raw) ? raw.map(toSheetRow) : [])
    } catch {
      toast.error('Failed to load charities')
    } finally {
      setLoading(false)
      setHasLoaded(true)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const t = setTimeout(() => {
      load(search)
    }, 320)
    return () => clearTimeout(t)
  }, [search, load])

  const syncedCount = useMemo(
    () => rows.filter((r) => Boolean(r.airtableRecordId)).length,
    [rows],
  )

  const onCellCommit = async (
    rowId: string,
    column: SheetColumn,
    value: string | number | null,
  ) => {
    const row = rows.find((r) => r.id === rowId)
    if (!row) return

    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, [column.field]: value } : r)),
    )
    setSaveState('saving')

    try {
      const res = await updateAssessmentSheetAction(rowId, buildPayload(column, value, row))
      if (!res.ok) {
        setSaveState('error')
        toast.error(res.message || 'Failed to save')
        await load(search)
        return
      }
      const result = res.payload?.data?.data ?? res.payload?.data
      const charity = result?.charity
      if (charity) {
        setRows((prev) =>
          prev.map((r) => (r.id === rowId ? toSheetRow(charity) : r)),
        )
      } else if (result?.derived) {
        setRows((prev) =>
          prev.map((r) =>
            r.id === rowId
              ? {
                  ...r,
                  programPercent: result.derived.programPercent,
                  adminPercent: result.derived.adminPercent,
                  fundraisingPercent: result.derived.fundraisingPercent,
                }
              : r,
          ),
        )
      }
      setSaveState('saved')
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => setSaveState('idle'), 1800)
    } catch {
      setSaveState('error')
      toast.error('Failed to save')
    }
  }

  const handleExportFinancialLedger = useCallback(async () => {
    setIsExportingLedger(true)
    try {
      const res = await fetch('/api/export/charity-financial-ledger')
      if (!res.ok) {
        let message = 'Export failed. Please try again.'
        try {
          const data = await res.json()
          message = data?.message || message
        } catch { /* noop */ }
        toast.error(message)
        return
      }
      const blob = await res.blob()
      const disposition = res.headers.get('content-disposition') || ''
      const match = disposition.match(/filename="?([^"]+)"?/)
      const filename = match?.[1] || 'charity-financial-ledger.csv'
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch {
      toast.error('Export failed. Please try again.')
    } finally {
      setIsExportingLedger(false)
    }
  }, [])

  const handleImportFile = useCallback(async (file: File) => {
    setIsImporting(true)
    try {
      const res = await importFinancialLedgerAction(file)
      if (!res.ok) {
        toast.error(res.message || 'Import failed. Please try again.')
        return
      }
      const result = res.payload?.data ?? null
      if (result) {
        setImportResult(result)
        toast.success(`${result.matchedCount} charit${result.matchedCount === 1 ? 'y' : 'ies'} updated${result.skipped.length ? `, ${result.skipped.length} skipped` : ''}.`)
        await load(search)
      }
    } catch {
      toast.error('Import failed. Please try again.')
    } finally {
      setIsImporting(false)
    }
  }, [load, search])

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-4 pb-8">
      <SheetToolbar
        title="FA Assessment Sheet"
        subtitle="Identity and documentation links are editable here. Dollar figures and fiscal year end are edited from Charities → charity → Assessments → Financial Accountability."
        saveState={saveState}
        syncedCount={syncedCount}
        totalCount={rows.length}
      />

      {loading && !hasLoaded ? (
        <div className="flex min-h-[40vh] items-center justify-center rounded-2xl border border-[#E4EAF2] bg-white">
          <Loader2 className="size-6 animate-spin text-[#266DD3]" />
        </div>
      ) : (
        <AssessmentSheetGrid
          rows={rows}
          onCellCommit={onCellCommit}
          toolbarLeading={
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#9AA8BA]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search charities…"
                  className="h-9 rounded-xl border-[#E4EAF2] bg-white pl-9 text-[13px] shadow-[0_1px_2px_rgba(26,35,50,0.04)] focus-visible:ring-[#266DD3]/30"
                />
                {loading ? (
                  <Loader2 className="absolute right-3 top-1/2 size-3.5 -translate-y-1/2 animate-spin text-[#9AA8BA]" />
                ) : null}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportFinancialLedger}
                disabled={isExportingLedger}
                className="h-9 gap-1.5 rounded-xl border-[#BFE0CC] bg-[#F3FBF6] px-3 text-xs font-semibold text-[#16794F] shadow-sm hover:bg-[#E8F7EE]"
                title="Every charity, one row each — full financial figures, ratios, every score component, tier, and final evaluation."
              >
                {isExportingLedger ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="size-3.5" />
                )}
                Full Financial Ledger (CSV)
              </Button>
              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void handleImportFile(file)
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => importInputRef.current?.click()}
                disabled={isImporting}
                className="h-9 gap-1.5 rounded-xl border-[#D9E8FB] bg-[#F5F9FF] px-3 text-xs font-semibold text-[#266DD3] shadow-sm hover:bg-[#EAF2FF]"
                title="Load the 'Zakah Advisor Upload' spreadsheet onto matching charities — writes the figures and completes their Financial Accountability assessment."
              >
                {isImporting ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Upload className="size-3.5" />
                )}
                Upload Sheet
              </Button>
            </div>
          }
        />
      )}

      <Dialog open={Boolean(importResult)} onOpenChange={(open) => !open && setImportResult(null)}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import result</DialogTitle>
            <DialogDescription>
              {importResult ? (
                <>
                  {importResult.matchedCount} charit{importResult.matchedCount === 1 ? 'y' : 'ies'} updated
                  {importResult.skipped.length ? `, ${importResult.skipped.length} skipped` : ''}.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          {importResult?.skipped.length ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <AlertTriangle className="size-3.5" /> Skipped — needs manual review
              </p>
              <ul className="flex flex-col gap-1">
                {importResult.skipped.map((s, i) => (
                  <li key={i} className="text-xs text-amber-800">
                    <span className="font-medium">{s.name}</span> — {s.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {importResult?.changes.length ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#98A2B3]">
                Changed fields ({importResult.changes.length})
              </p>
              <div className="overflow-hidden rounded-xl border border-[#E8EEF5]">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAFBFC] text-left text-[10px] font-semibold uppercase tracking-[0.08em] text-[#98A2B3]">
                      <th className="border-b border-[#EEF2F6] px-3 py-2">Charity</th>
                      <th className="border-b border-[#EEF2F6] px-3 py-2">Field</th>
                      <th className="border-b border-[#EEF2F6] px-3 py-2">Was</th>
                      <th className="border-b border-[#EEF2F6] px-3 py-2">Now</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResult.changes.map((c, i) => (
                      <tr key={i} className="odd:bg-white even:bg-[#FAFBFC]">
                        <td className="border-b border-[#EEF2F6] px-3 py-2 font-medium text-[#344054]">{c.charityName}</td>
                        <td className="border-b border-[#EEF2F6] px-3 py-2 text-[#667085]">{c.field}</td>
                        <td className="border-b border-[#EEF2F6] px-3 py-2 text-rose-700 line-through decoration-rose-300">
                          {c.before === null || c.before === undefined ? '—' : String(c.before)}
                        </td>
                        <td className="border-b border-[#EEF2F6] px-3 py-2 font-medium text-emerald-700">
                          {c.after === null || c.after === undefined ? '—' : String(c.after)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : importResult && !importResult.skipped.length ? (
            <p className="text-xs text-[#98A2B3]">No fields changed — everything already matched the sheet.</p>
          ) : null}

          <Button type="button" variant="outline" className="mt-2 self-end" onClick={() => setImportResult(null)}>
            <X className="mr-1.5 size-3.5" /> Close
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
