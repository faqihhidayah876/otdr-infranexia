import { useState, useEffect, useContext } from 'react';
import {
  FileSpreadsheet,
  Cable,
  AlertTriangle,
  TrendingDown,
  Info,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  CheckCircle2,
  Activity,
  MapPin
} from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';
import { getHistoryData } from '../utils/api';
import { AppContext } from '../App';

// Komponen Tooltip Info kecil pada setiap kartu KPI
function InfoTooltip({ text }) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Info"
        className="w-6 h-6 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 dark:text-gray-500 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
      >
        <Info size={15} />
      </button>
      {open && (
        <div className="absolute right-0 top-8 w-60 p-3 rounded-2xl bg-gray-900 dark:bg-gray-800 text-white text-xs leading-relaxed shadow-xl border border-gray-700 z-30 pointer-events-none">
          {text}
        </div>
      )}
    </div>
  );
}

// Custom Tooltip Recharts agar tetap terbaca jelas di Light Mode maupun Dark Mode
function CustomChartTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl px-4 py-3 shadow-lg text-xs">
      {label && <p className="font-bold text-gray-800 dark:text-white mb-1.5">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: entry.color || entry.payload?.color }}
              />
              {entry.name}
            </span>
            <span className="font-bold text-gray-900 dark:text-white">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { t, lang } = useContext(AppContext);
  const [loading, setLoading] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [stats, setStats] = useState({
    totalFiles: 0,
    totalCore: 0,
    totalPutus: 0,
    totalWaspada: 0,
    totalNormal: 0,
    totalBending: 0,
    avgRxOnu: 0,
    healthPercent: 0
  });
  const [trendData, setTrendData] = useState([]);
  const [coreData, setCoreData] = useState([]);
  const [healthData, setHealthData] = useState([]);
  const [criticalOdcs, setCriticalOdcs] = useState([]);

  useEffect(() => {
    fetchRealData();
  }, [lang]);

  const fetchRealData = async () => {
    try {
      setLoading(true);
      const response = await getHistoryData();
      const rawData = response.data || [];

      let totalCore = 0;
      let totalPutus = 0;
      let totalWaspada = 0;
      let totalNormal = 0;
      let totalBending = 0;
      let sumRx = 0;

      const uniqueFiles = new Set();
      const rxByDate = {};
      const coreByOdc = {};

      rawData.forEach((row) => {
        const createdAt = row.created_at || '';
        const odc = row.odc || 'UNKNOWN';
        const putus = Number(row.jumlah_titik_putus || 0);
        const bending = Number(row.jumlah_bending || 0);
        const redaman = Number(row.redaman_per_core ?? row.redaman ?? 0);
        const rxOnu = Number(row.estimasi_rx_onu || 0);

        uniqueFiles.add(`${createdAt.substring(0, 16)}_${odc}`);
        totalCore += 1;
        sumRx += rxOnu;
        totalBending += bending;

        // Klasifikasi status kesehatan tiap core
        let status = 'normal';
        if (putus > 0) {
          status = 'putus';
          totalPutus += 1;
        } else if (redaman > 6.0 || bending > 0) {
          status = 'waspada';
          totalWaspada += 1;
        } else {
          totalNormal += 1;
        }

        // Agregasi tren RX ONU harian
        const dateStr = createdAt.substring(0, 10);
        if (dateStr) {
          if (!rxByDate[dateStr]) rxByDate[dateStr] = { sum: 0, count: 0 };
          rxByDate[dateStr].sum += rxOnu;
          rxByDate[dateStr].count += 1;
        }

        // Agregasi per ODC
        if (!coreByOdc[odc]) {
          coreByOdc[odc] = { fullName: odc, normal: 0, waspada: 0, putus: 0 };
        }
        coreByOdc[odc][status] += 1;
      });

      const avgRx = totalCore > 0 ? Number((sumRx / totalCore).toFixed(2)) : 0;
      const healthPercent = totalCore > 0 ? Math.round((totalNormal / totalCore) * 100) : 0;

      setStats({
        totalFiles: uniqueFiles.size,
        totalCore,
        totalPutus,
        totalWaspada,
        totalNormal,
        totalBending,
        avgRxOnu: avgRx,
        healthPercent
      });

      // Data Grafik Donat Kesehatan Jaringan
      setHealthData(
        totalCore > 0
          ? [
              { name: t('Normal (Optimal)', 'Normal (Optimal)'), value: totalNormal, color: '#10b981' },
              { name: t('Waspada (Redaman/Bending)', 'Warning (High Loss/Bending)'), value: totalWaspada, color: '#f59e0b' },
              { name: t('Kritis (Titik Putus)', 'Critical (Broken Core)'), value: totalPutus, color: '#ef4444' }
            ]
          : []
      );

      // Data Line Chart Tren RX ONU (7 hari terakhir)
      const trendArray = Object.keys(rxByDate)
        .sort((a, b) => new Date(a) - new Date(b))
        .slice(-7)
        .map((date) => ({
          name: new Date(date).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', {
            day: '2-digit',
            month: 'short'
          }),
          rx_onu: Number((rxByDate[date].sum / rxByDate[date].count).toFixed(2))
        }));
      setTrendData(trendArray);

      // Data Bar Chart Top 5 ODC berdasarkan total core
      const allOdcs = Object.keys(coreByOdc).map((odc) => {
        const item = coreByOdc[odc];
        const total = item.normal + item.waspada + item.putus;
        const issueCount = item.putus + item.waspada;
        return {
          fullName: odc,
          name: odc.length > 10 ? odc.substring(0, 10) + '..' : odc,
          normal: item.normal,
          waspada: item.waspada,
          putus: item.putus,
          total,
          issueCount,
          healthRate: total > 0 ? Math.round((item.normal / total) * 100) : 100
        };
      });

      setCoreData([...allOdcs].sort((a, b) => b.total - a.total).slice(0, 5));

      // Top 5 ODC Prioritas Perbaikan (diurutkan dari titik putus terbanyak, lalu waspada terbanyak)
      const topCritical = [...allOdcs]
        .filter((o) => o.issueCount > 0)
        .sort((a, b) => b.putus - a.putus || b.waspada - a.waspada)
        .slice(0, 5);
      setCriticalOdcs(topCritical);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  // Helper penentuan kategori kualitas RX ONU
  const getRxStatus = () => {
    if (stats.totalCore === 0) {
      return {
        label: t('Belum ada data', 'No data yet'),
        cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
      };
    }
    if (stats.avgRxOnu >= -24) {
      return {
        label: t('Optimal (≥ -24 dBm)', 'Optimal (≥ -24 dBm)'),
        cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
      };
    }
    if (stats.avgRxOnu >= -27) {
      return {
        label: t('Waspada (-24 s.d. -27 dBm)', 'Warning (-24 to -27 dBm)'),
        cls: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
      };
    }
    return {
      label: t('Kritis / Los (< -27 dBm)', 'Critical / Loss (< -27 dBm)'),
      cls: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400'
    };
  };

  const rxStatus = getRxStatus();

  // Daftar glosarium istilah OTDR untuk edukasi pengguna / karyawan baru
  const glossaryItems = [
    {
      term: t('Data Core', 'Core Data'),
      desc: t(
        'Jumlah inti serat optik (jalur cahaya) yang diukur menggunakan alat OTDR pada setiap kabel distribusi/feeder.',
        'Number of optical fiber strands (light paths) measured using OTDR across distribution/feeder cables.'
      )
    },
    {
      term: 'ODC (Optical Distribution Cabinet)',
      desc: t(
        'Kabinet distribusi pasif di lapangan yang menghubungkan kabel feeder dari sentral (STO) menuju kabel distribusi.',
        'Passive field distribution cabinet connecting feeder cables from the central office (STO) to distribution cables.'
      )
    },
    {
      term: t('Titik Putus (End of Fiber)', 'Broken Core (End of Fiber)'),
      desc: t(
        'Indikasi patahan atau ujung kabel serat optik (event "end") yang menyebabkan transmisi sinyal terputus total.',
        'Indication of a fiber break or end-of-fiber event ("end") causing complete signal transmission loss.'
      )
    },
    {
      term: t('Bending (Tekukan)', 'Bending'),
      desc: t(
        'Kehilangan daya optik akibat kabel tertekuk melebihi radius aman (ambang batas ≥ 0,75 dB pada laporan Excel).',
        'Optical power loss caused by cable bends exceeding safe curvature radius (threshold ≥ 0.75 dB in Excel report).'
      )
    },
    {
      term: t('Redaman / Core (Attenuation)', 'Attenuation / Core'),
      desc: t(
        'Penurunan kekuatan sinyal cahaya sepanjang lintasan serat optik dalam satuan dB. Nilai > 6,0 dB ditandai waspada.',
        'Reduction in optical signal strength along the fiber path in dB. Values > 6.0 dB are flagged as warning.'
      )
    },
    {
      term: t('Estimasi RX ONU (dBm)', 'Estimated RX ONU (dBm)'),
      desc: t(
        'Perkiraan daya terima sinyal optik di perangkat pelanggan (ONU). Semakin mendekati 0 dBm, kualitas sinyal semakin baik.',
        'Estimated received optical power at the customer unit (ONU). Closer to 0 dBm indicates stronger signal quality.'
      )
    }
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500 dark:text-gray-400 pt-32 transition-colors">
        <p className="font-semibold text-lg animate-pulse">
          {t('Memuat visualisasi data...', 'Loading data visualization...')}
        </p>
      </div>
    );
  }

  return (
    <div className="animate-page space-y-6 pb-8">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white tracking-tight transition-colors">
            {t('Dashboard Utama', 'Main Dashboard')}
          </h2>
          <p className="text-gray-500 dark:text-gray-400 mt-1.5 text-sm sm:text-base transition-colors">
            {t(
              'Ringkasan performa, kesehatan jaringan, dan panduan parameter OTDR.',
              'Performance summary, network health insights, and OTDR parameter guide.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#1A2332] border border-gray-200 dark:border-gray-700 text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-200 hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 shadow-sm transition-all cursor-pointer"
        >
          <BookOpen size={16} />
          <span>{t('Panduan Parameter OTDR', 'OTDR Parameter Guide')}</span>
          {showGuide ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {/* BARIS 1: 4 KARTU KPI INFORMATIF */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {/* KARTU 1: TOTAL FILE UPLOAD */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm hover:shadow-md transition-all relative group">
          <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-blue-50 dark:bg-blue-900/20 rounded-full group-hover:scale-110 transition-transform duration-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center">
                <FileSpreadsheet size={24} />
              </div>
              <InfoTooltip
                text={t(
                  'Total sesi unggahan berkas Excel mentah keluaran aplikasi stv.exe yang berhasil diproses sistem.',
                  'Total upload sessions of raw stv.exe Excel files successfully processed by the system.'
                )}
              />
            </div>
            <h3 className="text-3xl font-black text-gray-900 dark:text-white transition-colors">
              {stats.totalFiles}
            </h3>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-1">
              {t('Total File Upload', 'Total Files Uploaded')}
            </p>
            <div className="mt-3">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                {t('Berkas stv.exe terproses', 'stv.exe files processed')}
              </span>
            </div>
          </div>
        </div>

        {/* KARTU 2: TOTAL DATA CORE */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm hover:shadow-md transition-all relative group">
          <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-indigo-50 dark:bg-indigo-900/20 rounded-full group-hover:scale-110 transition-transform duration-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-2xl flex items-center justify-center">
                <Cable size={24} />
              </div>
              <InfoTooltip
                text={t(
                  'Total seluruh inti serat optik (core) yang telah dianalisis redaman, bending, dan kelayakannya.',
                  'Total optical fiber cores analyzed for attenuation, bending, and signal health.'
                )}
              />
            </div>
            <h3 className="text-3xl font-black text-gray-900 dark:text-white transition-colors">
              {stats.totalCore}
            </h3>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-1">
              {t('Total Data Core', 'Total Core Data')}
            </p>
            <div className="mt-3">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  stats.healthPercent >= 80
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                    : stats.healthPercent >= 60
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                    : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                }`}
              >
                <Activity size={12} />
                {t(`Kesehatan: ${stats.healthPercent}% Normal`, `Health: ${stats.healthPercent}% Normal`)}
              </span>
            </div>
          </div>
        </div>

        {/* KARTU 3: TOTAL TITIK PUTUS */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm hover:shadow-md transition-all relative group">
          <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-red-50 dark:bg-red-900/20 rounded-full group-hover:scale-110 transition-transform duration-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400 rounded-2xl flex items-center justify-center">
                <AlertTriangle size={24} />
              </div>
              <InfoTooltip
                text={t(
                  'Jumlah core yang terdeteksi mengalami putus kabel (event "end"). Memerlukan pengecekan atau penyambungan ulang di lapangan.',
                  'Number of cores detected with a fiber cut ("end" event). Requires field inspection or splicing.'
                )}
              />
            </div>
            <h3 className="text-3xl font-black text-red-600 dark:text-red-500 transition-colors">
              {stats.totalPutus}
            </h3>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-1">
              {t('Total Titik Putus', 'Total Broken Cores')}
            </p>
            <div className="mt-3">
              {stats.totalPutus > 0 ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                  <ShieldAlert size={12} />
                  {t('Perlu pengecekan lapangan', 'Field inspection needed')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                  <CheckCircle2 size={12} />
                  {t('Belum ada kabel putus', 'No broken cores yet')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* KARTU 4: RATA-RATA RX ONU */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm hover:shadow-md transition-all relative group">
          <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
            <div className="absolute -right-4 -top-4 w-24 h-24 bg-green-50 dark:bg-green-900/20 rounded-full group-hover:scale-110 transition-transform duration-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-start justify-between mb-4">
              <div className="w-12 h-12 bg-green-100 dark:bg-green-900/50 text-green-600 dark:text-green-400 rounded-2xl flex items-center justify-center">
                <TrendingDown size={24} />
              </div>
              <InfoTooltip
                text={t(
                  'Estimasi rata-rata daya terima sinyal di perangkat pelanggan (ONU). Standar optimal ≥ -24 dBm; di bawah -27 dBm berisiko loss sinyal.',
                  'Average estimated received signal power at customer ONU. Optimal standard is ≥ -24 dBm; below -27 dBm risks signal loss.'
                )}
              />
            </div>
            <h3 className="text-3xl font-black text-gray-900 dark:text-white transition-colors">
              {stats.avgRxOnu}{' '}
              <span className="text-lg font-bold text-gray-400 dark:text-gray-500">dBm</span>
            </h3>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-1">
              {t('Rata-rata RX ONU', 'Average RX ONU')}
            </p>
            <div className="mt-3">
              <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold ${rxStatus.cls}`}>
                {rxStatus.label}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* BARIS 2: ANALISIS KESEHATAN JARINGAN & PRIORITAS ODC */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* GRAFIK DONAT: PERSENTASE KESEHATAN JARINGAN */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm transition-colors">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {t('Persentase Kesehatan Jaringan', 'Network Health Distribution')}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                {t(
                  'Klasifikasi seluruh core berdasarkan standar redaman & status putus',
                  'Classification of all cores based on attenuation & break thresholds'
                )}
              </p>
            </div>
            <InfoTooltip
              text={t(
                'Normal: redaman ≤ 6 dB & tidak putus. Waspada: redaman > 6 dB atau ada bending. Kritis: terdeteksi titik putus.',
                'Normal: loss ≤ 6 dB & no break. Warning: loss > 6 dB or bending detected. Critical: broken core detected.'
              )}
            />
          </div>

          {healthData.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-56 w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={healthData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {healthData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-black text-gray-900 dark:text-white">
                    {stats.healthPercent}%
                  </span>
                  <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                    {t('Core Normal', 'Normal Core')}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {healthData.map((item, idx) => {
                  const pct = stats.totalCore > 0 ? ((item.value / stats.totalCore) * 100).toFixed(1) : 0;
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700/50"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                          {item.value}
                        </span>
                        <span className="text-[11px] text-gray-500 dark:text-gray-400 ml-1">
                          ({pct}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-gray-400 text-sm font-medium">
              {t('Data kesehatan jaringan belum tersedia.', 'Network health data not available yet.')}
            </div>
          )}
        </div>

        {/* PANEL PRIORITAS PERBAIKAN (TOP ODC KRITIS) */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm transition-colors">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {t('Prioritas Perbaikan (Top ODC Kritis)', 'Maintenance Priority (Top Critical ODCs)')}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                {t(
                  'Lokasi ODC dengan jumlah titik putus & redaman tinggi terbanyak',
                  'ODC locations with the highest count of broken cores & high attenuation'
                )}
              </p>
            </div>
            <InfoTooltip
              text={t(
                'Daftar rekomendasi lokasi ODC yang perlu didahulukan oleh tim teknisi OSP berdasarkan tingkat anomali tertinggi.',
                'Recommended list of ODC locations to prioritize by OSP technicians based on highest anomaly counts.'
              )}
            />
          </div>

          {criticalOdcs.length > 0 ? (
            <div className="space-y-3">
              {criticalOdcs.map((odc, idx) => (
                <div
                  key={odc.fullName}
                  className="p-3.5 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700/50"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <MapPin size={14} className="text-gray-400 shrink-0" />
                      <span className="text-sm font-bold text-gray-800 dark:text-white truncate">
                        {odc.fullName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {odc.putus > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400">
                          {odc.putus} {t('Putus', 'Broken')}
                        </span>
                      )}
                      {odc.waspada > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400">
                          {odc.waspada} {t('Waspada', 'Warn')}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          odc.healthRate >= 80
                            ? 'bg-emerald-500'
                            : odc.healthRate >= 50
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                        }`}
                        style={{ width: `${odc.healthRate}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 shrink-0">
                      {odc.healthRate}% {t('Sehat', 'Healthy')} ({odc.total} core)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center text-center px-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-3">
                <CheckCircle2 size={24} />
              </div>
              <p className="text-sm font-bold text-gray-800 dark:text-white">
                {t('Semua ODC dalam Kondisi Normal', 'All ODCs are in Normal Condition')}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                {t(
                  'Belum ditemukan ODC dengan anomali titik putus atau redaman tinggi.',
                  'No ODCs with broken cores or high attenuation anomalies detected.'
                )}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* BARIS 3: GRAFIK TELEMETRI UTAMA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* GRAFIK 1: LINE CHART TREN RX ONU */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm transition-colors">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {t('Tren Rata-rata RX ONU', 'RX ONU Average Trend')}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                {t(
                  'Pergerakan kualitas daya terima sinyal 7 hari unggahan terakhir (mendekati 0 lebih baik)',
                  'Signal power movement over the last 7 upload days (closer to 0 is better)'
                )}
              </p>
            </div>
            <InfoTooltip
              text={t(
                'Memantau kestabilan sinyal optik dari waktu ke waktu. Penurunan tajam (semakin minus) menandakan degradasi kualitas kabel.',
                'Tracks optical signal stability over time. A sharp drop (more negative) indicates cable quality degradation.'
              )}
            />
          </div>
          <div className="h-72 w-full">
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 5, right: 20, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <Tooltip content={<CustomChartTooltip />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
                  <Line
                    type="monotone"
                    name="RX ONU (dBm)"
                    dataKey="rx_onu"
                    stroke="#ef4444"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#ef4444', strokeWidth: 2, stroke: '#fff' }}
                    activeDot={{ r: 6, strokeWidth: 0, fill: '#dc2626' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400 text-sm font-medium">
                {t('Data tren belum tersedia.', 'Trend data not available yet.')}
              </div>
            )}
          </div>
        </div>

        {/* GRAFIK 2: BAR CHART DISTRIBUSI CORE PER ODC */}
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm transition-colors">
          <div className="flex items-start justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {t('Distribusi Status Core per ODC', 'Core Status Distribution per ODC')}
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                {t(
                  'Perbandingan core Normal, Waspada, dan Putus pada 5 ODC dengan beban terbanyak',
                  'Comparison of Normal, Warning, and Broken cores across top 5 ODCs by workload'
                )}
              </p>
            </div>
            <InfoTooltip
              text={t(
                'Menampilkan sebaran kondisi core di 5 lokasi ODC paling aktif untuk memudahkan pemetaan beban pemeliharaan.',
                'Shows core condition breakdown across the 5 most active ODCs to assist maintenance planning.'
              )}
            />
          </div>
          <div className="h-72 w-full">
            {coreData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={coreData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }} barSize={14}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <Tooltip cursor={{ fill: '#94a3b8', opacity: 0.1 }} content={<CustomChartTooltip />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
                  <Bar dataKey="normal" name={t('Normal', 'Normal')} fill="#3b82f6" radius={[4, 4, 4, 4]} />
                  <Bar dataKey="waspada" name={t('Waspada', 'Warning')} fill="#f59e0b" radius={[4, 4, 4, 4]} />
                  <Bar dataKey="putus" name={t('Putus', 'Broken')} fill="#ef4444" radius={[4, 4, 4, 4]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400 text-sm font-medium">
                {t('Data lokasi belum tersedia.', 'Location data not available yet.')}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BARIS 4: PANEL PANDUAN & STANDAR PARAMETER OTDR (EDUKASI KARYAWAN BARU) */}
      {showGuide && (
        <div className="bg-white dark:bg-[#1A2332] border border-gray-100 dark:border-gray-800 p-6 rounded-3xl shadow-sm transition-colors space-y-6">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
                <BookOpen size={20} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                  {t('Panduan Makna Parameter & Standar Kategori OTDR', 'OTDR Parameter Meanings & Threshold Standards')}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {t(
                    'Referensi cepat bagi teknisi dan karyawan baru untuk membaca hasil kalkulasi sistem',
                    'Quick reference for technicians and new staff to interpret system calculation results'
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="text-xs font-semibold text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
            >
              {t('Sembunyikan', 'Hide')}
            </button>
          </div>

          {/* Legenda Ambang Batas (Threshold) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-900/20 border border-emerald-200/70 dark:border-emerald-800/50">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-500" />
                <span className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                  {t('Normal (Optimal)', 'Normal (Optimal)')}
                </span>
              </div>
              <p className="text-xs text-emerald-900/80 dark:text-emerald-200/80 leading-relaxed">
                {t(
                  'Redaman/core ≤ 6,0 dB, tidak ditemukan titik putus, dan estimasi RX ONU ≥ -24 dBm. Jalur serat optik layak beroperasi normal.',
                  'Attenuation/core ≤ 6.0 dB, no fiber breaks, and estimated RX ONU ≥ -24 dBm. Fiber link is operating normally.'
                )}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-800/50">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-500" />
                <span className="text-sm font-bold text-amber-800 dark:text-amber-300">
                  {t('Waspada (Anomali Kuning)', 'Warning (Yellow Anomaly)')}
                </span>
              </div>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
                {t(
                  'Redaman/core > 6,0 dB, terdeteksi bending ≥ 0,75 dB, atau RX ONU antara -24 s.d. -27 dBm. Perlu inspeksi preventif pada sambungan/tekukan kabel.',
                  'Attenuation/core > 6.0 dB, bending ≥ 0.75 dB detected, or RX ONU between -24 and -27 dBm. Preventive splice/bend inspection recommended.'
                )}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-red-50/70 dark:bg-red-900/20 border border-red-200/70 dark:border-red-800/50">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="w-3 h-3 rounded-full bg-red-500" />
                <span className="text-sm font-bold text-red-800 dark:text-red-300">
                  {t('Kritis (Prioritas Perbaikan)', 'Critical (Priority Fix)')}
                </span>
              </div>
              <p className="text-xs text-red-900/80 dark:text-red-200/80 leading-relaxed">
                {t(
                  'Terdeteksi titik putus ("end") atau RX ONU < -27 dBm (potensi loss sinyal pelanggan). Wajib menjadi prioritas penanganan tim lapangan.',
                  'Fiber break ("end") detected or RX ONU < -27 dBm (customer signal loss risk). Must be prioritized by field maintenance team.'
                )}
              </p>
            </div>
          </div>

          {/* Glosarium Istilah OTDR */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {glossaryItems.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800/50 border border-gray-100 dark:border-gray-700/50"
              >
                <h4 className="text-xs font-bold text-gray-900 dark:text-white mb-1">
                  {item.term}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}