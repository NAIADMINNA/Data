import { Fragment, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { formatThaiDate, getLeadershipRank, STAFF_TYPE_COLORS } from '../constants/divisions';
import { Division, StaffMember } from '../types';

interface ReportViewProps {
  divisions: Division[];
  staff: StaffMember[];
  onExportCsv: (subset: StaffMember[], suffix: string) => void;
}

interface ReportSettings {
  orgName: string;
  title: string;
  preparedBy: string;
  reviewedBy: string;
}

const SETTINGS_KEY = 'doe_report_settings_v1';
const DEFAULT_SETTINGS: ReportSettings = {
  orgName: '',
  title: 'บัญชีรายชื่อเจ้าหน้าที่ตามกลุ่มงาน',
  preparedBy: '',
  reviewedBy: '',
};

function loadSettings(): ReportSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ReportSettings>;
    return {
      orgName: typeof parsed.orgName === 'string' ? parsed.orgName : '',
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title
          : DEFAULT_SETTINGS.title,
      preparedBy: typeof parsed.preparedBy === 'string' ? parsed.preparedBy : '',
      reviewedBy: typeof parsed.reviewedBy === 'string' ? parsed.reviewedBy : '',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function sortMembers(list: StaffMember[]): StaffMember[] {
  return list
    .map((m, i) => ({ m, i }))
    .sort(
      (a, b) =>
        getLeadershipRank(a.m.leadershipRole) - getLeadershipRank(b.m.leadershipRole) ||
        a.i - b.i
    )
    .map((x) => x.m);
}

function ToggleRow({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="w-full flex items-center justify-between gap-3 py-1 cursor-pointer select-none text-[13.5px] text-slate-700 hover:text-slate-900 transition-colors">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
          checked ? 'bg-blue-700' : 'bg-slate-300'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-4' : ''
          }`}
        />
      </button>
    </label>
  );
}

export function ReportView({ divisions, staff, onExportCsv }: ReportViewProps) {
  const [settings, setSettings] = useState<ReportSettings>(loadSettings);
  const [scope, setScope] = useState<string>('ALL');
  const [includeSummary, setIncludeSummary] = useState(true);
  const [includePending, setIncludePending] = useState(true);
  const [pagePerDivision, setPagePerDivision] = useState(false);
  const [showSignature, setShowSignature] = useState(true);
  const [groupBySection, setGroupBySection] = useState(true);
  const [reportType, setReportType] = useState<'full' | 'summary'>('full');
  const isSummary = reportType === 'summary';

  // ย่อกระดาษ A4 ให้พอดีความกว้างหน้าจอ (ตอนพิมพ์จะกลับเป็นขนาดจริง 100%)
  const previewRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const a4Px = (210 / 25.4) * 96;
    const observer = new ResizeObserver(([entry]) => {
      const available = Math.max(260, entry.contentRect.width - 12);
      setZoom(Math.min(1, available / a4Px));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  const regular = useMemo(() => divisions.filter((d) => !d.isPool), [divisions]);
  const pool = divisions.find((d) => d.isPool);

  // ถ้ากลุ่มงานที่เลือกไว้ถูกลบไป ให้กลับไปแสดงทั้งหมด
  useEffect(() => {
    if (scope !== 'ALL' && !divisions.some((d) => d.id === scope)) setScope('ALL');
  }, [divisions, scope]);

  const isSingle = !isSummary && scope !== 'ALL';
  const singleDiv = isSingle ? divisions.find((d) => d.id === scope) : undefined;

  const sections = useMemo(() => {
    const list = isSingle ? (singleDiv ? [singleDiv] : []) : regular;
    return list.map((div) => ({
      div,
      members: sortMembers(staff.filter((s) => s.divisionId === div.id)),
    }));
  }, [isSingle, singleDiv, regular, staff]);

  const pendingMembers = useMemo(
    () => (pool ? staff.filter((s) => s.divisionId === pool.id) : []),
    [pool, staff]
  );

  const showPoolSection = !isSingle && includePending && pendingMembers.length > 0;
  const scopedStaff = isSingle
    ? staff.filter((s) => s.divisionId === scope)
    : staff.filter((s) => (includePending ? true : s.divisionId !== pool?.id));
  const reportStaffCount = sections.reduce((n, s) => n + s.members.length, 0);
  const totalDisplayedCount = isSingle ? reportStaffCount : scopedStaff.length;
  const today = formatThaiDate();

  const typeOf = (m: StaffMember) => (m.staffType || '').trim() || 'ไม่ระบุ';
  const known = Object.keys(STAFF_TYPE_COLORS);
  const present = new Set(scopedStaff.map(typeOf));
  const types = [
    ...known.filter((t) => present.has(t)),
    ...Array.from(present).filter((t) => !known.includes(t)),
  ];
  const countType = (list: StaffMember[], t: string) => list.filter((m) => typeOf(m) === t).length;
  const offsiteTotal = sections.reduce(
    (n, s) => n + s.members.filter((m) => (m.workLocation || '').trim()).length,
    0
  );
  const hasSections = regular.some((d) => (d.sections || []).length > 0);
  const totalSubSections = regular.reduce((n, d) => n + (d.sections?.length || 0), 0);

  const setField = (key: keyof ReportSettings, value: string) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const inputCls =
    'w-full px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50/75 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 text-sm text-slate-900 placeholder:text-slate-400 transition-colors';

  const renderDivisionTitle = (div: Division, count: number) => {
    const subCount = (div.sections || []).length;
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '7px', minWidth: 0 }}>
          {!div.isPool && (
            <span
              style={{
                display: 'inline-block',
                minWidth: '22px',
                padding: '1px 5px',
                borderRadius: '4px',
                background: '#1e3a8a',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 600,
                textAlign: 'center',
                lineHeight: 1.35,
                flexShrink: 0,
              }}
            >
              {div.num.padStart(2, '0')}
            </span>
          )}
          <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '13.5px' }}>
            {div.isPool ? 'รายชื่อรอจัดสรร (ยังไม่ระบุกลุ่มงาน)' : div.name}
          </span>
        </div>
        <span
          style={{
            fontWeight: 500,
            color: '#475569',
            fontSize: '11.5px',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {subCount > 0 ? `${subCount} ฝ่ายย่อย · ` : ''}
          รวม {count} คน
        </span>
      </div>
    );
  };

  const renderMemberRows = (members: StaffMember[], isHeadGroup = false) => {
    if (members.length === 0) {
      return (
        <tr>
          <td
            colSpan={4}
            style={{ textAlign: 'center', color: '#94a3b8', fontStyle: 'italic', padding: '8px' }}
          >
            ยังไม่มีผู้สังกัด
          </td>
        </tr>
      );
    }
    return members.map((m, i) => {
      const roleTag = m.leadershipRole || '';
      const place = (m.workLocation || '').trim();
      const placeText = place
        ? /^(ปฏิบัติงาน|ช่วย)/.test(place)
          ? place
          : `ปฏิบัติงานที่ ${place}`
        : '';
      const rowClass =
        isHeadGroup || roleTag === 'หัวหน้ากลุ่ม'
          ? 'report-row-head'
          : i % 2 === 1
            ? 'report-row-alt'
            : undefined;

      return (
        <tr key={m.id} className={rowClass}>
          <td style={{ textAlign: 'center', color: '#475569' }}>{i + 1}</td>
          <td>
            <div style={{ fontWeight: roleTag ? 600 : 400, color: '#0f172a' }}>{m.name}</div>
            {(roleTag || placeText) && (
              <div style={{ fontSize: '11px', marginTop: '1px', lineHeight: 1.35 }}>
                {roleTag && (
                  <span
                    style={{
                      color: roleTag === 'หัวหน้ากลุ่ม' ? '#1e3a8a' : '#4338ca',
                      fontWeight: 600,
                    }}
                  >
                    {roleTag}
                  </span>
                )}
                {roleTag && placeText && (
                  <span style={{ color: '#94a3b8', margin: '0 4px' }}>·</span>
                )}
                {placeText && <span style={{ color: '#92400e' }}>{placeText}</span>}
              </div>
            )}
          </td>
          <td style={{ color: '#1e293b' }}>{m.role || '-'}</td>
          <td style={{ color: '#334155' }}>{m.staffType || '-'}</td>
        </tr>
      );
    });
  };

  const renderRosterTable = (body: ReactNode, heading: ReactNode) => (
    <table>
      <colgroup>
        <col style={{ width: '46px' }} />
        <col style={{ width: '36%' }} />
        <col style={{ width: '36%' }} />
        <col style={{ width: 'auto' }} />
      </colgroup>
      <thead>
        <tr>
          <th colSpan={4} className="report-table-title">
            {heading}
          </th>
        </tr>
        <tr>
          <th style={{ textAlign: 'center' }}>ลำดับ</th>
          <th>ชื่อ-สกุล</th>
          <th>ตำแหน่ง</th>
          <th>ประเภท</th>
        </tr>
      </thead>
      <tbody>{body}</tbody>
    </table>
  );

  const renderDivision = (div: Division, members: StaffMember[]) => {
    const heading = renderDivisionTitle(div, members.length);
    const list = div.sections || [];
    if (!groupBySection || list.length === 0) {
      return renderRosterTable(renderMemberRows(members), heading);
    }
    const ids = new Set(list.map((x) => x.id));
    const loose = members.filter((m) => !m.sectionId || !ids.has(m.sectionId));
    const looseHeads = loose.filter((m) => m.leadershipRole === 'หัวหน้ากลุ่ม');
    const looseOthers = loose.filter((m) => m.leadershipRole !== 'หัวหน้ากลุ่ม');
    const subGroups = [
      ...(looseOthers.length ? [{ id: '__loose__', name: 'ไม่ระบุฝ่าย', members: looseOthers }] : []),
      ...list.map((x) => ({
        id: x.id,
        name: x.name,
        members: members.filter((m) => m.sectionId === x.id),
      })),
    ];

    return renderRosterTable(
      <>
        {looseHeads.length > 0 && renderMemberRows(looseHeads, true)}
        {subGroups.map((part) => (
          <Fragment key={part.id}>
            <tr className="report-section-row">
              <td colSpan={4}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <span>{part.name}</span>
                  <span style={{ fontWeight: 400, color: '#475569', fontSize: '11.5px' }}>
                    {part.members.length} คน
                  </span>
                </div>
              </td>
            </tr>
            {renderMemberRows(part.members)}
          </Fragment>
        ))}
      </>,
      heading
    );
  };

  // ข้อมูลสรุปสำหรับแถบตัวเลขและหน้าสรุปผู้บริหาร
  const assignedCount = staff.filter((s) => regular.some((d) => d.id === s.divisionId)).length;
  const assignPercent = staff.length > 0 ? Math.round((assignedCount / staff.length) * 100) : 0;
  const groupNumbers = (test: (members: StaffMember[]) => boolean) =>
    sections
      .filter((s) => test(s.members))
      .map((s) => s.div.num)
      .join(', ');
  const emptyGroups = groupNumbers((m) => m.length === 0);
  const noHeadGroups = groupNumbers((m) => m.length > 0 && !m.some((x) => x.leadershipRole));
  const positions = Array.from(new Set(scopedStaff.map((m) => (m.role || '').trim() || 'ไม่ระบุ')))
    .map((role) => ({
      role,
      members: scopedStaff.filter((m) => ((m.role || '').trim() || 'ไม่ระบุ') === role),
    }))
    .sort((a, b) => b.members.length - a.members.length || a.role.localeCompare(b.role, 'th'));

  // ข้อมูลแถบตัวเลขสรุปหัวเอกสาร (4 ช่องสมดุล)
  const kpiCells = useMemo(() => {
    if (isSingle && singleDiv) {
      const mList = sections[0]?.members || [];
      const headCount = mList.filter((m) => Boolean(m.leadershipRole)).length;
      const singleOffsite = mList.filter((m) => Boolean((m.workLocation || '').trim())).length;
      return [
        { label: 'อัตรากำลังในกลุ่มงาน', value: `${mList.length}`, unit: 'คน', accent: true },
        {
          label: 'ฝ่ายย่อยในสังกัด',
          value: `${(singleDiv.sections || []).length}`,
          unit: 'ฝ่าย',
          accent: false,
        },
        { label: 'หัวหน้ากลุ่ม / ฝ่าย', value: `${headCount}`, unit: 'คน', accent: false },
        { label: 'ปฏิบัติงานที่อื่น', value: `${singleOffsite}`, unit: 'คน', accent: false },
      ];
    }
    return [
      { label: 'อัตรากำลังรวม', value: `${totalDisplayedCount}`, unit: 'คน', accent: true },
      {
        label: 'จัดสรรแล้ว',
        value: `${assignedCount}`,
        unit: `คน (${assignPercent}%)`,
        accent: false,
      },
      {
        label: 'กลุ่มงานในสังกัด',
        value: `${regular.length}`,
        unit: totalSubSections > 0 ? `กลุ่ม · ${totalSubSections} ฝ่าย` : 'กลุ่ม',
        accent: false,
      },
      {
        label: 'ปฏิบัติงานที่อื่น',
        value: `${offsiteTotal}`,
        unit: 'คน',
        accent: false,
      },
    ];
  }, [
    isSingle,
    singleDiv,
    sections,
    totalDisplayedCount,
    assignedCount,
    assignPercent,
    regular.length,
    totalSubSections,
    offsiteTotal,
  ]);

  // หัวกระดาษของหน้า 2 เป็นต้นไป
  const runningHeader = [
    settings.orgName.trim(),
    settings.title.trim() || DEFAULT_SETTINGS.title,
    `ข้อมูล ณ ${today}`,
  ]
    .filter(Boolean)
    .join('  |  ');
  const printCss = `@media print {
    @page { @top-right { content: ${JSON.stringify(runningHeader)}; font: 9px 'Sarabun', sans-serif; color: #64748b; } }
    @page :first { @top-right { content: none; } }
  }`;

  // คำนวณสัดส่วนคอลัมน์ในตารางสรุปให้สมดุลไม่เบียดกัน
  const typeColWidth = types.length <= 4 ? '68px' : types.length <= 6 ? '58px' : '50px';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[21.5rem_minmax(0,1fr)] gap-6 items-start">
      {/* แผงควบคุม (ไม่พิมพ์) */}
      <aside className="no-print xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto subtle-scrollbar bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-14px_rgba(15,23,42,0.08)] overflow-hidden">
        <div
          className="h-[3px] w-full bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-600"
          aria-hidden="true"
        />

        <div className="p-5 space-y-5">
          {/* Header */}
          <div>
            <h1 className="font-heading font-bold text-lg tracking-tight text-slate-900">
              ตั้งค่ารายงานเอกสาร
            </h1>
            <p className="text-xs text-slate-500 mt-1 tabular-nums flex flex-wrap items-center gap-x-1.5">
              <span>{totalDisplayedCount} คน</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span>{isSingle ? '1 กลุ่มงาน' : `${regular.length} กลุ่มงาน`}</span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span>กระดาษ A4</span>
            </p>
          </div>

          {/* Report Mode Switcher */}
          <div
            role="group"
            aria-label="ชนิดรายงาน"
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 border border-slate-200/70"
          >
            {(
              [
                ['full', 'รายชื่อเต็ม'],
                ['summary', 'สรุปผู้บริหาร'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={reportType === value}
                onClick={() => setReportType(value)}
                className={`rounded-lg py-2 font-heading text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  reportType === value
                    ? 'bg-white text-blue-700 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Primary Actions */}
          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 font-heading bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-[0_1px_2px_rgba(29,78,216,0.28)] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์ / บันทึกเป็น PDF</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onExportCsv(
                  scopedStaff,
                  isSingle && singleDiv
                    ? `กลุ่มงาน${singleDiv.isPool ? 'รอจัดสรร' : singleDiv.num}`
                    : ''
                )
              }
              className="inline-flex items-center justify-center gap-2 font-heading bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium px-4 py-2 rounded-xl border border-slate-200/90 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>ส่งออกไฟล์ CSV</span>
            </button>
          </div>

          {/* Section 1: Document Info */}
          <div className="pt-4 border-t border-slate-200/75 space-y-3">
            <div className="font-heading text-xs font-semibold text-slate-500">
              ข้อมูลหัวเอกสาร
            </div>

            {!isSummary && (
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">ขอบเขตรายงาน</span>
                <select value={scope} onChange={(e) => setScope(e.target.value)} className={inputCls}>
                  <option value="ALL">ทุกกลุ่มงาน ({regular.length} กลุ่ม)</option>
                  {divisions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.isPool ? 'รายชื่อรอจัดสรร' : `${d.num}) ${d.name}`}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                ชื่อหน่วยงาน (ไม่บังคับ)
              </span>
              <input
                value={settings.orgName}
                onChange={(e) => setField('orgName', e.target.value)}
                placeholder="เช่น กองบริหารแรงงานต่างด้าว"
                className={inputCls}
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">หัวเรื่องรายงาน</span>
              <input
                value={settings.title}
                onChange={(e) => setField('title', e.target.value)}
                placeholder={DEFAULT_SETTINGS.title}
                className={inputCls}
              />
            </label>
          </div>

          {/* Section 2: Layout Options */}
          <div className="pt-4 border-t border-slate-200/75 space-y-1.5">
            <div className="font-heading text-xs font-semibold text-slate-500 mb-2">
              รูปแบบการจัดหน้า
            </div>
            {!isSingle && (
              <>
                {!isSummary && (
                  <ToggleRow
                    checked={includeSummary}
                    onChange={setIncludeSummary}
                    label="ตารางสรุปรายกลุ่มงาน"
                  />
                )}
                <ToggleRow
                  checked={includePending}
                  onChange={setIncludePending}
                  label="รวมรายชื่อรอจัดสรร"
                />
                {!isSummary && (
                  <ToggleRow
                    checked={pagePerDivision}
                    onChange={setPagePerDivision}
                    label="ขึ้นหน้าใหม่ทุกกลุ่มงาน"
                  />
                )}
              </>
            )}
            {hasSections && !isSummary && (
              <ToggleRow
                checked={groupBySection}
                onChange={setGroupBySection}
                label="แยกแสดงตามฝ่ายย่อย"
              />
            )}
            <ToggleRow
              checked={showSignature}
              onChange={setShowSignature}
              label="ช่องลงชื่อท้ายรายงาน"
            />
          </div>

          {/* Section 3: Signatures */}
          {showSignature && (
            <div className="pt-4 border-t border-slate-200/75 space-y-3">
              <div className="font-heading text-xs font-semibold text-slate-500">
                ผู้ลงนามท้ายเอกสาร
              </div>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">ผู้จัดทำ</span>
                <input
                  value={settings.preparedBy}
                  onChange={(e) => setField('preparedBy', e.target.value)}
                  placeholder="ชื่อ-สกุล"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">ผู้ตรวจสอบ</span>
                <input
                  value={settings.reviewedBy}
                  onChange={(e) => setField('reviewedBy', e.target.value)}
                  placeholder="ชื่อ-สกุล"
                  className={inputCls}
                />
              </label>
            </div>
          )}
        </div>
      </aside>

      {/* พื้นที่แสดงตัวอย่างกระดาษ A4 */}
      <div className="min-w-0 print-reset">
        <div className="no-print flex flex-wrap items-center justify-between gap-2 mb-3 px-1 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-heading font-semibold text-slate-700">
              ตัวอย่างเอกสารก่อนพิมพ์
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>ขนาด A4 แนวตั้ง (210 × 297 มม.)</span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>{isSummary ? 'โหมดสรุปผู้บริหาร' : 'โหมดบัญชีรายชื่อเต็ม'}</span>
          </div>
          <span className="tabular-nums text-slate-400">
            อัตราส่วนแสดงผล {Math.round(zoom * 100)}%
          </span>
        </div>

        <div
          ref={previewRef}
          className="print-reset rounded-2xl bg-slate-200/55 border border-slate-200/90 p-3 sm:p-6 lg:p-8 overflow-hidden"
        >
          <article
            id="print-area"
            aria-label="ตัวอย่างรายงาน"
            style={{ zoom }}
            className="report-paper print-reset mx-auto w-[210mm] max-w-none min-h-[297mm] px-[15mm] py-[14mm] rounded-[3px] shadow-[0_2px_6px_rgba(15,23,42,0.08),0_20px_48px_-16px_rgba(15,23,42,0.28)] ring-1 ring-slate-300/70"
          >
            <style>{printCss}</style>

            {/* หัวเอกสารทางการ (Official Masthead) */}
            <header
              style={{
                borderTop: '3px solid #1e3a8a',
                borderBottom: '1px solid #cbd5e1',
                paddingTop: '11px',
                paddingBottom: '11px',
                marginBottom: isSummary ? '12px' : '16px',
                textAlign: 'center',
              }}
            >
              {settings.orgName.trim() && (
                <div
                  style={{
                    fontFamily: "'Prompt', 'Sarabun', system-ui, sans-serif",
                    fontSize: '12.5px',
                    fontWeight: 500,
                    color: '#334155',
                    marginBottom: '3px',
                  }}
                >
                  {settings.orgName.trim()}
                </div>
              )}
              <h1
                style={{
                  fontSize: '18.5px',
                  fontWeight: 700,
                  margin: 0,
                  lineHeight: 1.35,
                  color: '#0f172a',
                  textWrap: 'balance',
                }}
              >
                {settings.title.trim() || DEFAULT_SETTINGS.title}
                {isSingle && singleDiv && !singleDiv.isPool
                  ? ` — กลุ่มงานที่ ${singleDiv.num}`
                  : ''}
              </h1>
              <div
                style={{
                  fontSize: '12px',
                  color: '#475569',
                  marginTop: '4px',
                }}
              >
                ข้อมูล ณ วันที่ {today} · จำนวนทั้งสิ้น {totalDisplayedCount} คน
                {!isSingle && ` · ${regular.length} กลุ่มงานในสังกัด`}
              </div>
            </header>

            {/* แถบตัวเลขภาพรวม 4 ช่อง (แสดงในโหมดสรุป, รายงานเฉพาะกลุ่ม, หรือเมื่อเปิดตารางสรุป) */}
            {(isSummary || includeSummary || isSingle) && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  border: '1px solid #cbd5e1',
                  borderRadius: '4px',
                  overflow: 'hidden',
                  marginBottom: isSummary ? '12px' : '16px',
                  background: '#ffffff',
                }}
              >
                {kpiCells.map((cell, idx) => (
                  <div
                    key={cell.label}
                    style={{
                      padding: isSummary ? '7px 10px' : '8px 11px',
                      borderLeft: idx > 0 ? '1px solid #cbd5e1' : 'none',
                      background: cell.accent ? '#f8fafc' : '#ffffff',
                    }}
                  >
                    <div
                      style={{
                        fontFamily: "'Prompt', 'Sarabun', system-ui, sans-serif",
                        fontSize: '10.5px',
                        fontWeight: 500,
                        color: '#475569',
                      }}
                    >
                      {cell.label}
                    </div>
                    <div
                      style={{
                        marginTop: '2px',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '4px',
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "'Prompt', 'Sarabun', system-ui, sans-serif",
                          fontSize: '17px',
                          fontWeight: 700,
                          color: cell.accent ? '#1e3a8a' : '#0f172a',
                          lineHeight: 1.2,
                        }}
                      >
                        {cell.value}
                      </span>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>{cell.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ข้อสังเกตสำหรับผู้บริหาร */}
            {isSummary && (emptyGroups || noHeadGroups) && (
              <div
                style={{
                  fontSize: '11.5px',
                  color: '#334155',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '4px',
                  padding: '6px 10px',
                  marginBottom: '12px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '6px 16px',
                }}
              >
                {emptyGroups && (
                  <span>
                    <strong style={{ color: '#0f172a' }}>กลุ่มงานที่ยังไม่มีเจ้าหน้าที่:</strong>{' '}
                    กลุ่มงานที่ {emptyGroups}
                  </span>
                )}
                {noHeadGroups && (
                  <span>
                    <strong style={{ color: '#0f172a' }}>กลุ่มงานที่ยังไม่ได้ระบุหัวหน้า:</strong>{' '}
                    กลุ่มงานที่ {noHeadGroups}
                  </span>
                )}
              </div>
            )}

            {/* ตารางสรุปอัตรากำลังรายกลุ่มงาน */}
            {!isSingle && (includeSummary || isSummary) && (
              <section
                className={isSummary ? 'report-compact' : ''}
                style={{ marginBottom: isSummary ? '14px' : '20px' }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    marginBottom: '6px',
                  }}
                >
                  <h2 style={{ fontSize: '13.5px', fontWeight: 700, margin: 0 }}>
                    สรุปอัตรากำลังรายกลุ่มงาน
                  </h2>
                  {offsiteTotal > 0 && (
                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                      ปฏิบัติงานนอกสังกัด {offsiteTotal} คน
                    </span>
                  )}
                </div>
                <table>
                  <colgroup>
                    <col style={{ width: '36px' }} />
                    <col style={{ width: 'auto' }} />
                    {types.map((t) => (
                      <col key={t} style={{ width: typeColWidth }} />
                    ))}
                    <col style={{ width: '50px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'center' }}>ที่</th>
                      <th>กลุ่มงาน / หัวหน้ากลุ่ม</th>
                      {types.map((t) => (
                        <th
                          key={t}
                          style={{
                            textAlign: 'center',
                            fontSize: '10.5px',
                            padding: '5px 3px',
                            lineHeight: 1.3,
                          }}
                        >
                          {t}
                        </th>
                      ))}
                      <th style={{ textAlign: 'center' }}>รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...sections.map(({ div, members }) => ({
                        key: div.id,
                        num: div.num,
                        name: div.name,
                        members,
                      })),
                      ...(showPoolSection
                        ? [
                            {
                              key: 'pool',
                              num: '-',
                              name: 'รอจัดสรร (ยังไม่ระบุกลุ่มงาน)',
                              members: pendingMembers,
                            },
                          ]
                        : []),
                    ].map((row, rowIdx) => {
                      const groupHeads = row.members.filter(
                        (m) => m.leadershipRole === 'หัวหน้ากลุ่ม'
                      );
                      const fallbackHeads =
                        groupHeads.length > 0
                          ? groupHeads
                          : row.members.filter((m) => Boolean(m.leadershipRole));
                      return (
                        <tr key={row.key} className={rowIdx % 2 === 1 ? 'report-row-alt' : undefined}>
                          <td style={{ textAlign: 'center', color: '#475569' }}>{row.num}</td>
                          <td>
                            <div style={{ fontWeight: 500, color: '#0f172a' }}>{row.name}</div>
                            {fallbackHeads.length > 0 && (
                              <div style={{ color: '#475569', fontSize: '11px', marginTop: '1px' }}>
                                {fallbackHeads.map((h) => h.name).join(', ')}
                              </div>
                            )}
                          </td>
                          {types.map((t) => {
                            const val = countType(row.members, t);
                            return (
                              <td
                                key={t}
                                style={{
                                  textAlign: 'center',
                                  color: val ? '#0f172a' : '#cbd5e1',
                                }}
                              >
                                {val || '-'}
                              </td>
                            );
                          })}
                          <td style={{ textAlign: 'center', fontWeight: 600, color: '#0f172a' }}>
                            {row.members.length}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="report-total-row">
                      <td colSpan={2} style={{ textAlign: 'right' }}>
                        รวมทั้งสิ้น
                      </td>
                      {types.map((t) => (
                        <td key={t} style={{ textAlign: 'center' }}>
                          {countType(scopedStaff, t) || '-'}
                        </td>
                      ))}
                      <td style={{ textAlign: 'center', color: '#1e3a8a' }}>
                        {scopedStaff.length}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </section>
            )}

            {/* ตารางตำแหน่งแยกตามประเภท (เฉพาะโหมดสรุปผู้บริหาร) */}
            {isSummary && (
              <section className="report-compact">
                <h2 style={{ fontSize: '13.5px', fontWeight: 700, margin: '0 0 6px' }}>
                  จำนวนเจ้าหน้าที่แยกตามตำแหน่งและประเภท
                </h2>
                <table>
                  <colgroup>
                    <col style={{ width: 'auto' }} />
                    {types.map((t) => (
                      <col key={t} style={{ width: typeColWidth }} />
                    ))}
                    <col style={{ width: '50px' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>ตำแหน่ง</th>
                      {types.map((t) => (
                        <th
                          key={t}
                          style={{
                            textAlign: 'center',
                            fontSize: '10.5px',
                            padding: '5px 3px',
                            lineHeight: 1.3,
                          }}
                        >
                          {t}
                        </th>
                      ))}
                      <th style={{ textAlign: 'center' }}>รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positions.map((p, rowIdx) => (
                      <tr key={p.role} className={rowIdx % 2 === 1 ? 'report-row-alt' : undefined}>
                        <td style={{ color: '#0f172a' }}>{p.role}</td>
                        {types.map((t) => {
                          const val = countType(p.members, t);
                          return (
                            <td
                              key={t}
                              style={{
                                textAlign: 'center',
                                color: val ? '#0f172a' : '#cbd5e1',
                              }}
                            >
                              {val || '-'}
                            </td>
                          );
                        })}
                        <td style={{ textAlign: 'center', fontWeight: 600, color: '#0f172a' }}>
                          {p.members.length}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* บัญชีรายชื่อรายกลุ่มงาน (โหมดรายชื่อเต็ม) */}
            {!isSummary &&
              sections.map(({ div, members }, idx) => (
                <section
                  key={div.id}
                  className={
                    pagePerDivision && (idx > 0 || (!isSingle && includeSummary))
                      ? 'report-page-break'
                      : ''
                  }
                  style={{ marginBottom: '20px' }}
                >
                  {renderDivision(div, members)}
                </section>
              ))}

            {/* รายชื่อรอจัดสรร */}
            {!isSummary && showPoolSection && pool && (
              <section
                className={pagePerDivision ? 'report-page-break' : ''}
                style={{ marginBottom: '20px' }}
              >
                {renderRosterTable(
                  renderMemberRows(pendingMembers),
                  renderDivisionTitle(pool, pendingMembers.length)
                )}
              </section>
            )}

            {sections.length === 0 && (
              <p style={{ textAlign: 'center', color: '#64748b', padding: '48px 0' }}>
                <FileText className="inline w-4 h-4 mr-1.5 -mt-0.5" aria-hidden="true" />
                ไม่มีข้อมูลสำหรับรายงานนี้
              </p>
            )}

            {/* ช่องลงนามท้ายเอกสาร */}
            {showSignature && (
              <footer
                style={{
                  marginTop: isSummary ? '18px' : '32px',
                  paddingTop: '14px',
                  borderTop: '1px solid #e2e8f0',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '32px',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                  fontSize: isSummary ? '11.5px' : '12.5px',
                  lineHeight: 1.5,
                }}
              >
                {[
                  { role: 'ผู้จัดทำรายงาน', name: settings.preparedBy },
                  { role: 'ผู้ตรวจสอบรายงาน', name: settings.reviewedBy },
                ].map((sig) => (
                  <div key={sig.role} style={{ textAlign: 'center', padding: '0 10px' }}>
                    <div
                      style={{
                        borderBottom: '1px dotted #64748b',
                        height: isSummary ? '24px' : '32px',
                        width: '82%',
                        margin: '0 auto',
                      }}
                    />
                    <div style={{ marginTop: '6px', color: '#0f172a', fontWeight: 500 }}>
                      ({sig.name.trim() || '.............................................'})
                    </div>
                    <div style={{ color: '#334155' }}>{sig.role}</div>
                    <div style={{ color: '#64748b', fontSize: isSummary ? '10.5px' : '11.5px' }}>
                      วันที่ {today}
                    </div>
                  </div>
                ))}
              </footer>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}
