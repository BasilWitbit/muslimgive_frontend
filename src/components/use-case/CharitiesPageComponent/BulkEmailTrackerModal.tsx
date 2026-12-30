'use client'

import React, { useState } from 'react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Mail, Loader2, Check } from 'lucide-react'
import { toast } from 'sonner'
import { bulkUpdateCharityEmailTrackerAction } from '@/app/actions/charities'

const EMAIL_NUMBERS = [1, 2, 3, 4] as const
const CHARITY_CHIP_LIMIT = 5
const todayIso = () => new Date().toISOString().slice(0, 10)

type BulkEmailTrackerModalProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    charities: { id: string; name: string }[]
    onUpdated?: () => void
}

export default function BulkEmailTrackerModal({ open, onOpenChange, charities, onUpdated }: BulkEmailTrackerModalProps) {
    const [emailNumber, setEmailNumber] = useState<1 | 2 | 3 | 4>(1)
    const [sent, setSent] = useState(true)
    const [sentAt, setSentAt] = useState(todayIso())
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [done, setDone] = useState(false)

    const handleApply = async () => {
        setIsSubmitting(true)
        try {
            const res = await bulkUpdateCharityEmailTrackerAction({
                charityIds: charities.map((c) => c.id),
                emailNumber,
                sent,
                sentAt: sent ? sentAt : undefined,
            })
            if (res.ok) {
                setDone(true)
                toast.success(`Email ${emailNumber} ${sent ? 'marked as sent' : 'marked as not sent'} for ${charities.length} ${charities.length === 1 ? 'charity' : 'charities'}.`)
                onUpdated?.()
            } else {
                toast.error(res.message || 'Failed to update email tracker')
            }
        } catch (error) {
            console.error(error)
            toast.error('Failed to update email tracker')
        } finally {
            setIsSubmitting(false)
        }
    }

    const visibleCharities = charities.slice(0, CHARITY_CHIP_LIMIT)
    const extraCount = charities.length - visibleCharities.length

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="gap-0 overflow-hidden border-[#E8EEF5] p-0 shadow-[0_24px_70px_rgba(15,23,42,0.18)] sm:max-w-[480px]">
                <div className="bg-gradient-to-br from-[#F8FBFF] via-white to-[#F4FBFD] px-6 pb-5 pt-6">
                    <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#266DD3] to-[#3B82E8] text-white shadow-[0_10px_24px_rgba(38,109,211,0.24)]">
                        <Mail className="size-5" />
                    </div>
                    <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#101928]">Mark assessment email as sent</h2>
                    <p className="mt-1.5 text-sm leading-6 text-[#667085]">
                        Applies to all {charities.length} {charities.length === 1 ? 'charity' : 'charities'} below at once — for tracking only, no email is actually sent.
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                        {visibleCharities.map((c) => (
                            <span
                                key={c.id}
                                className="inline-flex max-w-[180px] items-center truncate rounded-full border border-[#E4EAF2] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#344054] shadow-[0_1px_2px_rgba(26,35,50,0.04)]"
                                title={c.name}
                            >
                                {c.name}
                            </span>
                        ))}
                        {extraCount > 0 ? (
                            <span className="inline-flex items-center rounded-full border border-dashed border-[#D7E2F0] px-2.5 py-1 text-[11.5px] font-medium text-[#8A98AB]">
                                +{extraCount} more
                            </span>
                        ) : null}
                    </div>
                </div>

                <div className="px-6 py-5">
                    {done ? (
                        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                            <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                                <Check className="size-3.5" />
                            </div>
                            <p className="text-sm text-emerald-900">
                                Email {emailNumber} {sent ? `marked as sent (${sentAt})` : 'marked as not sent'} for {charities.length} {charities.length === 1 ? 'charity' : 'charities'}.
                            </p>
                        </div>
                    ) : (
                        <>
                            <label className="text-xs font-semibold uppercase tracking-[0.08em] text-[#98A2B3]">Which email?</label>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {EMAIL_NUMBERS.map((n) => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setEmailNumber(n)}
                                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all duration-150 ${
                                            emailNumber === n
                                                ? 'border-[#266DD3] bg-[#266DD3] text-white shadow-sm'
                                                : 'border-[#E4EAF2] bg-white text-[#4A5A70] hover:border-[#C5D5EA] hover:bg-[#F3F7FC]'
                                        }`}
                                    >
                                        Email {n}
                                    </button>
                                ))}
                            </div>

                            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#E4EAF2] bg-white px-3 py-2.5">
                                <Checkbox checked={sent} onCheckedChange={(checked) => setSent(checked === true)} />
                                <span className="text-sm font-medium text-[#344054]">Mark as sent</span>
                            </div>

                            {sent ? (
                                <div className="mt-3">
                                    <label className="text-xs font-semibold uppercase tracking-[0.08em] text-[#98A2B3]">Date sent</label>
                                    <Input
                                        type="date"
                                        value={sentAt}
                                        onChange={(e) => setSentAt(e.target.value)}
                                        className="mt-1.5 h-10 w-full rounded-xl border-[#D7E2F0] bg-white text-sm"
                                    />
                                </div>
                            ) : null}
                        </>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E8EEF5] bg-[#FBFCFE] px-6 py-4">
                    <Button
                        variant="outline"
                        className="h-10 rounded-xl border-[#DDE7F3] bg-white text-[#344054] shadow-none hover:bg-[#F3F6FB]"
                        onClick={() => onOpenChange(false)}
                    >
                        {done ? 'Close' : 'Cancel'}
                    </Button>
                    {!done ? (
                        <Button
                            onClick={handleApply}
                            disabled={isSubmitting || (sent && !sentAt)}
                            className="h-10 rounded-xl bg-gradient-to-r from-[#266DD3] to-[#3B82E8] px-4 text-white shadow-[0_8px_18px_rgba(38,109,211,0.22)]"
                        >
                            {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
                            {isSubmitting ? 'Applying...' : `Apply to ${charities.length} ${charities.length === 1 ? 'charity' : 'charities'}`}
                        </Button>
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
    )
}
