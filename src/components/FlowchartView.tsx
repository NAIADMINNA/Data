import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  Eye,
  EyeOff,
  Hourglass,
  MapPin,
  Maximize2,
  Network,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getLeadershipRank,
  getStaffTypeColor,
  getThaiInitial,
  STAFF_TYPE_COLORS,
} from '../constants/divisions';
import { Division, StaffMember } from '../types';
import { accentStyle } from './BoardView';

interface FlowchartViewProps {
  divisions: Division[];
  staff: StaffMember[];
  onOpenDivision: (divisionId: string) => void;
  onOpenPending: () => void;
  onOpenStaff: (member: StaffMember) => void;
}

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
}: FlowchartViewProps) {
  const [leadersOnly, setLeadersOnly] = useState(false);
  const [hideEmpty, setHideEmpty] = useState(false);
  const [zoom, setZoom] = useState(1);
  const canvasRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const regular = useMemo(() => divisions.filter((d) => !d.isPool), [divisions]);
  const pool = staff.filter((s) => s.divisionId === 'unassigned');
  const assignedCount = staff.length - pool.length;

  const rows = useMemo(
    () =>
      regular.map((div) => {
        const members = staff.filter((s) => s.divisionId === div.id);
        const sections = div.sections || [];
        const sectionIds = new Set(sections.map((s) => s.id));
        return {
          div,
          members,
          sections: sections.map((sec) => ({ sec, members: members.filter((m) => m.sectionId === sec.id) })),
          direct: sections.length > 0 ? members.filter((m) => !m.sectionId || !sectionIds.has(m.sectionId)) : [],
        };
      }),
    [regular, staff]
  );

  const visibleRows = hideEmpty ? rows.filter((r) => r.members.length > 0) : rows;
  const emptyCount = rows.filter((r) => r.members.length === 0).length;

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
    // รอให้ zoom ใหม่มีผลก่อน แล้วเลื่อนให้โหนดรากอยู่กลางจอ
    window.setTimeout(() => {
      const root = rootRef.current;
      if (!root) return;
      const c = canvas.getBoundingClientRect();
      const r = root.getBoundingClientRect();
      canvas.scrollLeft += r.left + r.width / 2 - (c.left + c.width / 2);
      canvas.scrollTop = 0;
    }, 60);
  };

  // เปิดหน้าครั้งแรก: ย่อให้เห็นภาพรวมแต่ยังอ่านออก (ไม่ต่ำกว่า 65%) แล้วจัดโหนดรากไว้กลางจอ
  useEffect(() => {
    const t = window.setTimeout(() => fitToWidth(0.65), 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hideEmpty, regular.length, pool.length > 0]);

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

  return (
    <div className="space-y-4 animate-rise-in">
      {/* แถบควบคุม */}
      <div className="no-print bg-white border border-slate-200/85 rounded-2xl px-4 sm:px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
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
          <button type="button" onClick={() => setLeadersOnly((v) => !v)} className={pill(leadersOnly)} aria-pressed={leadersOnly}>
            {leadersOnly ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {leadersOnly ? 'แสดงทุกคน' : 'เฉพาะหัวหน้า'}
          </button>
          {emptyCount > 0 && (
            <button type="button" onClick={() => setHideEmpty((v) => !v)} className={pill(hideEmpty)} aria-pressed={hideEmpty}>
              {hideEmpty ? `แสดงกลุ่มงานว่าง (${emptyCount})` : 'ซ่อนกลุ่มงานว่าง'}
            </button>
          )}
          <div className="inline-flex items-center gap-1" role="group" aria-label="ย่อขยายผัง">
            <button type="button" className={iconBtn} onClick={() => setZoom((z) => clampZoom(z - 0.1))} disabled={zoom <= MIN_ZOOM} aria-label="ย่อ">
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="w-11 text-center text-xs font-heading font-semibold text-slate-700 tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button type="button" className={iconBtn} onClick={() => setZoom((z) => clampZoom(z + 0.1))} disabled={zoom >= MAX_ZOOM} aria-label="ขยาย">
              <ZoomIn className="w-4 h-4" />
            </button>
            <button type="button" className={iconBtn} onClick={() => fitToWidth(MIN_ZOOM)} aria-label="พอดีจอ" title="ย่อให้เห็นทั้งผังในความกว้างจอ">
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* คำอธิบายสัญลักษณ์ */}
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

      {/* ผืนผ้าใบ */}
      <div
        ref={canvasRef}
        className="flow-canvas bg-white border border-slate-200/85 rounded-2xl overflow-auto subtle-scrollbar shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-14px_rgba(15,23,42,0.08)] max-h-[calc(100vh-15rem)] min-h-[420px]"
      >
        <div ref={contentRef} className="otree p-6 sm:p-10 w-max mx-auto" style={{ zoom }}>
          {staff.length === 0 ? (
            <div className="py-16 px-10 text-center text-sm text-slate-500">ยังไม่มีรายชื่อในระบบ</div>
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
                {visibleRows.map((row) => {
                  const { div, members, sections, direct } = row;
                  const hasSections = sections.length > 0;
                  return (
                    <div key={div.id} className="otree-node" style={accentStyle(div.num)}>
                      {divisionCard(row)}

                      {hasSections ? (
                        <>
                          <span className="otree-down" aria-hidden="true" />
                          <div className="otree-children">
                            {direct.length > 0 && (
                              <div className="otree-node">
                                <div className="otree-subcard w-[232px] rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-center">
                                  <div className="font-heading text-[12px] font-semibold text-slate-700">สังกัดกลุ่มงานโดยตรง</div>
                                  <div className="text-[11.5px] text-slate-500 tabular-nums">{direct.length} คน</div>
                                </div>
                                <Chain members={direct} leadersOnly={leadersOnly} onOpen={onOpenStaff} />
                              </div>
                            )}
                            {sections.map(({ sec, members: secMembers }) => (
                              <div key={sec.id} className="otree-node">
                                <div className="otree-subcard w-[232px] rounded-xl border border-slate-200 bg-white overflow-hidden text-center shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
                                  <span className="flow-section-bar block" />
                                  <div className="px-3 py-2">
                                    <div className="font-heading text-[12px] font-semibold leading-snug text-slate-800">{sec.name}</div>
                                    <div className="text-[11.5px] text-slate-500 tabular-nums">{secMembers.length} คน</div>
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
                })}

                {pool.length > 0 && (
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
                        <span className="block font-heading text-[12.5px] font-bold text-slate-900">รายชื่อรอจัดสรร</span>
                        <span className="block text-[11.5px] font-heading font-semibold text-amber-700 tabular-nums">{pool.length} คน</span>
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
