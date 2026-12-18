import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Crown,
  FolderTree,
  GripVertical,
  LayoutGrid,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Rows3,
  Search,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import {
  decodeAssignmentTarget,
  encodeAssignmentTarget,
  formatDivisionOptionLabel,
  getLeadershipRank,
  getStaffTypeColor,
} from '../constants/divisions';
import { Division, LeadershipRole, StaffMember, SubSection } from '../types';

interface BoardViewProps {
  divisions: Division[];
  allDivisions: Division[];
  filteredStaff: StaffMember[];
  totalStaffCount: number;
  onMoveStaff: (staffId: string, targetDivisionId: string, targetSectionId?: string) => void;
  onUpdateLeadershipRole: (staffId: string, leadershipRole: LeadershipRole) => void;
  onEditWorkLocation: (staff: StaffMember) => void;
  onEditStaff: (staff: StaffMember) => void;
  onDeleteStaff: (staff: StaffMember) => void;
  onAddInDivision: (divisionId: string, sectionId?: string) => void;
  onAddDivision: () => void;
  onEditDivision: (division: Division) => void;
}

export function BoardView({
  divisions,
  allDivisions,
  filteredStaff,
  onMoveStaff,
  onUpdateLeadershipRole,
  onEditWorkLocation,
  onEditStaff,
  onDeleteStaff,
  onAddInDivision,
  onAddDivision,
  onEditDivision,
}: BoardViewProps) {
  const [draggedStaffId, setDraggedStaffId] = useState<string | null>(null);
  const [activeDropTarget, setActiveDropTarget] = useState<string | null>(null);
  // Default to full-row stack layout so assigned staff names & positions are wide and effortless to read
  const [divisionLayout, setDivisionLayout] = useState<'grid2' | 'stack'>('stack');
  const [hideEmptyDivisions, setHideEmptyDivisions] = useState(false);
  const [collapsedDivIds, setCollapsedDivIds] = useState<Record<string, boolean>>({});
  const [collapsedSectionKeys, setCollapsedSectionKeys] = useState<Record<string, boolean>>({});
  const [expandedQuickStaffId, setExpandedQuickStaffId] = useState<string | null>(null);
  const [poolSearchQuery, setPoolSearchQuery] = useState<string>('');
  const [poolRoleFilter, setPoolRoleFilter] = useState<string>('ALL');
  const [poolTypeFilter, setPoolTypeFilter] = useState<string>('ALL');

  const poolDivision = divisions.find((d) => d.isPool);
  const regularDivisions = divisions.filter((d) => !d.isPool);
  const onlyPoolSelected = divisions.length === 1 && Boolean(divisions[0]?.isPool);
  const isSplitMode = Boolean(poolDivision) && !onlyPoolSelected;

  const populatedDivCount = useMemo(
    () =>
      regularDivisions.filter((d) => filteredStaff.some((s) => s.divisionId === d.id)).length,
    [regularDivisions, filteredStaff]
  );
  const emptyDivCount = regularDivisions.length - populatedDivCount;

  const displayedRegularDivisions = useMemo(() => {
    if (!hideEmptyDivisions || draggedStaffId || regularDivisions.length <= 1) {
      return regularDivisions;
    }
    return regularDivisions.filter((d) =>
      filteredStaff.some((s) => s.divisionId === d.id)
    );
  }, [regularDivisions, hideEmptyDivisions, draggedStaffId, filteredStaff]);

  const collapsibleDivIds = useMemo(
    () =>
      displayedRegularDivisions
        .filter(
          (d) =>
            filteredStaff.some((s) => s.divisionId === d.id) || (d.sections?.length || 0) > 0
        )
        .map((d) => d.id),
    [displayedRegularDivisions, filteredStaff]
  );

  const allCollapsibleFolded =
    collapsibleDivIds.length > 0 && collapsibleDivIds.every((id) => Boolean(collapsedDivIds[id]));

  const toggleCollapseAllDivisions = () => {
    if (allCollapsibleFolded) {
      setCollapsedDivIds({});
    } else {
      const next: Record<string, boolean> = {};
      collapsibleDivIds.forEach((id) => {
        next[id] = true;
      });
      setCollapsedDivIds(next);
    }
  };

  const toggleCollapseDivision = (divId: string) => {
    setCollapsedDivIds((prev) => ({ ...prev, [divId]: !prev[divId] }));
  };

  const toggleCollapseSection = (secKey: string) => {
    setCollapsedSectionKeys((prev) => ({ ...prev, [secKey]: !prev[secKey] }));
  };

  const toggleQuickControls = (staffId: string) => {
    setExpandedQuickStaffId((prev) => (prev === staffId ? null : staffId));
  };

  const draggedPerson = draggedStaffId
    ? filteredStaff.find((s) => s.id === draggedStaffId)
    : null;
  const draggedCurrentTarget = draggedPerson
    ? encodeAssignmentTarget(draggedPerson.divisionId, draggedPerson.sectionId || '')
    : null;

  const handleDragStart = (e: React.DragEvent<HTMLElement>, staffId: string) => {
    setDraggedStaffId(staffId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', staffId);
  };

  const handleDragEnd = () => {
    setDraggedStaffId(null);
    setActiveDropTarget(null);
  };

  const handleDragOverTarget = (
    e: React.DragEvent<HTMLElement>,
    targetKey: string,
    stopProp = false
  ) => {
    e.preventDefault();
    if (stopProp) e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (activeDropTarget !== targetKey) {
      setActiveDropTarget(targetKey);
    }
  };

  const handleDragLeaveTarget = (e: React.DragEvent<HTMLElement>, targetKey: string) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      if (activeDropTarget === targetKey) {
        setActiveDropTarget(null);
      }
    }
  };

  const handleDropTarget = (
    e: React.DragEvent<HTMLElement>,
    targetDivId: string,
    targetSectionId = '',
    stopProp = false
  ) => {
    e.preventDefault();
    if (stopProp) e.stopPropagation();
    const idFromTransfer = e.dataTransfer.getData('text/plain');
    const staffId = draggedStaffId || idFromTransfer;
    setActiveDropTarget(null);
    setDraggedStaffId(null);
    if (staffId) {
      if (expandedQuickStaffId === staffId) {
        setExpandedQuickStaffId(null);
      }
      onMoveStaff(staffId, targetDivId, targetSectionId);
    }
  };

  const renderMoveSelector = (
    person: StaffMember,
    closeOnMove = false,
    variant: 'default' | 'pool' = 'default'
  ) => {
    const currentValue = encodeAssignmentTarget(person.divisionId, person.sectionId || '');
    const isPoolVariant = variant === 'pool';
    return (
      <div className="relative flex items-center min-w-0">
        <select
          id={`move-${person.id}`}
          aria-label={`ย้ายกลุ่มงานหรือฝ่ายของ ${person.name}`}
          value={currentValue}
          onChange={(e) => {
            const { divisionId, sectionId } = decodeAssignmentTarget(e.target.value);
            if (closeOnMove) {
              setExpandedQuickStaffId(null);
            }
            onMoveStaff(person.id, divisionId, sectionId);
          }}
          className={`w-full appearance-none transition-colors cursor-pointer truncate focus:outline-none focus:ring-2 ${
            isPoolVariant
              ? 'pl-2.5 pr-6 py-1.5 rounded-lg font-heading text-[11.5px] font-medium bg-amber-50/75 hover:bg-amber-100/80 border border-amber-200/90 hover:border-amber-300 text-amber-900 focus:ring-amber-500/40'
              : 'pl-2.5 pr-7 py-1.5 rounded-lg text-xs text-slate-800 bg-white hover:bg-slate-50 border border-slate-300/90 hover:border-slate-400 focus:ring-blue-500'
          }`}
        >
          {allDivisions.map((d) => (
            <React.Fragment key={d.id}>
              <option value={d.id}>
                {d.isPool && isPoolVariant
                  ? 'เลือกกลุ่มงาน'
                  : formatDivisionOptionLabel(d, true)}
              </option>
              {!d.isPool &&
                (d.sections || []).map((sec) => (
                  <option key={sec.id} value={encodeAssignmentTarget(d.id, sec.id)}>
                    {`\u00A0\u00A0↳ ${d.num}) ${sec.name}`}
                  </option>
                ))}
            </React.Fragment>
          ))}
        </select>
        <ChevronDown
          className={`w-3.5 h-3.5 absolute right-2 pointer-events-none ${
            isPoolVariant ? 'text-amber-700' : 'text-slate-400'
          }`}
          aria-hidden="true"
        />
      </div>
    );
  };

  const renderLeadershipSelector = (person: StaffMember) => {
    const currentLeadership = person.leadershipRole || '';
    return (
      <div className="relative flex items-center min-w-0">
        <select
          id={`leader-${person.id}`}
          aria-label={`ระบุบทบาทในกลุ่มงานของ ${person.name}`}
          value={currentLeadership}
          onChange={(e) =>
            onUpdateLeadershipRole(person.id, e.target.value as LeadershipRole)
          }
          className={`w-full appearance-none pl-2.5 pr-7 py-1.5 rounded-lg text-xs transition-colors cursor-pointer truncate focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            currentLeadership === 'หัวหน้ากลุ่ม'
              ? 'bg-blue-50 hover:bg-blue-100/70 border border-blue-300 text-blue-800 font-semibold'
              : currentLeadership === 'หัวหน้าฝ่าย'
                ? 'bg-indigo-50 hover:bg-indigo-100/70 border border-indigo-300 text-indigo-800 font-semibold'
                : 'bg-white hover:bg-slate-50 border border-slate-300/90 hover:border-slate-400 text-slate-700'
          }`}
        >
          <option value="">เจ้าหน้าที่ทั่วไป</option>
          <option value="หัวหน้ากลุ่ม">หัวหน้ากลุ่ม</option>
          <option value="หัวหน้าฝ่าย">หัวหน้าฝ่าย</option>
        </select>
        <ChevronDown
          className={`w-3.5 h-3.5 absolute right-2 pointer-events-none ${
            currentLeadership === 'หัวหน้ากลุ่ม'
              ? 'text-blue-600'
              : currentLeadership === 'หัวหน้าฝ่าย'
                ? 'text-indigo-600'
                : 'text-slate-400'
          }`}
          aria-hidden="true"
        />
      </div>
    );
  };

  const renderInlineQuickPanel = (person: StaffMember) => (
    <div
      draggable={false}
      onDragStart={(e) => e.stopPropagation()}
      className="animate-rise-in px-4 sm:px-5 py-3.5 bg-slate-50/95 border-t border-slate-200/80 shadow-[inset_0_2px_6px_rgba(15,23,42,0.03)] flex flex-col gap-2.5 cursor-default"
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-4 min-w-0">
          <label
            htmlFor={`leader-${person.id}`}
            className="block font-heading text-[11px] font-medium text-slate-500 mb-1"
          >
            บทบาทในกลุ่มงาน / ฝ่าย
          </label>
          {renderLeadershipSelector(person)}
        </div>
        <div className="sm:col-span-6 min-w-0">
          <label
            htmlFor={`move-${person.id}`}
            className="block font-heading text-[11px] font-medium text-slate-500 mb-1"
          >
            ย้ายสังกัดกลุ่มงาน / ฝ่าย
          </label>
          {renderMoveSelector(person, true)}
        </div>
        <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setExpandedQuickStaffId(null);
              onMoveStaff(person.id, 'unassigned', '');
            }}
            title="ส่งรายชื่อนี้กลับไปรอจัดสรร"
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50/80 hover:bg-amber-100 text-amber-800 font-heading text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>พักรอจัดสรร</span>
          </button>
          <button
            type="button"
            onClick={() => setExpandedQuickStaffId(null)}
            title="ปิดแถบจัดการด่วน"
            aria-label="ปิดแถบจัดการด่วน"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderActionButtons = (person: StaffMember, compact = false) => {
    const offsiteLocation = (person.workLocation || '').trim();
    const isQuickOpen = expandedQuickStaffId === person.id;

    return (
      <div className="inline-flex items-center justify-end gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => toggleQuickControls(person.id)}
          aria-expanded={isQuickOpen}
          title={
            isQuickOpen
              ? 'ซ่อนตัวเลือกย้ายกลุ่มงาน/บทบาท'
              : 'ย้ายกลุ่มงาน/ฝ่าย หรือกำหนดหัวหน้ากลุ่ม/ฝ่าย'
          }
          aria-label={`ย้ายสังกัดหรือกำหนดบทบาทของ ${person.name}`}
          className={`inline-flex items-center gap-1 rounded-lg font-heading text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            compact ? 'p-1.5' : 'px-2 py-1'
          } ${
            isQuickOpen
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-500 hover:text-blue-700 hover:bg-blue-50'
          }`}
        >
          <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
          {!compact && <span className="hidden lg:inline">ย้าย</span>}
        </button>
        <button
          type="button"
          onClick={() => onEditWorkLocation(person)}
          title={
            offsiteLocation
              ? `ปฏิบัติงานที่: ${offsiteLocation} (คลิกเพื่อแก้ไข)`
              : 'ระบุกรณีปฏิบัติงานที่อื่น'
          }
          aria-label={`ระบุสถานที่ปฏิบัติงานจริงของ ${person.name}`}
          className={`p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            offsiteLocation
              ? 'text-amber-600 bg-amber-50 hover:bg-amber-100'
              : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onEditStaff(person)}
          title="แก้ไขข้อมูล"
          aria-label={`แก้ไขข้อมูล ${person.name}`}
          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteStaff(person)}
          title="ลบรายชื่อ"
          aria-label={`ลบรายชื่อ ${person.name}`}
          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  };

  /**
   * Clean, uncluttered roster list for assigned staff inside divisions & sub-sections.
   * - Full-row (`!isCompactCard`): aligned 5-column responsive grid (zero horizontal scrollbar!)
   * - Compact 2-column card (`isCompactCard`): airy 2-line layout with generous room for Thai names & roles
   * - Move / Leadership controls expand cleanly on-demand via the "ย้าย/บทบาท" button, eliminating form-input fatigue.
   */
  const renderAssignedMemberList = (
    members: StaffMember[],
    isCompactCard: boolean,
    isDivisionHeadStrip = false
  ) => (
    <div className="bg-white">
      {/* Subtle aligned column header in full-row layout */}
      {!isCompactCard && !isDivisionHeadStrip && (
        <div className="hidden sm:grid sm:grid-cols-[3rem_minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.68fr)_auto] gap-x-3 items-center px-4 sm:px-5 py-2 bg-slate-50/70 border-b border-slate-100 text-[11px] font-heading font-medium text-slate-400">
          <div className="text-right tabular-nums">ลำดับ</div>
          <div>ชื่อ-สกุล</div>
          <div>ตำแหน่ง</div>
          <div>ประเภท</div>
          <div className="text-right pr-1">จัดการ</div>
        </div>
      )}

      <div className="divide-y divide-slate-100/90">
        {members.map((person, idx) => {
          const isDragging = draggedStaffId === person.id;
          const leaderRole = person.leadershipRole || '';
          const offsiteLocation = (person.workLocation || '').trim();
          const isQuickOpen = expandedQuickStaffId === person.id;

          const rowToneClass =
            leaderRole === 'หัวหน้ากลุ่ม'
              ? 'bg-blue-50/35 hover:bg-blue-50/60'
              : leaderRole === 'หัวหน้าฝ่าย'
                ? 'bg-indigo-50/35 hover:bg-indigo-50/60'
                : idx % 2 === 1
                  ? 'bg-slate-50/35 hover:bg-blue-50/35'
                  : 'bg-white hover:bg-blue-50/35';

          return (
            <div
              key={person.id}
              draggable={!isQuickOpen}
              onDragStart={(e) => {
                if (isQuickOpen) {
                  e.preventDefault();
                  return;
                }
                handleDragStart(e, person.id);
              }}
              onDragEnd={handleDragEnd}
              className={`group transition-colors ${isDragging ? 'opacity-35' : 'opacity-100'} ${
                isQuickOpen ? 'bg-blue-50/20' : rowToneClass
              }`}
            >
              {!isCompactCard ? (
                /* Full-Row Scannable Roster Row (Zero horizontal scroll, crisp alignment) */
                <div
                  className={`px-4 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-[3rem_minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.68fr)_auto] gap-y-1.5 sm:gap-x-3 sm:items-center ${
                    isQuickOpen ? '' : 'cursor-grab active:cursor-grabbing'
                  }`}
                >
                  {/* Col 1: Drag handle + Index */}
                  <div className="hidden sm:flex items-center justify-end gap-1 text-xs text-slate-400 tabular-nums">
                    <GripVertical
                      className="w-3.5 h-3.5 text-slate-300 opacity-60 group-hover:opacity-100 group-hover:text-blue-600 shrink-0 transition-opacity"
                      aria-hidden="true"
                    />
                    {isDivisionHeadStrip ? (
                      <span className="min-w-[1.5rem] flex justify-end">
                        <Crown className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                      </span>
                    ) : (
                      <span className="min-w-[1.5rem] text-right font-medium">{idx + 1}.</span>
                    )}
                  </div>

                  {/* Col 2: Name + Leadership + Offsite */}
                  <div className="min-w-0 flex items-start justify-between gap-2 sm:block">
                    <div className="min-w-0 flex items-baseline gap-2 sm:block">
                      {!isDivisionHeadStrip && (
                        <span className="sm:hidden text-xs text-slate-400 tabular-nums shrink-0">
                          {idx + 1}.
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-[14.5px] font-semibold text-slate-900 leading-snug">
                            {person.name}
                          </span>
                          {leaderRole && (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-heading font-semibold whitespace-nowrap shrink-0 ${
                                leaderRole === 'หัวหน้าฝ่าย' ? 'text-indigo-700' : 'text-blue-700'
                              }`}
                            >
                              <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{leaderRole}</span>
                            </span>
                          )}
                        </div>
                        {/* Mobile inline role/type */}
                        <div className="sm:hidden mt-0.5 text-xs text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{person.role || 'ไม่ระบุตำแหน่ง'}</span>
                          {person.staffType && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-500">{person.staffType}</span>
                            </>
                          )}
                        </div>
                        {offsiteLocation && (
                          <button
                            type="button"
                            onClick={() => onEditWorkLocation(person)}
                            title="คลิกเพื่อแก้ไขหรือยกเลิกสถานที่ปฏิบัติงานจริง"
                            className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700 hover:text-amber-900 hover:underline text-left max-w-full"
                          >
                            <MapPin
                              className="w-3 h-3 shrink-0 text-amber-600"
                              aria-hidden="true"
                            />
                            <span className="truncate">ปฏิบัติงานที่: {offsiteLocation}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Mobile Actions */}
                    <div className="sm:hidden shrink-0">{renderActionButtons(person, true)}</div>
                  </div>

                  {/* Col 3: Position / Role */}
                  <div className="hidden sm:block min-w-0 text-[13.5px] text-slate-700 leading-snug">
                    {person.role || <span className="text-slate-400">-</span>}
                  </div>

                  {/* Col 4: Staff Type */}
                  <div className="hidden sm:block min-w-0 text-xs text-slate-500 leading-snug">
                    {person.staffType || <span className="text-slate-400">-</span>}
                  </div>

                  {/* Col 5: Desktop Actions */}
                  <div className="hidden sm:flex justify-end">
                    {renderActionButtons(person, false)}
                  </div>
                </div>
              ) : (
                /* Compact 2-Column Card Row (Airy 2-line directory entry, no permanent dropdown clutter) */
                <div
                  className={`px-4 py-3 ${
                    isQuickOpen ? '' : 'cursor-grab active:cursor-grabbing'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <div className="flex items-center gap-0.5 mt-0.5 shrink-0">
                        <GripVertical
                          className="w-3.5 h-3.5 text-slate-300 opacity-60 group-hover:opacity-100 group-hover:text-blue-600 transition-opacity"
                          aria-hidden="true"
                        />
                        {isDivisionHeadStrip ? (
                          <span className="min-w-[1.25rem] flex justify-end">
                            <Crown
                              className="w-3.5 h-3.5 text-blue-600 shrink-0"
                              aria-hidden="true"
                            />
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 tabular-nums min-w-[1.25rem] text-right">
                            {idx + 1}.
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                          <span className="text-[14px] font-semibold text-slate-900 leading-snug">
                            {person.name}
                          </span>
                          {leaderRole && (
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-heading font-semibold whitespace-nowrap shrink-0 ${
                                leaderRole === 'หัวหน้าฝ่าย' ? 'text-indigo-700' : 'text-blue-700'
                              }`}
                            >
                              <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{leaderRole}</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[12.5px] text-slate-600 leading-snug flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>{person.role || 'ไม่ระบุตำแหน่ง'}</span>
                          {person.staffType && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-500">{person.staffType}</span>
                            </>
                          )}
                        </div>
                        {offsiteLocation && (
                          <button
                            type="button"
                            onClick={() => onEditWorkLocation(person)}
                            title="คลิกเพื่อแก้ไขหรือยกเลิกสถานที่ปฏิบัติงานจริง"
                            className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700 hover:text-amber-900 hover:underline text-left max-w-full"
                          >
                            <MapPin
                              className="w-3 h-3 shrink-0 text-amber-600"
                              aria-hidden="true"
                            />
                            <span className="truncate">ปฏิบัติงานที่: {offsiteLocation}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">{renderActionButtons(person, true)}</div>
                  </div>
                </div>
              )}

              {/* On-Demand Quick Manage Tray (Role + Move + Return to Pool) */}
              {isQuickOpen && renderInlineQuickPanel(person)}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderSectionBlock = (
    div: Division,
    sec: SubSection,
    secIndex: number,
    secMembers: StaffMember[],
    isCompactCard: boolean
  ) => {
    const secKey = encodeAssignmentTarget(div.id, sec.id);
    const isSecDropTarget = activeDropTarget === secKey;
    const canAcceptSecDrop = Boolean(draggedStaffId) && draggedCurrentTarget !== secKey;
    const secHeads = secMembers.filter((m) => m.leadershipRole === 'หัวหน้าฝ่าย');
    const isSecCollapsed = Boolean(collapsedSectionKeys[secKey]) && !isSecDropTarget;

    return (
      <div
        key={sec.id}
        onDragOver={(e) => handleDragOverTarget(e, secKey, true)}
        onDragLeave={(e) => handleDragLeaveTarget(e, secKey)}
        onDrop={(e) => handleDropTarget(e, div.id, sec.id, true)}
        className={`transition-colors ${
          isSecDropTarget
            ? 'bg-indigo-50/55 ring-2 ring-inset ring-indigo-500'
            : canAcceptSecDrop
              ? 'bg-indigo-50/15'
              : 'bg-white'
        }`}
      >
        {/* Clean Flat Sub-Section Header Bar (Motif-propagated mini index, zero nested cards) */}
        <div
          className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5 border-b border-slate-200/75 transition-colors ${
            isSecDropTarget
              ? 'bg-indigo-100/55'
              : 'bg-gradient-to-r from-indigo-50/45 via-slate-50/75 to-white'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <span className="w-6 h-6 mt-0.5 rounded-lg bg-indigo-100/90 text-indigo-700 font-heading text-[11px] font-bold tabular-nums flex items-center justify-center shrink-0">
              {secIndex + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-heading text-[13.5px] sm:text-[14px] font-bold text-slate-900 leading-snug">
                  {sec.name}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                  {secMembers.length} คน
                </span>
                {secHeads.length > 0 && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-600 font-medium">
                      <Crown className="w-3 h-3 text-indigo-600 shrink-0" aria-hidden="true" />
                      <span>หัวหน้าฝ่าย:</span>
                      <strong className="font-semibold text-indigo-800">
                        {secHeads.map((h) => h.name).join(', ')}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onAddInDivision(div.id, sec.id)}
              title={`เพิ่มรายชื่อใน ${sec.name}`}
              className="inline-flex items-center gap-1 font-heading text-[11px] font-medium text-indigo-700 hover:text-indigo-900 bg-white hover:bg-indigo-50 border border-slate-200/90 hover:border-indigo-200 px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <Plus className="w-3 h-3" />
              <span>เพิ่มในฝ่าย</span>
            </button>
            {secMembers.length > 0 && (
              <button
                type="button"
                onClick={() => toggleCollapseSection(secKey)}
                aria-expanded={!isSecCollapsed}
                aria-label={isSecCollapsed ? `ขยายรายชื่อ ${sec.name}` : `ย่อรายชื่อ ${sec.name}`}
                title={isSecCollapsed ? 'ขยายรายชื่อในฝ่ายนี้' : 'ย่อรายชื่อในฝ่ายนี้'}
                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
              >
                {isSecCollapsed ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>

        {secMembers.length === 0 ? (
          <div
            className={`px-4 sm:px-5 py-3.5 text-xs transition-colors ${
              isSecDropTarget
                ? 'text-indigo-800 font-medium bg-indigo-50/60 text-center'
                : 'text-slate-400 pl-12'
            }`}
          >
            {isSecDropTarget
              ? `ปล่อยเมาส์เพื่อจัดสรรเข้า "${sec.name}"`
              : 'ยังไม่มีรายชื่อในฝ่ายนี้ · ลากรายชื่อมาวางที่นี่ได้ทันที'}
          </div>
        ) : isSecCollapsed ? (
          <div className="px-4 sm:px-5 py-2.5 text-xs text-slate-500 flex items-center justify-between bg-white">
            <span className="pl-8">ซ่อนรายชื่อในฝ่ายนี้ไว้ ({secMembers.length} คน)</span>
            <button
              type="button"
              onClick={() => toggleCollapseSection(secKey)}
              className="font-heading font-medium text-indigo-700 hover:underline whitespace-nowrap"
            >
              แสดงรายชื่อ
            </button>
          </div>
        ) : (
          renderAssignedMemberList(secMembers, isCompactCard)
        )}
      </div>
    );
  };

  return (
    <div
      className={
        isSplitMode
          ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start'
          : 'space-y-6'
      }
    >
      {/* LEFT PANE: Unassigned Pool Section (Sticky on Desktop Split) */}
      {poolDivision && (() => {
        const poolMembers = filteredStaff.filter((s) => s.divisionId === poolDivision.id);
        const isDropTarget = activeDropTarget === poolDivision.id;
        const canAcceptDrop =
          Boolean(draggedStaffId) && draggedPerson?.divisionId !== poolDivision.id;

        const poolKeyword = poolSearchQuery.trim().toLowerCase();
        const matchesPoolSearch = (s: StaffMember) => {
          if (!poolKeyword) return true;
          return (
            s.name.toLowerCase().includes(poolKeyword) ||
            (s.role || '').toLowerCase().includes(poolKeyword) ||
            (s.staffType || '').toLowerCase().includes(poolKeyword)
          );
        };

        const matchesPoolRole = (s: StaffMember, roleFilter: string) => {
          if (roleFilter === 'ALL') return true;
          const val = (s.role || '').trim();
          return roleFilter === '__EMPTY__' ? val === '' : val === roleFilter;
        };

        const matchesPoolType = (s: StaffMember, typeFilter: string) => {
          if (typeFilter === 'ALL') return true;
          const val = (s.staffType || '').trim();
          return typeFilter === '__EMPTY__' ? val === '' : val === typeFilter;
        };

        const searchMatchedPool = poolMembers.filter(matchesPoolSearch);

        // Compute available ตำแหน่ง options (respecting active search & ประเภท filter)
        const rolePoolBase = searchMatchedPool.filter((s) => matchesPoolType(s, poolTypeFilter));
        const roleCountsMap = new Map<string, number>();
        let emptyRoleCount = 0;
        rolePoolBase.forEach((s) => {
          const val = (s.role || '').trim();
          if (!val) {
            emptyRoleCount += 1;
          } else {
            roleCountsMap.set(val, (roleCountsMap.get(val) || 0) + 1);
          }
        });
        if (
          poolRoleFilter !== 'ALL' &&
          poolRoleFilter !== '__EMPTY__' &&
          !roleCountsMap.has(poolRoleFilter)
        ) {
          roleCountsMap.set(poolRoleFilter, 0);
        }
        const roleOptions = Array.from(roleCountsMap.entries()).sort((a, b) =>
          a[0].localeCompare(b[0], 'th')
        );

        // Compute available ประเภท options (respecting active search & ตำแหน่ง filter)
        const typePoolBase = searchMatchedPool.filter((s) => matchesPoolRole(s, poolRoleFilter));
        const typeCountsMap = new Map<string, number>();
        let emptyTypeCount = 0;
        typePoolBase.forEach((s) => {
          const val = (s.staffType || '').trim();
          if (!val) {
            emptyTypeCount += 1;
          } else {
            typeCountsMap.set(val, (typeCountsMap.get(val) || 0) + 1);
          }
        });
        if (
          poolTypeFilter !== 'ALL' &&
          poolTypeFilter !== '__EMPTY__' &&
          !typeCountsMap.has(poolTypeFilter)
        ) {
          typeCountsMap.set(poolTypeFilter, 0);
        }
        const typeOptions = Array.from(typeCountsMap.entries()).sort((a, b) =>
          a[0].localeCompare(b[0], 'th')
        );

        const displayedPoolMembers = searchMatchedPool.filter(
          (s) => matchesPoolRole(s, poolRoleFilter) && matchesPoolType(s, poolTypeFilter)
        );

        const hasPoolFilter =
          poolKeyword.length > 0 || poolRoleFilter !== 'ALL' || poolTypeFilter !== 'ALL';

        const resetPoolFilters = () => {
          setPoolSearchQuery('');
          setPoolRoleFilter('ALL');
          setPoolTypeFilter('ALL');
        };

        return (
          <section
            onDragOver={(e) => handleDragOverTarget(e, poolDivision.id)}
            onDragLeave={(e) => handleDragLeaveTarget(e, poolDivision.id)}
            onDrop={(e) => handleDropTarget(e, poolDivision.id, '')}
            aria-label={poolDivision.name}
            className={`bg-white rounded-2xl overflow-hidden transition-all duration-150 flex flex-col ${
              isSplitMode
                ? 'xl:col-span-5 2xl:col-span-4 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6.25rem)]'
                : ''
            } ${
              isDropTarget
                ? 'border-2 border-dashed border-amber-500 bg-amber-50/40 ring-4 ring-amber-500/10'
                : canAcceptDrop
                  ? 'border border-dashed border-amber-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                  : 'border border-slate-200/85 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-14px_rgba(15,23,42,0.08)]'
            }`}
          >
            {/* Top Accent Bar matching Division Cards */}
            <div
              className={`h-[3px] w-full shrink-0 ${
                poolMembers.length > 0
                  ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-amber-400'
                  : 'bg-emerald-500/75'
              }`}
              aria-hidden="true"
            />

            {/* Left Panel Header */}
            <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-amber-50/75 via-amber-50/25 to-white border-b border-slate-200/80 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl font-heading text-xs font-bold flex items-center justify-center shrink-0 ${
                      poolMembers.length > 0
                        ? 'bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-[0_3px_10px_-2px_rgba(217,119,6,0.38)]'
                        : 'bg-amber-100/70 text-amber-800 border border-amber-200/70'
                    }`}
                  >
                    รอ
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h2 className="font-heading font-bold text-[15px] text-slate-900 truncate">
                        รายชื่อรอจัดสรร
                      </h2>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-heading text-xs sm:text-[13px] text-amber-700 font-semibold tabular-nums whitespace-nowrap">
                        {hasPoolFilter
                          ? `แสดง ${displayedPoolMembers.length} / ${poolMembers.length} คน`
                          : `${poolMembers.length} คน`}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      ลากไปวางในกลุ่มงาน/ฝ่ายทางขวา หรือกดเลือกกลุ่มงานจากแถว
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onAddInDivision(poolDivision.id)}
                  className="inline-flex items-center gap-1 font-heading text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-amber-50/70 border border-slate-200/90 hover:border-amber-200 px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-600" />
                  <span>เพิ่มรายชื่อ</span>
                </button>
              </div>

              {/* Inline Search + Pinned Filter Bar for ตำแหน่ง & ประเภท */}
              {poolMembers.length > 0 && (
                <div className="space-y-2 pt-0.5">
                  <div className="relative">
                    <Search
                      className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={poolSearchQuery}
                      onChange={(e) => setPoolSearchQuery(e.target.value)}
                      placeholder="พิมพ์ค้นหาชื่อ-สกุล ตำแหน่ง หรือประเภทในรายชื่อรอจัดสรร..."
                      aria-label="พิมพ์ค้นหารายชื่อรอจัดสรร"
                      className="w-full pl-8 pr-7 py-2 rounded-xl border border-slate-200/90 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500 text-xs sm:text-[13px] text-slate-900 placeholder:text-slate-400 transition-colors"
                    />
                    {poolSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setPoolSearchQuery('')}
                        aria-label="ล้างคำค้นหารายชื่อรอจัดสรร"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="relative min-w-0">
                      <select
                        aria-label="เลือกกรองตามตำแหน่ง"
                        value={poolRoleFilter}
                        onChange={(e) => setPoolRoleFilter(e.target.value)}
                        className={`w-full appearance-none pl-3 pr-7 py-1.5 rounded-xl text-xs transition-colors cursor-pointer truncate focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                          poolRoleFilter !== 'ALL'
                            ? 'bg-blue-50 border border-blue-400 text-blue-800 font-semibold'
                            : 'bg-white border border-slate-200/90 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <option value="ALL">ตำแหน่ง: ทั้งหมด ({rolePoolBase.length})</option>
                        {roleOptions.map(([roleName, count]) => (
                          <option key={roleName} value={roleName}>
                            {roleName} ({count})
                          </option>
                        ))}
                        {(emptyRoleCount > 0 || poolRoleFilter === '__EMPTY__') && (
                          <option value="__EMPTY__">ไม่ระบุตำแหน่ง ({emptyRoleCount})</option>
                        )}
                      </select>
                      <ChevronDown
                        className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="relative flex-1 min-w-0">
                        <select
                          aria-label="เลือกกรองตามประเภท"
                          value={poolTypeFilter}
                          onChange={(e) => setPoolTypeFilter(e.target.value)}
                          className={`w-full appearance-none pl-3 pr-7 py-1.5 rounded-xl text-xs transition-colors cursor-pointer truncate focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                            poolTypeFilter !== 'ALL'
                              ? 'bg-blue-50 border border-blue-400 text-blue-800 font-semibold'
                              : 'bg-white border border-slate-200/90 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <option value="ALL">ประเภท: ทั้งหมด ({typePoolBase.length})</option>
                          {typeOptions.map(([typeName, count]) => (
                            <option key={typeName} value={typeName}>
                              {typeName} ({count})
                            </option>
                          ))}
                          {(emptyTypeCount > 0 || poolTypeFilter === '__EMPTY__') && (
                            <option value="__EMPTY__">ไม่ระบุประเภท ({emptyTypeCount})</option>
                          )}
                        </select>
                        <ChevronDown
                          className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                      </div>

                      {hasPoolFilter && (
                        <button
                          type="button"
                          onClick={resetPoolFilters}
                          title="ล้างคำค้นหาและตัวกรองทั้งหมด"
                          aria-label="ล้างคำค้นหาและตัวกรองทั้งหมด"
                          className="p-1.5 text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-xl border border-blue-200/80 transition-colors shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Left Panel Body */}
            {poolMembers.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-400 leading-relaxed">
                {isDropTarget
                  ? 'ปล่อยเมาส์เพื่อย้ายกลับมาพักในรายชื่อรอจัดสรร'
                  : 'จัดสรรครบทุกรายชื่อแล้ว · ลากรายชื่อจากกลุ่มงานทางขวามาวางที่นี่หากต้องการพักสังกัด'}
              </div>
            ) : isSplitMode ? (
              /* Clean, Zero-Horizontal-Scroll Directory List for Left Sticky Panel */
              <div className="flex-1 flex flex-col min-h-0">
                <div className="px-4 py-2 bg-slate-50/85 border-b border-slate-200/75 flex items-center justify-between gap-2 text-[11px] font-heading font-medium text-slate-400 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 text-right tabular-nums shrink-0">ลำดับ</span>
                    <span>ชื่อ-สกุล · ตำแหน่ง · ประเภท</span>
                  </div>
                  <span className="pr-1 shrink-0">จัดสรร / จัดการ</span>
                </div>

                <div className="flex-1 overflow-y-auto max-h-[420px] xl:max-h-none subtle-scrollbar divide-y divide-slate-100/95">
                  {displayedPoolMembers.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-slate-500">
                      <span>ไม่พบรายชื่อที่ตรงกับคำค้นหาหรือตัวกรองที่เลือก</span>
                      <button
                        type="button"
                        onClick={resetPoolFilters}
                        className="ml-2 font-heading font-medium text-blue-600 hover:underline"
                      >
                        แสดงทั้งหมด ({poolMembers.length} คน)
                      </button>
                    </div>
                  ) : (
                    displayedPoolMembers.map((person, idx) => {
                      const isDragging = draggedStaffId === person.id;
                      return (
                        <div
                          key={person.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, person.id)}
                          onDragEnd={handleDragEnd}
                          className={`group px-3.5 sm:px-4 py-3 flex items-center justify-between gap-2.5 cursor-grab active:cursor-grabbing transition-colors ${
                            isDragging
                              ? 'opacity-35 bg-amber-50/40'
                              : idx % 2 === 1
                                ? 'bg-slate-50/40 hover:bg-amber-50/45'
                                : 'bg-white hover:bg-amber-50/45'
                          }`}
                        >
                          {/* Left: Grip + Index + Unobstructed Name & Role */}
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <div className="flex items-center gap-0.5 mt-0.5 shrink-0">
                              <GripVertical
                                className="w-3.5 h-3.5 text-slate-300 opacity-60 group-hover:opacity-100 group-hover:text-amber-500 transition-opacity"
                                aria-hidden="true"
                              />
                              <span className="text-xs text-slate-400 tabular-nums min-w-[1.5rem] text-right font-medium">
                                {idx + 1}.
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[14px] font-semibold text-slate-900 leading-snug">
                                {person.name}
                              </div>
                              <div className="mt-0.5 text-[12.5px] text-slate-600 leading-snug flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                <span>{person.role || 'ไม่ระบุตำแหน่ง'}</span>
                                {person.staffType && (
                                  <>
                                    <span className="text-slate-300" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="text-slate-500 text-xs">
                                      {person.staffType}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right: Sleek 1-Click Assign Select + Quiet Edit/Delete Icons */}
                          <div className="flex items-center gap-1 shrink-0">
                            <div className="w-[112px] sm:w-[118px]">
                              {renderMoveSelector(person, false, 'pool')}
                            </div>
                            <div className="inline-flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onEditStaff(person)}
                                title="แก้ไขข้อมูล"
                                aria-label={`แก้ไขข้อมูล ${person.name}`}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteStaff(person)}
                                title="ลบรายชื่อ"
                                aria-label={`ลบรายชื่อ ${person.name}`}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* Full-Width 6-Column Table when only Unassigned Pool is selected */
              <div className="overflow-x-auto subtle-scrollbar">
                <table className="w-full text-sm text-left">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200/80 text-slate-500 font-heading text-xs">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 w-14 text-right tabular-nums whitespace-nowrap">
                        ลำดับ
                      </th>
                      <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                        ชื่อ-สกุล
                      </th>
                      <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                        ตำแหน่ง
                      </th>
                      <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                        ประเภท
                      </th>
                      <th scope="col" className="px-4 py-2.5 w-64 min-w-[200px] whitespace-nowrap">
                        เลือกจัดสรรกลุ่มงาน / ฝ่าย
                      </th>
                      <th scope="col" className="px-4 py-2.5 w-24 text-center whitespace-nowrap">
                        จัดการ
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100/90">
                    {displayedPoolMembers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                          <span>ไม่พบรายชื่อรอจัดสรรที่ตรงกับคำค้นหาหรือตัวกรองที่เลือก</span>
                          <button
                            type="button"
                            onClick={resetPoolFilters}
                            className="ml-2 font-heading font-medium text-blue-600 hover:underline"
                          >
                            แสดงทั้งหมด ({poolMembers.length} คน)
                          </button>
                        </td>
                      </tr>
                    ) : (
                      displayedPoolMembers.map((person, idx) => (
                        <tr
                          key={person.id}
                          className={`group transition-colors ${
                            idx % 2 === 1
                              ? 'bg-slate-50/40 hover:bg-amber-50/40'
                              : 'bg-white hover:bg-amber-50/40'
                          }`}
                        >
                          <td className="px-4 py-3 text-right text-slate-400 tabular-nums whitespace-nowrap">
                            {idx + 1}.
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {person.name}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{person.role || '-'}</td>
                          <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                            {person.staffType || '-'}
                          </td>
                          <td className="px-4 py-2.5">
                            {renderMoveSelector(person, false, 'pool')}
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditStaff(person)}
                                title="แก้ไขข้อมูล"
                                aria-label={`แก้ไขข้อมูล ${person.name}`}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteStaff(person)}
                                title="ลบรายชื่อ"
                                aria-label={`ลบรายชื่อ ${person.name}`}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {isDropTarget && poolMembers.length > 0 && (
              <div className="px-4 py-2 bg-amber-50 border-t border-amber-200/80 text-center text-xs font-heading font-medium text-amber-800 shrink-0">
                ปล่อยเมาส์เพื่อย้ายกลับมาพักในรายชื่อรอจัดสรร
              </div>
            )}
          </section>
        );
      })()}

      {/* RIGHT PANE: Active Divisions Section */}
      {!onlyPoolSelected && (() => {
        const regularIdsSet = new Set(regularDivisions.map((d) => d.id));
        const totalAssignedVisible = filteredStaff.filter((s) =>
          regularIdsSet.has(s.divisionId)
        ).length;

        return (
          <div
            className={`space-y-4 min-w-0 ${isSplitMode ? 'xl:col-span-7 2xl:col-span-8' : ''}`}
          >
            {/* Refined Section Header Bar */}
            <div className="bg-white border border-slate-200/85 rounded-2xl px-4 sm:px-5 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-16px_rgba(15,23,42,0.08)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/75 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-heading text-[15px] sm:text-base font-bold text-slate-900 leading-tight">
                    กลุ่มงานในสังกัด
                  </h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                    <span>
                      มีผู้สังกัดแล้ว{' '}
                      <strong className="font-semibold text-slate-800">{populatedDivCount}</strong>{' '}
                      จาก {regularDivisions.length} กลุ่มงาน
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      รวม{' '}
                      <strong className="font-semibold text-blue-700">
                        {totalAssignedVisible}
                      </strong>{' '}
                      คน
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onAddDivision}
                  className="inline-flex items-center gap-1.5 font-heading px-3 py-1.5 rounded-xl text-xs font-medium bg-blue-50/70 border border-blue-200/80 text-blue-700 hover:bg-blue-100/70 hover:border-blue-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มกลุ่มงาน</span>
                </button>

                {collapsibleDivIds.length > 1 && (
                  <button
                    type="button"
                    onClick={toggleCollapseAllDivisions}
                    className="inline-flex items-center gap-1 font-heading px-3 py-1.5 rounded-xl text-xs font-medium bg-white border border-slate-200/90 text-slate-600 hover:text-slate-900 hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    {allCollapsibleFolded ? (
                      <>
                        <ChevronsUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ขยายทั้งหมด</span>
                      </>
                    ) : (
                      <>
                        <ChevronsDownUp className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ย่อทั้งหมด</span>
                      </>
                    )}
                  </button>
                )}

                {regularDivisions.length > 1 && emptyDivCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setHideEmptyDivisions((prev) => !prev)}
                    className={`font-heading px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      hideEmptyDivisions
                        ? 'bg-blue-700 border-blue-700 text-white'
                        : 'bg-white border-slate-200/90 text-slate-600 hover:text-slate-900 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    {hideEmptyDivisions ? `แสดงกลุ่มงานว่าง (${emptyDivCount})` : 'ซ่อนกลุ่มงานว่าง'}
                  </button>
                )}

                {regularDivisions.length > 1 && (
                  <div
                    role="group"
                    aria-label="รูปแบบการแสดงผลกลุ่มงาน"
                    className="inline-flex rounded-xl bg-slate-100 border border-slate-200/75 p-0.5 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => setDivisionLayout('stack')}
                      className={`inline-flex items-center gap-1.5 font-heading px-2.5 py-1 rounded-[10px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        divisionLayout === 'stack'
                          ? 'bg-white text-blue-700 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Rows3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>แถวเต็ม</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDivisionLayout('grid2')}
                      className={`inline-flex items-center gap-1.5 font-heading px-2.5 py-1 rounded-[10px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        divisionLayout === 'grid2'
                          ? 'bg-white text-blue-700 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>2 คอลัมน์</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {regularDivisions.length === 0 ? (
              <div className="bg-white border border-slate-200/85 rounded-2xl px-6 py-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <p className="text-sm text-slate-500">ยังไม่มีกลุ่มงานในสังกัดในระบบ</p>
                <button
                  type="button"
                  onClick={onAddDivision}
                  className="mt-3 inline-flex items-center gap-1.5 font-heading px-4 py-2 rounded-xl text-xs font-medium bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มกลุ่มงานแรก</span>
                </button>
              </div>
            ) : displayedRegularDivisions.length === 0 ? (
              <div className="bg-white border border-slate-200/85 rounded-2xl px-6 py-12 text-center shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <p className="text-sm text-slate-500">
                  ยังไม่มีกลุ่มงานที่มีเจ้าหน้าที่สังกัดตามเงื่อนไขปัจจุบัน
                </p>
                <button
                  type="button"
                  onClick={() => setHideEmptyDivisions(false)}
                  className="mt-3 font-heading px-4 py-2 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  แสดงครบทั้ง {regularDivisions.length} กลุ่มงาน
                </button>
              </div>
            ) : (
              <div
                className={
                  divisionLayout === 'grid2' && displayedRegularDivisions.length > 1
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-4 items-start'
                    : 'space-y-4'
                }
              >
                {displayedRegularDivisions.map((div, divIdx) => {
                  const rawMembers = filteredStaff.filter((s) => s.divisionId === div.id);
                  const members = [...rawMembers].sort(
                    (a, b) =>
                      getLeadershipRank(a.leadershipRole) - getLeadershipRank(b.leadershipRole)
                  );
                  const sections = div.sections || [];
                  const hasSections = sections.length > 0;
                  const hasMembers = members.length > 0;
                  const isDropTarget = activeDropTarget === div.id;
                  const isChildSectionDrop = Boolean(
                    activeDropTarget && activeDropTarget.startsWith(`${div.id}::`)
                  );
                  const canAcceptDrop =
                    Boolean(draggedStaffId) && draggedCurrentTarget !== div.id;
                  const paddedNum = div.num.padStart(2, '0');
                  const isCollapsed =
                    Boolean(collapsedDivIds[div.id]) && !isDropTarget && !isChildSectionDrop;

                  const groupHeads = members.filter((m) => m.leadershipRole === 'หัวหน้ากลุ่ม');
                  const sectionHeads = members.filter((m) => m.leadershipRole === 'หัวหน้าฝ่าย');
                  const offsiteCount = members.filter((m) =>
                    Boolean((m.workLocation || '').trim())
                  ).length;

                  const typeCounts: Record<string, number> = {};
                  members.forEach((m) => {
                    const key = (m.staffType || '').trim() || 'ไม่ระบุประเภท';
                    typeCounts[key] = (typeCounts[key] || 0) + 1;
                  });
                  const typeEntries = Object.entries(typeCounts).sort((a, b) => b[1] - a[1]);

                  const isCompactCard =
                    divisionLayout === 'grid2' && displayedRegularDivisions.length > 1;

                  // Split members when division has sub-sections
                  const validSectionIdSet = new Set(sections.map((s) => s.id));
                  const directMembers = hasSections
                    ? members.filter((m) => !m.sectionId || !validSectionIdSet.has(m.sectionId))
                    : members;
                  const directGroupHeads = hasSections
                    ? directMembers.filter((m) => m.leadershipRole === 'หัวหน้ากลุ่ม')
                    : [];
                  const directRegularMembers = hasSections
                    ? directMembers.filter((m) => m.leadershipRole !== 'หัวหน้ากลุ่ม')
                    : directMembers;
                  const directSectionKey = `${div.id}::__direct__`;
                  const isDirectCollapsed =
                    Boolean(collapsedSectionKeys[directSectionKey]) && !isDropTarget;

                  return (
                    <section
                      key={div.id}
                      style={{ animationDelay: `${Math.min(divIdx * 28, 168)}ms` }}
                      onDragOver={(e) => handleDragOverTarget(e, div.id)}
                      onDragLeave={(e) => handleDragLeaveTarget(e, div.id)}
                      onDrop={(e) => handleDropTarget(e, div.id, '')}
                      aria-label={`${div.num}. ${div.name}`}
                      className={`animate-rise-in bg-white rounded-2xl flex flex-col overflow-hidden transition-all duration-150 ${
                        isDropTarget
                          ? 'border-2 border-dashed border-blue-600 bg-blue-50/35 ring-4 ring-blue-500/10'
                          : canAcceptDrop
                            ? 'border border-dashed border-blue-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                            : hasMembers || hasSections
                              ? 'border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-16px_rgba(15,23,42,0.1)] hover:border-blue-200/90 hover:shadow-[0_2px_4px_rgba(15,23,42,0.04),0_14px_32px_-16px_rgba(29,78,216,0.14)]'
                              : 'border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.02)] hover:border-slate-300/90'
                      }`}
                    >
                      {/* Data-Driven Top Composition Bar (Matches DashboardView staff-type palette) */}
                      {hasMembers ? (
                        <div className="h-[3px] w-full flex overflow-hidden bg-slate-100">
                          {typeEntries.map(([typeName, count]) => (
                            <span
                              key={typeName}
                              title={`${typeName}: ${count} คน`}
                              style={{
                                width: `${(count / members.length) * 100}%`,
                                backgroundColor: getStaffTypeColor(
                                  typeName === 'ไม่ระบุประเภท' ? '' : typeName
                                ),
                              }}
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="h-[2px] w-full bg-slate-100/90" aria-hidden="true" />
                      )}

                      {/* Division Header */}
                      <div
                        className={`px-4 sm:px-5 py-4 flex items-start justify-between gap-3 ${
                          hasMembers
                            ? 'bg-gradient-to-r from-blue-50/65 via-slate-50/45 to-white border-b border-slate-200/85'
                            : 'bg-slate-50/60 border-b border-slate-200/70'
                        }`}
                      >
                        <div className="flex items-start gap-3.5 min-w-0 flex-1">
                          <span
                            className={`w-10 h-10 rounded-xl font-heading text-sm font-bold tabular-nums flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-150 ${
                              hasMembers
                                ? 'bg-gradient-to-br from-blue-600 to-blue-800 text-white shadow-[0_4px_12px_-2px_rgba(29,78,216,0.36)]'
                                : 'bg-slate-100 text-slate-600 border border-slate-200/90'
                            }`}
                          >
                            {paddedNum}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="font-heading font-bold text-[15.5px] sm:text-base tracking-[-0.015em] leading-snug text-slate-950">
                              {div.name}
                            </h3>

                            {/* Primary Summary Line */}
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                              {hasMembers ? (
                                <>
                                  <span className="font-heading text-blue-700 font-semibold">
                                    {members.length} คน
                                  </span>
                                  {hasSections && (
                                    <>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="text-indigo-700 font-medium">
                                        {sections.length} ฝ่ายย่อย
                                      </span>
                                    </>
                                  )}
                                  {groupHeads.length > 0 && (
                                    <>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-slate-700">
                                        <Crown
                                          className="w-3.5 h-3.5 text-blue-600 shrink-0"
                                          aria-hidden="true"
                                        />
                                        <span>หัวหน้ากลุ่ม:</span>
                                        <strong className="font-semibold text-slate-900">
                                          {groupHeads.map((h) => h.name).join(', ')}
                                        </strong>
                                      </span>
                                    </>
                                  )}
                                  {!hasSections && sectionHeads.length > 0 && (
                                    <>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-slate-700">
                                        <Crown
                                          className="w-3.5 h-3.5 text-indigo-600 shrink-0"
                                          aria-hidden="true"
                                        />
                                        <span>หัวหน้าฝ่าย:</span>
                                        <strong className="font-semibold text-slate-900">
                                          {sectionHeads.map((h) => h.name).join(', ')}
                                        </strong>
                                      </span>
                                    </>
                                  )}
                                  {offsiteCount > 0 && (
                                    <>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                        <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>ปฏิบัติงานที่อื่น {offsiteCount}</span>
                                      </span>
                                    </>
                                  )}
                                </>
                              ) : (
                                <>
                                  {hasSections && (
                                    <>
                                      <span className="text-indigo-700 font-medium">
                                        {sections.length} ฝ่ายย่อย
                                      </span>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                    </>
                                  )}
                                  <span
                                    className={
                                      isDropTarget ? 'text-blue-700 font-medium' : 'text-slate-400'
                                    }
                                  >
                                    {isDropTarget
                                      ? 'ปล่อยเมาส์เพื่อจัดสรรเข้ากลุ่มงานนี้'
                                      : hasSections
                                        ? 'ลากรายชื่อวางในฝ่ายย่อยด้านล่างหรือบนหัวกลุ่มงาน'
                                        : 'ยังไม่มีผู้สังกัด · ลากรายชื่อมาวางที่นี่'}
                                  </span>
                                </>
                              )}
                            </div>

                            {/* Secondary Staff-Type Legend Strip (Color-coded to match top bar) */}
                            {hasMembers && typeEntries.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500 tabular-nums">
                                {typeEntries.map(([typeName, count]) => (
                                  <span
                                    key={typeName}
                                    className="inline-flex items-center gap-1.5 whitespace-nowrap"
                                  >
                                    <span
                                      className="w-2 h-2 rounded-[2px] shrink-0"
                                      style={{
                                        backgroundColor: getStaffTypeColor(
                                          typeName === 'ไม่ระบุประเภท' ? '' : typeName
                                        ),
                                      }}
                                      aria-hidden="true"
                                    />
                                    <span>{typeName}</span>
                                    <span className="font-semibold text-slate-700">{count}</span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onEditDivision(div)}
                            title={`แก้ไขชื่อหรือจัดการฝ่ายย่อยของ ${div.name}`}
                            aria-label={`แก้ไขชื่อหรือจัดการฝ่ายย่อยของ ${div.name}`}
                            className="inline-flex items-center gap-1 font-heading text-xs font-medium rounded-xl border border-slate-200/90 bg-white text-slate-600 hover:text-indigo-700 hover:bg-indigo-50/60 hover:border-indigo-200 px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                          >
                            <FolderTree className="w-3.5 h-3.5 text-slate-400" />
                            <span>{isCompactCard ? 'ฝ่าย' : 'จัดการฝ่าย'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onAddInDivision(div.id)}
                            title={`เพิ่มเจ้าหน้าที่ใน ${div.name}`}
                            aria-label={`เพิ่มเจ้าหน้าที่ใน ${div.name}`}
                            className={`inline-flex items-center gap-1 font-heading text-xs font-medium rounded-xl border px-2.5 py-1.5 transition-colors whitespace-nowrap shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                              hasMembers
                                ? 'bg-white border-slate-200/90 text-blue-700 hover:bg-blue-50 hover:border-blue-200'
                                : 'bg-white border-slate-200/80 text-slate-600 hover:text-blue-700 hover:border-blue-200'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isCompactCard ? 'เพิ่ม' : 'เพิ่มรายชื่อ'}</span>
                          </button>
                          {(hasMembers || hasSections) && (
                            <button
                              type="button"
                              onClick={() => toggleCollapseDivision(div.id)}
                              aria-expanded={!isCollapsed}
                              aria-label={isCollapsed ? 'ขยายรายชื่อ' : 'ย่อรายชื่อ'}
                              title={isCollapsed ? 'ขยายรายชื่อ' : 'ย่อรายชื่อ'}
                              className="p-1.5 text-slate-400 hover:text-slate-700 bg-white hover:bg-slate-100 border border-slate-200/90 rounded-xl transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              {isCollapsed ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronUp className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Division Body */}
                      {isCollapsed ? (
                        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/40 text-xs text-slate-500 flex items-center justify-between">
                          <span>
                            ซ่อนรายชื่อไว้ ({members.length} คน
                            {hasSections ? ` · ${sections.length} ฝ่ายย่อย` : ''})
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleCollapseDivision(div.id)}
                            className="font-heading font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                          >
                            แสดงรายชื่อ
                          </button>
                        </div>
                      ) : hasSections ? (
                        /* Division WITH Sub-sections (Clean Single-Elevation Flat Sections) */
                        <div className="divide-y divide-slate-200/85 bg-white flex-1">
                          {directGroupHeads.length > 0 && (
                            <div>
                              {renderAssignedMemberList(directGroupHeads, isCompactCard, true)}
                            </div>
                          )}

                          {directRegularMembers.length > 0 && (
                            <div>
                              <div className="px-4 sm:px-5 py-2.5 bg-slate-50/80 border-b border-slate-200/75 flex items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-6 h-6 rounded-lg bg-slate-200/80 text-slate-600 flex items-center justify-center shrink-0">
                                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                                  </span>
                                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                                    <span className="font-heading text-[13px] font-semibold text-slate-700">
                                      สังกัดกลุ่มงานโดยตรง (ยังไม่ระบุฝ่าย)
                                    </span>
                                    <span className="text-slate-300" aria-hidden="true">
                                      ·
                                    </span>
                                    <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap">
                                      {directRegularMembers.length} คน
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleCollapseSection(directSectionKey)}
                                  aria-expanded={!isDirectCollapsed}
                                  aria-label={
                                    isDirectCollapsed
                                      ? 'ขยายรายชื่อสังกัดกลุ่มงานโดยตรง'
                                      : 'ย่อรายชื่อสังกัดกลุ่มงานโดยตรง'
                                  }
                                  className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors"
                                >
                                  {isDirectCollapsed ? (
                                    <ChevronDown className="w-4 h-4" />
                                  ) : (
                                    <ChevronUp className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                              {isDirectCollapsed ? (
                                <div className="px-4 sm:px-5 py-2.5 text-xs text-slate-500 flex items-center justify-between">
                                  <span className="pl-8">
                                    ซ่อนรายชื่อไว้ ({directRegularMembers.length} คน)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleCollapseSection(directSectionKey)}
                                    className="font-heading font-medium text-blue-700 hover:underline"
                                  >
                                    แสดงรายชื่อ
                                  </button>
                                </div>
                              ) : (
                                renderAssignedMemberList(directRegularMembers, isCompactCard)
                              )}
                            </div>
                          )}

                          {sections.map((sec, secIdx) => {
                            const secMembers = members.filter((m) => m.sectionId === sec.id);
                            return renderSectionBlock(div, sec, secIdx, secMembers, isCompactCard);
                          })}

                          {isDropTarget && (
                            <div className="px-4 py-2.5 bg-blue-50/80 text-center text-xs font-heading font-medium text-blue-700">
                              ปล่อยเมาส์เพื่อสังกัดกลุ่มงานที่ {div.num} โดยตรง (ไม่ระบุฝ่าย)
                            </div>
                          )}
                        </div>
                      ) : !hasMembers ? (
                        isCompactCard ? (
                          <div
                            className={`flex-1 min-h-[72px] px-4 py-4 flex items-center justify-center text-center text-xs transition-colors ${
                              isDropTarget
                                ? 'bg-blue-50/55 text-blue-700 font-medium'
                                : 'bg-slate-50/20 text-slate-400'
                            }`}
                          >
                            {isDropTarget
                              ? `ปล่อยเมาส์เพื่อจัดสรรเข้ากลุ่มงานที่ ${div.num}`
                              : 'พื้นที่ว่างสำหรับลากวางรายชื่อ'}
                          </div>
                        ) : null
                      ) : (
                        /* Division WITHOUT Sub-sections */
                        <div className="flex-1 bg-white">
                          {renderAssignedMemberList(members, isCompactCard)}
                          {isDropTarget && (
                            <div className="px-4 py-2.5 bg-blue-50/80 border-t border-blue-100 text-center text-xs font-heading font-medium text-blue-700">
                              ปล่อยเมาส์เพื่อย้ายเข้ากลุ่มงานที่ {div.num}
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
