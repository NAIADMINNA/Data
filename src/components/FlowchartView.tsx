import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import {
  AlertTriangle,
  Crown,
  Eye,
  EyeOff,
  FileDown,
  Hourglass,
  ImageDown,
  Loader2,
  MapPin,
  Maximize2,
  Network,
  Printer,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  formatDivisionOptionLabel,
  formatThaiDate,
  getLeadershipRank,
  getStaffTypeColor,
  getThaiInitial,
  STAFF_TYPE_COLORS,
} from '../constants/divisions';
import { Division, StaffMember, ToastMessage } from '../types';
import { accentStyle } from './BoardView';

interface FlowchartViewProps {
  divisions: Division[];
  staff: StaffMember[];
  onOpenDivision: (divisionId: string) => void;
  onOpenPending: () => void;
  onOpenStaff: (member: StaffMember) => void;
  onNotify?: (message: string, variant?: ToastMessage['variant']) => void;
}

type PaperPresetKey = 'a4-landscape' | 'a4-portrait' | 'a3-landscape';
type PrintFitMode = 'fit-page' | 'fit-width';

const PAPER_PRESETS: Record<
  PaperPresetKey,
  { label: string; shortLabel: string; cssSize: string; maxW: number; maxH: number }
> = {
  'a4-landscape': {
    label: 'A4 แนวนอน (แนะนำ)',
    shortLabel: 'A4 แนวนอน',
    cssSize: 'A4 landscape',
    maxW: 1050,
    maxH: 640,
  },
  'a4-portrait': {
    label: 'A4 แนวตั้ง',
    shortLabel: 'A4 แนวตั้ง',
    cssSize: 'A4 portrait',
    maxW: 720,
    maxH: 965,
  },
  'a3-landscape': {
    label: 'A3 แนวนอน (ผังใหญ่)',
    shortLabel: 'A3 แนวนอน',
    cssSize: 'A3 landscape',
    maxW: 1515,
    maxH: 965,
  },
};

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.4;
const clampZoom = (n: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(n * 100) / 100));

const byRank = (list: StaffMember[]) =>
  [...list].sort((a, b) => getLeadershipRank(a.leadershipRole) - getLeadershipRank(b.leadershipRole));

/** กล่องบุคคล 1 คน = 1 โหนดในผัง */
function PersonNode({ m, onOpen }: { m: StaffMember; onOpen: (m: StaffMember) => void }) {
  const leader = m.leadershipRole;
  const offsite = (m.workLocation || '').trim();
  return (
    <button
      type="button"
      onClick={() => onOpen(m)}
      title={offsite ? `ปฏิบัติงานที่: ${offsite}` : 'คลิกเพื่อแก้ไขข้อมูล'}
      className={`otree-person w-[228px] text-left rounded-xl border bg-white px-2.5 py-2 flex items-center gap-2.5 transition-shadow hover:shadow-md ${
        leader ? 'border-blue-300/80 shadow-[0_2px_10px_-4px_rgba(37,99,235,0.35)]' : 'border-slate-200'
      }`}
      style={{ borderLeft: '3px solid var(--accent, #2563eb)' }}
    >
      <span
        className={`avatar ${leader ? 'avatar-leader' : ''}`}
        style={{ '--c': getStaffTypeColor(m.staffType), width: 30, height: 30, fontSize: 12 } as CSSProperties}
        aria-hidden="true"
      >
        {getThaiInitial(m.name)}
      </span>
      <span className="min-w-0 flex-1">
        {leader && (
          <span className="mb-0.5 flex items-center gap-1 text-[10.5px] font-heading font-semibold text-blue-700">
            <Crown className="w-3 h-3" aria-hidden="true" />
            {leader}
          </span>
        )}
        <span className="block text-[12.5px] font-semibold leading-snug text-slate-900">{m.name}</span>
        <span className="block text-[11px] leading-snug text-slate-500">{m.role || 'ไม่ระบุตำแหน่ง'}</span>
        {offsite && (
          <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-amber-700">
            <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{offsite}</span>
          </span>
        )}
      </span>
      <span
        className="w-2 h-2 rounded-full shrink-0 self-start mt-1"
        style={{ backgroundColor: getStaffTypeColor(m.staffType) }}
        title={m.staffType || 'ไม่ระบุประเภท'}
        aria-hidden="true"
      />
    </button>
  );
}

/** กล่องบุคคลเรียงต่อกันเป็นสายลงมาด้านล่างโหนดหัว */
function Chain({
  members,
  leadersOnly,
  onOpen,
  limit,
}: {
  members: StaffMember[];
  leadersOnly: boolean;
  onOpen: (m: StaffMember) => void;
  /** จำกัดจำนวนกล่องที่วาด (ใช้กับรายชื่อรอจัดสรรที่อาจมีเป็นร้อยคน) */
  limit?: number;
}) {
  if (members.length === 0) return null;
  const sorted = byRank(members);
  let shown = leadersOnly ? sorted.filter((m) => m.leadershipRole) : sorted;
  if (limit && shown.length > limit) shown = shown.slice(0, limit);
  const hidden = members.length - shown.length;
  return (
    <>
      <span className="otree-down" aria-hidden="true" />
      <div className="otree-chain">
        {shown.map((m) => (
          <PersonNode key={m.id} m={m} onOpen={onOpen} />
        ))}
        {hidden > 0 && (
          <div className="otree-person w-[228px] rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-center text-[11.5px] text-slate-500">
            และอีก {hidden} คน{limit ? ' · ดูทั้งหมดในบอร์ด' : ''}
          </div>
        )}
      </div>
    </>
  );
}

export function FlowchartView({
  divisions,
  staff,
  onOpenDivision,
  onOpenPending,
  onOpenStaff,
  onNotify,
}: FlowchartViewProps) {
  const [leadersOnly, setLeadersOnly] = useState(false);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>('ALL');
  const [zoom, setZoom] = useState(1);

  // ตั้งค่าหน้ากระดาษสำหรับพิมพ์ / บันทึก PDF และส่งออกภาพ PNG
  const [showPrintPanel, setShowPrintPanel] = useState(false);
  const [paperPreset, setPaperPreset] = useState<PaperPresetKey>('a4-landscape');
  const [printFitMode, setPrintFitMode] = useState<PrintFitMode>('fit-page');
  const [printScale, setPrintScale] = useState(1);
  const [isExportingPng, setIsExportingPng] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const regular = useMemo(() => divisions.filter((d) => !d.isPool), [divisions]);
  const pool = staff.filter((s) => s.divisionId === 'unassigned');
  const assignedCount = staff.length - pool.length;

  useEffect(() => {
    if (selectedDivisionId !== 'ALL' && !regular.some((d) => d.id === selectedDivisionId)) {
      setSelectedDivisionId('ALL');
    }
  }, [regular, selectedDivisionId]);

  const rows = useMemo(
    () =>
      regular.map((div) => {
        const members = staff.filter((s) => s.divisionId === div.id);
        const sections = div.sections || [];
        const sectionIds = new Set(sections.map((s) => s.id));
        const directAll =
          sections.length > 0 ? members.filter((m) => !m.sectionId || !sectionIds.has(m.sectionId)) : [];
        const directHeads = directAll.filter((m) => m.leadershipRole === 'หัวหน้ากลุ่ม');
        const directOthers = directAll.filter((m) => m.leadershipRole !== 'หัวหน้ากลุ่ม');
        return {
          div,
          members,
          sections: sections.map((sec) => ({
            sec,
            members: members.filter((m) => m.sectionId === sec.id),
          })),
          directHeads,
          directOthers,
        };
      }),
    [regular, staff]
  );

  const isSingleDivision = selectedDivisionId !== 'ALL';
  const focusedRow = isSingleDivision ? rows.find((r) => r.div.id === selectedDivisionId) : undefined;
  const visibleRows = isSingleDivision
    ? focusedRow
      ? [focusedRow]
      : []
    : hideEmpty
      ? rows.filter((r) => r.members.length > 0)
      : rows;
  const emptyCount = rows.filter((r) => r.members.length === 0).length;
  const showPendingBranch = !isSingleDivision && pool.length > 0;

  /** วัดขนาดจริงของผัง (100%) แล้วคำนวณอัตราย่อให้พอดีกระดาษที่เลือก */
  const measurePrintScale = useCallback(() => {
    const content = contentRef.current;
    if (!content) return 1;
    const prev = content.style.zoom;
    content.style.zoom = '1';
    const naturalW = content.scrollWidth;
    const naturalH = content.scrollHeight;
    content.style.zoom = prev;
    if (naturalW <= 0 || naturalH <= 0) return 1;
    const preset = PAPER_PRESETS[paperPreset];
    const scaleW = preset.maxW / naturalW;
    const scaleH = preset.maxH / naturalH;
    const raw = printFitMode === 'fit-page' ? Math.min(1, scaleW, scaleH) : Math.min(1, scaleW);
    const clamped = Math.max(0.15, Math.min(1, Math.floor(raw * 1000) / 1000));
    setPrintScale(clamped);
    return clamped;
  }, [paperPreset, printFitMode]);

  /** ย่อผังให้พอดีความกว้างของจอ โดยวัดตอนขนาดจริง (100%) */
  const fitToWidth = (minZoom: number = MIN_ZOOM) => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    if (!canvas || !content) return;
    const prev = content.style.zoom;
    content.style.zoom = '1';
    const natural = content.scrollWidth;
    content.style.zoom = prev;
    if (natural > 0) setZoom(clampZoom(Math.max(minZoom, Math.min(1, canvas.clientWidth / natural))));
    window.setTimeout(() => {
      const root = rootRef.current;
      if (!root) return;
      const c = canvas.getBoundingClientRect();
      const r = root.getBoundingClientRect();
      canvas.scrollLeft += r.left + r.width / 2 - (c.left + c.width / 2);
      canvas.scrollTop = 0;
    }, 60);
  };

  useEffect(() => {
    const t = window.setTimeout(() => {
      fitToWidth(isSingleDivision ? 0.75 : 0.65);
      measurePrintScale();
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hideEmpty, selectedDivisionId, leadersOnly, regular.length, pool.length > 0]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      measurePrintScale();
    }, 0);
    return () => window.clearTimeout(t);
  }, [measurePrintScale]);

  useEffect(() => {
    const onBeforePrint = () => {
      measurePrintScale();
    };
    window.addEventListener('beforeprint', onBeforePrint);
    return () => window.removeEventListener('beforeprint', onBeforePrint);
  }, [measurePrintScale]);

  const handlePrintPdf = () => {
    measurePrintScale();
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const handleExportPng = async () => {
    if (isExportingPng || staff.length === 0) return;
    setIsExportingPng(true);
    try {
      // รอให้ฟอนต์ภาษาไทยพร้อมและให้หัวข้อสำหรับภาพเรนเดอร์ครบก่อนจับภาพ
      if ('fonts' in document) {
        await document.fonts.ready;
      }
      await new Promise<void>((resolve) =>
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()))
      );

      const content = contentRef.current;
      if (!content) throw new Error('ไม่พบพื้นที่แผนผังสำหรับสร้างภาพ');

      const prevZoom = content.style.zoom;
      content.style.zoom = '1';
      const naturalW = Math.ceil(content.scrollWidth);
      const naturalH = Math.ceil(content.scrollHeight);
      content.style.zoom = prevZoom;

      if (naturalW <= 0 || naturalH <= 0) {
        throw new Error('ไม่สามารถวัดขนาดแผนผังได้');
      }

      // คงความคมชัดระดับ 2x แต่จำกัดไม่ให้เกินขีดจำกัด Canvas ของเบราว์เซอร์
      const maxSide = Math.max(naturalW, naturalH);
      const sideScale = maxSide > 4500 ? 9000 / maxSide : 2;
      const areaScale = Math.sqrt(36_000_000 / (naturalW * naturalH));
      const pixelRatio = Math.max(1, Math.min(2, Math.floor(Math.min(sideScale, areaScale) * 10) / 10));

      const isDark = document.documentElement.classList.contains('dark');
      const backgroundColor = isDark ? '#0f172a' : '#ffffff';

      const captureOptions = {
        cacheBust: true,
        backgroundColor,
        width: naturalW,
        height: naturalH,
        pixelRatio,
        style: {
          zoom: '1',
          margin: '0',
          transform: 'none',
        },
      };

      let dataUrl: string;
      try {
        dataUrl = await toPng(content, captureOptions);
      } catch {
        // กรณีเบราว์เซอร์บางรุ่นบล็อกการอ่านฟอนต์ข้ามโดเมน ให้สร้างภาพต่อโดยไม่สะดุด
        dataUrl = await toPng(content, { ...captureOptions, skipFonts: true });
      }

      const dateStamp = new Date().toISOString().slice(0, 10);
      const scopePart =
        isSingleDivision && focusedRow ? `_กลุ่มงาน${focusedRow.div.num}` : '_ทั้งหน่วยงาน';
      const leaderPart = leadersOnly ? '_เฉพาะหัวหน้า' : '';
      const link = document.createElement('a');
      link.download = `ผังโครงสร้าง${scopePart}${leaderPart}_${dateStamp}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      onNotify?.('บันทึกภาพแผนผัง (PNG) ความละเอียดสูงเรียบร้อยแล้ว', 'success');
    } catch {
      onNotify?.('ไม่สามารถสร้างภาพ PNG ได้ กรุณาลองใหม่อีกครั้ง', 'danger');
    } finally {
      setIsExportingPng(false);
    }
  };

  const preset = PAPER_PRESETS[paperPreset];
  const today = formatThaiDate();
  const printTitle =
    isSingleDivision && focusedRow
      ? `ผังโครงสร้างกลุ่มงานที่ ${focusedRow.div.num}: ${focusedRow.div.name}`
      : 'ผังโครงสร้างกลุ่มงานและบุคลากร';
  const printSubtitle =
    isSingleDivision && focusedRow
      ? `ข้อมูล ณ วันที่ ${today} · รวม ${focusedRow.members.length} คน${
          focusedRow.sections.length > 0 ? ` · ${focusedRow.sections.length} ฝ่ายย่อย` : ''
        }${leadersOnly ? ' · แสดงเฉพาะหัวหน้า' : ''}`
      : `ข้อมูล ณ วันที่ ${today} · บุคลากรทั้งหมด ${staff.length} คน · ${visibleRows.length} กลุ่มงาน${
          leadersOnly ? ' · แสดงเฉพาะหัวหน้า' : ''
        }`;

  const printCss = `@media print {
    @page {
      size: ${preset.cssSize};
      margin: 8mm;
    }
    .flow-print-area {
      overflow: visible !important;
      max-height: none !important;
      min-height: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      background: #ffffff !important;
      background-image: none !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .flow-print-tree {
      zoom: ${printScale} !important;
      padding: 10px 6px 4px !important;
    }
  }`;

  const iconBtn =
    'inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200/90 bg-white text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition-colors disabled:opacity-40';
  const pill = (active: boolean) =>
    `inline-flex items-center gap-1.5 font-heading px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
      active
        ? 'bg-blue-700 border-blue-700 text-white'
        : 'bg-white border-slate-200/90 text-slate-600 hover:text-slate-900 hover:bg-slate-50'
    }`;

  const divisionCard = (row: (typeof rows)[number]) => {
    const { div, members, sections } = row;
    return (
      <button
        type="button"
        onClick={() => onOpenDivision(div.id)}
        title="เปิดกลุ่มงานนี้ในบอร์ดจัดสรร"
        className={`otree-card w-[232px] rounded-2xl border bg-white overflow-hidden text-left card-lift shadow-[0_2px_4px_rgba(15,23,42,0.05),0_12px_24px_-14px_rgba(15,23,42,0.22)] ${
          members.length > 0 ? 'border-slate-200' : 'border-dashed border-slate-300'
        }`}
      >
        <span className="flow-section-bar block" />
        <span className="division-head flex items-start gap-2.5 px-3 py-2.5">
          <span
            className={`division-badge ${members.length > 0 ? 'division-badge-filled' : 'division-badge-soft'}`}
            style={{ width: 34, height: 34, fontSize: 13 }}
          >
            {div.num.padStart(2, '0')}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-heading text-[12.5px] font-bold leading-snug text-slate-900">{div.name}</span>
            <span className="mt-0.5 block text-[11.5px] tabular-nums">
              <span className="font-heading font-semibold text-blue-700">{members.length} คน</span>
              {sections.length > 0 && <span className="text-slate-500"> · {sections.length} ฝ่ายย่อย</span>}
            </span>
          </span>
        </span>
      </button>
    );
  };

  const renderDivisionBranch = (row: (typeof rows)[number]) => {
    const { div, members, sections, directHeads, directOthers } = row;
    const hasSections = sections.length > 0;
    return (
      <div
        key={div.id}
        ref={isSingleDivision ? rootRef : undefined}
        className={isSingleDivision ? 'flex flex-col items-center' : 'otree-node'}
        style={accentStyle(div.num)}
      >
        {divisionCard(row)}

        {hasSections ? (
          <>
            {/* หัวหน้ากลุ่มวางตรงกลางใต้กลุ่มงาน ก่อนแตกแขนงลงฝ่ายย่อย */}
            {directHeads.length > 0 && (
              <>
                <span className="otree-down" aria-hidden="true" />
                <div className="otree-chain">
                  {directHeads.map((m) => (
                    <PersonNode key={m.id} m={m} onOpen={onOpenStaff} />
                  ))}
                </div>
              </>
            )}

            <span className="otree-down" aria-hidden="true" />
            <div className="otree-children">
              {directOthers.length > 0 && (
                <div className="otree-node">
                  <div className="otree-subcard w-[232px] rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-center">
                    <div className="font-heading text-[12px] font-semibold text-slate-700">
                      สังกัดกลุ่มงานโดยตรง
                    </div>
                    <div className="text-[11.5px] text-slate-500 tabular-nums">
                      {directOthers.length} คน
                    </div>
                  </div>
                  <Chain members={directOthers} leadersOnly={leadersOnly} onOpen={onOpenStaff} />
                </div>
              )}
              {sections.map(({ sec, members: secMembers }) => (
                <div key={sec.id} className="otree-node">
                  <div className="otree-subcard w-[232px] rounded-xl border border-slate-200 bg-white overflow-hidden text-center shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
                    <span className="flow-section-bar block" />
                    <div className="px-3 py-2">
                      <div className="font-heading text-[12px] font-semibold leading-snug text-slate-800">
                        {sec.name}
                      </div>
                      <div className="text-[11.5px] text-slate-500 tabular-nums">
                        {secMembers.length} คน
                      </div>
                    </div>
                  </div>
                  <Chain members={secMembers} leadersOnly={leadersOnly} onOpen={onOpenStaff} />
                </div>
              ))}
            </div>
          </>
        ) : (
          <Chain members={members} leadersOnly={leadersOnly} onOpen={onOpenStaff} />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 animate-rise-in print-reset">
      <style>{printCss}</style>

      {/* แถบควบคุม */}
      <div className="no-print bg-white border border-slate-200/85 rounded-2xl px-4 sm:px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/75 flex items-center justify-center shrink-0">
              <Network className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-heading text-[15px] sm:text-base font-bold text-slate-900 leading-tight">
                ผังโครงสร้างกลุ่มงานและบุคลากร
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                สร้างจากข้อมูลล่าสุดอัตโนมัติ · คลิกกลุ่มงานเพื่อเปิดในบอร์ด คลิกชื่อคนเพื่อแก้ไขข้อมูล
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* เลือกแสดงทุกกลุ่ม หรือโฟกัสเฉพาะ 1 กลุ่ม (ช่วยให้พิมพ์ลง A4 อ่านชัดมาก) */}
            <select
              value={selectedDivisionId}
              onChange={(e) => setSelectedDivisionId(e.target.value)}
              aria-label="เลือกกลุ่มงานที่แสดงในแผนผัง"
              className="max-w-[240px] px-3 py-1.5 rounded-xl border border-slate-200/90 bg-slate-50/75 hover:bg-white focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 text-xs font-medium text-slate-800 transition-colors"
            >
              <option value="ALL">ทุกกลุ่มงาน ({regular.length} กลุ่ม)</option>
              {regular.map((div) => (
                <option key={div.id} value={div.id}>
                  {formatDivisionOptionLabel(div, true)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setLeadersOnly((v) => !v)}
              className={pill(leadersOnly)}
              aria-pressed={leadersOnly}
            >
              {leadersOnly ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {leadersOnly ? 'แสดงทุกคน' : 'เฉพาะหัวหน้า'}
            </button>

            {!isSingleDivision && emptyCount > 0 && (
              <button
                type="button"
                onClick={() => setHideEmpty((v) => !v)}
                className={pill(hideEmpty)}
                aria-pressed={hideEmpty}
              >
                {hideEmpty ? `แสดงกลุ่มงานว่าง (${emptyCount})` : 'ซ่อนกลุ่มงานว่าง'}
              </button>
            )}

            <div className="inline-flex items-center gap-1" role="group" aria-label="ย่อขยายผัง">
              <button
                type="button"
                className={iconBtn}
                onClick={() => setZoom((z) => clampZoom(z - 0.1))}
                disabled={zoom <= MIN_ZOOM}
                aria-label="ย่อ"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="w-11 text-center text-xs font-heading font-semibold text-slate-700 tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                className={iconBtn}
                onClick={() => setZoom((z) => clampZoom(z + 0.1))}
                disabled={zoom >= MAX_ZOOM}
                aria-label="ขยาย"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                className={iconBtn}
                onClick={() => fitToWidth(MIN_ZOOM)}
                aria-label="พอดีจอ"
                title="ย่อให้เห็นทั้งผังในความกว้างจอ"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleExportPng()}
              disabled={isExportingPng || staff.length === 0}
              title="ดาวน์โหลดแผนผังเป็นภาพ PNG ความละเอียดสูงสำหรับวางในสไลด์หรือส่งไลน์"
              className="inline-flex items-center gap-1.5 font-heading px-3.5 py-1.5 rounded-xl text-xs font-medium bg-emerald-50/90 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {isExportingPng ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImageDown className="w-3.5 h-3.5" />
              )}
              <span>{isExportingPng ? 'กำลังสร้างภาพ...' : 'บันทึกภาพ PNG'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                measurePrintScale();
                setShowPrintPanel((v) => !v);
              }}
              aria-expanded={showPrintPanel}
              className="inline-flex items-center gap-1.5 font-heading px-3.5 py-1.5 rounded-xl text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white shadow-[0_1px_2px_rgba(29,78,216,0.28)] transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>พิมพ์ / บันทึก PDF</span>
            </button>
          </div>
        </div>

        {/* แผงตั้งค่าหน้ากระดาษก่อนพิมพ์ / บันทึกเป็น PDF */}
        {showPrintPanel && (
          <div className="pt-3 border-t border-slate-200/80 space-y-2.5 animate-rise-in">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-heading text-xs font-semibold text-slate-600 mr-1">
                    ขนาดกระดาษ:
                  </span>
                  {(Object.keys(PAPER_PRESETS) as PaperPresetKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPaperPreset(key)}
                      aria-pressed={paperPreset === key}
                      className={pill(paperPreset === key)}
                    >
                      {PAPER_PRESETS[key].label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-heading text-xs font-semibold text-slate-600 mr-1">
                    การปรับขนาด:
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrintFitMode('fit-page')}
                    aria-pressed={printFitMode === 'fit-page'}
                    className={pill(printFitMode === 'fit-page')}
                  >
                    ย่อพอดี 1 หน้า
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintFitMode('fit-width')}
                    aria-pressed={printFitMode === 'fit-width'}
                    className={pill(printFitMode === 'fit-width')}
                  >
                    พอดีความกว้าง (ต่อหน้าด้านล่างได้)
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  สเกลพิมพ์อัตโนมัติ{' '}
                  <strong className="font-heading font-semibold text-slate-900">
                    {Math.round(printScale * 100)}%
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 font-heading px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>สั่งพิมพ์ / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintPanel(false)}
                  aria-label="ปิดแถบตั้งค่าการพิมพ์"
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {printScale < 0.45 ? (
              <div className="rounded-xl bg-amber-50/90 border border-amber-200/85 px-3 py-2 flex items-start gap-2 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  ผังทั้งหน่วยงานมีขนาดกว้างมาก (ระบบจะย่อเหลือ{' '}
                  <strong className="font-semibold">{Math.round(printScale * 100)}%</strong> เพื่อให้พอดี{' '}
                  {preset.shortLabel}) — หากต้องการให้ตัวหนังสือใหญ่และอ่านชัด แนะนำเลือก{' '}
                  <strong className="font-semibold">A3 แนวนอน</strong>, กด{' '}
                  <strong className="font-semibold">เฉพาะหัวหน้า</strong> หรือเลือก{' '}
                  <strong className="font-semibold">พิมพ์ทีละกลุ่มงาน</strong> จากช่องด้านบนครับ
                </span>
              </div>
            ) : (
              <p className="text-[11.5px] text-slate-500">
                ระบบจะย่อแผนผังอัตโนมัติให้พอดีกระดาษ {preset.shortLabel} ({Math.round(printScale * 100)}%) โดยไม่ตกขอบ —
                เมื่อหน้าต่างพิมพ์เปิดขึ้น ให้เลือกเครื่องพิมพ์เป็น <strong>บันทึกเป็น PDF (Save as PDF)</strong> และติ๊กเปิด <strong>กราฟิกพื้นหลัง (Background graphics)</strong> เพื่อให้สีครบถ้วน
              </p>
            )}
          </div>
        )}
      </div>

      {/* คำอธิบายสัญลักษณ์ (หน้าจอ) */}
      <div className="no-print flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-slate-500">
        {Object.entries(STAFF_TYPE_COLORS).map(([type, color]) => (
          <span key={type} className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
            {type}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <Crown className="w-3 h-3 text-blue-600" aria-hidden="true" /> หัวหน้ากลุ่ม / หัวหน้าฝ่าย
        </span>
      </div>

      {/* หัวเอกสารและคำอธิบายสัญลักษณ์ (แสดงเฉพาะตอนพิมพ์ / PDF) */}
      <div className="hidden print:block pb-2 mb-1 border-b border-slate-300">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h1 className="font-heading text-base font-bold text-slate-900">{printTitle}</h1>
            <p className="text-[11px] text-slate-600 mt-0.5">{printSubtitle}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[10px] text-slate-600">
            {Object.entries(STAFF_TYPE_COLORS).map(([type, color]) => (
              <span key={type} className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                {type}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ผืนผ้าใบ */}
      <div
        ref={canvasRef}
        className="flow-canvas flow-print-area bg-white border border-slate-200/85 rounded-2xl overflow-auto subtle-scrollbar shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-14px_rgba(15,23,42,0.08)] max-h-[calc(100vh-15rem)] min-h-[420px]"
      >
        <div ref={contentRef} className="otree flow-print-tree p-6 sm:p-10 w-max mx-auto" style={{ zoom }}>
          {/* หัวเรื่องและคำอธิบายสัญลักษณ์ที่ฝังในไฟล์ภาพ PNG อัตโนมัติขณะส่งออก */}
          {isExportingPng && (
            <div className="mb-7 pb-4 border-b border-slate-200 text-center">
              <div className="font-heading text-xl font-bold text-slate-900">{printTitle}</div>
              <div className="mt-1 text-xs text-slate-500">{printSubtitle}</div>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-600">
                {Object.entries(STAFF_TYPE_COLORS).map(([type, color]) => (
                  <span key={type} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    {type}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  หัวหน้ากลุ่ม / หัวหน้าฝ่าย
                </span>
              </div>
            </div>
          )}

          {staff.length === 0 ? (
            <div className="py-16 px-10 text-center text-sm text-slate-500">ยังไม่มีรายชื่อในระบบ</div>
          ) : isSingleDivision && focusedRow ? (
            <div className="flex flex-col items-center">{renderDivisionBranch(focusedRow)}</div>
          ) : (
            <div className="flex flex-col items-center">
              {/* ราก */}
              <div ref={rootRef} className="flow-root-node w-[300px] px-6 py-4 text-center">
                <div className="flex items-center justify-center gap-2 text-xs font-heading font-medium flow-root-muted">
                  <Users className="w-4 h-4" aria-hidden="true" /> บุคลากรทั้งหมด
                </div>
                <div className="mt-1 flex items-baseline justify-center gap-1.5 tabular-nums">
                  <span className="font-heading text-4xl font-bold tracking-tight">{staff.length}</span>
                  <span className="text-sm flow-root-muted">คน</span>
                </div>
                <div className="mt-1.5 text-xs flow-root-muted">
                  จัดสรรแล้ว {assignedCount} · รอจัดสรร {pool.length} · {regular.length} กลุ่มงาน
                </div>
              </div>

              <span className="otree-down" aria-hidden="true" />

              <div className="otree-children">
                {visibleRows.map((row) => renderDivisionBranch(row))}

                {showPendingBranch && (
                  <div className="otree-node" style={{ '--accent': '#d97706' } as CSSProperties}>
                    <button
                      type="button"
                      onClick={onOpenPending}
                      title="เปิดรายชื่อรอจัดสรรในบอร์ด"
                      className="otree-card w-[232px] rounded-2xl border-2 border-dashed border-amber-400/80 bg-amber-50/60 px-3 py-2.5 text-left flex items-center gap-2.5 card-lift"
                    >
                      <span className="w-[34px] h-[34px] rounded-xl bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                        <Hourglass className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span>
                        <span className="block font-heading text-[12.5px] font-bold text-slate-900">
                          รายชื่อรอจัดสรร
                        </span>
                        <span className="block text-[11.5px] font-heading font-semibold text-amber-700 tabular-nums">
                          {pool.length} คน
                        </span>
                      </span>
                    </button>
                    <Chain members={pool} leadersOnly={false} onOpen={onOpenStaff} limit={6} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
