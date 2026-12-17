import { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Printer, Settings2 } from 'lucide-react';
import { formatThaiDate, getLeadershipRank } from '../constants/divisions';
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

  const isSingle = scope !== 'ALL';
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

  const setField = (key: keyof ReportSettings, value: string) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const inputCls =
    'w-full px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50/75 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 text-sm text-slate-900 placeholder:text-slate-400 transition-colors';

  const renderTable = (members: StaffMember[], showPlace: boolean) => (
    <table>
      <thead>
        <tr>
          <th style={{ width: '38px', textAlign: 'center' }}>ลำดับ</th>
          <th>ชื่อ-สกุล</th>
          <th style={{ width: '27%' }}>ตำแหน่ง</th>
          <th style={{ width: '15%' }}>ประเภท</th>
          {showPlace && <th style={{ width: '17%' }}>หมายเหตุ</th>}
        </tr>
      </thead>
      <tbody>
        {members.length === 0 ? (
          <tr>
            <td colSpan={showPlace ? 5 : 4} style={{ textAlign: 'center', color: '#64748b' }}>
              ยังไม่มีผู้สังกัด
            </td>
          </tr>
        ) : (
          members.map((m, i) => {
            const notes: string[] = [];
            if (m.leadershipRole) notes.push(m.leadershipRole);
            if ((m.workLocation || '').trim()) notes.push(`ปฏิบัติงานที่ ${m.workLocation!.trim()}`);
            return (
              <tr key={m.id}>
                <td style={{ textAlign: 'center' }}>{i + 1}</td>
                <td style={{ fontWeight: m.leadershipRole ? 600 : 400 }}>{m.name}</td>
                <td>{m.role || '-'}</td>
                <td>{m.staffType || '-'}</td>
                {showPlace && <td>{notes.join(' · ') || '-'}</td>}
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  );

  return (
    <div className="space-y-5">
      {/* แผงควบคุม (ไม่พิมพ์) */}
      <section className="no-print animate-rise-in bg-white border border-slate-200/85 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-14px_rgba(15,23,42,0.08)] p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Settings2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-heading font-semibold text-[15px] text-slate-900">
                ตั้งค่ารายงาน
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ปรับแล้วดูตัวอย่างหน้ากระดาษ A4 ด้านล่างได้ทันที
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onExportCsv(
                  scopedStaff,
                  isSingle && singleDiv ? `กลุ่มงาน${singleDiv.isPool ? 'รอจัดสรร' : singleDiv.num}` : ''
                )
              }
              className="inline-flex items-center gap-1.5 font-heading bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium px-3.5 py-2 rounded-xl border border-slate-200/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>ส่งออก CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 font-heading bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium px-4 py-2 rounded-xl shadow-[0_1px_2px_rgba(29,78,216,0.28)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์ / บันทึกเป็น PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <label className="block">
            <span className="block text-xs font-heading font-medium text-slate-500 mb-1">
              ขอบเขตรายงาน
            </span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className={inputCls}
            >
              <option value="ALL">ทุกกลุ่มงาน ({regular.length} กลุ่ม)</option>
              {divisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.isPool ? 'รายชื่อรอจัดสรร' : `${d.num}) ${d.name}`}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-heading font-medium text-slate-500 mb-1">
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
            <span className="block text-xs font-heading font-medium text-slate-500 mb-1">
              หัวเรื่องรายงาน
            </span>
            <input
              value={settings.title}
              onChange={(e) => setField('title', e.target.value)}
              className={inputCls}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block min-w-0">
              <span className="block text-xs font-heading font-medium text-slate-500 mb-1">
                ผู้จัดทำ
              </span>
              <input
                value={settings.preparedBy}
                onChange={(e) => setField('preparedBy', e.target.value)}
                placeholder="ชื่อ-สกุล"
                className={inputCls}
              />
            </label>
            <label className="block min-w-0">
              <span className="block text-xs font-heading font-medium text-slate-500 mb-1">
                ผู้ตรวจสอบ
              </span>
              <input
                value={settings.reviewedBy}
                onChange={(e) => setField('reviewedBy', e.target.value)}
                placeholder="ชื่อ-สกุล"
                className={inputCls}
              />
            </label>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-x-6 gap-y-3">
          {!isSingle && (
            <>
              <Toggle checked={includeSummary} onChange={setIncludeSummary} label="ตารางสรุปรายกลุ่มงาน" />
              <Toggle checked={includePending} onChange={setIncludePending} label="รวมรายชื่อรอจัดสรร" />
              <Toggle checked={pagePerDivision} onChange={setPagePerDivision} label="แยกหน้าตามกลุ่มงาน" />
            </>
          )}
          <Toggle checked={showSignature} onChange={setShowSignature} label="ช่องลงชื่อท้ายรายงาน" />
        </div>
      </section>

      {/* ตัวอย่างหน้ากระดาษ */}
      <div className="overflow-x-auto subtle-scrollbar pb-2 print-reset">
        <article
          id="print-area"
          aria-label="ตัวอย่างรายงาน"
          className="report-paper print-reset mx-auto w-[210mm] max-w-none min-h-[297mm] px-[14mm] py-[13mm] rounded-sm shadow-[0_2px_4px_rgba(15,23,42,0.08),0_18px_44px_-14px_rgba(15,23,42,0.3)] ring-1 ring-slate-200"
        >
          <header style={{ textAlign: 'center', marginBottom: '14px' }}>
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
              ข้อมูล ณ วันที่ {today} · รวม {isSingle ? reportStaffCount : scopedStaff.length} คน
            </div>
          </header>

          {!isSingle && includeSummary && (
            <section style={{ marginBottom: '16px' }}>
              <h2 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 6px' }}>
                สรุปอัตรากำลังรายกลุ่มงาน
              </h2>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: '38px', textAlign: 'center' }}>ที่</th>
                    <th>กลุ่มงาน</th>
                    <th style={{ width: '30%' }}>หัวหน้า</th>
                    <th style={{ width: '64px', textAlign: 'center' }}>จำนวน (คน)</th>
                    <th style={{ width: '64px', textAlign: 'center' }}>ปฏิบัติงานที่อื่น</th>
                  </tr>
                </thead>
                <tbody>
                  {sections.map(({ div, members }) => {
                    const heads = members.filter((m) => m.leadershipRole);
                    const off = members.filter((m) => (m.workLocation || '').trim()).length;
                    return (
                      <tr key={div.id}>
                        <td style={{ textAlign: 'center' }}>{div.num}</td>
                        <td>{div.name}</td>
                        <td>{heads.map((h) => h.name).join(', ') || '-'}</td>
                        <td style={{ textAlign: 'center' }}>{members.length}</td>
                        <td style={{ textAlign: 'center' }}>{off || '-'}</td>
                      </tr>
                    );
                  })}
                  {showPoolSection && (
                    <tr>
                      <td style={{ textAlign: 'center' }}>-</td>
                      <td>รอจัดสรร (ยังไม่ระบุกลุ่มงาน)</td>
                      <td>-</td>
                      <td style={{ textAlign: 'center' }}>{pendingMembers.length}</td>
                      <td style={{ textAlign: 'center' }}>-</td>
                    </tr>
                  )}
                  <tr style={{ fontWeight: 700 }}>
                    <td colSpan={3} style={{ textAlign: 'right', background: '#f8fafc' }}>
                      รวมทั้งสิ้น
                    </td>
                    <td style={{ textAlign: 'center', background: '#f8fafc' }}>
                      {scopedStaff.length}
                    </td>
                    <td style={{ background: '#f8fafc' }} />
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {sections.map(({ div, members }, idx) => (
            <section
              key={div.id}
              className={`report-division ${
                pagePerDivision && (idx > 0 || (!isSingle && includeSummary))
                  ? 'report-page-break'
                  : ''
              }`}
              style={{ marginBottom: '16px' }}
            >
              <h2
                className="report-division-heading"
                style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 6px' }}
              >
                {div.isPool ? 'รายชื่อรอจัดสรร' : `${div.num}. ${div.name}`}
                <span style={{ fontWeight: 400, color: '#475569', fontSize: '12.5px' }}>
                  {' '}
                  ({members.length} คน)
                </span>
              </h2>
              {renderTable(members, true)}
            </section>
          ))}

          {showPoolSection && (
            <section
              className={`report-division ${pagePerDivision ? 'report-page-break' : ''}`}
              style={{ marginBottom: '16px' }}
            >
              <h2
                className="report-division-heading"
                style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 6px' }}
              >
                รายชื่อรอจัดสรร
                <span style={{ fontWeight: 400, color: '#475569', fontSize: '12.5px' }}>
                  {' '}
                  ({pendingMembers.length} คน)
                </span>
              </h2>
              {renderTable(pendingMembers, false)}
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
                marginTop: '34px',
                display: 'flex',
                justifyContent: 'space-around',
                gap: '24px',
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
                fontSize: '13px',
              }}
            >
              {[
                { role: 'ผู้จัดทำ', name: settings.preparedBy },
                { role: 'ผู้ตรวจสอบ', name: settings.reviewedBy },
              ].map((sig) => (
                <div key={sig.role} style={{ textAlign: 'center', width: '46%' }}>
                  <div style={{ borderBottom: '1px dotted #475569', height: '34px' }} />
                  <div style={{ marginTop: '6px' }}>({sig.name.trim() || '.............................................'})</div>
                  <div style={{ color: '#475569' }}>{sig.role}</div>
                  <div style={{ color: '#475569', fontSize: '12px' }}>วันที่ {today}</div>
                </div>
              ))}
            </footer>
          )}
        </article>
      </div>
    </div>
  );
}
