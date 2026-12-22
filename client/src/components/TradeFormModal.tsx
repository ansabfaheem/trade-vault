import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ImagePlus,
  Mic,
  MicOff,
  Save,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '@/services/api';
import type { Account, Instrument, Trade, TradeAttachment } from '@/types';
import { formatCurrencyCents, getLocalNowDateTimeInput, getLocalTodayIso } from '@/utilities/format';
import { InstrumentSelector } from './ui/InstrumentSelector';
import { RichTextEditor } from './ui/RichTextEditor';
import { ConfirmModal } from './ui/ConfirmModal';
import { useToast } from './ui/ToastProvider';

const SESSIONS = ['Asian', 'London', 'New York', 'London and New York overlap', 'Other'];
const TIMEFRAMES = [
  { value: '1m', label: '1 minute' },
  { value: '3m', label: '3 minutes' },
  { value: '5m', label: '5 minutes' },
  { value: '15m', label: '15 minutes' },
  { value: '30m', label: '30 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '2h', label: '2 hours' },
  { value: '4h', label: '4 hours' },
  { value: '1D', label: 'Daily' },
  { value: '1W', label: 'Weekly' },
  { value: '1M', label: 'Monthly' },
  { value: 'Custom', label: 'Custom' },
];

const EMOTIONAL_STATES = [
  'Confident',
  'Calm',
  'Disciplined',
  'Fearful',
  'Greedy',
  'FOMO',
  'Revenge trading',
  'Overconfident',
  'Impatient',
];

const IMAGE_CATEGORIES = [
  'Before entry',
  'Entry confirmation',
  'During trade',
  'After exit',
  'Higher timeframe analysis',
  'Lower timeframe analysis',
  'Other',
];

const JOURNAL_SECTIONS = [
  { key: 'market_analysis', label: 'Market Analysis' },
  { key: 'trade_setup', label: 'Trade Setup' },
  { key: 'entry_confirmation', label: 'Entry Confirmation' },
  { key: 'reason_for_entry', label: 'Reason for Entry' },
  { key: 'reason_for_exit', label: 'Reason for Exit' },
  { key: 'trade_management', label: 'Trade Management' },
  { key: 'psychological_state', label: 'Psychological State' },
  { key: 'mistakes_made', label: 'Mistakes Made' },
  { key: 'what_went_well', label: 'What Went Well' },
  { key: 'lessons_learned', label: 'Lessons Learned' },
  { key: 'improvements', label: 'Improvements for Next Trade' },
  { key: 'additional_notes', label: 'Additional Notes' },
] as const;

const tradeFormSchema = z.object({
  account_id: z.string().min(1, 'Select an account'),
  strategy_id: z.string().nullable().optional(),
  trade_name: z.string().optional(),
  setup_name: z.string().optional(),
  trade_date: z.string().min(1, 'Trade date is required'),
  entry_datetime: z.string().min(1, 'Entry time is required'),
  exit_datetime: z.string().optional().nullable(),
  symbol: z.string().min(1, 'Instrument is required'),
  session: z.string().min(1),
  direction: z.enum(['BUY', 'SELL']),
  status: z.enum(['Open', 'Closed']),
  primary_timeframe: z.string().min(1),
  entry_price: z.string().optional(),
  exit_price: z.string().optional(),
  stop_loss: z.string().optional(),
  take_profit: z.string().optional(),
  lot_size: z.string().optional(),
  position_size: z.string().optional(),
  instrument_spec: z.string().optional(),
  commission: z.string().optional(),
  swap: z.string().optional(),
  other_fees: z.string().optional(),
  risk_pct: z.string().optional(),
  risk_amount: z.string().optional(),
  balance_before: z.string().optional(),
  pnl_mode: z.enum(['manual', 'auto']),
  manual_pnl: z.string().optional(),
  manual_pnl_is_net: z.boolean().optional(),
  quote_to_account_rate: z.string().optional(),
  emotional_state: z.string().optional(),
  rating: z.number().nullable().optional(),
});

type TradeFormValues = z.infer<typeof tradeFormSchema>;

interface PendingFile {
  id: string;
  file: File;
  previewUrl: string;
  category: string;
  caption: string;
}

interface TradeFormModalProps {
  open: boolean;
  defaultDate?: string;
  defaultAccountId?: string;
  editTradeId?: string | null;
  onClose: () => void;
  onSaved?: (trade: Trade) => void;
}

export function TradeFormModal({
  open,
  defaultDate,
  defaultAccountId,
  editTradeId,
  onClose,
  onSaved,
}: TradeFormModalProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedTimeframes, setSelectedTimeframes] = useState<string[]>(['15m']);
  const [customTf, setCustomTf] = useState('');
  const [journal, setJournal] = useState<Record<string, string>>({});
  const [openJournalKeys, setOpenJournalKeys] = useState<Record<string, boolean>>({
    market_analysis: true,
    reason_for_entry: true,
  });
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [uploadCategory, setUploadCategory] = useState('Entry confirmation');
  const [deleteAttId, setDeleteAttId] = useState<string | null>(null);
  const [selectedInstrument, setSelectedInstrument] = useState<Instrument | undefined>();
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const { data: accounts = [] } = useQuery({ queryKey: ['accounts'], queryFn: api.getAccounts });
  const { data: strategies = [] } = useQuery({ queryKey: ['strategies'], queryFn: api.getStrategies });
  const { data: existingTrade } = useQuery({
    queryKey: ['trade', editTradeId],
    queryFn: () => api.getTrade(editTradeId!),
    enabled: Boolean(open && editTradeId),
  });

  const activeAccount = useMemo(() => {
    const id = defaultAccountId && defaultAccountId !== 'all' ? defaultAccountId : accounts[0]?.id;
    return accounts.find((a) => a.id === id) || accounts[0];
  }, [accounts, defaultAccountId]);

  const initialDate = defaultDate || getLocalTodayIso();
  const initialEntryDt = defaultDate ? `${defaultDate}T09:30` : getLocalNowDateTimeInput();

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TradeFormValues>({
    resolver: zodResolver(tradeFormSchema),
    defaultValues: {
      account_id: activeAccount?.id || 'default-account',
      strategy_id: null,
      trade_name: '',
      setup_name: '',
      trade_date: initialDate,
      entry_datetime: initialEntryDt,
      exit_datetime: '',
      symbol: 'XAU/USD',
      session: 'New York',
      direction: 'BUY',
      status: 'Closed',
      primary_timeframe: '15m',
      entry_price: '',
      exit_price: '',
      stop_loss: '',
      take_profit: '',
      lot_size: '',
      position_size: '',
      instrument_spec: '',
      commission: '0',
      swap: '0',
      other_fees: '0',
      risk_pct: String(activeAccount?.default_risk_pct ?? 1),
      risk_amount: '',
      balance_before: activeAccount ? String(activeAccount.current_balance_cents / 100) : '10000',
      pnl_mode: 'manual',
      manual_pnl: '',
      manual_pnl_is_net: false,
      quote_to_account_rate: '1',
      emotional_state: 'Disciplined',
      rating: null,
    },
  });

  // Populate form when editing or opening new
  useEffect(() => {
    if (!open) return;
    if (editTradeId && existingTrade) {
      reset({
        account_id: existingTrade.account_id,
        strategy_id: existingTrade.strategy_id || '',
        trade_name: existingTrade.trade_name || '',
        setup_name: existingTrade.setup_name || '',
        trade_date: existingTrade.trade_date,
        entry_datetime: existingTrade.entry_datetime,
        exit_datetime: existingTrade.exit_datetime || '',
        symbol: existingTrade.symbol,
        session: existingTrade.session,
        direction: existingTrade.direction,
        status: existingTrade.status,
        primary_timeframe: existingTrade.primary_timeframe,
        entry_price: existingTrade.entry_price !== null ? String(existingTrade.entry_price) : '',
        exit_price: existingTrade.exit_price !== null ? String(existingTrade.exit_price) : '',
        stop_loss: existingTrade.stop_loss !== null ? String(existingTrade.stop_loss) : '',
        take_profit: existingTrade.take_profit !== null ? String(existingTrade.take_profit) : '',
        lot_size: existingTrade.lot_size !== null ? String(existingTrade.lot_size) : '',
        position_size: existingTrade.position_size !== null ? String(existingTrade.position_size) : '',
        instrument_spec: existingTrade.instrument_spec || '',
        commission: String((existingTrade.commission_cents || 0) / 100),
        swap: String((existingTrade.swap_cents || 0) / 100),
        other_fees: String((existingTrade.other_fees_cents || 0) / 100),
        risk_pct: existingTrade.risk_pct !== null ? String(existingTrade.risk_pct) : '',
        risk_amount:
          existingTrade.risk_amount_cents !== null ? String(existingTrade.risk_amount_cents / 100) : '',
        balance_before:
          existingTrade.balance_before_cents !== null ? String(existingTrade.balance_before_cents / 100) : '',
        pnl_mode: existingTrade.pnl_mode,
        manual_pnl: String((existingTrade.gross_pnl_cents || 0) / 100),
        manual_pnl_is_net: false,
        quote_to_account_rate: '1',
        emotional_state: existingTrade.emotional_state || '',
        rating: existingTrade.rating ?? null,
      });
      setSelectedTimeframes(existingTrade.timeframes || [existingTrade.primary_timeframe]);
      const j = existingTrade.journal || ({} as any);
      setJournal({
        market_analysis: j.market_analysis || '',
        trade_setup: j.trade_setup || '',
        entry_confirmation: j.entry_confirmation || '',
        reason_for_entry: j.reason_for_entry || '',
        reason_for_exit: j.reason_for_exit || '',
        trade_management: j.trade_management || '',
        psychological_state: j.psychological_state || '',
        mistakes_made: j.mistakes_made || '',
        what_went_well: j.what_went_well || '',
        lessons_learned: j.lessons_learned || '',
        improvements: j.improvements || '',
        additional_notes: j.additional_notes || '',
      });
      setPendingFiles([]);
    } else if (!editTradeId) {
      const draftRaw = sessionStorage.getItem('tradevault_new_trade_draft');
      const acc = activeAccount;
      reset({
        account_id: acc?.id || 'default-account',
        strategy_id: '',
        trade_name: '',
        setup_name: '',
        trade_date: initialDate,
        entry_datetime: initialEntryDt,
        exit_datetime: '',
        symbol: 'XAU/USD',
        session: 'New York',
        direction: 'BUY',
        status: 'Closed',
        primary_timeframe: '15m',
        entry_price: '',
        exit_price: '',
        stop_loss: '',
        take_profit: '',
        lot_size: '',
        position_size: '',
        instrument_spec: '',
        commission: '0',
        swap: '0',
        other_fees: '0',
        risk_pct: String(acc?.default_risk_pct ?? 1),
        risk_amount: acc ? String((acc.current_balance_cents / 100) * ((acc.default_risk_pct ?? 1) / 100)) : '100',
        balance_before: acc ? String(acc.current_balance_cents / 100) : '10000',
        pnl_mode: 'manual',
        manual_pnl: '',
        manual_pnl_is_net: false,
        quote_to_account_rate: '1',
        emotional_state: 'Disciplined',
        rating: null,
      });
      setSelectedTimeframes(['15m']);
      if (draftRaw) {
        try {
          setJournal(JSON.parse(draftRaw));
        } catch {
          setJournal({});
        }
      } else {
        setJournal({});
      }
      setPendingFiles([]);
    }
  }, [open, editTradeId, existingTrade, activeAccount, initialDate, initialEntryDt, reset]);

  // Auto-save journal draft for new trades
  useEffect(() => {
    if (open && !editTradeId) {
      sessionStorage.setItem('tradevault_new_trade_draft', JSON.stringify(journal));
    }
  }, [journal, open, editTradeId]);

  const watchedEntry = watch('entry_price');
  const watchedSL = watch('stop_loss');
  const watchedTP = watch('take_profit');
  const watchedExit = watch('exit_price');
  const watchedBalanceBefore = watch('balance_before');
  const watchedRiskPct = watch('risk_pct');
  const watchedRiskAmount = watch('risk_amount');
  const watchedManualPnl = watch('manual_pnl');
  const watchedManualIsNet = watch('manual_pnl_is_net');
  const watchedPnlMode = watch('pnl_mode');
  const watchedDirection = watch('direction');
  const watchedLotSize = watch('lot_size');
  const watchedPosSize = watch('position_size');
  const watchedComm = watch('commission');
  const watchedSwap = watch('swap');
  const watchedOther = watch('other_fees');
  const watchedStatus = watch('status');
  const watchedAccountId = watch('account_id');
  const watchedRating = watch('rating');
  const watchedEmotion = watch('emotional_state');

  // Auto-calculate risk amount when balance or risk % changes
  useEffect(() => {
    const bal = Number(watchedBalanceBefore);
    const pct = Number(watchedRiskPct);
    if (Number.isFinite(bal) && Number.isFinite(pct) && watchedRiskPct !== '') {
      const amt = Math.round(bal * (pct / 100) * 100) / 100;
      setValue('risk_amount', String(amt));
    }
  }, [watchedBalanceBefore, watchedRiskPct, setValue]);

  const plannedRR = useMemo(() => {
    const e = Number(watchedEntry);
    const sl = Number(watchedSL);
    const tp = Number(watchedTP);
    if (!e || !sl || !tp) return null;
    const dist = Math.abs(e - sl);
    if (dist <= 0) return null;
    return Math.round((Math.abs(tp - e) / dist) * 100) / 100;
  }, [watchedEntry, watchedSL, watchedTP]);

  const totalFees = useMemo(() => {
    return (Number(watchedComm) || 0) + (Number(watchedSwap) || 0) + (Number(watchedOther) || 0);
  }, [watchedComm, watchedSwap, watchedOther]);

  const previewPnl = useMemo(() => {
    if (watchedStatus === 'Open') return { gross: 0, net: 0 };
    if (watchedPnlMode === 'auto') {
      const e = Number(watchedEntry);
      const x = Number(watchedExit);
      const units =
        Number(watchedPosSize) > 0
          ? Number(watchedPosSize)
          : Number(watchedLotSize) > 0 && selectedInstrument
          ? Number(watchedLotSize) * selectedInstrument.contract_size
          : 0;
      if (!e || !x || !units) return { gross: 0, net: -totalFees };
      const diff = watchedDirection === 'BUY' ? x - e : e - x;
      const gross = Math.round(diff * units * 100) / 100;
      return { gross, net: Math.round((gross - totalFees) * 100) / 100 };
    } else {
      const val = Number(watchedManualPnl) || 0;
      if (watchedManualIsNet) {
        return { gross: Math.round((val + totalFees) * 100) / 100, net: val };
      }
      return { gross: val, net: Math.round((val - totalFees) * 100) / 100 };
    }
  }, [
    watchedStatus,
    watchedPnlMode,
    watchedEntry,
    watchedExit,
    watchedPosSize,
    watchedLotSize,
    selectedInstrument,
    watchedDirection,
    watchedManualPnl,
    watchedManualIsNet,
    totalFees,
  ]);

  const previewRealizedR = useMemo(() => {
    const rAmt = Number(watchedRiskAmount);
    if (!rAmt || rAmt <= 0 || watchedStatus === 'Open') return null;
    return Math.round((previewPnl.net / rAmt) * 100) / 100;
  }, [previewPnl.net, watchedRiskAmount, watchedStatus]);

  const addFiles = useCallback(
    (files: File[], cat = uploadCategory) => {
      const valid = files.filter((f) =>
        ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(f.type)
      );
      if (valid.length === 0) {
        toast('Only PNG, JPG, JPEG, and WebP images are supported', 'error');
        return;
      }
      const mapped: PendingFile[] = valid.map((file) => ({
        id: Math.random().toString(36).slice(2),
        file,
        previewUrl: URL.createObjectURL(file),
        category: cat,
        caption: '',
      }));
      setPendingFiles((prev) => [...prev, ...mapped]);
      toast(`Added ${mapped.length} screenshot(s) ready to save`);
    },
    [uploadCategory, toast]
  );

  // Global Ctrl+V paste inside modal
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imgs: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) imgs.push(f);
        }
      }
      if (imgs.length > 0) {
        addFiles(imgs);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, addFiles]);

  const deleteAttMutation = useMutation({
    mutationFn: api.deleteAttachment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trade', editTradeId] });
      queryClient.invalidateQueries({ queryKey: ['gallery'] });
      setDeleteAttId(null);
      toast('Attachment deleted');
    },
  });

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: 'audio/webm' });
        if (editTradeId) {
          await api.uploadAttachments(editTradeId, [file], 'Other', 'Voice narration');
          queryClient.invalidateQueries({ queryKey: ['trade', editTradeId] });
          toast('Voice note saved');
        } else {
          toast('Voice narration recorded (save trade first to attach audio)', 'info');
        }
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      toast('Microphone permission denied or unavailable', 'error');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const onSubmit = async (values: TradeFormValues) => {
    try {
      const numOrNull = (s?: string) => (s && s.trim() !== '' ? Number(s) : null);
      const payload = {
        account_id: values.account_id,
        strategy_id: values.strategy_id || null,
        trade_name: values.trade_name || '',
        setup_name: values.setup_name || '',
        trade_date: values.trade_date,
        entry_datetime: values.entry_datetime,
        exit_datetime: values.exit_datetime || null,
        closing_date: values.exit_datetime ? values.exit_datetime.slice(0, 10) : values.trade_date,
        symbol: values.symbol,
        session: values.session,
        direction: values.direction,
        status: values.status,
        primary_timeframe: values.primary_timeframe,
        timeframes: selectedTimeframes,
        entry_price: numOrNull(values.entry_price),
        exit_price: numOrNull(values.exit_price),
        stop_loss: numOrNull(values.stop_loss),
        take_profit: numOrNull(values.take_profit),
        lot_size: numOrNull(values.lot_size),
        position_size: numOrNull(values.position_size),
        instrument_spec: values.instrument_spec || '',
        commission: Number(values.commission || 0),
        swap: Number(values.swap || 0),
        other_fees: Number(values.other_fees || 0),
        risk_pct: numOrNull(values.risk_pct),
        risk_amount: numOrNull(values.risk_amount),
        balance_before: numOrNull(values.balance_before),
        pnl_mode: values.pnl_mode,
        manual_pnl: numOrNull(values.manual_pnl) ?? 0,
        manual_pnl_is_net: Boolean(values.manual_pnl_is_net),
        quote_to_account_rate: numOrNull(values.quote_to_account_rate) ?? 1,
        emotional_state: values.emotional_state || '',
        rating: values.rating ?? null,
        journal,
      };

      const saved = editTradeId
        ? await api.updateTrade(editTradeId, payload)
        : await api.createTrade(payload);

      // Upload any pending screenshots
      for (const pf of pendingFiles) {
        await api.uploadAttachments(saved.id, [pf.file], pf.category, pf.caption);
      }

      if (!editTradeId) {
        sessionStorage.removeItem('tradevault_new_trade_draft');
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['day'] }),
        queryClient.invalidateQueries({ queryKey: ['trades'] }),
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['summary'] }),
        queryClient.invalidateQueries({ queryKey: ['analytics'] }),
        queryClient.invalidateQueries({ queryKey: ['gallery'] }),
        queryClient.invalidateQueries({ queryKey: ['trade', saved.id] }),
      ]);

      toast(editTradeId ? 'Trade updated successfully' : 'Trade saved to journal');
      onSaved?.(saved);
      onClose();
    } catch (err: any) {
      toast(err.message || 'Failed to save trade', 'error');
    }
  };

  // Ctrl+S shortcut
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSubmit(onSubmit)();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const setPnlSign = (sign: 1 | -1 | 0) => {
    if (sign === 0) {
      setValue('manual_pnl', '0');
      return;
    }
    const cur = Math.abs(Number(watchedManualPnl) || 0);
    setValue('manual_pnl', String(sign * cur));
  };

  const toggleTimeframe = (tf: string) => {
    setSelectedTimeframes((prev) =>
      prev.includes(tf) ? (prev.length > 1 ? prev.filter((x) => x !== tf) : prev) : [...prev, tf]
    );
  };

  const inputStyle = {
    backgroundColor: 'var(--tv-bg)',
    borderColor: 'var(--tv-border)',
    color: 'var(--tv-text)',
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4">
      <div
        className="flex flex-col w-full max-w-5xl max-h-[94vh] rounded-2xl border shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--tv-surface)', borderColor: 'var(--tv-border)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
        >
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {editTradeId ? 'Edit Trade Entry' : 'New Trade Entry'}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--tv-muted)' }}>
              Ctrl+S to save • Ctrl+V anywhere to paste chart screenshot
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 hover:bg-white/10"
            style={{ color: 'var(--tv-muted)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit(onSubmit)} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* SECTION A — TRADE INFORMATION */}
          <section className="rounded-xl border p-4 space-y-4" style={{ borderColor: 'var(--tv-border)' }}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
              Section A — Trade Information
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Trading Account *
                </label>
                <select {...register('account_id')} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
                  {accounts.map((a: Account) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatCurrencyCents(a.current_balance_cents)})
                    </option>
                  ))}
                </select>
                {errors.account_id && <p className="text-xs text-[#F43F5E] mt-1">{errors.account_id.message}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Instrument / Pair *
                </label>
                <Controller
                  name="symbol"
                  control={control}
                  render={({ field }) => (
                    <InstrumentSelector
                      value={field.value}
                      onChange={(sym, inst) => {
                        field.onChange(sym);
                        setSelectedInstrument(inst);
                      }}
                    />
                  )}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Direction & Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Controller
                    name="direction"
                    control={control}
                    render={({ field }) => (
                      <div className="flex rounded-lg border overflow-hidden" style={{ borderColor: 'var(--tv-border)' }}>
                        <button
                          type="button"
                          onClick={() => field.onChange('BUY')}
                          className={`flex-1 py-2 text-xs font-semibold transition-colors ${
                            field.value === 'BUY' ? 'bg-[#22C55E] text-black' : 'opacity-60'
                          }`}
                        >
                          BUY
                        </button>
                        <button
                          type="button"
                          onClick={() => field.onChange('SELL')}
                          className={`flex-1 py-2 text-xs font-semibold transition-colors ${
                            field.value === 'SELL' ? 'bg-[#F43F5E] text-white' : 'opacity-60'
                          }`}
                        >
                          SELL
                        </button>
                      </div>
                    )}
                  />
                  <select {...register('status')} className="rounded-lg border px-2.5 py-2 text-xs font-medium" style={inputStyle}>
                    <option value="Closed">Closed</option>
                    <option value="Open">Open</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Trade Date *
                </label>
                <input type="date" {...register('trade_date')} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle} />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Entry Date & Time *
                </label>
                <input type="datetime-local" {...register('entry_datetime')} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle} />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Exit Date & Time
                </label>
                <input type="datetime-local" {...register('exit_datetime')} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle} />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Trade Name
                </label>
                <input type="text" {...register('trade_name')} placeholder="e.g. London Open Sweep" className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle} />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Setup Name
                </label>
                <input type="text" {...register('setup_name')} placeholder="e.g. Liquidity Sweep + BOS" className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle} />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Playbook Strategy
                </label>
                <select {...register('strategy_id')} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
                  <option value="">None / Unassigned</option>
                  {strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Trading Session
                </label>
                <select {...register('session')} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
                  {SESSIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--tv-muted)' }}>
                  Primary Execution Timeframe
                </label>
                <select {...register('primary_timeframe')} className="w-full rounded-lg border px-3 py-2 text-sm" style={inputStyle}>
                  {TIMEFRAMES.map((tf) => (
                    <option key={tf.value} value={tf.value}>
                      {tf.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
                Analysis Timeframes (multi-select)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TIMEFRAMES.map((tf) => {
                  const active = selectedTimeframes.includes(tf.value);
                  return (
                    <button
                      key={tf.value}
                      type="button"
                      onClick={() => toggleTimeframe(tf.value)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#3B82F6]' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={!active ? { borderColor: 'var(--tv-border)' } : undefined}
                    >
                      {tf.value}
                    </button>
                  );
                })}
                <div className="flex items-center gap-1 ml-1">
                  <input
                    type="text"
                    value={customTf}
                    onChange={(e) => setCustomTf(e.target.value)}
                    placeholder="Custom (e.g. 45m)"
                    className="w-28 rounded-md border px-2 py-1 text-xs"
                    style={inputStyle}
                  />
                  {customTf.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        toggleTimeframe(customTf.trim());
                        setCustomTf('');
                      }}
                      className="rounded bg-[#3B82F6] px-2 py-1 text-xs text-white"
                    >
                      Add
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION B — PRICE INFORMATION */}
          <section className="rounded-xl border p-4 space-y-4" style={{ borderColor: 'var(--tv-border)' }}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
              Section B — Price & Position Information
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Entry Price</label>
                <input type="number" step="any" {...register('entry_price')} placeholder="0.00" className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Exit Price</label>
                <input type="number" step="any" {...register('exit_price')} placeholder="0.00" className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Stop Loss</label>
                <input type="number" step="any" {...register('stop_loss')} placeholder="0.00" className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Take Profit</label>
                <input type="number" step="any" {...register('take_profit')} placeholder="0.00" className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Lot Size</label>
                <input type="number" step="any" {...register('lot_size')} placeholder="0.10" className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Position Size (Units)</label>
                <input type="number" step="any" {...register('position_size')} placeholder="Auto or custom" className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Commission ($)</label>
                <input type="number" step="any" {...register('commission')} className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Swap / Other Fees ($)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input type="number" step="any" {...register('swap')} placeholder="Swap" className="w-full rounded-lg border px-2 py-2 text-sm font-mono-tabular" style={inputStyle} />
                  <input type="number" step="any" {...register('other_fees')} placeholder="Other" className="w-full rounded-lg border px-2 py-2 text-sm font-mono-tabular" style={inputStyle} />
                </div>
              </div>
            </div>
          </section>

          {/* SECTION C — RISK MANAGEMENT */}
          <section className="rounded-xl border p-4 space-y-4" style={{ borderColor: 'var(--tv-border)' }}>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
              Section C — Risk Management
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Balance Before ($)</label>
                <input type="number" step="any" {...register('balance_before')} className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Risk %</label>
                <input type="number" step="any" {...register('risk_pct')} className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: 'var(--tv-muted)' }}>Risk Amount ($)</label>
                <input type="number" step="any" {...register('risk_amount')} className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular" style={inputStyle} />
              </div>
              <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}>
                <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>Planned R:R</div>
                <div className="text-sm font-semibold font-mono-tabular mt-0.5">
                  {plannedRR !== null ? `1:${plannedRR}` : '—'}
                </div>
              </div>
              <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}>
                <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>Realized R</div>
                <div
                  className={`text-sm font-semibold font-mono-tabular mt-0.5 ${
                    previewRealizedR !== null && previewRealizedR > 0
                      ? 'text-[#22C55E]'
                      : previewRealizedR !== null && previewRealizedR < 0
                      ? 'text-[#F43F5E]'
                      : ''
                  }`}
                >
                  {previewRealizedR !== null ? `${previewRealizedR > 0 ? '+' : ''}${previewRealizedR}R` : '—'}
                </div>
              </div>
              <div className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}>
                <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>Balance After</div>
                <div className="text-sm font-semibold font-mono-tabular mt-0.5">
                  {formatCurrencyCents(Math.round(((Number(watchedBalanceBefore) || 0) + previewPnl.net) * 100))}
                </div>
              </div>
            </div>
          </section>

          {/* SECTION D — TRADE RESULT */}
          <section className="rounded-xl border p-4 space-y-4" style={{ borderColor: 'var(--tv-border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
                Section D — Trade Result
              </h3>
              <Controller
                name="pnl_mode"
                control={control}
                render={({ field }) => (
                  <div className="flex rounded-lg border overflow-hidden text-xs" style={{ borderColor: 'var(--tv-border)' }}>
                    <button
                      type="button"
                      onClick={() => field.onChange('manual')}
                      className={`px-3 py-1 font-medium ${field.value === 'manual' ? 'bg-[#3B82F6] text-white' : 'opacity-70'}`}
                    >
                      Manual P&L
                    </button>
                    <button
                      type="button"
                      onClick={() => field.onChange('auto')}
                      className={`px-3 py-1 font-medium ${field.value === 'auto' ? 'bg-[#3B82F6] text-white' : 'opacity-70'}`}
                    >
                      Auto Calculate
                    </button>
                  </div>
                )}
              />
            </div>

            {watchedStatus === 'Open' ? (
              <p className="text-sm" style={{ color: 'var(--tv-muted)' }}>
                This trade is marked as <strong>Open</strong>. Open trades are not counted as realized wins or losses until closed.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {watchedPnlMode === 'manual' ? (
                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium" style={{ color: 'var(--tv-muted)' }}>
                      Numeric Trade Outcome ($)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="any"
                        {...register('manual_pnl')}
                        placeholder="e.g. 500, -200, 150.50, 0"
                        className="flex-1 rounded-lg border px-3.5 py-2.5 text-base font-semibold font-mono-tabular"
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        onClick={() => setPnlSign(1)}
                        className="rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/15 px-3 py-2 text-xs font-semibold text-[#22C55E] hover:bg-[#22C55E]/25"
                      >
                        Profit (+)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPnlSign(-1)}
                        className="rounded-lg border border-[#F43F5E]/40 bg-[#F43F5E]/15 px-3 py-2 text-xs font-semibold text-[#F43F5E] hover:bg-[#F43F5E]/25"
                      >
                        Loss (-)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPnlSign(0)}
                        className="rounded-lg border px-3 py-2 text-xs font-semibold"
                        style={{ borderColor: 'var(--tv-border)', color: 'var(--tv-muted)' }}
                      >
                        BE (0)
                      </button>
                    </div>
                    <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--tv-muted)' }}>
                      <input type="checkbox" {...register('manual_pnl_is_net')} className="rounded" />
                      Entered amount already includes fees (treat as Net P&L, do not deduct fees again)
                    </label>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-medium" style={{ color: 'var(--tv-muted)' }}>
                      Quote-to-Account Conversion Rate (1.0 for USD pairs)
                    </label>
                    <input
                      type="number"
                      step="any"
                      {...register('quote_to_account_rate')}
                      className="w-full rounded-lg border px-3 py-2 text-sm font-mono-tabular"
                      style={inputStyle}
                    />
                    <p className="text-xs" style={{ color: 'var(--tv-muted)' }}>
                      Calculated from Entry, Exit, Position/Lot Size & Contract Size.
                    </p>
                  </div>
                )}

                <div
                  className="rounded-xl border p-4 grid grid-cols-3 gap-3"
                  style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
                >
                  <div>
                    <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>Gross P&L</div>
                    <div className="text-sm font-semibold font-mono-tabular mt-0.5">
                      {formatCurrencyCents(Math.round(previewPnl.gross * 100), { signed: true })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>Total Fees</div>
                    <div className="text-sm font-semibold font-mono-tabular mt-0.5 text-[#F43F5E]">
                      {formatCurrencyCents(-Math.round(totalFees * 100))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px]" style={{ color: 'var(--tv-muted)' }}>Net P&L</div>
                    <div
                      className={`text-base font-bold font-mono-tabular mt-0.5 ${
                        previewPnl.net > 0
                          ? 'text-[#22C55E]'
                          : previewPnl.net < 0
                          ? 'text-[#F43F5E]'
                          : ''
                      }`}
                    >
                      {formatCurrencyCents(Math.round(previewPnl.net * 100), { signed: true })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION E — TRADING JOURNAL & PSYCHOLOGY */}
          <section className="rounded-xl border p-4 space-y-4" style={{ borderColor: 'var(--tv-border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
                Section E — Trading Journal & Psychology
              </h3>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setValue('rating', watchedRating === star ? null : star)}
                      className="p-0.5"
                      title={`${star} star rating`}
                    >
                      <Star
                        className={`h-4 w-4 ${
                          watchedRating && star <= watchedRating
                            ? 'fill-amber-400 text-amber-400'
                            : 'opacity-30'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={recording ? stopVoiceRecording : startVoiceRecording}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    recording ? 'border-[#F43F5E] bg-[#F43F5E]/20 text-[#F43F5E]' : ''
                  }`}
                  style={!recording ? { borderColor: 'var(--tv-border)' } : undefined}
                >
                  {recording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {recording ? 'Stop Recording' : 'Voice Note'}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--tv-muted)' }}>
                Emotional State
              </label>
              <div className="flex flex-wrap gap-1.5">
                {EMOTIONAL_STATES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setValue('emotional_state', em)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      watchedEmotion === em
                        ? 'bg-[#3B82F6]/20 border-[#3B82F6] text-[#3B82F6]'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    style={watchedEmotion !== em ? { borderColor: 'var(--tv-border)' } : undefined}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {JOURNAL_SECTIONS.map((sec) => {
                const isOpen = Boolean(openJournalKeys[sec.key]);
                return (
                  <div key={sec.key} className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--tv-border)' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenJournalKeys((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                      }
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm font-medium hover:bg-white/5"
                      style={{ backgroundColor: 'var(--tv-elevated)' }}
                    >
                      <span>{sec.label}</span>
                      {isOpen ? <ChevronDown className="h-4 w-4 opacity-60" /> : <ChevronRight className="h-4 w-4 opacity-60" />}
                    </button>
                    {isOpen && (
                      <div className="p-3">
                        <RichTextEditor
                          value={journal[sec.key] || ''}
                          onChange={(html) => setJournal((prev) => ({ ...prev, [sec.key]: html }))}
                          onPasteImage={(files) => addFiles(files)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* SECTION F — SCREENSHOTS & ATTACHMENTS */}
          <section className="rounded-xl border p-4 space-y-4" style={{ borderColor: 'var(--tv-border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#3B82F6]">
                Section F — Chart Screenshots & Attachments
              </h3>
              <select
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value)}
                className="rounded-lg border px-2.5 py-1 text-xs"
                style={inputStyle}
              >
                {IMAGE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    Category: {c}
                  </option>
                ))}
              </select>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files?.length) {
                  addFiles(Array.from(e.dataTransfer.files));
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors hover:border-[#3B82F6]/60"
              style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-bg)' }}
            >
              <Upload className="h-7 w-7 text-[#3B82F6] mb-2" />
              <p className="text-sm font-medium">
                Drag & drop screenshots here, click to browse, or press <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-xs">Ctrl+V</kbd>
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--tv-muted)' }}>
                PNG, JPG, JPEG, WebP — saved physically in local storage/screenshots
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) addFiles(Array.from(e.target.files));
                }}
              />
            </div>

            {/* Existing saved attachments when editing */}
            {existingTrade?.attachments && existingTrade.attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {existingTrade.attachments.map((att: TradeAttachment) => (
                  <div
                    key={att.id}
                    className="rounded-lg border p-2.5 space-y-2"
                    style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
                  >
                    {att.media_type === 'image' ? (
                      <img
                        src={`/storage/${att.thumbnail_path || att.relative_path}`}
                        alt={att.caption || att.original_filename}
                        className="h-32 w-full rounded object-cover"
                      />
                    ) : (
                      <audio controls src={`/storage/${att.relative_path}`} className="w-full" />
                    )}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium">{att.category}</span>
                      <button
                        type="button"
                        onClick={() => setDeleteAttId(att.id)}
                        className="text-[#F43F5E] hover:opacity-80"
                        title="Delete attachment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pending new files */}
            {pendingFiles.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {pendingFiles.map((pf, idx) => (
                  <div
                    key={pf.id}
                    className="rounded-lg border p-2.5 space-y-2"
                    style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
                  >
                    <img src={pf.previewUrl} alt="Preview" className="h-32 w-full rounded object-cover" />
                    <select
                      value={pf.category}
                      onChange={(e) =>
                        setPendingFiles((prev) =>
                          prev.map((x) => (x.id === pf.id ? { ...x, category: e.target.value } : x))
                        )
                      }
                      className="w-full rounded border px-2 py-1 text-xs"
                      style={inputStyle}
                    >
                      {IMAGE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={pf.caption}
                      onChange={(e) =>
                        setPendingFiles((prev) =>
                          prev.map((x) => (x.id === pf.id ? { ...x, caption: e.target.value } : x))
                        )
                      }
                      placeholder="Caption (optional)"
                      className="w-full rounded border px-2 py-1 text-xs"
                      style={inputStyle}
                    />
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setPendingFiles((prev) => {
                              const arr = [...prev];
                              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                              return arr;
                            })
                          }
                          className="rounded border p-1 disabled:opacity-30"
                          style={{ borderColor: 'var(--tv-border)' }}
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pendingFiles.length - 1}
                          onClick={() =>
                            setPendingFiles((prev) => {
                              const arr = [...prev];
                              [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                              return arr;
                            })
                          }
                          className="rounded border p-1 disabled:opacity-30"
                          style={{ borderColor: 'var(--tv-border)' }}
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingFiles((prev) => prev.filter((x) => x.id !== pf.id))}
                        className="text-[#F43F5E]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </form>

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-3 border-t px-6 py-3.5"
          style={{ borderColor: 'var(--tv-border)', backgroundColor: 'var(--tv-elevated)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-sm font-medium hover:opacity-80"
            style={{ borderColor: 'var(--tv-border)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleSubmit(onSubmit)}
            className="flex items-center gap-2 rounded-lg bg-[#3B82F6] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {isSubmitting ? 'Saving...' : editTradeId ? 'Update Trade' : 'Save Trade'}
          </button>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteAttId)}
        title="Delete Attachment"
        description="Are you sure you want to permanently delete this screenshot from disk?"
        confirmLabel="Delete"
        danger
        loading={deleteAttMutation.isPending}
        onCancel={() => setDeleteAttId(null)}
        onConfirm={() => deleteAttId && deleteAttMutation.mutate(deleteAttId)}
      />
    </div>
  );
}
