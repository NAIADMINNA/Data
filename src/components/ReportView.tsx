import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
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

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer select-none text-sm text-slate-700">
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
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4' : ''
          }`}
        />
      </button>
      <span>{label}</span>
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

  // ย่อกระดาษ A4 ให้พอดีความกว้างหน้าจอ (ตอนพิมพ์จะกลับเป็นขนาดจริง)
  const previewRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const a4Px = (210 / 25.4) * 96;
    const observer = new ResizeObserver(([entry]) => {
      setZoom(Math.min(1, (entry.contentRect.width - 8) / a4Px));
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

  const setField = (key: keyof ReportSettings, value: string) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const inputCls =
    'w-full px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50/75 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 text-sm text-slate-900 placeholder:text-slate-400 transition-colors';

  const groupTitle = (label: string, count: number, part?: string) => (
    <>
      {label} <span style={{ fontWeight: 400, color: '#475569', fontSize: '12.5px' }}>({count} คน)</span>
      {part && <div style={{ fontWeight: 500, fontSize: '12.5px' }}>{part}</div>}
    </>
  );

  const renderDivision = (div: Division, members: StaffMember[]) => {
    const label = div.isPool ? 'รายชื่อรอจัดสรร' : `${div.num}. ${div.name}`;
    const list = div.sections || [];
    if (!groupBySection || list.length === 0) {
      return renderTable(members, groupTitle(label, members.length));
    }
    const ids = new Set(list.map((x) => x.id));
    const loose = members.filter((m) => !m.sectionId || !ids.has(m.sectionId));
    const parts = [
      ...(loose.length ? [{ id: '', name: 'ไม่ระบุฝ่าย', members: loose }] : []),
      ...list.map((x) => ({ id: x.id, name: x.name, members: members.filter((m) => m.sectionId === x.id) })),
    ];
    return parts.map((part) => (
      <div key={part.id} style={{ marginBottom: '9px' }}>
        {renderTable(part.members, groupTitle(label, members.length, `${part.name} (${part.members.length} คน)`))}
      </div>
    ));
  };

  const renderTable = (members: StaffMember[], heading: ReactNode) => (
    <table>
      <thead>
        <tr>
          <th colSpan={4} className="report-table-title">{heading}</th>
        </tr>
        <tr>
          <th style={{ width: '42px', textAlign: 'center' }}>ลำดับ</th>
          <th>ชื่อ-สกุล</th>
          <th style={{ width: '34%' }}>ตำแหน่ง</th>
          <th style={{ width: '18%' }}>ประเภท</th>
        </tr>
      </thead>
      <tbody>
        {members.length === 0 ? (
          <tr>
            <td colSpan={4} style={{ textAlign: 'center', color: '#64748b' }}>
              ยังไม่มีผู้สังกัด
            </td>
          </tr>
        ) : (
          members.map((m, i) => {
            const notes: string[] = [];
            if (m.leadershipRole) notes.push(m.leadershipRole);
            const place = (m.workLocation || '').trim();
            if (place) notes.push(/^(ปฏิบัติงาน|ช่วย)/.test(place) ? place : `ปฏิบัติงานที่ ${place}`);
            return (
              <tr key={m.id}>
                <td style={{ textAlign: 'center' }}>{i + 1}</td>
                <td>
                  <span style={{ fontWeight: m.leadershipRole ? 600 : 400 }}>{m.name}</span>
                  {notes.length > 0 && (
                    <div style={{ color: '#475569', fontSize: '11px' }}>{notes.join(', ')}</div>
                  )}
                </td>
                <td>{m.role || '-'}</td>
                <td>{m.staffType || '-'}</td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  );

  // ข้อมูลสำหรับหน้าสรุปผู้บริหาร
  const assignedCount = staff.filter((s) => regular.some((d) => d.id === s.divisionId)).length;
  const groupNumbers = (test: (members: StaffMember[]) => boolean) =>
    sections.filter((s) => test(s.members)).map((s) => s.div.num).join(', ');
  const emptyGroups = groupNumbers((m) => m.length === 0);
  const noHeadGroups = groupNumbers((m) => m.length > 0 && !m.some((x) => x.leadershipRole));
  const positions = Array.from(new Set(scopedStaff.map((m) => (m.role || '').trim() || 'ไม่ระบุ')))
    .map((role) => ({ role, members: scopedStaff.filter((m) => ((m.role || '').trim() || 'ไม่ระบุ') === role) }))
    .sort((a, b) => b.members.length - a.members.length || a.role.localeCompare(b.role, 'th'));

  // หัวกระดาษของหน้า 2 เป็นต้นไป
  const runningHeader = [settings.orgName.trim(), settings.title.trim() || DEFAULT_SETTINGS.title, `ข้อมูล ณ ${today}`]
    .filter(Boolean)
    .join('  |  ');
  const printCss = `@media print {
    @page { @top-right { content: ${JSON.stringify(runningHeader)}; font: 9px 'Sarabun', sans-serif; color: #64748b; } }
    @page :first { @top-right { content: none; } }
  }`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)] gap-6 items-start">
      {/* แผงควบคุม (ไม่พิมพ์) */}
      <section className="no-print xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto subtle-scrollbar bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
        <div>
          <h1 className="font-heading font-semibold text-xl text-slate-900">รายงาน</h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {isSingle ? reportStaffCount : scopedStaff.length} คน บนกระดาษ A4
          </p>
        </div>

        <div role="group" aria-label="ชนิดรายงาน" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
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
              className={`rounded-lg py-2 font-heading text-sm transition-colors ${
                reportType === value ? 'bg-white text-blue-700 font-semibold shadow-sm' : 'text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 font-heading bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-3 rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Printer className="w-4 h-4" /> พิมพ์ / บันทึกเป็น PDF
          </button>
          <button
            type="button"
            onClick={() =>
              onExportCsv(
                scopedStaff,
                isSingle && singleDiv ? `กลุ่มงาน${singleDiv.isPool ? 'รอจัดสรร' : singleDiv.num}` : ''
              )
            }
            className="inline-flex items-center justify-center gap-2 font-heading bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium px-4 py-2.5 rounded-xl border border-slate-200 transition-colors focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <Download className="w-4 h-4" /> ส่งออก CSV
          </button>
        </div>

        <div className="space-y-3.5">
          <label className={isSummary ? 'hidden' : 'block'}>
            <span className="block text-sm text-slate-600 mb-1">ขอบเขตรายงาน</span>
            <select value={scope} onChange={(e) => setScope(e.target.value)} className={inputCls}>
              <option value="ALL">ทุกกลุ่มงาน ({regular.length} กลุ่ม)</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.isPool ? 'รายชื่อรอจัดสรร' : `${d.num}) ${d.name}`}
                </option>
              ))}
            </select>
          </label>
          {(
            [
              ['orgName', 'ชื่อหน่วยงาน (ไม่บังคับ)', 'เช่น กองบริหารแรงงานต่างด้าว'],
              ['title', 'หัวเรื่องรายงาน', ''],
              ['preparedBy', 'ผู้จัดทำ', 'ชื่อ-สกุล'],
              ['reviewedBy', 'ผู้ตรวจสอบ', 'ชื่อ-สกุล'],
            ] as const
          ).map(([key, label, placeholder]) => (
            <label key={key} className="block">
              <span className="block text-sm text-slate-600 mb-1">{label}</span>
              <input
                value={settings[key]}
                onChange={(e) => setField(key, e.target.value)}
                placeholder={placeholder}
                className={inputCls}
              />
            </label>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col items-start gap-3">
          {!isSingle && (
            <>
              {!isSummary && (
                <Toggle checked={includeSummary} onChange={setIncludeSummary} label="ตารางสรุปรายกลุ่มงาน" />
              )}
              <Toggle checked={includePending} onChange={setIncludePending} label="รวมรายชื่อรอจัดสรร" />
              {!isSummary && (
                <Toggle checked={pagePerDivision} onChange={setPagePerDivision} label="ขึ้นหน้าใหม่ทุกกลุ่มงาน" />
              )}
            </>
          )}
          {hasSections && !isSummary && (
            <Toggle checked={groupBySection} onChange={setGroupBySection} label="แยกตามฝ่ายย่อย" />
          )}
          <Toggle checked={showSignature} onChange={setShowSignature} label="ช่องลงชื่อท้ายรายงาน" />
        </div>
      </section>

      {/* ตัวอย่างหน้ากระดาษ */}
      <div ref={previewRef} className="min-w-0 overflow-hidden pb-6 print-reset">
        <article
          id="print-area"
          aria-label="ตัวอย่างรายงาน"
          style={{ zoom }}
          className="report-paper print-reset mx-auto w-[210mm] max-w-none min-h-[297mm] px-[14mm] py-[13mm] rounded-sm shadow-[0_2px_4px_rgba(15,23,42,0.08),0_18px_44px_-14px_rgba(15,23,42,0.3)] ring-1 ring-slate-200"
        >
          <style>{printCss}</style>
          <header style={{ textAlign: 'center', marginBottom: isSummary ? '8px' : '14px' }}>
            {settings.orgName.trim() && (
              <div style={{ fontSize: '13px', color: '#475569', marginBottom: '2px' }}>
                {settings.orgName.trim()}
              </div>
            )}
            <h1 style={{ fontSize: '19px', fontWeight: 700, margin: 0 }}>
              {settings.title.trim() || DEFAULT_SETTINGS.title}
              {isSingle && singleDiv && !singleDiv.isPool ? ` (กลุ่มงานที่ ${singleDiv.num})` : ''}
            </h1>
            <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px' }}>
              ข้อมูล ณ วันที่ {today} รวม {isSingle ? reportStaffCount : scopedStaff.length} คน
            </div>
          </header>

          {isSummary && (
            <p style={{ fontSize: '12.5px', margin: '0 0 10px' }}>
              จัดสรรแล้ว <strong>{assignedCount}</strong> จาก {staff.length} คน
              {staff.length > 0 && ` (${Math.floor((assignedCount / staff.length) * 100)}%)`}
              {emptyGroups && `  กลุ่มงานที่ยังไม่มีคน: ${emptyGroups}`}
              {noHeadGroups && `  กลุ่มงานที่ยังไม่มีหัวหน้า: ${noHeadGroups}`}
            </p>
          )}

          {!isSingle && (includeSummary || isSummary) && (
            <section className={isSummary ? 'report-compact' : ''} style={{ marginBottom: isSummary ? '10px' : '16px' }}>
              <h2 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 6px' }}>
                สรุปอัตรากำลังรายกลุ่มงาน
              </h2>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '32px', textAlign: 'center' }}>ที่</th>
                    <th>กลุ่มงาน / หัวหน้า</th>
                    {types.map((t) => (
                      <th key={t} style={{ width: '58px', textAlign: 'center', fontSize: '10.5px', padding: '4px 2px' }}>
                        {t}
                      </th>
                    ))}
                    <th style={{ width: '46px', textAlign: 'center' }}>รวม</th>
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
                      ? [{ key: 'pool', num: '-', name: 'รอจัดสรร (ยังไม่ระบุกลุ่มงาน)', members: pendingMembers }]
                      : []),
                  ].map((row) => {
                    const heads = row.members.filter((m) => m.leadershipRole);
                    return (
                      <tr key={row.key}>
                        <td style={{ textAlign: 'center' }}>{row.num}</td>
                        <td>
                          {row.name}
                          {heads.length > 0 && (
                            <div style={{ color: '#475569', fontSize: '11px' }}>
                              {heads.map((h) => h.name).join(', ')}
                            </div>
                          )}
                        </td>
                        {types.map((t) => (
                          <td key={t} style={{ textAlign: 'center' }}>
                            {countType(row.members, t) || '-'}
                          </td>
                        ))}
                        <td style={{ textAlign: 'center', fontWeight: 600 }}>{row.members.length}</td>
                      </tr>
                    );
                  })}
                  <tr style={{ fontWeight: 700 }}>
                    <td colSpan={2} style={{ textAlign: 'right', background: '#f8fafc' }}>
                      รวมทั้งสิ้น
                    </td>
                    {types.map((t) => (
                      <td key={t} style={{ textAlign: 'center', background: '#f8fafc' }}>
                        {countType(scopedStaff, t) || '-'}
                      </td>
                    ))}
                    <td style={{ textAlign: 'center', background: '#f8fafc' }}>{scopedStaff.length}</td>
                  </tr>
                </tbody>
              </table>
              {offsiteTotal > 0 && (
                <p style={{ fontSize: '11.5px', color: '#475569', marginTop: '4px' }}>
                  ในจำนวนนี้ปฏิบัติงานที่อื่น {offsiteTotal} คน
                </p>
              )}
            </section>
          )}

          {isSummary && (
            <section className="report-compact">
              <h2 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 6px' }}>ตำแหน่งแยกตามประเภท</h2>
              <table>
                <thead>
                  <tr>
                    <th>ตำแหน่ง</th>
                    {types.map((t) => (
                      <th key={t} style={{ width: '58px', textAlign: 'center', fontSize: '10.5px' }}>{t}</th>
                    ))}
                    <th style={{ width: '46px', textAlign: 'center' }}>รวม</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.map((p) => (
                    <tr key={p.role}>
                      <td>{p.role}</td>
                      {types.map((t) => (
                        <td key={t} style={{ textAlign: 'center' }}>{countType(p.members, t) || '-'}</td>
                      ))}
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>{p.members.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {!isSummary &&
            sections.map(({ div, members }, idx) => (
              <section
                key={div.id}
                className={
                  pagePerDivision && (idx > 0 || (!isSingle && includeSummary)) ? 'report-page-break' : ''
                }
                style={{ marginBottom: '16px' }}
              >
                {renderDivision(div, members)}
              </section>
            ))}

          {!isSummary && showPoolSection && (
            <section
              className={pagePerDivision ? 'report-page-break' : ''}
              style={{ marginBottom: '16px' }}
            >
              {renderTable(pendingMembers, groupTitle('รายชื่อรอจัดสรร', pendingMembers.length))}
            </section>
          )}

          {sections.length === 0 && (
            <p style={{ textAlign: 'center', color: '#64748b', padding: '40px 0' }}>
              <FileText className="inline w-4 h-4 mr-1 -mt-0.5" aria-hidden="true" />
              ไม่มีข้อมูลสำหรับรายงานนี้
            </p>
          )}

          {showSignature && (
            <footer
              style={{
                marginTop: isSummary ? '10px' : '34px',
                display: 'flex',
                justifyContent: 'space-around',
                gap: '24px',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
                fontSize: isSummary ? '11.5px' : '13px',
                lineHeight: isSummary ? 1.35 : undefined,
              }}
            >
              {[
                { role: 'ผู้จัดทำ', name: settings.preparedBy },
                { role: 'ผู้ตรวจสอบ', name: settings.reviewedBy },
              ].map((sig) => (
                <div key={sig.role} style={{ textAlign: 'center', width: '46%' }}>
                  <div style={{ borderBottom: '1px dotted #475569', height: isSummary ? '24px' : '34px' }} />
                  <div style={{ marginTop: '6px' }}>({sig.name.trim() || '.............................................'})</div>
                  <div style={{ color: '#475569' }}>{sig.role}</div>
                  <div style={{ color: '#475569', fontSize: isSummary ? '11px' : '12px' }}>วันที่ {today}</div>
                </div>
              ))}
            </footer>
          )}
        </article>
      </div>
    </div>
  );
}
