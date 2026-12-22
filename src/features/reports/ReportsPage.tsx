import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { DownloadIcon, ReceiptIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import FilterChips from '@/components/ui/FilterChips';
import Spinner from '@/components/ui/Spinner';
import TextField from '@/components/ui/TextField';
import type { StoreInfo } from '@/features/printer/receipt';
import { refreshCatalog } from '@/features/products/productCache';
import { formatRupiah } from '@/lib/format';
import { PaymentBreakdown, TopProducts } from './Breakdowns';
import { downloadCsv, toCsv } from './csv';
import { DATE_PRESETS, presetRange, toIsoBounds, type DatePresetKey, type DateRange } from './dateRange';
import { fetchReport, type Report } from './reports';
import SalesChart from './SalesChart';
import { bucketSales, summarize } from './summary';
import TransactionRow from './TransactionRow';

const ROWS_PER_PAGE = 50;

export default function ReportsPage({ storeId, store }: { storeId: string; store: StoreInfo }) {
  const [preset, setPreset] = useState<DatePresetKey>('today');
  const [range, setRange] = useState(() => presetRange('today'));
  const [report, setReport] = useState<Report | null>(null);
  const latestRequest = useRef(0);

  const load = async () => {
    // Balasan yang datang terlambat dari filter sebelumnya tidak boleh menimpa hasil terbaru.
    const request = ++latestRequest.current;
    const { fromIso, toIso } = toIsoBounds(range);
    const result = await fetchReport(storeId, fromIso, toIso);
    if (request === latestRequest.current) setReport(result);
  };

  useEffect(() => {
    setReport(null);
    void load();
  }, [storeId, range]);

  const applyPreset = (key: DatePresetKey) => {
    setPreset(key);
    if (key !== 'custom') setRange(presetRange(key));
  };

  // Input tanggal bisa dikosongkan atau terbalik di beberapa browser walau min/max sudah dipasang.
  const updateRange = (patch: Partial<DateRange>) => {
    const next = { ...range, ...patch };
    if (next.from && next.to && next.from <= next.to) setRange(next);
  };

  return (
    <div class="flex flex-col gap-4">
      <FilterChips label="Rentang tanggal" options={DATE_PRESETS} value={preset} onChange={applyPreset} />

      {preset === 'custom' && (
        <Card class="grid grid-cols-2 gap-3 p-4">
          <TextField
            label="Dari"
            type="date"
            max={range.to}
            value={range.from}
            onValue={(from) => updateRange({ from })}
          />
          <TextField
            label="Sampai"
            type="date"
            min={range.from}
            value={range.to}
            onValue={(to) => updateRange({ to })}
          />
        </Card>
      )}

      {report === null ? (
        <Spinner />
      ) : (
        <ReportContent
          report={report}
          range={range}
          store={store}
          onVoided={() => {
            void load();
            void refreshCatalog(storeId); // stok yang dikembalikan ikut tampil di kasir
          }}
        />
      )}
    </div>
  );
}

interface ReportContentProps {
  report: Report;
  range: DateRange;
  store: StoreInfo;
  onVoided: () => void;
}

function ReportContent({ report, range, store, onVoided }: ReportContentProps) {
  const { transactions, source } = report;
  const summary = useMemo(() => summarize(transactions), [transactions]);
  const buckets = useMemo(() => bucketSales(transactions, range), [transactions]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleRows, setVisibleRows] = useState(ROWS_PER_PAGE);

  const exportCsv = () => {
    const period = range.from === range.to ? range.from : `${range.from}_${range.to}`;
    downloadCsv(`penjualan_${period}.csv`, toCsv(transactions));
  };

  return (
    <>
      {source === 'offline' && (
        <Alert tone="warning">
          Menampilkan data di perangkat ini saja. Transaksi dari perangkat lain mungkin belum terlihat, dan pembatalan
          transaksi membutuhkan internet.
        </Alert>
      )}

      <Card class="p-5">
        <p class="text-sm text-ink-muted">Total penjualan</p>
        <p class="mt-1 text-3xl font-bold tabular-nums">{formatRupiah(summary.total)}</p>
        <dl class="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
          <Stat label="Transaksi" value={String(summary.count)} />
          <Stat label="Item terjual" value={String(summary.itemCount)} />
          <Stat label="Rata-rata" value={formatRupiah(summary.average)} />
        </dl>
      </Card>

      {summary.total > 0 && (
        <div class="grid gap-4 lg:grid-cols-2">
          <Card class="p-5 lg:col-span-2">
            <SalesChart buckets={buckets} />
          </Card>
          <Card class="p-5">
            <PaymentBreakdown byMethod={summary.byMethod} />
          </Card>
          <Card class="p-5">
            <TopProducts products={summary.topProducts} />
          </Card>
        </div>
      )}

      <div class="mt-2 flex items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold">Riwayat transaksi</h2>
          {summary.voidedCount > 0 && <p class="text-sm text-tag-gray-fg">{summary.voidedCount} dibatalkan</p>}
        </div>
        {transactions.length > 0 && (
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <DownloadIcon class="size-4" />
            Unduh CSV
          </Button>
        )}
      </div>

      {transactions.length === 0 ? (
        <Card>
          <EmptyState icon={ReceiptIcon} title="Tidak ada transaksi pada rentang ini" />
        </Card>
      ) : (
        <ul class="flex flex-col gap-3">
          {transactions.slice(0, visibleRows).map((tx) => (
            <TransactionRow
              key={tx.id}
              transaction={tx}
              store={store}
              expanded={expandedId === tx.id}
              canVoid={source === 'online'}
              onToggle={() => setExpandedId(expandedId === tx.id ? null : tx.id)}
              onVoided={onVoided}
            />
          ))}
        </ul>
      )}
      {transactions.length > visibleRows && (
        <Button variant="outline" onClick={() => setVisibleRows((n) => n + ROWS_PER_PAGE)}>
          Tampilkan lebih banyak ({transactions.length - visibleRows} lagi)
        </Button>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div class="min-w-0">
      <dt class="text-xs text-ink-muted">{label}</dt>
      <dd class="mt-0.5 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
